import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Eye, Loader2, RotateCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  clearAiCheckError,
  useAiCheckErrors,
  useAiCheckingAttemptIds,
} from '../services/aiGradingService';
import { prepareAndStartAiPublishForAttempt } from '../services/examAutoSubmitService';
import { formatDurationSeconds, formatDurationTaken, getDurationSeconds } from '../lib/utils';
import { Exam, ExamAttempt } from '../types';
import { ExamReviewModal } from './ExamReviewModal';

interface AttemptsHistoryProps {
  onResumeAttempt: (exam: Exam, attempt: ExamAttempt) => void;
}

type ResultFilter = 'ALL' | 'COMPLETED' | 'PENDING_REVIEW' | 'RUNNING';

export const AttemptsHistory: React.FC<AttemptsHistoryProps> = ({ onResumeAttempt }) => {
  const { isAdmin, userProfile } = useAuth();
  const { myAttempts, exams, vocabulary } = useData();
  const aiCheckingIds = useAiCheckingAttemptIds();
  const aiCheckErrors = useAiCheckErrors();
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ResultFilter>('ALL');

  const vocabById = useMemo(() => new Map(vocabulary.map((v) => [v.id, v])), [vocabulary]);

  const handleRetryAiPublish = (att: ExamAttempt, exam?: Exam) => {
    if (!exam) return;
    if (exam.examType !== 'TRANSLATION' && exam.examType !== 'SENTENCE_MAKING') return;
    clearAiCheckError(att.id);
    void prepareAndStartAiPublishForAttempt({
      attempt: att,
      exam,
      vocabById,
      actorMode: isAdmin ? 'ADMIN' : 'STUDENT',
      adminUid: isAdmin ? userProfile?.uid : undefined,
    });
  };

  const reviewAttempt = useMemo(
    () => (reviewAttemptId ? myAttempts.find((a) => a.id === reviewAttemptId) || null : null),
    [myAttempts, reviewAttemptId]
  );

  const pendingAttempts = useMemo(
    () => myAttempts.filter((a) => a.status === 'PENDING_REVIEW'),
    [myAttempts]
  );
  const hasActiveAiCheck = useMemo(
    () => pendingAttempts.some((a) => aiCheckingIds.has(a.id)),
    [aiCheckingIds, pendingAttempts]
  );
  const firstPendingError = useMemo(() => {
    for (const att of pendingAttempts) {
      if (aiCheckErrors[att.id]) {
        return { attempt: att, error: aiCheckErrors[att.id] };
      }
    }
    return null;
  }, [aiCheckErrors, pendingAttempts]);

  const summary = useMemo(() => {
    const completed = myAttempts.filter((a) =>
      ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status)
    );
    const bestPct = completed.reduce((max, a) => Math.max(max, a.percentage || 0), 0);
    const avgPct =
      completed.length > 0
        ? Math.round(
            (completed.reduce((sum, a) => sum + (a.percentage || 0), 0) / completed.length) * 10
          ) / 10
        : 0;
    const durations = completed
      .map((a) => getDurationSeconds(a.startedAt, a.submittedAt))
      .filter((d): d is number => d !== null);
    const avgSec =
      durations.length > 0
        ? Math.round(durations.reduce((sum, s) => sum + s, 0) / durations.length)
        : null;

    return {
      total: myAttempts.length,
      completedCount: completed.length,
      bestPct,
      avgPct,
      avgTimeText: formatDurationSeconds(avgSec),
    };
  }, [myAttempts]);

  const filteredAttempts = useMemo(() => {
    if (filter === 'ALL') return myAttempts;
    if (filter === 'COMPLETED') {
      return myAttempts.filter((a) => ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status));
    }
    return myAttempts.filter((a) => a.status === filter);
  }, [myAttempts, filter]);

  const formatStatusLabel = (att: ExamAttempt) => {
    switch (att.status) {
      case 'GRADED':
        return 'Graded';
      case 'SUBMITTED':
        return 'Submitted';
      case 'AUTO_SUBMITTED':
        return 'Time Up · Submitted';
      case 'PENDING_REVIEW':
        return aiCheckingIds.has(att.id)
          ? 'AI Checking · অপেক্ষা করুন'
          : 'অপেক্ষা করুন (Pending Review)';
      case 'RUNNING':
        return 'In Progress';
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Exams Taken · পরীক্ষা</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5">
            {summary.total}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
            {summary.completedCount} finalized
          </p>
        </div>
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Best Accuracy · সর্বোচ্চ</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {summary.bestPct}%
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Personal record</p>
        </div>
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Average Score · গড়</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5">
            {summary.avgPct}%
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Across graded exams</p>
        </div>
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg. Time · গড় সময়</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6] mt-1.5">
            {summary.avgTimeText}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Completion pace</p>
        </div>
      </section>

      {/* Waiting Notice for Recently Submitted / Pending Exams */}
      {pendingAttempts.length > 0 && (
        <section
          className={`border rounded-xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            firstPendingError && !hasActiveAiCheck
              ? 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
              : 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70'
          }`}
        >
          <div className="flex items-start gap-3">
            {hasActiveAiCheck ? (
              <Loader2 className="w-5 h-5 text-amber-600 dark:text-amber-400 animate-spin shrink-0 mt-0.5" />
            ) : firstPendingError ? (
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 font-bengali">
              <p
                className={`text-sm font-semibold ${
                  firstPendingError && !hasActiveAiCheck
                    ? 'text-rose-900 dark:text-rose-200'
                    : 'text-amber-900 dark:text-amber-200'
                }`}
              >
                {hasActiveAiCheck
                  ? 'আপনার পরীক্ষা সফলভাবে সাবমিট হয়েছে — AI উত্তর যাচাই করছে!'
                  : firstPendingError
                  ? 'AI ফলাফল যাচাইয়ে সাময়িক সমস্যা হয়েছে'
                  : 'আপনার পরীক্ষা সাবমিট হয়েছে — চূড়ান্ত ফলাফলের জন্য অনুগ্রহ করে অপেক্ষা করুন।'}
              </p>
              <p
                className={`text-xs leading-relaxed ${
                  firstPendingError && !hasActiveAiCheck
                    ? 'text-rose-800/90 dark:text-rose-300/90'
                    : 'text-amber-800/90 dark:text-amber-300/90'
                }`}
              >
                {hasActiveAiCheck
                  ? 'ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন। AI যাচাই শেষ হলেই এই পেজে আপনার মার্কস ও ফলাফল স্বয়ংক্রিয়ভাবে আপডেট হয়ে যাবে।'
                  : firstPendingError
                  ? firstPendingError.error
                  : 'আপনার উত্তরগুলো বর্তমানে রিভিউ প্রক্রিয়ায় রয়েছে। যাচাই সম্পন্ন হলেই এখানে ফলাফল প্রদর্শিত হবে।'}
              </p>
            </div>
          </div>

          {!hasActiveAiCheck && firstPendingError && (
            <button
              type="button"
              onClick={() => {
                const targetExam = exams.find((e) => e.id === firstPendingError.attempt.examId);
                handleRetryAiPublish(firstPendingError.attempt, targetExam);
              }}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white cursor-pointer font-bengali"
            >
              <RotateCw className="w-3.5 h-3.5" />
              আবার AI যাচাই করুন
            </button>
          )}
        </section>
      )}

      {/* Filter Header + Results List */}
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#cfeae2] dark:border-[#183044] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Examination Results &amp; Completion Time
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Detailed marks, percentage accuracy, completion duration, and answer review
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 p-1 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-lg">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'COMPLETED', label: 'Graded' },
                { id: 'PENDING_REVIEW', label: 'Pending' },
                { id: 'RUNNING', label: 'Running' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAttempts.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
            {myAttempts.length === 0
              ? 'You have not started any examinations yet.'
              : 'No examination results match the selected filter.'}
          </div>
        ) : (
          <>
            {/* Mobile Card View (Zero Horizontal Scroll) */}
            <div className="md:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
              {filteredAttempts.map((att) => {
                const exam = exams.find((e) => e.id === att.examId);
                const isChecking = aiCheckingIds.has(att.id);
                const aiErr = aiCheckErrors[att.id];
                const canRetryAi =
                  att.status === 'PENDING_REVIEW' &&
                  !isChecking &&
                  Boolean(exam) &&
                  (att.examType === 'TRANSLATION' || att.examType === 'SENTENCE_MAKING');
                const timeTaken =
                  att.status === 'RUNNING'
                    ? 'In progress'
                    : formatDurationTaken(att.startedAt, att.submittedAt);
                const pctColor =
                  att.percentage >= 80
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : att.percentage >= 50
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] dark:from-[#0d9488] dark:to-[#14b8a6]'
                    : 'bg-amber-500';

                return (
                  <div key={att.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {att.examTitle}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {att.examType.replace('_', ' ')} · Attempt #{att.attemptNumber}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 font-bengali ${
                          att.status === 'GRADED' || att.status === 'SUBMITTED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : att.status === 'PENDING_REVIEW'
                            ? aiErr && !isChecking
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                            : att.status === 'RUNNING'
                            ? 'text-[#0f766e] dark:text-[#14b8a6]'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {att.status === 'PENDING_REVIEW' && isChecking && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        )}
                        {formatStatusLabel(att)}
                      </span>
                    </div>

                    {att.status === 'PENDING_REVIEW' ? (
                      <div
                        className={`px-3 py-2 rounded-lg border text-xs font-bengali space-y-1.5 ${
                          aiErr && !isChecking
                            ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                            : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <p>
                          {isChecking
                            ? 'AI উত্তর যাচাই করছে — ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন...'
                            : aiErr || 'ফলাফলের জন্য অনুগ্রহ করে অপেক্ষা করুন (Pending Review)...'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            Score: {att.obtainedMarks} / {att.totalMarks}
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {att.percentage}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-[#f0fdf9] dark:bg-[#07111a] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pctColor}`}
                            style={{ width: `${Math.min(100, Math.max(0, att.percentage))}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-300">
                        <Clock className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#14b8a6]" />
                        Time: {timeTaken}
                        {exam ? ` / ${exam.durationMinutes}m` : ''}
                      </span>
                      <span>
                        {att.submittedAt?.toDate
                          ? att.submittedAt.toDate().toLocaleDateString()
                          : att.startedAt?.toDate
                          ? att.startedAt.toDate().toLocaleDateString()
                          : '—'}
                      </span>
                    </div>

                    <div className="pt-1 flex flex-col gap-2">
                      {canRetryAi && (
                        <button
                          type="button"
                          onClick={() => handleRetryAiPublish(att, exam)}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white cursor-pointer font-bengali"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          AI দিয়ে ফলাফল প্রকাশ করুন
                        </button>
                      )}
                      {att.status === 'RUNNING' && exam ? (
                        <button
                          type="button"
                          onClick={() => onResumeAttempt(exam, att)}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          Resume Exam
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewAttemptId(att.id)}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-800 dark:text-slate-100 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Detailed Result
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-5">Examination</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5">Score &amp; Accuracy</th>
                    <th className="py-3.5 px-5">Time Taken</th>
                    <th className="py-3.5 px-5">Date</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                  {filteredAttempts.map((att) => {
                    const exam = exams.find((e) => e.id === att.examId);
                    const isChecking = aiCheckingIds.has(att.id);
                    const aiErr = aiCheckErrors[att.id];
                    const canRetryAi =
                      att.status === 'PENDING_REVIEW' &&
                      !isChecking &&
                      Boolean(exam) &&
                      (att.examType === 'TRANSLATION' || att.examType === 'SENTENCE_MAKING');
                    const timeTaken =
                      att.status === 'RUNNING'
                        ? 'In progress'
                        : formatDurationTaken(att.startedAt, att.submittedAt);
                    const pctColor =
                      att.percentage >= 80
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : att.percentage >= 50
                        ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] dark:from-[#0d9488] dark:to-[#14b8a6]'
                        : 'bg-amber-500';

                    return (
                      <tr
                        key={att.id}
                        className="hover:bg-[#f0fdf9] dark:hover:bg-[#102233]/70 transition-colors"
                      >
                        <td className="py-4 px-5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {att.examTitle}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {att.examType.replace('_', ' ')} · Attempt #{att.attemptNumber} ·{' '}
                            {att.answeredCount}/{att.totalQuestions} answered
                          </p>
                        </td>
                        <td className="py-4 px-5 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold font-bengali ${
                              att.status === 'GRADED' || att.status === 'SUBMITTED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : att.status === 'PENDING_REVIEW'
                                ? aiErr && !isChecking
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                                : att.status === 'RUNNING'
                                ? 'text-[#0f766e] dark:text-[#14b8a6]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {att.status === 'PENDING_REVIEW' && isChecking && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            )}
                            {formatStatusLabel(att)}
                          </span>
                        </td>
                        <td className="py-4 px-5 min-w-[170px] max-w-[260px]">
                          {att.status === 'PENDING_REVIEW' ? (
                            <span
                              className={`text-xs font-medium font-bengali block ${
                                aiErr && !isChecking
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {isChecking
                                ? 'AI যাচাই চলছে — অপেক্ষা করুন...'
                                : aiErr || 'ফলাফলের জন্য অপেক্ষা করুন'}
                            </span>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {att.obtainedMarks}/{att.totalMarks}
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {att.percentage}%
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-[#f0fdf9] dark:bg-[#07111a] rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${pctColor}`}
                                  style={{ width: `${Math.min(100, Math.max(0, att.percentage))}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-5 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#14b8a6]" />
                            {timeTaken}
                          </span>
                          {exam && att.status !== 'RUNNING' && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                              of {exam.durationMinutes} min
                            </p>
                          )}
                        </td>
                        <td className="py-4 px-5 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {att.submittedAt?.toDate
                            ? att.submittedAt.toDate().toLocaleString()
                            : att.startedAt?.toDate
                            ? att.startedAt.toDate().toLocaleString()
                            : '—'}
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {canRetryAi && (
                              <button
                                type="button"
                                onClick={() => handleRetryAiPublish(att, exam)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white cursor-pointer font-bengali"
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                                AI প্রকাশ করুন
                              </button>
                            )}
                            {att.status === 'RUNNING' && exam ? (
                              <button
                                type="button"
                                onClick={() => onResumeAttempt(exam, att)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer"
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                                Resume
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReviewAttemptId(att.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Details
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {reviewAttempt && (
        <ExamReviewModal
          attempt={reviewAttempt}
          exam={exams.find((e) => e.id === reviewAttempt.examId)}
          onClose={() => setReviewAttemptId(null)}
        />
      )}
    </div>
  );
};
