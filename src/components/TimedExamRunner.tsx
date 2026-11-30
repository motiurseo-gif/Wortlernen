import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Lock, Send, Sparkles } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import {
  AiExamGradeMode,
  AiGradeRequestItem,
  evaluateAnswersWithAi,
} from '../services/aiGradingService';
import {
  extractAlternativeMeanings,
  formatCountdown,
  hashAnswer,
  normalizeSpellingAnswer,
  normalizeTranslationAnswer,
  splitLeadingGermanArticle,
} from '../lib/utils';
import { saveExamProgress, submitExamAttempt } from '../services/firestoreService';
import {
  AiCheckDecision,
  AnswerCheckMethod,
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

const hasNonEmptyAnswer = (val: AnswerValue | undefined): boolean => {
  if (!val) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  return Object.keys(val).length > 0;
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

  const [activeEditQuestionId, setActiveEditQuestionId] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
    return Math.max(0, deadlineMs - Date.now());
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittingPhase, setSubmittingPhase] = useState<'AI_CHECKING' | 'SAVING' | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedLeftId, setSelectedLeftId] = useState<Record<string, string>>({});

  const autoSubmittedRef = useRef(false);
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

  const evaluateStep1And2 = useCallback(
    async (
      q: ExamQuestion,
      val: AnswerValue
    ): Promise<{ score: number; method: AnswerCheckMethod | null }> => {
      if (exam.examType === 'SENTENCE_MAKING') return { score: 0, method: null };

      if (exam.examType === 'MATCHING') {
        if (typeof val !== 'object' || !val) return { score: 0, method: null };
        const perPairPoints = q.leftItems?.length ? q.points / q.leftItems.length : 1;
        let correctPairs = 0;
        for (const [leftId, rightText] of Object.entries(val)) {
          const h = await hashAnswer(exam.id, q.id, `${leftId}=${rightText}`);
          if (q.answerHashes.includes(h)) {
            correctPairs += 1;
          }
        }
        return {
          score: Math.round(correctPairs * perPairPoints * 10) / 10,
          method: correctPairs > 0 ? 'EXACT' : null,
        };
      }

      const rawStr = typeof val === 'string' ? val : '';
      if (!rawStr.trim()) return { score: 0, method: null };

      const normalized =
        exam.examType === 'SPELLING'
          ? normalizeSpellingAnswer(rawStr)
          : normalizeTranslationAnswer(rawStr);

      const word = vocabById.get(q.wordId);

      // Step 1: Exact Matching against primary answer
      if (word) {
        const primary = q.direction === 'DE_TO_BN' ? word.bengali : word.german;
        const normalizedPrimary =
          exam.examType === 'SPELLING'
            ? normalizeSpellingAnswer(primary)
            : normalizeTranslationAnswer(primary);
        if (normalized && normalized === normalizedPrimary) {
          return { score: q.points, method: 'EXACT' };
        }
      }

      // Step 2: Alternative Answer Matching (hashes + extracted / , ; | variants)
      const h = await hashAnswer(exam.id, q.id, normalized);
      if (q.answerHashes.includes(h)) {
        return {
          score: q.points,
          method: word ? 'ALTERNATIVE' : 'EXACT',
        };
      }

      if (word && exam.examType === 'TRANSLATION') {
        const altSource = q.direction === 'DE_TO_BN' ? word.bengali : word.german;
        const alternatives = extractAlternativeMeanings(altSource, word.acceptedVariants);
        const studentSplit =
          q.direction === 'BN_TO_DE' ? splitLeadingGermanArticle(normalized) : null;

        const matchedAlt = alternatives.some((alt) => {
          const normAlt = normalizeTranslationAnswer(alt);
          if (normAlt === normalized) return true;
          if (q.direction === 'BN_TO_DE' && studentSplit) {
            const altSplit = splitLeadingGermanArticle(normAlt);
            if (altSplit.core && altSplit.core === studentSplit.core) {
              // If the database entry has an article (der/die/das), student MUST provide that exact article.
              if (altSplit.article) {
                return studentSplit.article === altSplit.article;
              }
              return true;
            }
          }
          return false;
        });
        if (matchedAlt) {
          return { score: q.points, method: 'ALTERNATIVE' };
        }
      }

      return { score: 0, method: null };
    },
    [exam.examType, exam.id, vocabById]
  );

  const evaluateQuestion = useCallback(
    async (q: ExamQuestion, val: AnswerValue): Promise<number> => {
      const res = await evaluateStep1And2(q, val);
      return res.score;
    },
    [evaluateStep1And2]
  );

  const persistProgressSnapshot = useCallback(
    (nextAnswers: Record<string, AnswerValue>, nextScores: Record<string, number>) => {
      const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
      if (Date.now() > deadlineMs - 1500) return;
      setSavingDraft(true);
      const marks = Object.values(nextScores).reduce((s, n) => s + (Number(n) || 0), 0);
      const count = exam.questions.filter((qq) => hasNonEmptyAnswer(nextAnswers[qq.id])).length;
      saveExamProgress({
        attemptId: attempt.id,
        answers: nextAnswers,
        questionScores: nextScores,
        answeredCount: count,
        obtainedMarks: Math.round(marks * 10) / 10,
        totalMarks: exam.totalMarks,
      })
        .catch(() => {})
        .finally(() => setSavingDraft(false));
    },
    [attempt.deadlineAt, attempt.id, exam.questions, exam.totalMarks]
  );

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
      setSubmitting(true);
      setSubmittingPhase(null);
      setErrorMsg(null);

      try {
        const currentAnswers = answersRef.current;
        const computedScores: Record<string, number> = { ...scoresRef.current };
        const computedFeedback: Record<string, string> = {};
        const computedDecisions: Record<string, AiCheckDecision> = {};
        const computedMethods: Record<string, AnswerCheckMethod> = {};
        let needsManualReview = false;

        interface PendingAiItem {
          question: ExamQuestion;
          word: VocabularyWord;
          examMode: AiExamGradeMode;
          studentAnswer: string;
        }
        const pendingAiItems: PendingAiItem[] = [];

        if (!expiredBeforeMount) {
          if (exam.examType === 'SENTENCE_MAKING') {
            needsManualReview = true;
            for (const q of exam.questions) {
              const ans = currentAnswers[q.id];
              const text = typeof ans === 'string' ? ans.trim() : '';
              if (!text) {
                computedScores[q.id] = 0;
                computedDecisions[q.id] = 'Incorrect';
                computedMethods[q.id] = 'EXACT';
                computedFeedback[q.id] = 'কোনো বাক্য লেখা হয়নি।';
                continue;
              }
              const word = vocabById.get(q.wordId);
              if (word) {
                pendingAiItems.push({
                  question: q,
                  word,
                  examMode: 'SENTENCE_MAKING',
                  studentAnswer: text,
                });
              } else {
                computedScores[q.id] = 0;
                computedDecisions[q.id] = 'Review';
                computedMethods[q.id] = 'AI_SEMANTIC';
                computedFeedback[q.id] = 'ইনস্ট্রাক্টর যাচাইয়ের জন্য পাঠানো হয়েছে।';
              }
            }
          } else {
            for (const q of exam.questions) {
              const ans = currentAnswers[q.id] || '';
              const step12 = await evaluateStep1And2(q, ans);
              computedScores[q.id] = step12.score;

              if (step12.method) {
                computedMethods[q.id] = step12.method;
                if (exam.examType === 'TRANSLATION') {
                  computedDecisions[q.id] = 'Correct';
                  computedFeedback[q.id] =
                    step12.method === 'EXACT'
                      ? 'সঠিক উত্তর (Exact Match)।'
                      : 'বিকল্প সঠিক উত্তর গ্রহণ করা হয়েছে (Alternative Match)।';
                }
              } else if (
                exam.examType === 'TRANSLATION' &&
                typeof ans === 'string' &&
                ans.trim().length > 0
              ) {
                const word = vocabById.get(q.wordId);
                if (word) {
                  // Deterministic check: if BN_TO_DE target requires an article (der/die/das) and student omitted or used the wrong article for the same noun, mark Incorrect immediately
                  if (q.direction === 'BN_TO_DE') {
                    const studentSplit = splitLeadingGermanArticle(
                      normalizeTranslationAnswer(ans)
                    );
                    const alternatives = extractAlternativeMeanings(
                      word.german,
                      word.acceptedVariants
                    );
                    const articleMismatch = alternatives
                      .map((alt) => splitLeadingGermanArticle(normalizeTranslationAnswer(alt)))
                      .find(
                        (altSplit) =>
                          Boolean(altSplit.article) &&
                          altSplit.core === studentSplit.core &&
                          altSplit.article !== studentSplit.article
                      );
                    if (articleMismatch && articleMismatch.article) {
                      computedScores[q.id] = 0;
                      computedDecisions[q.id] = 'Incorrect';
                      computedMethods[q.id] = 'EXACT';
                      computedFeedback[q.id] = !studentSplit.article
                        ? `জার্মান Noun-এর আগে সঠিক আর্টিকেল (${articleMismatch.article}) লিখতে হবে।`
                        : `ভুল আর্টিকেল দেওয়া হয়েছে — সঠিক আর্টিকেল হবে "${articleMismatch.article}"।`;
                      continue;
                    }
                  }

                  pendingAiItems.push({
                    question: q,
                    word,
                    examMode:
                      q.direction === 'BN_TO_DE'
                        ? 'TRANSLATION_BN_TO_DE'
                        : 'TRANSLATION_DE_TO_BN',
                    studentAnswer: ans.trim(),
                  });
                } else {
                  computedDecisions[q.id] = 'Review';
                  computedMethods[q.id] = 'AI_SEMANTIC';
                  computedFeedback[q.id] =
                    'মূল শব্দটি শব্দভান্ডারে না পাওয়ায় ইনস্ট্রাক্টর রিভিউ প্রয়োজন।';
                  needsManualReview = true;
                }
              } else if (
                exam.examType === 'TRANSLATION' &&
                (!ans || (typeof ans === 'string' && !ans.trim()))
              ) {
                computedDecisions[q.id] = 'Incorrect';
                computedMethods[q.id] = 'EXACT';
              }
            }
          }
        }

        // Step 3: AI Semantic & Grammar Evaluation with rich vocabulary context
        if (pendingAiItems.length > 0) {
          setSubmittingPhase('AI_CHECKING');

          const requestItems: AiGradeRequestItem[] = pendingAiItems.map((item) => ({
            questionId: item.question.id,
            examMode: item.examMode,
            germanWord: item.word.german,
            expectedBengali: item.word.bengali,
            partOfSpeech: item.word.partOfSpeech,
            exampleGerman: item.word.exampleSentence,
            exampleBengali: item.word.exampleSentenceBn,
            alternativeMeanings: extractAlternativeMeanings(
              item.question.direction === 'BN_TO_DE' ? item.word.german : item.word.bengali,
              item.word.acceptedVariants
            ),
            studentAnswer: item.studentAnswer,
          }));

          const { results: allAiResults } = await evaluateAnswersWithAi(requestItems);

          const qMap = new Map(exam.questions.map((q) => [q.id, q]));
          for (const result of allAiResults) {
            const q = qMap.get(result.questionId);
            if (!q) continue;
            computedMethods[q.id] = 'AI_SEMANTIC';
            computedDecisions[q.id] = result.decision;
            computedFeedback[q.id] = result.reasonBn;

            if (exam.examType === 'SENTENCE_MAKING') {
              // Pre-fill AI-suggested marks (nearest 0.5) while retaining Instructor Review status
              const suggested = Math.round(q.points * result.scoreRatio * 2) / 2;
              computedScores[q.id] = Math.max(0, Math.min(q.points, suggested));
              needsManualReview = true;
            } else if (result.decision === 'Correct') {
              computedScores[q.id] = q.points;
            } else if (result.decision === 'Incorrect') {
              computedScores[q.id] = 0;
            } else {
              computedScores[q.id] = 0;
              needsManualReview = true;
            }
          }
        }

        setSubmittingPhase('SAVING');
        const totalObtained =
          Math.round(
            Object.values(computedScores).reduce((s, n) => s + (Number(n) || 0), 0) * 10
          ) / 10;
        const finalAnsweredCount = exam.questions.filter((q) =>
          hasNonEmptyAnswer(currentAnswers[q.id])
        ).length;

        const allLocked: Record<string, boolean> = {};
        exam.questions.forEach((q) => {
          allLocked[q.id] = true;
        });
        lockedRef.current = allLocked;
        setLockedIds(allLocked);
        writeStoredLockedIds(attempt.id, allLocked);

        await submitExamAttempt({
          attempt,
          exam,
          answers: currentAnswers,
          questionScores: computedScores,
          questionFeedback: computedFeedback,
          aiDecisions: computedDecisions,
          checkingMethods: computedMethods,
          needsManualReview,
          answeredCount: finalAnsweredCount,
          obtainedMarks: totalObtained,
          isAutoSubmit: isAuto,
          deadlineExpiredOnServer: expiredBeforeMount,
        });
        onFinished(attempt.id);
      } catch (err) {
        autoSubmittedRef.current = false;
        setSubmitting(false);
        setSubmittingPhase(null);
        setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
      }
    },
    [attempt, evaluateStep1And2, exam, onFinished, submitting, vocabById]
  );

  // Synced countdown interval + auto-submit on 00:00
  useEffect(() => {
    const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
    const initialRemaining = deadlineMs - Date.now();
    if (initialRemaining <= 0 && attempt.status === 'RUNNING') {
      setRemainingMs(0);
      handleFinalSubmit(true, true);
      return;
    }

    const timer = window.setInterval(() => {
      const left = deadlineMs - Date.now();
      if (left <= 0) {
        setRemainingMs(0);
        window.clearInterval(timer);
        handleFinalSubmit(true, false);
      } else {
        setRemainingMs(left);
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [attempt.deadlineAt, attempt.status, handleFinalSubmit]);

  // Periodic background draft sync every 12s while running
  useEffect(() => {
    if (isLocked) return;
    const interval = window.setInterval(() => {
      const deadlineMs = attempt.deadlineAt?.toMillis ? attempt.deadlineAt.toMillis() : Date.now();
      if (Date.now() > deadlineMs - 2000) return;
      const currentAnswers = answersRef.current;
      const currentScores = scoresRef.current;
      const marks = Object.values(currentScores).reduce((s, n) => s + (Number(n) || 0), 0);
      const count = exam.questions.filter((q) => hasNonEmptyAnswer(currentAnswers[q.id])).length;
      saveExamProgress({
        attemptId: attempt.id,
        answers: currentAnswers,
        questionScores: currentScores,
        answeredCount: count,
        obtainedMarks: Math.round(marks * 10) / 10,
        totalMarks: exam.totalMarks,
      }).catch(() => {});
    }, 12000);
    return () => window.clearInterval(interval);
  }, [attempt.deadlineAt, attempt.id, exam.questions, exam.totalMarks, isLocked]);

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
        persistProgressSnapshot(nextAnswers, nextScores);
      }
    }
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
              {exam.examType.replace('_', ' ')} · Single Attempt · Select-Once Lock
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
        {exam.questions.map((q, idx) => {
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
                    Question {idx + 1} of {exam.questions.length} · {q.points} marks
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
          {submittingPhase === 'AI_CHECKING' ? (
            <Sparkles className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-[#14b8a6] animate-pulse" />
          ) : (
            <Lock className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-[#14b8a6]" />
          )}
          <span className="font-bengali">
            {submittingPhase === 'AI_CHECKING'
              ? 'AI দিয়ে বাংলা অর্থ ও সমার্থক শব্দ যাচাই করা হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...'
              : 'Once submitted or when the timer reaches 00:00, your single exam attempt is permanently closed.'}
          </span>
        </div>
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onExit}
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
            {submittingPhase === 'AI_CHECKING'
              ? 'AI Checking...'
              : submitting
              ? 'Submitting...'
              : 'Submit Exam'}
          </button>
        </div>
      </div>
    </div>
  );
};
