import {
  extractAlternativeMeanings,
  hashAnswer,
  normalizeSpellingAnswer,
  normalizeTranslationAnswer,
  splitLeadingGermanArticle,
} from '../lib/utils';
import {
  AiCheckDecision,
  AnswerCheckMethod,
  AnswerValue,
  Exam,
  ExamAttempt,
  ExamQuestion,
  VocabularyWord,
} from '../types';
import {
  AiExamGradeMode,
  AiGradeRequestItem,
  startBackgroundAiCheckForAttempt,
  warmUpAiBackend,
} from './aiGradingService';
import { submitExamAttempt } from './firestoreService';

export const hasNonEmptyAnswerValue = (val: AnswerValue | undefined): boolean => {
  if (!val) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  return Object.keys(val).length > 0;
};

export async function evaluateStep1And2ForQuestion(params: {
  exam: Exam;
  question: ExamQuestion;
  val: AnswerValue;
  vocabById: Map<string, VocabularyWord>;
}): Promise<{ score: number; method: AnswerCheckMethod | null }> {
  const { exam, question: q, val, vocabById } = params;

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
}

export async function evaluateFullAttemptAnswers(params: {
  exam: Exam;
  answers: Record<string, AnswerValue>;
  initialScores?: Record<string, number>;
  vocabById: Map<string, VocabularyWord>;
}): Promise<{
  questionScores: Record<string, number>;
  questionFeedback: Record<string, string>;
  aiDecisions: Record<string, AiCheckDecision>;
  checkingMethods: Record<string, AnswerCheckMethod>;
  pendingAiItems: AiGradeRequestItem[];
  hasExistingManualReview: boolean;
  needsManualReview: boolean;
  answeredCount: number;
  obtainedMarks: number;
}> {
  const { exam, answers, initialScores = {}, vocabById } = params;
  const computedScores: Record<string, number> = { ...initialScores };
  const computedFeedback: Record<string, string> = {};
  const computedDecisions: Record<string, AiCheckDecision> = {};
  const computedMethods: Record<string, AnswerCheckMethod> = {};
  const pendingAiItems: AiGradeRequestItem[] = [];
  const hasExistingManualReview = false;

  if (exam.examType === 'SENTENCE_MAKING') {
    for (const q of exam.questions) {
      const ans = answers[q.id];
      const text = typeof ans === 'string' ? ans.trim() : '';
      if (!text) {
        computedScores[q.id] = 0;
        computedDecisions[q.id] = 'Incorrect';
        computedMethods[q.id] = 'EXACT';
        computedFeedback[q.id] = 'কোনো বাক্য লেখা হয়নি।';
        continue;
      }

      const word = vocabById.get(q.wordId);
      const germanWord = word?.german || q.prompt;
      const expectedBengali =
        word?.bengali ||
        q.subPrompt?.replace(/^Meaning:\s*/i, '').split('—')[0]?.trim() ||
        q.prompt;

      computedScores[q.id] = 0;
      computedDecisions[q.id] = 'Review';
      computedMethods[q.id] = 'AI_SEMANTIC';
      computedFeedback[q.id] =
        'AI যাচাই চলছে — ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।';
      pendingAiItems.push({
        questionId: q.id,
        examMode: 'SENTENCE_MAKING',
        germanWord,
        expectedBengali,
        partOfSpeech: word?.partOfSpeech,
        exampleGerman: word?.exampleSentence,
        exampleBengali: word?.exampleSentenceBn,
        alternativeMeanings: word
          ? extractAlternativeMeanings(word.german, word.acceptedVariants)
          : [],
        studentAnswer: text,
      });
    }
  } else {
    for (const q of exam.questions) {
      const ans = answers[q.id] || '';
      const step12 = await evaluateStep1And2ForQuestion({
        exam,
        question: q,
        val: ans,
        vocabById,
      });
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
        if (word && q.direction === 'BN_TO_DE') {
          const studentSplit = splitLeadingGermanArticle(normalizeTranslationAnswer(ans));
          const alternatives = extractAlternativeMeanings(word.german, word.acceptedVariants);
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

        computedScores[q.id] = 0;
        computedDecisions[q.id] = 'Review';
        computedMethods[q.id] = 'AI_SEMANTIC';
        computedFeedback[q.id] =
          'AI যাচাই চলছে — ফলাফলের জন্য অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।';

        const examMode: AiExamGradeMode =
          q.direction === 'BN_TO_DE' ? 'TRANSLATION_BN_TO_DE' : 'TRANSLATION_DE_TO_BN';

        const germanWord =
          word?.german ||
          (examMode === 'TRANSLATION_BN_TO_DE'
            ? '(Translate accurately from expectedBengali into German with proper article)'
            : q.prompt);

        const expectedBengali =
          word?.bengali ||
          (examMode === 'TRANSLATION_BN_TO_DE'
            ? q.prompt
            : '(Derive standard Bengali meaning from germanWord)');

        pendingAiItems.push({
          questionId: q.id,
          examMode,
          germanWord,
          expectedBengali,
          partOfSpeech: word?.partOfSpeech,
          exampleGerman: word?.exampleSentence,
          exampleBengali: word?.exampleSentenceBn,
          alternativeMeanings: word
            ? extractAlternativeMeanings(
                q.direction === 'BN_TO_DE' ? word.german : word.bengali,
                word.acceptedVariants
              )
            : [],
          studentAnswer: ans.trim(),
        });
      } else if (
        exam.examType === 'TRANSLATION' &&
        (!ans || (typeof ans === 'string' && !ans.trim()))
      ) {
        computedDecisions[q.id] = 'Incorrect';
        computedMethods[q.id] = 'EXACT';
      }
    }
  }

  const needsManualReview = hasExistingManualReview || pendingAiItems.length > 0;
  const obtainedMarks =
    Math.round(
      Object.values(computedScores).reduce((s, n) => s + (Number(n) || 0), 0) * 10
    ) / 10;
  const answeredCount = exam.questions.filter((q) => hasNonEmptyAnswerValue(answers[q.id])).length;

  return {
    questionScores: computedScores,
    questionFeedback: computedFeedback,
    aiDecisions: computedDecisions,
    checkingMethods: computedMethods,
    pendingAiItems,
    hasExistingManualReview,
    needsManualReview,
    answeredCount,
    obtainedMarks,
  };
}

