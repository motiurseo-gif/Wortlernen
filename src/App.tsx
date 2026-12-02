import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AttemptsHistory } from './components/AttemptsHistory';
import { AdminConsole } from './components/AdminConsole';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamsCenter } from './components/ExamsCenter';
import { Layout } from './components/Layout';
import { LeaderboardView } from './components/LeaderboardView';
import { MemberDashboard } from './components/MemberDashboard';
import { TimedExamRunner } from './components/TimedExamRunner';
import { VocabularyHub } from './components/VocabularyHub';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { ThemeProvider } from './contexts/ThemeContext';
import {
  useAiCheckingAttemptIds,
} from './services/aiGradingService';
import {
  prepareAndStartAiPublishForAttempt,
  submitAttemptWithDeadlineFallback,
} from './services/examAutoSubmitService';
import { AppView, Exam, ExamAttempt } from './types';

const AppWorkspace: React.FC = () => {
  const { firebaseUser, userProfile, authReady, needsVerification, isAdmin } = useAuth();
  const { exams, myAttempts, allAttempts, vocabulary, loadingData } = useData();
  const aiCheckingIds = useAiCheckingAttemptIds();

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [examBatchFilter, setExamBatchFilter] = useState<string>('ALL');
  const [adminPreselectBatchId, setAdminPreselectBatchId] = useState<string | null>(null);
  const [activeRunner, setActiveRunner] = useState<{ examId: string; attemptId: string } | null>(
    null
  );
  const [autoSubmitNotice, setAutoSubmitNotice] = useState<string | null>(null);

  const autoSubmittedIdsRef = useRef<Set<string>>(new Set());
  const autoAiRetryRef = useRef<Map<string, { count: number; lastAt: number }>>(new Map());

  const vocabById = useMemo(() => new Map(vocabulary.map((w) => [w.id, w])), [vocabulary]);

  const checkAndAutoSubmitBackgroundAttempts = useCallback(() => {
    const now = Date.now();
    const runningAttempts = myAttempts.filter((a) => a.status === 'RUNNING');

    for (const attempt of runningAttempts) {
      if (activeRunner && activeRunner.attemptId === attempt.id) continue;
      if (autoSubmittedIdsRef.current.has(attempt.id)) continue;

      const deadlineMs = attempt.deadlineAt?.toMillis?.() || 0;
      if (!deadlineMs || deadlineMs > now) continue;

      const exam = exams.find((e) => e.id === attempt.examId);
      if (!exam) continue;

      autoSubmittedIdsRef.current.add(attempt.id);
      void submitAttemptWithDeadlineFallback({
        attempt,
        exam,
        answers: attempt.answers || {},
        vocabById,
        isAutoSubmit: true,
        expiredBeforeMount: now > deadlineMs + 30_000,
      })
        .then(() => {
          setAutoSubmitNotice(
            `নির্ধারিত সময় শেষ হওয়ায় "${exam.title}" পরীক্ষাটি স্বয়ংক্রিয়ভাবে সাবমিট হয়েছে।`
          );
        })
        .catch((err) => {
          console.error('Background exam auto-submit failed:', err);
          autoSubmittedIdsRef.current.delete(attempt.id);
        });
    }
  }, [activeRunner, exams, myAttempts, vocabById]);

  useEffect(() => {
    if (!firebaseUser || !userProfile?.approved) return;

    checkAndAutoSubmitBackgroundAttempts();

    const now = Date.now();
    const upcomingDeadlines = myAttempts
      .filter((a) => a.status === 'RUNNING' && (!activeRunner || activeRunner.attemptId !== a.id))
      .map((a) => a.deadlineAt?.toMillis?.() || 0)
      .filter((ms) => ms > now);

    let timer: ReturnType<typeof setTimeout> | null = null;
    if (upcomingDeadlines.length > 0) {
      const earliestDeadline = Math.min(...upcomingDeadlines);
      const delayMs = Math.max(400, earliestDeadline - now + 500);
      timer = setTimeout(() => {
        checkAndAutoSubmitBackgroundAttempts();
      }, delayMs);
    }

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        checkAndAutoSubmitBackgroundAttempts();
      }
    };
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
    };
  }, [
    activeRunner,
    checkAndAutoSubmitBackgroundAttempts,
    firebaseUser,
    myAttempts,
    userProfile?.approved,
  ]);

  // Resume interrupted background AI review & publishing for PENDING_REVIEW attempts (student + admin auto-publish)
  useEffect(() => {
    if (!firebaseUser || !userProfile?.approved || loadingData) return;

    const now = Date.now();
    const pendingStudent = myAttempts.filter((a) => a.status === 'PENDING_REVIEW');
    const pendingAdmin = isAdmin
      ? allAttempts.filter((a) => a.status === 'PENDING_REVIEW' && a.uid !== firebaseUser.uid)
      : [];

    let earliestAdminDelay: number | null = null;
    let earliestRetryDelay: number | null = null;

    const triggerIfReady = (attempt: ExamAttempt, actorMode: 'STUDENT' | 'ADMIN') => {
      if (aiCheckingIds.has(attempt.id)) return;
      const exam = exams.find((e) => e.id === attempt.examId);
      if (!exam) return;
      if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') return;

      const submittedMs = attempt.submittedAt?.toMillis?.() || 0;
      if (actorMode === 'STUDENT') {
        if (!submittedMs || now - submittedMs > 84_600_000) return;
      } else if (submittedMs && now - submittedMs < 12_000) {
        const waitMs = 12_300 - (now - submittedMs);
        earliestAdminDelay =
          earliestAdminDelay === null ? waitMs : Math.min(earliestAdminDelay, waitMs);
        return;
      }

      const history = autoAiRetryRef.current.get(attempt.id);
      if (history) {
        if (history.count >= 3) return;
        const cooldownLeft = 25_000 - (now - history.lastAt);
        if (cooldownLeft > 0) {
          earliestRetryDelay =
            earliestRetryDelay === null ? cooldownLeft : Math.min(earliestRetryDelay, cooldownLeft);
          return;
        }
      }

      autoAiRetryRef.current.set(attempt.id, {
        count: (history?.count || 0) + 1,
        lastAt: now,
      });

      void prepareAndStartAiPublishForAttempt({
        attempt,
        exam,
        vocabById,
        actorMode,
        adminUid: actorMode === 'ADMIN' ? userProfile.uid : undefined,
      });
    };

    pendingStudent.forEach((a) => triggerIfReady(a, isAdmin ? 'ADMIN' : 'STUDENT'));
    pendingAdmin.forEach((a) => triggerIfReady(a, 'ADMIN'));

    const nextWaitMs =
      earliestAdminDelay !== null && earliestRetryDelay !== null
        ? Math.min(earliestAdminDelay, earliestRetryDelay)
        : earliestAdminDelay ?? earliestRetryDelay;

    if (nextWaitMs !== null && nextWaitMs > 0) {
      const timer = window.setTimeout(() => {
        const checkNow = Date.now();
        pendingStudent.forEach((a) => {
          const hist = autoAiRetryRef.current.get(a.id);
          if (hist && hist.count < 3 && checkNow - hist.lastAt >= 24_000 && !aiCheckingIds.has(a.id)) {
            triggerIfReady(a, isAdmin ? 'ADMIN' : 'STUDENT');
          }
        });
        pendingAdmin.forEach((a) => {
          if (!aiCheckingIds.has(a.id)) {
            triggerIfReady(a, 'ADMIN');
          }
        });
      }, nextWaitMs + 100);
      return () => window.clearTimeout(timer);
    }
  }, [
    aiCheckingIds,
    allAttempts,
    exams,
    firebaseUser,
    isAdmin,
    loadingData,
    myAttempts,
    userProfile?.approved,
    userProfile?.uid,
    vocabById,
  ]);

  // Sync URL hash or recover if activeRunner finished
  useEffect(() => {
    if (!activeRunner) return;
    const liveAttempt = myAttempts.find((a) => a.id === activeRunner.attemptId);
    if (liveAttempt && liveAttempt.status !== 'RUNNING') {
      setActiveRunner(null);
      setActiveView('attempts');
    }
  }, [activeRunner, myAttempts]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0fdf9] dark:bg-[#07111a]">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold text-[#0f766e] dark:text-[#14b8a6]">WortLernen</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Initializing DeutschLab...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || needsVerification || !userProfile || !userProfile.approved) {
    return <AuthScreen />;
  }

  const runningExam = activeRunner ? exams.find((e) => e.id === activeRunner.examId) : null;
  const runningAttempt = activeRunner
    ? myAttempts.find((a) => a.id === activeRunner.attemptId)
    : null;

  const handleOpenExamFromDashboard = (exam: Exam) => {
    setSelectedExam(exam);
    setActiveView('exams');
  };

  const handleStartOrResume = (exam: Exam, attempt: ExamAttempt) => {
    setAutoSubmitNotice(null);
    setActiveRunner({ examId: exam.id, attemptId: attempt.id });
  };

  return (
    <Layout
      activeView={activeView}
      onNavigate={(view) => {
        if (view === 'admin' && !isAdmin) return;
        setActiveRunner(null);
        if (view !== 'exams') {
          setSelectedExam(null);
          setExamBatchFilter('ALL');
        }
        setActiveView(view);
      }}
    >
      {autoSubmitNotice && !runningExam && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-900/25 dark:text-amber-200">
          <span>{autoSubmitNotice}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAutoSubmitNotice(null);
                setActiveView('attempts');
              }}
              className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 transition-colors"
            >
              View Results
            </button>
            <button
              type="button"
              onClick={() => setAutoSubmitNotice(null)}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-800/40"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {runningExam && runningAttempt ? (
        <TimedExamRunner
          exam={runningExam}
          attempt={runningAttempt}
          onFinished={() => {
            setActiveRunner(null);
            setSelectedExam(null);
            setActiveView('attempts');
          }}
          onExit={() => {
            setActiveRunner(null);
            setActiveView('exams');
          }}
        />
      ) : activeView === 'dashboard' ? (
        <MemberDashboard
          onNavigate={setActiveView}
          onSelectExam={handleOpenExamFromDashboard}
        />
      ) : activeView === 'vocabulary' ? (
        <VocabularyHub
          onGoToWeekExams={(batchId) => {
            setExamBatchFilter(batchId);
            setSelectedExam(null);
            setActiveView('exams');
          }}
          onAdminCreateExamFromBatch={(batchId) => {
            if (!isAdmin) return;
            setAdminPreselectBatchId(batchId);
            setActiveView('admin');
          }}
        />
      ) : activeView === 'exams' ? (
        <ExamsCenter
          selectedExam={selectedExam}
          onSelectExam={setSelectedExam}
          onStartOrResumeAttempt={handleStartOrResume}
          initialBatchFilter={examBatchFilter}
        />
      ) : activeView === 'attempts' ? (
        <AttemptsHistory onResumeAttempt={handleStartOrResume} />
      ) : activeView === 'leaderboard' ? (
        <LeaderboardView />
      ) : activeView === 'admin' && isAdmin ? (
        <AdminConsole
          preselectedBatchId={adminPreselectBatchId}
          onClearPreselectedBatch={() => setAdminPreselectBatchId(null)}
        />
      ) : (
        <MemberDashboard
          onNavigate={setActiveView}
          onSelectExam={handleOpenExamFromDashboard}
        />
      )}
    </Layout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <DataProvider>
            <AppWorkspace />
            <OfflineIndicator />
          </DataProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
