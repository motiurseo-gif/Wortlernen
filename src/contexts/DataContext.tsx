import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AdminInvite,
  AppNotification,
  Exam,
  EXAM_TYPE_DEFAULTS,
  ExamAttempt,
  ExamType,
  ExamTypeConfig,
  ExamUserStatus,
  LeaderboardEntry,
  UserProfile,
  VocabBatch,
  VocabularyWord,
} from '../types';
import { useAuth } from './AuthContext';

interface DataContextValue {
  batches: VocabBatch[];
  vocabulary: VocabularyWord[];
  examTypeConfigs: Record<ExamType, ExamTypeConfig>;
  exams: Exam[];
  myAttempts: ExamAttempt[];
  allAttempts: ExamAttempt[];
  examUserStatuses: Record<string, ExamUserStatus>;
  leaderboard: LeaderboardEntry[];
  notifications: AppNotification[];
  allUsers: UserProfile[];
  adminInvites: AdminInvite[];
  loadingData: boolean;
}

const DataContext = createContext<DataContextValue | null>(null);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, userProfile, authReady, isAdmin } = useAuth();

  const [batches, setBatches] = useState<VocabBatch[]>([]);
  const [vocabulary, setVocabulary] = useState<VocabularyWord[]>([]);
  const [rawTypeConfigs, setRawTypeConfigs] = useState<ExamTypeConfig[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [myAttempts, setMyAttempts] = useState<ExamAttempt[]>([]);
  const [allAttempts, setAllAttempts] = useState<ExamAttempt[]>([]);
  const [rawUserStatuses, setRawUserStatuses] = useState<ExamUserStatus[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [adminInvites, setAdminInvites] = useState<AdminInvite[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile || !userProfile.approved) {
      setBatches([]);
      setVocabulary([]);
      setRawTypeConfigs([]);
      setExams([]);
      setMyAttempts([]);
      setAllAttempts([]);
      setRawUserStatuses([]);
      setLeaderboard([]);
      setNotifications([]);
      setAllUsers([]);
      setAdminInvites([]);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const unsubs: Array<() => void> = [];

    // 1. Vocab Batches
    const batchQuery = isAdmin
      ? collection(db, 'vocabBatches')
      : query(collection(db, 'vocabBatches'), where('active', '==', true));
    unsubs.push(
      onSnapshot(
        batchQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as VocabBatch)
            .sort((a, b) => a.weekNumber - b.weekNumber);
          setBatches(list);
          setLoadingData(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'vocabBatches')
      )
    );

    // 2. Vocabulary
    const vocabQuery = isAdmin
      ? collection(db, 'vocabulary')
      : query(collection(db, 'vocabulary'), where('active', '==', true));
    unsubs.push(
      onSnapshot(
        vocabQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as VocabularyWord)
            .sort((a, b) => a.weekNumber - b.weekNumber || a.german.localeCompare(b.german));
          setVocabulary(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'vocabulary')
      )
    );

    // 3. Global Exam Type Configs
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'examTypeConfigs'),
          where('type', 'in', ['MCQ', 'TRANSLATION', 'SPELLING', 'FILL_BLANKS', 'MATCHING', 'SENTENCE_MAKING'])
        ),
        (snap) => {
          setRawTypeConfigs(snap.docs.map((d) => d.data() as ExamTypeConfig));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'examTypeConfigs')
      )
    );

    // 4. Exams
    const examsQuery = isAdmin
      ? collection(db, 'exams')
      : query(collection(db, 'exams'), where('published', '==', true));
    unsubs.push(
      onSnapshot(
        examsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Exam)
            .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
          setExams(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'exams')
      )
    );

    // 5. My Exam Attempts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'examAttempts'), where('uid', '==', firebaseUser.uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ExamAttempt)
            .sort((a, b) => (b.startedAt?.toMillis?.() || 0) - (a.startedAt?.toMillis?.() || 0));
          setMyAttempts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'examAttempts')
      )
    );

    // 6. My Exam User Statuses
    unsubs.push(
      onSnapshot(
        query(collection(db, 'examUserStatus'), where('uid', '==', firebaseUser.uid)),
        (snap) => {
          setRawUserStatuses(snap.docs.map((d) => d.data() as ExamUserStatus));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'examUserStatus')
      )
    );

    // 7. Public Leaderboard
    unsubs.push(
      onSnapshot(
        query(collection(db, 'leaderboard'), where('approved', '==', true)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as LeaderboardEntry)
            .sort((a, b) => {
              const scoreDiff = b.totalScore - a.totalScore;
              if (scoreDiff !== 0) return scoreDiff;
              const avgDiff = b.averagePercentage - a.averagePercentage;
              if (avgDiff !== 0) return avgDiff;
              const timeA = a.completedExams > 0 && (a.totalTimeSeconds ?? 0) > 0 ? a.totalTimeSeconds! : Number.MAX_SAFE_INTEGER;
              const timeB = b.completedExams > 0 && (b.totalTimeSeconds ?? 0) > 0 ? b.totalTimeSeconds! : Number.MAX_SAFE_INTEGER;
              if (timeA !== timeB) return timeA - timeB;
              return b.completedExams - a.completedExams || (a.displayName || '').localeCompare(b.displayName || '');
            });
          setLeaderboard(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leaderboard')
      )
    );

    // 8. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('targetUid', 'in', [firebaseUser.uid, 'ALL'])),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as AppNotification)
            .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
          setNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    // 9. Admin-only real-time streams
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'examAttempts'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ExamAttempt)
              .sort((a, b) => (b.startedAt?.toMillis?.() || 0) - (a.startedAt?.toMillis?.() || 0));
            setAllAttempts(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'examAttempts_admin')
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as UserProfile)
              .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
            setAllUsers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users_admin')
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'adminInvites'),
          (snap) => {
            setAdminInvites(snap.docs.map((d) => d.data() as AdminInvite));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'adminInvites')
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, userProfile?.uid, userProfile?.approved, isAdmin]);

  const examTypeConfigs = useMemo(() => {
    const map = {} as Record<ExamType, ExamTypeConfig>;
    for (const def of EXAM_TYPE_DEFAULTS) {
      const found = rawTypeConfigs.find((c) => c.type === def.type);
      map[def.type] = found || {
        type: def.type,
        labelEn: def.labelEn,
        labelDe: def.labelDe,
        labelBn: def.labelBn,
        description: def.description,
        enabled: true,
        updatedBy: 'system',
        updatedAt: null as unknown as ExamTypeConfig['updatedAt'],
      };
    }
    return map;
  }, [rawTypeConfigs]);

  const examUserStatuses = useMemo(() => {
    const map: Record<string, ExamUserStatus> = {};
    for (const s of rawUserStatuses) {
      map[s.examId] = s;
    }
    return map;
  }, [rawUserStatuses]);

  return (
    <DataContext.Provider
      value={{
        batches,
        vocabulary,
        examTypeConfigs,
        exams,
        myAttempts,
        allAttempts,
        examUserStatuses,
        leaderboard,
        notifications,
        allUsers,
        adminInvites,
        loadingData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
};
