import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Lock, Send } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { warmUpAiBackend } from '../services/aiGradingService';
import {
  evaluateStep1And2ForQuestion,
  hasNonEmptyAnswerValue as hasNonEmptyAnswer,
  submitAttemptWithDeadlineFallback,
} from '../services/examAutoSubmitService';
import {
  formatCountdown,
  getShuffledQuestionsForAttempt,
} from '../lib/utils';
import { saveExamProgress } from '../services/firestoreService';
import {
  AnswerValue,
  Exam,
  ExamAttempt,
  ExamQuestion,
  VocabularyWord,
} from '../types';

interface TimedExamRunnerProps {
  exam: Exam;
  attempt: ExamAttempt;
  onFinished: (finalAttemptId: string) => void;
  onExit: () => void;
}

const GERMAN_UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

const readStoredLockedIds = (attemptId: string): Record<string, boolean> => {
  try {
    const raw = window.localStorage.getItem(`wl_locked_${attemptId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeStoredLockedIds = (attemptId: string, locked: Record<string, boolean>) => {
  try {
    window.localStorage.setItem(`wl_locked_${attemptId}`, JSON.stringify(locked));
  } catch {
    // Ignore storage quota errors
  }
};

export const TimedExamRunner: React.FC<TimedExamRunnerProps> = ({
  exam,
  attempt,
  onFinished,
  onExit,
}) => {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(attempt.answers || {});
  const [questionScores, setQuestionScores] = useState<Record<string, number>>(
    attempt.questionScores || {}
  );
  const [lockedIds, setLockedIds] = useState<Record<string, boolean>>(() => {
    const stored = readStoredLockedIds(attempt.id);
    const merged: Record<string, boolean> = { ...stored };
    const existingAnswers = attempt.answers || {};
    for (const q of exam.questions) {
      const val = existingAnswers[q.id];
      if (!val) continue;
      if (exam.examType === 'MATCHING') {
        if (
          typeof val === 'object' &&
          q.leftItems &&
          Object.keys(val).length >= q.leftItems.length
        ) {
          merged[q.id] = true;
        }
      } else if (hasNonEmptyAnswer(val)) {
        merged[q.id] = true;
      }
    }
    return merged;
  });

  const { vocabulary } = useData();
  const vocabById = useMemo(() => {
    const map = new Map<string, VocabularyWord>();
    for (const w of vocabulary) {
      map.set(w.id, w);
    }
    return map;
  }, [vocabulary]);

  const shuffledQuestions = useMemo(
    () =>
      exam.shuffleQuestions
        ? getShuffledQuestionsForAttempt(exam.questions, attempt.id)
        : exam.questions,
    [attempt.id, exam.questions, exam.shuffleQuestions]
  );

  useEffect(() => {
    if (exam.examType === 'TRANSLATION' || exam.examType === 'SENTENCE_MAKING') {
      warmUpAiBackend();
    }
  }, [exam.examType]);

  const [activeEditQuestionId, setActiveEditQuestionId] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
    return Math.max(0, deadlineMs - Date.now());
  });
  const [submitting, setSubmitting] = useState(false);
  const [autoSubmittingNotice, setAutoSubmittingNotice] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedLeftId, setSelectedLeftId] = useState<Record<string, string>>({});

  const autoSubmittedRef = useRef(false);
  const preDeadlineFlushedRef = useRef(false);
  const draftDebounceRef = useRef<number | null>(null);
  const answersRef = useRef(answers);
  const scoresRef = useRef(questionScores);
  const lockedRef = useRef(lockedIds);
  answersRef.current = answers;
  scoresRef.current = questionScores;
  lockedRef.current = lockedIds;

  const isLocked = attempt.status !== 'RUNNING' || submitting;

  const answeredCount = useMemo(() => {
    return exam.questions.filter((q) => {
      const val = answers[q.id];
      if (!val) return false;
      if (typeof val === 'string') return val.trim().length > 0;
      return Object.keys(val).length === (q.leftItems?.length || 0);
    }).length;
  }, [answers, exam.questions]);

  const lockedCount = useMemo(
    () => exam.questions.filter((q) => Boolean(lockedIds[q.id])).length,
    [exam.questions, lockedIds]
  );

  const obtainedMarks = useMemo(() => {
    return Math.round(
      Object.values(questionScores).reduce((sum, n) => sum + (Number(n) || 0), 0) * 10
    ) / 10;
  }, [questionScores]);

  const evaluateQuestion = useCallback(
    async (q: ExamQuestion, val: AnswerValue): Promise<number> => {
      const res = await evaluateStep1And2ForQuestion({
        exam,
        question: q,
        val,
        vocabById,
      });
      return res.score;
    },
    [exam, vocabById]
  );

  const persistProgressSnapshot = useCallback(
    async (nextAnswers: Record<string, AnswerValue>, nextScores: Record<string, number>) => {
      const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
      if (Date.now() > deadlineMs - 1000) return;
      setSavingDraft(true);
      const marks = Object.values(nextScores).reduce((s, n) => s + (Number(n) || 0), 0);
      const count = exam.questions.filter((qq) => hasNonEmptyAnswer(nextAnswers[qq.id])).length;
      try {
        await saveExamProgress({
          attemptId: attempt.id,
          answers: nextAnswers,
          questionScores: nextScores,
          answeredCount: count,
          obtainedMarks: Math.round(marks * 10) / 10,
          totalMarks: exam.totalMarks,
        });
      } catch {
        // ignore transient draft sync errors
      } finally {
        setSavingDraft(false);
      }
    },
    [attempt.deadlineAt, attempt.id, exam.questions, exam.totalMarks]
  );

  const scheduleDebouncedDraftSave = useCallback(
    (nextAnswers: Record<string, AnswerValue>, nextScores: Record<string, number>) => {
      if (draftDebounceRef.current !== null) {
        window.clearTimeout(draftDebounceRef.current);
      }
      draftDebounceRef.current = window.setTimeout(() => {
        draftDebounceRef.current = null;
        void persistProgressSnapshot(nextAnswers, nextScores);
      }, 1200);
    },
    [persistProgressSnapshot]
  );

  useEffect(() => {
    return () => {
      if (draftDebounceRef.current !== null) {
        window.clearTimeout(draftDebounceRef.current);
      }
    };
  }, []);

  const lockQuestionById = useCallback(
    (questionId: string, nextAnswersOverride?: Record<string, AnswerValue>, nextScoresOverride?: Record<string, number>) => {
      if (lockedRef.current[questionId]) return;
      const nextLocked = { ...lockedRef.current, [questionId]: true };
      lockedRef.current = nextLocked;
      setLockedIds(nextLocked);
      writeStoredLockedIds(attempt.id, nextLocked);
      persistProgressSnapshot(
        nextAnswersOverride || answersRef.current,
        nextScoresOverride || scoresRef.current
      );
    },
    [attempt.id, persistProgressSnapshot]
  );

  const handleEnterQuestion = useCallback(
    (qId: string) => {
      if (activeEditQuestionId && activeEditQuestionId !== qId) {
        const prevVal = answersRef.current[activeEditQuestionId];
        if (hasNonEmptyAnswer(prevVal) && !lockedRef.current[activeEditQuestionId]) {
          lockQuestionById(activeEditQuestionId);
        }
      }
      setActiveEditQuestionId(qId);
    },
    [activeEditQuestionId, lockQuestionById]
  );

  const handleFinalSubmit = useCallback(
    async (isAuto: boolean, expiredBeforeMount = false) => {
      if (submitting || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      if (draftDebounceRef.current !== null) {
        window.clearTimeout(draftDebounceRef.current);
        draftDebounceRef.current = null;
      }
      setSubmitting(true);
      if (isAuto) setAutoSubmittingNotice(true);
      setErrorMsg(null);

      try {
        const currentAnswers = answersRef.current;

        const allLocked: Record<string, boolean> = {};
        exam.questions.forEach((q) => {
          allLocked[q.id] = true;
        });
        lockedRef.current = allLocked;
        setLockedIds(allLocked);
        writeStoredLockedIds(attempt.id, allLocked);

        await submitAttemptWithDeadlineFallback({
          attempt,
          exam,
          answers: currentAnswers,
          vocabById,
          isAutoSubmit: isAuto,
          expiredBeforeMount,
        });

        onFinished(attempt.id);
      } catch (err) {
        autoSubmittedRef.current = false;
        setSubmitting(false);
        setAutoSubmittingNotice(false);
        setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
      }
    },
    [attempt, exam, onFinished, submitting, vocabById]
  );

  // Synced countdown interval + pre-deadline draft flush + auto-submit on 00:00 (including tab wake/focus)
  useEffect(() => {
    const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();

    const checkClock = () => {
      const left = deadlineMs - Date.now();
      if (left <= 0) {
        setRemainingMs(0);
        if (attempt.status === 'RUNNING') {
          void handleFinalSubmit(true, left < -35_000);
        }
        return true;
      }
      setRemainingMs(left);
      if (left <= 3000 && !preDeadlineFlushedRef.current && attempt.status === 'RUNNING') {
        preDeadlineFlushedRef.current = true;
        void persistProgressSnapshot(answersRef.current, scoresRef.current);
      }
      return false;
    };

    if (checkClock()) {
      return;
    }

    const timer = window.setInterval(() => {
      if (checkClock()) {
        window.clearInterval(timer);
      }
    }, 500);

    const handleWakeCheck = () => {
      if (document.visibilityState === 'hidden') {
        void persistProgressSnapshot(answersRef.current, scoresRef.current);
      } else {
        checkClock();
      }
    };

    document.addEventListener('visibilitychange', handleWakeCheck);
    window.addEventListener('focus', handleWakeCheck);
    window.addEventListener('pagehide', handleWakeCheck);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleWakeCheck);
      window.removeEventListener('focus', handleWakeCheck);
      window.removeEventListener('pagehide', handleWakeCheck);
    };
  }, [attempt.deadlineAt, attempt.status, handleFinalSubmit, persistProgressSnapshot]);

  // Periodic background draft sync every 12s while running
  useEffect(() => {
    if (isLocked) return;
    const interval = window.setInterval(() => {
      void persistProgressSnapshot(answersRef.current, scoresRef.current);
    }, 12000);
    return () => window.clearInterval(interval);
  }, [isLocked, persistProgressSnapshot]);

  const updateAnswer = async (q: ExamQuestion, val: AnswerValue) => {
    if (isLocked || remainingMs <= 0 || lockedRef.current[q.id]) return;

    handleEnterQuestion(q.id);

    const nextAnswers = { ...answersRef.current, [q.id]: val };
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);

    const score = await evaluateQuestion(q, val);
    const nextScores = { ...scoresRef.current, [q.id]: score };
    scoresRef.current = nextScores;
    setQuestionScores(nextScores);

    // MCQ: immediately lock on selection so the answer cannot be changed
    if (exam.examType === 'MCQ') {
      lockQuestionById(q.id, nextAnswers, nextScores);
      return;
    }

    // Matching: lock once all left items in this question are paired
    if (exam.examType === 'MATCHING') {
      const totalPairs = q.leftItems?.length || 0;
      const pairedCount = typeof val === 'object' && val !== null ? Object.keys(val).length : 0;
      if (totalPairs > 0 && pairedCount >= totalPairs) {
        lockQuestionById(q.id, nextAnswers, nextScores);
      } else {
        void persistProgressSnapshot(nextAnswers, nextScores);
      }
      return;
    }

    // Written inputs (TRANSLATION, SPELLING, FILL_BLANKS, SENTENCE_MAKING): debounced sync while typing
    scheduleDebouncedDraftSave(nextAnswers, nextScores);
  };

  const handleConfirmQuestionLock = async (q: ExamQuestion) => {
    if (isLocked || remainingMs <= 0 || lockedRef.current[q.id]) return;
    const val = answersRef.current[q.id];
    if (!hasNonEmptyAnswer(val)) return;
    const score = await evaluateQuestion(q, val);
    const nextScores = { ...scoresRef.current, [q.id]: score };
    scoresRef.current = nextScores;
    setQuestionScores(nextScores);
    lockQuestionById(q.id, answersRef.current, nextScores);
    if (activeEditQuestionId === q.id) {
      setActiveEditQuestionId(null);
    }
  };

  const handleUmlautInsert = (q: ExamQuestion, ch: string) => {
    if (lockedRef.current[q.id]) return;
    const prev = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
    updateAnswer(q, prev + ch);
  };

  const progressPct = exam.questionCount > 0 ? Math.round((answeredCount / exam.questionCount) * 100) : 0;
  const urgentTimer = remainingMs < 60_000;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Sticky Exam Timer & Live Marks Header */}
      <div className="sticky top-16 z-10 bg-white/95 dark:bg-[#0c1a27]/95 backdrop-blur border border-[#cfeae2] dark:border-[#183044] rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#0f766e] dark:text-[#14b8a6]">
              {exam.examType.replace('_', ' ')}
              {exam.examType === 'MCQ' && exam.difficulty ? ` (${exam.difficulty})` : ''} · Single Attempt · Select-Once Lock
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {exam.title}
            </h2>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {exam.examType !== 'SENTENCE_MAKING' && (
              <div className="text-right">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Live Marks</p>
                <p className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {obtainedMarks} / {exam.totalMarks}
                </p>
              </div>
            )}

            <div
              className={`px-3.5 py-2 rounded-lg border font-mono tabular-nums flex items-center gap-2 ${
                urgentTimer
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  : 'bg-[#f0fdf9] dark:bg-[#07111a] border-[#cfeae2] dark:border-[#183044] text-slate-900 dark:text-slate-100'
              }`}
            >
              <Clock className="w-4 h-4 text-[#0f766e] dark:text-[#14b8a6]" />
              <span className="text-base font-bold">{formatCountdown(remainingMs)}</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5 tabular-nums">
            <span>
              Answered: {answeredCount} / {exam.questionCount} ({progressPct}%) · Locked: {lockedCount}
            </span>
            <span>{savingDraft ? 'Saving...' : 'Synced with server deadline'}</span>
          </div>
          <div className="w-full h-2 bg-[#f0fdf9] dark:bg-[#07111a] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0f766e] to-[#0d9488] dark:from-[#0d9488] dark:to-[#14b8a6] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {autoSubmittingNotice && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200 font-bengali">
          নির্ধারিত সময় শেষ! আপনার উত্তরপত্র স্বয়ংক্রিয়ভাবে সাবমিট (Auto-Submit) হচ্ছে...
        </div>
      )}

      {!autoSubmittingNotice && urgentTimer && remainingMs > 0 && (
        <div className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/40 text-xs font-medium text-rose-800 dark:text-rose-200 font-bengali flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            সময় প্রায় শেষ ({formatCountdown(remainingMs)})! সময় 00:00 হলেই পরীক্ষা স্বয়ংক্রিয়ভাবে সাবমিট হয়ে যাবে।
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Lock Notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 font-bengali leading-relaxed">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          নিচে সব প্রশ্ন একসাথে দেখানো হয়েছে। কোনো প্রশ্নের উত্তর নির্বাচন বা লক করলে (অথবা উত্তর দেওয়ার পর অন্য প্রশ্নে চলে গেলে) সেই প্রশ্নটি স্থায়ীভাবে লক হয়ে যাবে এবং আর পরিবর্তন করা যাবে না।
        </span>
      </div>

      {/* All Questions List */}
      <div className="space-y-5">
        {shuffledQuestions.map((q, idx) => {
          const currentVal = answers[q.id];
          const isQuestionLocked = isLocked || Boolean(lockedIds[q.id]);
          const qHasAnswer = hasNonEmptyAnswer(currentVal);
          const isMatchedMap = typeof currentVal === 'object' && currentVal !== null ? currentVal : {};

          return (
            <div
              key={q.id}
              onFocus={() => handleEnterQuestion(q.id)}
              className={`border rounded-xl p-6 space-y-4 transition-colors ${
                lockedIds[q.id]
                  ? 'bg-[#f0fdf9]/80 dark:bg-[#0c1a27]/80 border-emerald-200 dark:border-emerald-900/70'
                  : 'bg-white dark:bg-[#0c1a27] border-[#cfeae2] dark:border-[#183044]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Question {idx + 1} of {shuffledQuestions.length} · {q.points} marks
                  </span>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1 font-bengali">
                    {q.prompt}
                  </h3>
                  {q.subPrompt && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-bengali">
                      {q.subPrompt}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {lockedIds[q.id] && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                  {exam.examType !== 'SENTENCE_MAKING' && qHasAnswer && (
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {(questionScores[q.id] || 0) > 0 ? `+${questionScores[q.id]}` : 'Recorded'}
                    </span>
                  )}
                </div>
              </div>

              {/* Mode 1: MCQ */}
              {exam.examType === 'MCQ' && q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {q.options.map((opt, oIdx) => {
                    const selected = currentVal === opt;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={isQuestionLocked}
                        onClick={() => updateAnswer(q, opt)}
                        className={`text-left px-4 py-3 rounded-lg border text-sm font-bengali transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          selected
                            ? 'border-[#0f766e] dark:border-[#14b8a6] bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] font-semibold'
                            : isQuestionLocked
                            ? 'border-[#e2f4ee] dark:border-[#132738] text-slate-400 dark:text-slate-600 opacity-60'
                            : 'border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="font-mono text-xs text-slate-400 mr-2">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Mode 2, 3, 4: Translation / Spelling / Fill in the Blanks */}
              {(exam.examType === 'TRANSLATION' ||
                exam.examType === 'SPELLING' ||
                exam.examType === 'FILL_BLANKS') && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      disabled={isQuestionLocked}
                      value={typeof currentVal === 'string' ? currentVal : ''}
                      onChange={(e) => updateAnswer(q, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmQuestionLock(q);
                        }
                      }}
                      placeholder={
                        exam.examType === 'SPELLING'
                          ? 'Type exact German spelling...'
                          : 'Type your answer here...'
                      }
                      className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6] font-bengali disabled:opacity-65 disabled:cursor-not-allowed"
                    />
                    {!lockedIds[q.id] && (
                      <button
                        type="button"
                        disabled={isQuestionLocked || !qHasAnswer}
                        onClick={() => handleConfirmQuestionLock(q)}
                        className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lock Answer
                      </button>
                    )}
                  </div>

                  {!isQuestionLocked &&
                    (exam.examType === 'SPELLING' ||
                      exam.examType === 'FILL_BLANKS' ||
                      q.direction === 'BN_TO_DE') && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 mr-1">German keys:</span>
                        {GERMAN_UMLAUTS.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            disabled={isQuestionLocked}
                            onClick={() => handleUmlautInsert(q, ch)}
                            className="min-w-[38px] min-h-[38px] px-2.5 py-1 text-xs font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#07111a] hover:bg-teal-50 dark:hover:bg-[#132738] cursor-pointer"
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              )}

              {/* Mode 5: Matching */}
              {exam.examType === 'MATCHING' && q.leftItems && q.rightItems && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isQuestionLocked
                        ? 'All pairs locked for this question.'
                        : 'Click a German word on the left, then click its Bengali meaning on the right. Completing all pairs locks this question.'}
                    </p>
                    {!lockedIds[q.id] && qHasAnswer && (
                      <button
                        type="button"
                        disabled={isQuestionLocked}
                        onClick={() => handleConfirmQuestionLock(q)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        Lock Match
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {q.leftItems.map((left) => {
                        const pairedRight = isMatchedMap[left.id];
                        const isSelected = selectedLeftId[q.id] === left.id;
                        return (
                          <button
                            key={left.id}
                            type="button"
                            disabled={isQuestionLocked}
                            onClick={() => {
                              handleEnterQuestion(q.id);
                              setSelectedLeftId((prev) => ({ ...prev, [q.id]: left.id }));
                            }}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'border-[#0f766e] dark:border-[#14b8a6] bg-teal-50 dark:bg-[#14b8a6]/15 font-semibold'
                                : pairedRight
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                                : 'border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                            }`}
                          >
                            <span>{left.text}</span>
                            {pairedRight && (
                              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bengali truncate max-w-[130px]">
                                → {pairedRight}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      {q.rightItems.map((right) => {
                        const usedBy = Object.entries(isMatchedMap).find(
                          ([, rText]) => rText === right.text
                        )?.[0];
                        return (
                          <button
                            key={right.id}
                            type="button"
                            disabled={isQuestionLocked || !selectedLeftId[q.id]}
                            onClick={() => {
                              const leftKey = selectedLeftId[q.id];
                              if (!leftKey) return;
                              const nextMap = { ...isMatchedMap };
                              for (const [k, v] of Object.entries(nextMap)) {
                                if (v === right.text) delete nextMap[k];
                              }
                              nextMap[leftKey] = right.text;
                              setSelectedLeftId((prev) => ({ ...prev, [q.id]: '' }));
                              updateAnswer(q, nextMap);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm font-bengali transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:cursor-not-allowed ${
                              usedBy
                                ? 'border-[#99f6e4] dark:border-[#14b8a6]/40 bg-teal-50/70 dark:bg-[#102233] text-slate-700 dark:text-slate-300'
                                : 'border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                            } disabled:opacity-70`}
                          >
                            <span>{right.text}</span>
                            {usedBy && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Mode 6: Sentence Making */}
              {exam.examType === 'SENTENCE_MAKING' && (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    disabled={isQuestionLocked}
                    maxLength={400}
                    value={typeof currentVal === 'string' ? currentVal : ''}
                    onChange={(e) => updateAnswer(q, e.target.value)}
                    placeholder="Write a grammatically complete German sentence using the target word..."
                    className="w-full px-4 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6] disabled:opacity-65 disabled:cursor-not-allowed"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {!isQuestionLocked ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 mr-1">German keys:</span>
                        {GERMAN_UMLAUTS.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            disabled={isQuestionLocked}
                            onClick={() => handleUmlautInsert(q, ch)}
                            className="min-w-[38px] min-h-[38px] px-2.5 py-1 text-xs font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#07111a] hover:bg-teal-50 dark:hover:bg-[#132738] cursor-pointer"
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span />
                    )}
                    {!lockedIds[q.id] && (
                      <button
                        type="button"
                        disabled={isQuestionLocked || !qHasAnswer}
                        onClick={() => handleConfirmQuestionLock(q)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lock Sentence
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Submit Bar */}
      <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-[#14b8a6]" />
          <span className="font-bengali">
            Once submitted or when the timer reaches 00:00, your single exam attempt is permanently closed.
          </span>
        </div>
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={async () => {
              await persistProgressSnapshot(answersRef.current, scoresRef.current);
              onExit();
            }}
            disabled={submitting}
            className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer text-center"
          >
            Pause View (Timer Keeps Running)
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleFinalSubmit(false, false)}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white transition-all disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {autoSubmittingNotice ? 'Auto-Submitting...' : submitting ? 'Submitting...' : 'Submit Exam'}
          </button>
        </div>
      </div>
    </div>
  );
};
