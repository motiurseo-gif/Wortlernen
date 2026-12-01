import React, { useMemo, useState } from 'react';
import { Clock, Eye, Loader2, RotateCw } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAiCheckingAttemptIds } from '../services/aiGradingService';
import { formatDurationSeconds, formatDurationTaken, getDurationSeconds } from '../lib/utils';
import { Exam, ExamAttempt } from '../types';
import { ExamReviewModal } from './ExamReviewModal';

interface AttemptsHistoryProps {
  onResumeAttempt: (exam: Exam, attempt: ExamAttempt) => void;
}

type ResultFilter = 'ALL' | 'COMPLETED' | 'PENDING_REVIEW' | 'RUNNING';

export const AttemptsHistory: React.FC<AttemptsHistoryProps> = ({ onResumeAttempt }) => {
  const { myAttempts, exams } = useData();
  const aiCheckingIds = useAiCheckingAttemptIds();
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ResultFilter>('ALL');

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
        <section className="bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 sm:px-5 flex items-start gap-3">
          {hasActiveAiCheck ? (
            <Loader2 className="w-5 h-5 text-amber-600 dark:text-amber-400 animate-spin shrink-0 mt-0.5" />
          ) : (
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5 font-bengali">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {hasActiveAiCheck
                ? 'আপনার পরীক্ষা সফলভাবে সাবমিট হয়েছে — AI উত্তর যাচাই করছে!'
                : 'আপনার পরীক্ষা সাবমিট হয়েছে — চূড়ান্ত ফলাফলের জন্য অনুগ্রহ করে অপেক্ষা করুন।'}
            </p>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              {hasActiveAiCheck
                ? 'ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন। AI যাচাই শেষ হলেই এই পেজে আপনার মার্কস ও ফলাফল স্বয়ংক্রিয়ভাবে আপডেট হয়ে যাবে।'
                : 'আপনার উত্তরগুলো বর্তমানে রিভিউ প্রক্রিয়ায় রয়েছে। যাচাই সম্পন্ন হলেই এখানে ফলাফল প্রদর্শিত হবে।'}
            </p>
          </div>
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
                            ? 'text-amber-600 dark:text-amber-400'
                            : att.status === 'RUNNING'
                            ? 'text-[#0f766e] dark:text-[#14b8a6]'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {att.status === 'PENDING_REVIEW' && aiCheckingIds.has(att.id) && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        )}
                        {formatStatusLabel(att)}
                      </span>
                    </div>

                    {att.status === 'PENDING_REVIEW' ? (
                      <div className="px-3 py-2 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 font-bengali">
                        {aiCheckingIds.has(att.id)
                          ? 'AI উত্তর যাচাই করছে — ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন...'
                          : 'ফলাফলের জন্য অনুগ্রহ করে অপেক্ষা করুন (Pending Review)...'}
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

                    <div className="pt-1">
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
                                ? 'text-amber-600 dark:text-amber-400'
                                : att.status === 'RUNNING'
                                ? 'text-[#0f766e] dark:text-[#14b8a6]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {att.status === 'PENDING_REVIEW' && aiCheckingIds.has(att.id) && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            )}
                            {formatStatusLabel(att)}
                          </span>
                        </td>
                        <td className="py-4 px-5 min-w-[170px]">
                          {att.status === 'PENDING_REVIEW' ? (
                            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium font-bengali">
                              {aiCheckingIds.has(att.id)
                                ? 'AI যাচাই চলছে — অপেক্ষা করুন...'
                                : 'ফলাফলের জন্য অপেক্ষা করুন'}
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