export async function prepareAndStartAiPublishForAttempt(params: {
  attempt: ExamAttempt;
  exam: Exam;
  vocabById: Map<string, VocabularyWord>;
  actorMode: 'STUDENT' | 'ADMIN';
  adminUid?: string;
}): Promise<void> {
  const { attempt, exam, vocabById, actorMode, adminUid } = params;
  if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') {
    return;
  }

  const evaluated = await evaluateFullAttemptAnswers({
    exam,
    answers: attempt.answers || {},
    initialScores: attempt.questionScores || {},
    vocabById,
  });

  // Preserve any already-finalized question evaluations (e.g. partial prior AI/manual checks)
  const mergedScores: Record<string, number> = { ...evaluated.questionScores };
  const mergedFeedback: Record<string, string> = { ...evaluated.questionFeedback };
  const mergedDecisions: Record<string, AiCheckDecision> = { ...evaluated.aiDecisions };
  const mergedMethods: Record<string, AnswerCheckMethod> = { ...evaluated.checkingMethods };
  const filteredPending: AiGradeRequestItem[] = [];
  const pendingByQId = new Map(evaluated.pendingAiItems.map((it) => [it.questionId, it]));

  for (const q of exam.questions) {
    const existingDecision = attempt.aiDecisions?.[q.id];
    const existingMethod = attempt.checkingMethods?.[q.id];
    const existingFeedback = attempt.questionFeedback?.[q.id] || '';
    const alreadyDecided =
      existingMethod &&
      existingDecision &&
      existingDecision !== 'Review' &&
      !existingFeedback.includes('AI যাচাই চলছে');

    if (alreadyDecided) {
      if (attempt.questionScores?.[q.id] !== undefined) {
        mergedScores[q.id] = attempt.questionScores[q.id];
      }
      if (existingFeedback) {
        mergedFeedback[q.id] = existingFeedback;
      }
      mergedDecisions[q.id] = existingDecision;
      mergedMethods[q.id] = existingMethod;
    } else {
      const pending = pendingByQId.get(q.id);
      if (pending) {
        filteredPending.push(pending);
      }
    }
  }

  if (filteredPending.length > 0) {
    warmUpAiBackend();
  }

  const deadlineMs = attempt.deadlineAt?.toMillis?.() || 0;
  const submittedMs = attempt.submittedAt?.toMillis?.() || 0;
  const wasAutoSubmit = Boolean(deadlineMs && submittedMs && submittedMs >= deadlineMs - 1000);

  startBackgroundAiCheckForAttempt({
    attempt,
    attemptId: attempt.id,
    uid: attempt.uid,
    exam,
    requestItems: filteredPending,
    initialScores: mergedScores,
    initialFeedback: mergedFeedback,
    initialDecisions: mergedDecisions,
    initialMethods: mergedMethods,
    hasExistingManualReview: false,
    isAutoSubmit: wasAutoSubmit,
    actorMode,
    adminUid,
  });
}

