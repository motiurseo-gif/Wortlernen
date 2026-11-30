import React, { useState } from 'react';
import {
  BookOpen,
  BookOpenText,
  CheckCircle2,
  KeyRound,
  Languages,
  Mail,
  Moon,
  PenLine,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthScreen: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    needsVerification,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshUserSession,
    signOut,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    clearAuthError();
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'register') {
        await registerWithEmail(name, email, password);
      } else {
        await sendPasswordReset(email);
        setInfoMsg('Password reset link sent to your email address.');
      }
    } catch {
      // handled in AuthContext
    } finally {
      setBusy(false);
    }
  };

  if (firebaseUser && needsVerification) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0fdf9] dark:bg-[#07111a] px-6 py-12">
        <div className="max-w-md w-full bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-8">
          <div className="flex items-center gap-3 mb-4">
            <Mail className="w-6 h-6 text-[#0f766e] dark:text-[#14b8a6]" />
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Verify Your Email
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
            A verification link was sent to <span className="font-medium text-slate-900 dark:text-slate-100">{firebaseUser.email}</span>. Please open your inbox, verify your email, and click refresh below to enter WortLernen.
          </p>
          {authError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 mb-4">{authError}</p>
          )}
          {infoMsg && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-4">{infoMsg}</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setInfoMsg(null);
                await refreshUserSession();
                setBusy(false);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white transition-all disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Checking...' : 'I Verified — Continue'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await resendVerificationEmail();
                setInfoMsg('Verification email resent. Please check your inbox and Spam folder.');
                setBusy(false);
              }}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer"
            >
              Resend Link
            </button>
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2.5 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && userProfile && !userProfile.approved) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0fdf9] dark:bg-[#07111a] px-6 py-12">
        <div className="max-w-md w-full bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-8">
          <div className="flex items-center gap-3 mb-4 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-6 h-6" />
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Account Suspended
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
            Your access for <span className="font-medium text-slate-900 dark:text-slate-100">{userProfile.email}</span> is currently paused by an administrator. Contact your DeutschLab coordinator to restore access.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (firebaseUser && !needsVerification && !userProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0fdf9] dark:bg-[#07111a] px-6 py-12">
        <div className="max-w-md w-full bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-8 space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Syncing Your Account
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Signed in as <span className="font-medium text-slate-900 dark:text-slate-100">{firebaseUser.email}</span>. Click below to finish syncing your profile with WortLernen.
            </p>
          </div>
          {authError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 leading-relaxed break-words">
              {authError}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await refreshUserSession();
                setBusy(false);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white transition-all disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Syncing...' : 'Complete Profile Setup'}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f0fdf9] dark:bg-[#07111a] flex flex-col">
      <header className="w-full border-b border-[#cfeae2] dark:border-[#183044] bg-white/95 dark:bg-[#0c1a27]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-[#0f766e] dark:text-[#14b8a6] whitespace-nowrap shrink-0">
            WortLernen (DeutschLab)
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#14b8a6]" /> : <Moon className="w-4 h-4 text-[#0f766e]" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <section className="lg:col-span-7 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden flex flex-col">
            <div className="relative h-72 sm:h-96 lg:h-full bg-teal-50 dark:bg-[#0c1a27]">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/germany_berlin_hero_1795927090144.jpg"
                  alt="Brandenburg Gate in Berlin, Germany at sunrise"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#f0fdf9] to-teal-100/70 dark:from-[#0c1a27] dark:to-[#07111a] text-slate-700 dark:text-slate-300">
                  <BookOpen className="w-12 h-12 mb-3 text-[#0f766e] dark:text-[#14b8a6]" />
                  <p className="text-base font-medium">Deutschland · Deutsch — বাংলা · WortLernen</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#07111a]/90 via-[#07111a]/35 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 text-white">
                <p className="text-xs font-medium text-teal-200 mb-2">
                  Berlin, Deutschland · Deutsch · বাংলা
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance mb-2">
                  Master German Vocabulary with Structured Weekly Exams
                </h1>
                <p className="text-sm text-slate-200 max-w-xl leading-relaxed font-bengali">
                  জার্মান শব্দভান্ডার পড়ুন, লিখুন, সাপ্তাহিক ব্যাচ অনুশীলন করুন এবং ৬টি ধাপে সময়বদ্ধ পরীক্ষায় অংশ নিন।
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6 sm:p-8 flex flex-col justify-center">
            <div className="mb-6">
              <div className="flex items-center gap-2.5 text-[#0f766e] dark:text-[#14b8a6] mb-2">
                <Languages className="w-5 h-5" />
                <BookOpenText className="w-5 h-5" />
                <PenLine className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Sign in to DeutschLab
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Instant member access to vocabulary reading, writing, and live exams.
              </p>
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              Continue with Google
            </button>

            {authError && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 leading-relaxed break-words">
                {authError}
              </div>
            )}

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#cfeae2] dark:bg-[#183044]" />
              <span className="text-xs text-slate-400 dark:text-slate-500">or use email</span>
              <div className="h-px flex-1 bg-[#cfeae2] dark:bg-[#183044]" />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-lg mb-5">
              {(['login', 'register', 'forgot'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    clearAuthError();
                    setInfoMsg(null);
                  }}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === tab
                      ? 'bg-white dark:bg-[#102233] text-[#0f766e] dark:text-[#14b8a6] shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab === 'login' ? 'Sign In' : tab === 'register' ? 'Register' : 'Reset'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ayesha Rahman"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/50 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/50 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/50 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#cfeae2] dark:border-[#14b8a6]/40 bg-[#0f766e]/10 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] hover:bg-[#0f766e]/15 dark:hover:bg-[#14b8a6]/25 text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In with Email'
                  : mode === 'register'
                  ? 'Create Member Account'
                  : 'Send Reset Link'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
