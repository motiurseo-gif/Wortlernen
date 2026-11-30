import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { ensureExamTypeConfigsSeeded, ensureUserProvisioned, updateUserDisplayName } from '../services/firestoreService';
import { SUPER_ADMIN_EMAIL, UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  needsVerification: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserSession: () => Promise<boolean>;
  updateDisplayName: (newName: string) => Promise<void>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Auth. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains, or update firebase-applet-config.json to match your Firebase Hosting project.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Previous sign-in request was cancelled. Please tap Continue with Google once more.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method -> Email/Password). Use Google Sign-In or enable Email/Password in Firebase Console.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was closed before completing authentication.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.error) return parsed.error;
    } catch {
      // plain error message
    }
    return err.message;
  }
  return 'Authentication failed.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const unsubProfileRef = useRef<(() => void) | null>(null);
  const activatingRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const clearProfileListener = useCallback(() => {
    if (unsubProfileRef.current) {
      unsubProfileRef.current();
      unsubProfileRef.current = null;
    }
  }, []);

  const activateVerifiedUser = useCallback(
    async (user: User) => {
      if (activatingRef.current && activatingRef.current.uid === user.uid) {
        return activatingRef.current.promise;
      }

      const promise = (async () => {
        clearProfileListener();
        // Force-refresh ID token so Firestore rules see email_verified: true immediately
        await user.getIdToken(true);
        const provisioned = await ensureUserProvisioned(user);
        setUserProfile(provisioned);
        setNeedsVerification(false);
        if (provisioned.role === 'SUPER_ADMIN' || provisioned.role === 'ADMIN') {
          await ensureExamTypeConfigsSeeded(user.uid).catch(() => {});
        }
        unsubProfileRef.current = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setUserProfile(snap.data() as UserProfile);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
          }
        );
      })().finally(() => {
        if (activatingRef.current?.promise === promise) {
          activatingRef.current = null;
        }
      });

      activatingRef.current = { uid: user.uid, promise };
      return promise;
    },
    [clearProfileListener]
  );

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      clearProfileListener();

      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setNeedsVerification(false);
        setAuthReady(true);
        return;
      }

      try {
        await user.reload();
      } catch {
        // ignore reload failure if offline
      }

      const freshUser = auth.currentUser || user;
      setFirebaseUser(freshUser);

      if (!freshUser.emailVerified) {
        setNeedsVerification(true);
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        await activateVerifiedUser(freshUser);
      } catch (err) {
        setAuthError(formatAuthError(err));
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      clearProfileListener();
    };
  }, [activateVerifiedUser, clearProfileListener]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.reload();
      const freshUser = auth.currentUser || cred.user;
      setFirebaseUser(freshUser);
      if (!freshUser.emailVerified) {
        setNeedsVerification(true);
        setUserProfile(null);
      } else {
        await activateVerifiedUser(freshUser);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user, {
          url: window.location.origin,
        });
        setNeedsVerification(true);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  };

  const sendPasswordReset = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setAuthError(formatAuthError(err));
      throw err;
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser, {
        url: window.location.origin,
      });
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  };

  const refreshUserSession = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      const updated = auth.currentUser;
      setFirebaseUser(updated);
      if (updated.emailVerified) {
        await activateVerifiedUser(updated);
        return true;
      }
      setAuthError(
        'Email is not verified yet. Please click the verification link sent to your Gmail (check Spam/Promotions too), then click Continue.'
      );
      return false;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    }
  }, [activateVerifiedUser]);

  // Automatically check verification status when user returns to this browser tab
  useEffect(() => {
    if (!needsVerification) return;
    const onFocus = () => {
      if (auth.currentUser) {
        auth.currentUser
          .reload()
          .then(() => {
            if (auth.currentUser?.emailVerified) {
              activateVerifiedUser(auth.currentUser).catch((err) =>
                setAuthError(formatAuthError(err))
              );
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [needsVerification, activateVerifiedUser]);

  const updateDisplayName = async (newName: string) => {
    if (!firebaseUser) return;
    const savedName = await updateUserDisplayName(firebaseUser.uid, newName);
    await updateProfile(firebaseUser, { displayName: savedName }).catch(() => {});
    setUserProfile((prev) => (prev ? { ...prev, displayName: savedName } : prev));
  };

  const signOut = async () => {
    setAuthError(null);
    clearProfileListener();
    await firebaseSignOut(auth);
  };

  const isSuperAdmin =
    Boolean(userProfile?.approved) &&
    (userProfile?.role === 'SUPER_ADMIN' ||
      firebaseUser?.email?.toLowerCase() === SUPER_ADMIN_EMAIL);

  const isAdmin =
    Boolean(userProfile?.approved) &&
    (userProfile?.role === 'SUPER_ADMIN' ||
      userProfile?.role === 'ADMIN' ||
      firebaseUser?.email?.toLowerCase() === SUPER_ADMIN_EMAIL);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        authReady,
        needsVerification,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserSession,
        updateDisplayName,
        signOut,
        isAdmin,
        isSuperAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