export async function submitAttemptWithDeadlineFallback(params: {
  attempt: ExamAttempt;
  exam: Exam;
  answers: Record<string, AnswerValue>;
  vocabById: Map<string, VocabularyWord>;
  isAutoSubmit: boolean;
  expiredBeforeMount?: boolean;
}): Promise<void> {
  const { attempt, exam, answers, vocabById, isAutoSubmit, expiredBeforeMount = false } = params;

  const evaluated = await evaluateFullAttemptAnswers({
    exam,
    answers,
    initialScores: attempt.questionScores,
    vocabById,
  });

  const submitPayload = {
    attempt,
    exam,
    answers,
    questionScores: evaluated.questionScores,
    questionFeedback: evaluated.questionFeedback,
    aiDecisions: evaluated.aiDecisions,
    checkingMethods: evaluated.checkingMethods,
    needsManualReview: evaluated.needsManualReview,
    answeredCount: evaluated.answeredCount,
    obtainedMarks: evaluated.obtainedMarks,
    isAutoSubmit,
  };

  if (expiredBeforeMount) {
    await submitExamAttempt({
      ...submitPayload,
      deadlineExpiredOnServer: true,
    });
  } else {
    try {
      await submitExamAttempt({
        ...submitPayload,
        deadlineExpiredOnServer: false,
      });
    } catch (err) {
      if (isAutoSubmit) {
        // Fallback: if tab slept >45s past deadlineAt or device clock lagged, lock via Tier 2 Action C
        await submitExamAttempt({
          ...submitPayload,
          deadlineExpiredOnServer: true,
        });
      } else {
        throw err;
      }
    }
  }

  try {
    window.localStorage.removeItem(`wl_locked_${attempt.id}`);
  } catch {
    // ignore storage errors
  }

  if (evaluated.pendingAiItems.length > 0) {
    startBackgroundAiCheckForAttempt({
      attempt,
      attemptId: attempt.id,
      uid: attempt.uid,
      exam,
      requestItems: evaluated.pendingAiItems,
      initialScores: evaluated.questionScores,
      initialFeedback: evaluated.questionFeedback,
      initialDecisions: evaluated.aiDecisions,
      initialMethods: evaluated.checkingMethods,
      hasExistingManualReview: evaluated.hasExistingManualReview,
      isAutoSubmit,
      actorMode: 'STUDENT',
    });
  }
}
