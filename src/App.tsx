import React, { useEffect, useState } from 'react';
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
import { AppView, Exam, ExamAttempt } from './types';

const AppWorkspace: React.FC = () => {
  const { firebaseUser, userProfile, authReady, needsVerification, isAdmin } = useAuth();
  const { exams, myAttempts } = useData();

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [examBatchFilter, setExamBatchFilter] = useState<string>('ALL');
  const [adminPreselectBatchId, setAdminPreselectBatchId] = useState<string | null>(null);
  const [activeRunner, setActiveRunner] = useState<{ examId: string; attemptId: string } | null>(
    null
  );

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
