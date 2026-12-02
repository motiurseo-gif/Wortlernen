import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RotateCw,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatDurationTaken, getShuffledQuestionsForAttempt } from '../lib/utils';
import {
  clearAiCheckError,
  useAiCheckErrors,
  useAiCheckingAttemptIds,
} from '../services/aiGradingService';
import { prepareAndStartAiPublishForAttempt } from '../services/examAutoSubmitService';
import { fetchExamSolutions } from '../services/firestoreService';
import { AnswerCheckMethod, Exam, ExamAttempt, ExamSolution } from '../types';

interface ExamReviewModalProps {
  attempt: ExamAttempt;
  exam?: Exam;
  onClose: () => void;
}

export const ExamReviewModal: React.FC<ExamReviewModalProps> = ({ attempt, exam, onClose }) => {
  const { isAdmin, userProfile } = useAuth();
  const { vocabulary } = useData();
  const [solution, setSolution] = useState<ExamSolution | null>(null);
  const [loadingSol, setLoadingSol] = useState(false);
  const aiCheckingIds = useAiCheckingAttemptIds();
  const aiCheckErrors = useAiCheckErrors();
  const isAiChecking = attempt.status === 'PENDING_REVIEW' && aiCheckingIds.has(attempt.id);
  const aiCheckError = aiCheckErrors[attempt.id];

  const vocabById = useMemo(() => new Map(vocabulary.map((v) => [v.id, v])), [vocabulary]);

  const canRetryAi =
    attempt.status === 'PENDING_REVIEW' &&
    !isAiChecking &&
    Boolean(exam) &&
    (attempt.examType === 'TRANSLATION' || attempt.examType === 'SENTENCE_MAKING');

  const handleRetryAiPublish = () => {
    if (!exam) return;
    if (exam.examType !== 'TRANSLATION' && exam.examType !== 'SENTENCE_MAKING') return;
    clearAiCheckError(attempt.id);
    void prepareAndStartAiPublishForAttempt({
      attempt,
      exam,
      vocabById,
      actorMode: isAdmin ? 'ADMIN' : 'STUDENT',
      adminUid: isAdmin ? userProfile?.uid : undefined,
    });
  };

  const displayQuestions = useMemo(() => {
    if (!exam?.questions) return [];
    return exam.shuffleQuestions
      ? getShuffledQuestionsForAttempt(exam.questions, attempt.id)
      : exam.questions;
  }, [attempt.id, exam?.questions, exam?.shuffleQuestions]);

  const canReviewSolutions = Boolean(exam?.allowAnswerReview && attempt.status !== 'RUNNING');

  useEffect(() => {
    if (!canReviewSolutions || !exam) return;
    setLoadingSol(true);
    fetchExamSolutions(exam.id)
      .then((res) => setSolution(res))
      .catch(() => setSolution(null))
      .finally(() => setLoadingSol(false));
  }, [canReviewSolutions, exam?.id]);

  const formatUserAnswer = (qId: string): string => {
    const val = attempt.answers[qId];
    if (!val) return 'No answer submitted';
    if (typeof val === 'string') return val;
    return Object.entries(val)
      .map(([k, v]) => `${k} → ${v}`)
      .join(' · ');
  };

  const formatCorrectAnswer = (qId: string): string => {
    if (!solution?.answers) return '';
    const val = solution.answers[qId];
    if (!val) return '';
    if (typeof val === 'string') return val;
    return Object.entries(val)
      .map(([k, v]) => `${k} → ${v}`)
      .join(' · ');
  };

  const timeTaken = formatDurationTaken(attempt.startedAt, attempt.submittedAt);

  return (
    <div className="fixed inset-0 z-50 bg-[#07111a]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="max-w-3xl w-full max-h-[92vh] bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#cfeae2] dark:border-[#183044] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {attempt.examTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {attempt.examType.replace('_', ' ')} · Attempt #{attempt.attemptNumber} ·{' '}
              {attempt.status.replace('_', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review"
            className="p-2 rounded-lg text-slate-500 hover:bg-teal-50 dark:hover:bg-[#132738] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {attempt.status === 'PENDING_REVIEW' && (
            <div
              className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                aiCheckError && !isAiChecking
                  ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/30'
                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30'
              }`}
            >
              <div className="flex items-start gap-3">
                {isAiChecking ? (
                  <Loader2 className="w-5 h-5 text-amber-600 dark:text-amber-400 animate-spin shrink-0 mt-0.5" />
                ) : aiCheckError ? (
                  <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 font-bengali">
                  <p
                    className={`text-sm font-semibold ${
                      aiCheckError && !isAiChecking
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {isAiChecking
                      ? 'AI উত্তর যাচাই করছে — অনুগ্রহ করে অপেক্ষা করুন'
                      : aiCheckError
                      ? 'AI যাচাই ও ফলাফল প্রকাশে সাময়িক সমস্যা হয়েছে'
                      : 'ফলাফল এখনো প্রক্রিয়াধীন রয়েছে (Pending Review)'}
                  </p>
                  <p
                    className={`text-xs leading-relaxed ${
                      aiCheckError && !isAiChecking
                        ? 'text-rose-800/90 dark:text-rose-300/90'
                        : 'text-amber-800/90 dark:text-amber-300/90'
                    }`}
                  >
                    {isAiChecking
                      ? 'আপনার পরীক্ষা সাবমিট হয়েছে। AI যাচাই শেষ হলেই এখানে আপনার মার্কস ও প্রতিটি প্রশ্নের ফলাফল স্বয়ংক্রিয়ভাবে আপডেট হয়ে যাবে।'
                      : aiCheckError ||
                        'ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন। যাচাই সম্পন্ন হলেই চূড়ান্ত মার্কস দেখতে পাবেন।'}
                  </p>
                </div>
              </div>

              {canRetryAi && (
                <button
                  type="button"
                  onClick={handleRetryAiPublish}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white cursor-pointer font-bengali"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  AI দিয়ে ফলাফল প্রকাশ করুন
                </button>
              )}
            </div>
          )}

          {/* Score & Time Taken Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Obtained Marks</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {attempt.status === 'PENDING_REVIEW'
                  ? 'Pending'
                  : `${attempt.obtainedMarks} / ${attempt.totalMarks}`}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Accuracy</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {attempt.status === 'PENDING_REVIEW' ? '—' : `${attempt.percentage}%`}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Time Taken</p>
              <p className="text-base font-bold font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6] mt-1 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {timeTaken}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Answered</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {attempt.answeredCount} / {attempt.totalQuestions}
              </p>
            </div>
          </div>

          {attempt.adminFeedback && (
            <div className="p-4 rounded-lg border border-[#99f6e4] dark:border-[#14b8a6]/40 bg-teal-50/70 dark:bg-[#14b8a6]/10">
              <p className="text-xs font-semibold text-[#0f766e] dark:text-[#14b8a6]">
                Instructor Feedback
              </p>
              <p className="text-sm text-slate-800 dark:text-slate-200 mt-1">
                {attempt.adminFeedback}
              </p>
            </div>
          )}

          {!exam?.allowAnswerReview && (
            <div className="p-4 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9] dark:bg-[#07111a] flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Answer key review is disabled by Admin for this exam. You can still view your submitted responses, completion time, and score.
              </span>
            </div>
          )}

          {loadingSol && (
            <p className="text-xs text-slate-500 dark:text-slate-400">Loading answer key...</p>
          )}

          {displayQuestions.map((q, idx) => {
            const earned = attempt.questionScores[q.id] ?? 0;
            const fullMarks = earned >= q.points;
            const qFeedback = attempt.questionFeedback?.[q.id];
            const aiDecision = attempt.aiDecisions?.[q.id];
            const checkMethod: AnswerCheckMethod | undefined = attempt.checkingMethods?.[q.id];
            const correctAns = canReviewSolutions ? formatCorrectAnswer(q.id) : '';

            const methodLabel =
              checkMethod === 'EXACT'
                ? 'Exact Match'
                : checkMethod === 'ALTERNATIVE'
                ? 'Alternative Match'
                : checkMethod === 'AI_SEMANTIC'
                ? 'AI Semantic'
                : checkMethod === 'ADMIN'
                ? 'Instructor Graded'
                : null;

            return (
              <div
                key={q.id}
                className="p-4 rounded-xl border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Question {idx + 1} · {q.points} marks
                      </p>
                      {methodLabel && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] border border-[#cfeae2] dark:border-[#183044]">
                          {methodLabel}
                        </span>
                      )}
                      {aiDecision && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            aiDecision === 'Correct'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : aiDecision === 'Review'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          {aiDecision === 'Correct'
                            ? 'Correct'
                            : aiDecision === 'Review'
                            ? 'Review'
                            : 'Incorrect'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 break-words">
                      {q.prompt}
                    </p>
                  </div>
                  {aiDecision === 'Review' && attempt.status === 'PENDING_REVIEW' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Review
                    </span>
                  ) : attempt.status !== 'PENDING_REVIEW' ? (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums shrink-0 ${
                        fullMarks
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : earned > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fullMarks ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {earned}/{q.points}
                    </span>
                  ) : null}
                </div>

                <div className="text-xs text-slate-700 dark:text-slate-300 pt-1 break-words">
                  <span className="text-slate-500 dark:text-slate-400">Your Answer: </span>
                  <span className="font-medium font-bengali">{formatUserAnswer(q.id)}</span>
                </div>

                {correctAns && (
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 break-words">
                    <span className="opacity-80">Correct Answer: </span>
                    <span className="font-semibold font-bengali">{correctAns}</span>
                  </div>
                )}

                {qFeedback && (
                  <div className="text-xs font-bengali text-[#0f766e] dark:text-[#14b8a6] pt-1 break-words">
                    Note: {qFeedback}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
