import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Lock, Pencil, Play, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatDurationTaken } from '../lib/utils';
import { useAiCheckingAttemptIds } from '../services/aiGradingService';
import { AppView, BLUEPRINT_LIMITS, Exam } from '../types';

interface MemberDashboardProps {
  onNavigate: (view: AppView) => void;
  onSelectExam: (exam: Exam) => void;
}

export const MemberDashboard: React.FC<MemberDashboardProps> = ({ onNavigate, onSelectExam }) => {
  const { userProfile, isAdmin, updateDisplayName } = useAuth();
  const { batches, vocabulary, exams, examTypeConfigs, examUserStatuses, myAttempts, leaderboard, loadingData } = useData();
  const aiCheckingIds = useAiCheckingAttemptIds();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const currentRank = useMemo(() => {
    if (!userProfile) return null;
    const idx = leaderboard.findIndex((e) => e.uid === userProfile.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, userProfile]);

  const weeklyChartData = useMemo(() => {
    const completed = myAttempts
      .filter((a) => ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status))
      .slice(0, 8)
      .reverse();

    if (completed.length > 0) {
      return completed.map((a, idx) => ({
        label: `#${idx + 1}`,
        title: a.examTitle,
        percentage: Math.round(a.percentage),
        scoreText: `${a.obtainedMarks}/${a.totalMarks}`,
      }));
    }
    return [];
  }, [myAttempts]);

  const recentResults = useMemo(() => myAttempts.slice(0, 5), [myAttempts]);

  if (!userProfile) return null;

  return (
    <div className="space-y-8">
      {/* Profile & Quick Action Header */}
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {userProfile.photoURL ? (
            <img
              src={userProfile.photoURL}
              alt={userProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-[#cfeae2] dark:border-[#183044] shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#0f766e] to-[#0d9488] text-white flex items-center justify-center text-xl font-bold shrink-0">
              {userProfile.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {editingName ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = nameDraft.trim();
                  if (!trimmed) {
                    setNameError('Name cannot be empty.');
                    return;
                  }
                  setSavingName(true);
                  setNameError(null);
                  try {
                    await updateDisplayName(trimmed);
                    setEditingName(false);
                  } catch (err) {
                    let msg = err instanceof Error ? err.message : 'Failed to update name.';
                    try {
                      const parsed = JSON.parse(msg);
                      if (parsed?.error) msg = parsed.error;
                    } catch {
                      // plain error message
                    }
                    setNameError(msg);
                  } finally {
                    setSavingName(false);
                  }
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Enter your name"
                  autoFocus
                  className="px-3 py-1.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6] min-w-[180px]"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingName ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(false);
                    setNameError(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-xs text-slate-600 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
                {nameError && (
                  <p className="w-full text-xs text-rose-600 dark:text-rose-400">{nameError}</p>
                )}
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                  Willkommen, {userProfile.displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(userProfile.displayName || '');
                    setNameError(null);
                    setEditingName(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0f766e] dark:hover:text-[#14b8a6] hover:border-[#0d9488] dark:hover:border-[#14b8a6] transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                  Edit Name
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span className="truncate">{userProfile.email}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#0f766e] dark:text-[#14b8a6]">
                Role: {userProfile.role.replace('_', ' ')}
              </span>
              <span aria-hidden="true">·</span>
              <span>Approved Member</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onNavigate('vocabulary')}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer text-center"
          >
            Study Vocabulary
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exams')}
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white shadow-sm transition-all cursor-pointer"
          >
            Open Exam Center
            <ArrowRight className="w-4 h-4" />
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-[#cfeae2] dark:border-[#14b8a6]/40 bg-teal-50/80 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-100/70 dark:hover:bg-[#14b8a6]/25 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Console
            </button>
          )}
        </div>
      </section>

      {/* 5 KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Current Rank · বর্তমান অবস্থান</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6] mt-2">
            {currentRank ? `#${currentRank}` : '—'}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
            Out of {leaderboard.length} learners
          </p>
        </div>

        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Marks · মোট নম্বর</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {userProfile.totalScore}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
            Out of {userProfile.totalPossible} possible
          </p>
        </div>

        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Average Score · গড় শতাংশ</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {userProfile.averagePercentage}%
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Across graded exams
          </p>
        </div>

        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Highest Score · সর্বোচ্চ</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
            {userProfile.highestPercentage}%
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Personal best accuracy
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Completed · সম্পন্ন পরীক্ষা</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {userProfile.completedExams}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
            {vocabulary.length} words available
          </p>
        </div>
      </section>

      {/* Main Grid: Performance Chart + Vocab Stats */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Performance Progress
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Accuracy percentage across your recent completed examinations
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {weeklyChartData.length} sessions
            </span>
          </div>

          {weeklyChartData.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center border border-dashed border-[#cfeae2] dark:border-[#183044] rounded-lg text-center px-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No completed exam data yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Complete an unlocked examination to visualize your performance curve here.
              </p>
            </div>
          ) : (
            <div className="h-56 flex items-end gap-3 pt-6 pb-2 border-b border-[#cfeae2] dark:border-[#183044]">
              {weeklyChartData.map((bar, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 mb-1.5">
                    {bar.percentage}%
                  </span>
                  <div className="w-full max-w-[44px] h-36 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#e2f4ee] dark:border-[#132738] rounded-t-md flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-[#0f766e] to-[#0d9488] dark:from-[#0d9488] dark:to-[#14b8a6] rounded-t-md transition-all"
                      style={{ height: `${Math.max(6, bar.percentage)}%` }}
                      title={`${bar.title}: ${bar.scoreText} (${bar.percentage}%)`}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-2">
                    {bar.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Vocabulary Library
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Weekly German–Bengali batches ready for study
            </p>

            <div className="mt-5 space-y-3">
              {loadingData ? (
                <p className="text-xs text-slate-400">Loading weekly batches...</p>
              ) : batches.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No vocabulary batches published yet.
                </p>
              ) : (
                batches.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between py-2 border-b border-[#e2f4ee] dark:border-[#132738] last:border-0"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {b.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Week {String(b.weekNumber).padStart(2, '0')}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6] shrink-0">
                      {b.wordCount} words
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('vocabulary')}
            className="mt-6 w-full py-2.5 text-sm font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer"
          >
            Browse All {vocabulary.length} Words
          </button>
        </div>
      </section>

      {/* Bottom Split: Available / Locked Exams & Recent Attempts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Available & Locked Examinations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Start buttons unlock in real time when Admin switches an exam ON
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('exams')}
              className="text-xs font-medium text-[#0f766e] dark:text-[#14b8a6] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {exams.filter((e) => e.published).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No published examinations yet.
            </div>
          ) : (
            <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
              {exams
                .filter((e) => e.published)
                .slice(0, 5)
                .map((exam) => {
                  const typeCfg = examTypeConfigs[exam.examType];
                  const isUnlocked = exam.enabled && (typeCfg?.enabled ?? true);
                  const status = examUserStatuses[exam.id];
                  const submitted = myAttempts.find((a) => a.examId === exam.id && a.status !== 'RUNNING');
                  const hasSubmitted = Boolean(status?.completed || submitted || (status?.attemptsUsed || 0) >= 1);
                  return (
                    <div
                      key={exam.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {exam.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          <span>{typeCfg?.labelEn || exam.examType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{exam.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span>{exam.totalMarks} marks</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => (hasSubmitted ? onNavigate('attempts') : onSelectExam(exam))}
                        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                          hasSubmitted
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : isUnlocked
                            ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white'
                            : 'bg-[#f0fdf9] dark:bg-[#102233] text-slate-600 dark:text-slate-400 border border-[#cfeae2] dark:border-[#183044]'
                        }`}
                      >
                        {hasSubmitted ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Submitted · View Result
                          </>
                        ) : isUnlocked ? (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Open Exam
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Locked — View Info
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Exam Results
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('attempts')}
              className="text-xs font-medium text-[#0f766e] dark:text-[#14b8a6] hover:underline cursor-pointer"
            >
              History
            </button>
          </div>

          {recentResults.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              You have not taken any exams yet.
            </div>
          ) : (
            <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
              {recentResults.map((att) => (
                <div key={att.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {att.examTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums font-bengali">
                      {att.status === 'PENDING_REVIEW'
                        ? aiCheckingIds.has(att.id)
                          ? 'AI Checking · অপেক্ষা করুন'
                          : 'অপেক্ষা করুন (Pending Review)'
                        : att.status === 'RUNNING'
                        ? 'In Progress'
                        : att.status.replace('_', ' ')}
                      {att.status !== 'RUNNING' &&
                        ` · Time: ${formatDurationTaken(att.startedAt, att.submittedAt)}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-bengali">
                      {att.status === 'PENDING_REVIEW'
                        ? aiCheckingIds.has(att.id)
                          ? 'AI Checking'
                          : 'Pending'
                        : `${att.obtainedMarks}/${att.totalMarks}`}
                    </p>
                    {att.status !== 'PENDING_REVIEW' && (
                      <p className="text-xs text-[#0f766e] dark:text-[#14b8a6]">{att.percentage}%</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
