import { useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import { extractAlternativeMeanings } from '../lib/utils';
import { AiCheckDecision, AnswerCheckMethod, Exam, ExamAttempt, VocabularyWord } from '../types';
import { finalizeAttemptWithAiResults } from './firestoreService';

export type AiExamGradeMode =
  | 'TRANSLATION_DE_TO_BN'
  | 'TRANSLATION_BN_TO_DE'
  | 'SENTENCE_MAKING';

export interface AiGradeRequestItem {
  questionId: string;
  examMode: AiExamGradeMode;
  germanWord: string;
  expectedBengali: string;
  partOfSpeech?: string;
  exampleGerman?: string;
  exampleBengali?: string;
  alternativeMeanings?: string[];
  studentAnswer: string;
}

export interface AiGradeResponseItem {
  questionId: string;
  decision: AiCheckDecision;
  confidence: number;
  scoreRatio: number;
  reasonBn: string;
}

export interface AiGradeBatchResult {
  results: AiGradeResponseItem[];
  staticFallback: boolean;
}

const activeCheckingAttemptIds = new Set<string>();
const checkingListeners = new Set<() => void>();

function notifyCheckingListeners() {
  checkingListeners.forEach((cb) => cb());
}

export function useAiCheckingAttemptIds(): Set<string> {
  const [snapshot, setSnapshot] = useState<Set<string>>(
    () => new Set(activeCheckingAttemptIds)
  );

  useEffect(() => {
    const sync = () => setSnapshot(new Set(activeCheckingAttemptIds));
    checkingListeners.add(sync);
    sync();
    return () => {
      checkingListeners.delete(sync);
    };
  }, []);

  return snapshot;
}

const DEFAULT_RENDER_API_URL = 'https://wortlernen-api.onrender.com';

export function getApiBaseUrl(): string {
  const configured = (
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || ''
  ).trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'wortlernen.web.app' || host === 'wortlernen.firebaseapp.com') {
      return DEFAULT_RENDER_API_URL;
    }
  }
  return '';
}

let lastWarmupAt = 0;

export function warmUpAiBackend(): void {
  const now = Date.now();
  if (now - lastWarmupAt < 60_000) return;
  lastWarmupAt = now;
  const apiBase = getApiBaseUrl();
  if (!apiBase && typeof window === 'undefined') return;
  fetch(`${apiBase}/api/health`, { method: 'GET' }).catch(() => {});
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function evaluateAnswersWithAi(
  items: AiGradeRequestItem[]
): Promise<AiGradeBatchResult> {
  if (items.length === 0) {
    return { results: [], staticFallback: false };
  }

  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  const apiBase = getApiBaseUrl();
  const gradeEndpoint = `${apiBase}/api/grade-answers`;

  const CHUNK_SIZE = 10;
  const chunks: AiGradeRequestItem[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    chunks.push(items.slice(i, i + CHUNK_SIZE));
  }

  let usedStaticFallback = false;

  const runChunk = async (chunk: AiGradeRequestItem[]): Promise<AiGradeResponseItem[]> => {
    const retryDelays = [2500, 5000, 8000];
    let lastErr: unknown;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const res = await fetch(gradeEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ items: chunk }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isTransientStatus = res.status === 502 || res.status === 503 || res.status === 504;

        if (!contentType.includes('application/json')) {
          if (apiBase && attempt < retryDelays.length) {
            fetch(`${apiBase}/api/health`, { method: 'GET' }).catch(() => {});
            await sleep(retryDelays[attempt]);
            continue;
          }
          usedStaticFallback = true;
          return chunk.map((item) => ({
            questionId: item.questionId,
            decision: 'Review',
            confidence: 0,
            scoreRatio: 0,
            reasonBn:
              'AI ব্যাকএন্ড সার্ভার সংযুক্ত না থাকায় উত্তরটি ইনস্ট্রাক্টর রিভিউতে পাঠানো হয়েছে।',
          }));
        }

        const data = (await res.json().catch(() => ({}))) as {
          results?: AiGradeResponseItem[];
          error?: string;
        };

        if (!res.ok || !Array.isArray(data.results)) {
          if (isTransientStatus && attempt < retryDelays.length) {
            await sleep(retryDelays[attempt]);
            continue;
          }
          throw new Error(data.error || `AI semantic checking failed (HTTP ${res.status}).`);
        }

        return data.results;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const isNetworkError =
          err instanceof TypeError ||
          msg.includes('failed to fetch') ||
          msg.includes('network') ||
          msg.includes('load failed');

        if (isNetworkError && attempt < retryDelays.length) {
          if (apiBase) {
            fetch(`${apiBase}/api/health`, { method: 'GET' }).catch(() => {});
          }
          await sleep(retryDelays[attempt]);
          continue;
        }
        throw err;
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error('AI semantic checking failed.');
  };

  const allResults: AiGradeResponseItem[] = [];
  for (let i = 0; i < chunks.length; i += 4) {
    const group = chunks.slice(i, i + 4);
    const batchResults = await Promise.all(group.map((c) => runChunk(c)));
    batchResults.forEach((list) => allResults.push(...list));
  }

  return {
    results: allResults,
    staticFallback: usedStaticFallback,
  };
}

export function buildPendingAiItemsFromAttempt(params: {
  exam: Exam;
  attempt: ExamAttempt;
  vocabById: Map<string, VocabularyWord>;
}): { requestItems: AiGradeRequestItem[]; hasExistingManualReview: boolean } {
  const { exam, attempt, vocabById } = params;
  const requestItems: AiGradeRequestItem[] = [];
  let hasExistingManualReview = false;

  if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') {
    return { requestItems, hasExistingManualReview };
  }

  for (const q of exam.questions) {
    const rawAns = attempt.answers[q.id];
    const text = typeof rawAns === 'string' ? rawAns.trim() : '';
    if (!text) continue;

    const method = attempt.checkingMethods?.[q.id];
    const decision = attempt.aiDecisions?.[q.id];
    const feedback = attempt.questionFeedback?.[q.id] || '';
    const needsAiCheck =
      exam.examType === 'SENTENCE_MAKING'
        ? decision === 'Review' || feedback.includes('AI যাচাই চলছে') || !decision
        : method === 'AI_SEMANTIC' && (decision === 'Review' || feedback.includes('AI যাচাই চলছে'));

    if (!needsAiCheck) continue;

    const word = vocabById.get(q.wordId);
    if (!word) {
      hasExistingManualReview = true;
      continue;
    }

    const examMode: AiExamGradeMode =
      exam.examType === 'SENTENCE_MAKING'
        ? 'SENTENCE_MAKING'
        : q.direction === 'BN_TO_DE'
        ? 'TRANSLATION_BN_TO_DE'
        : 'TRANSLATION_DE_TO_BN';

    requestItems.push({
      questionId: q.id,
      examMode,
      germanWord: word.german,
      expectedBengali: word.bengali,
      partOfSpeech: word.partOfSpeech,
      exampleGerman: word.exampleSentence,
      exampleBengali: word.exampleSentenceBn,
      alternativeMeanings: extractAlternativeMeanings(
        q.direction === 'BN_TO_DE' ? word.german : word.bengali,
        word.acceptedVariants
      ),
      studentAnswer: text,
    });
  }

  return { requestItems, hasExistingManualReview };
}

export function startBackgroundAiCheckForAttempt(params: {
  attemptId: string;
  uid: string;
  exam: Exam;
  requestItems: AiGradeRequestItem[];
  initialScores: Record<string, number>;
  initialFeedback: Record<string, string>;
  initialDecisions: Record<string, AiCheckDecision>;
  initialMethods: Record<string, AnswerCheckMethod>;
  hasExistingManualReview: boolean;
  isAutoSubmit: boolean;
}): void {
  const {
    attemptId,
    uid,
    exam,
    requestItems,
    initialScores,
    initialFeedback,
    initialDecisions,
    initialMethods,
    hasExistingManualReview,
    isAutoSubmit,
  } = params;

  if (requestItems.length === 0 || activeCheckingAttemptIds.has(attemptId)) {
    return;
  }

  activeCheckingAttemptIds.add(attemptId);
  notifyCheckingListeners();

  void (async () => {
    try {
      const { results, staticFallback } = await evaluateAnswersWithAi(requestItems);
      if (staticFallback || results.length === 0) {
        return;
      }

      const nextScores: Record<string, number> = { ...initialScores };
      const nextFeedback: Record<string, string> = { ...initialFeedback };
      const nextDecisions: Record<string, AiCheckDecision> = { ...initialDecisions };
      const nextMethods: Record<string, AnswerCheckMethod> = { ...initialMethods };
      let needsManualReview = hasExistingManualReview;

      const qMap = new Map(exam.questions.map((q) => [q.id, q]));
      for (const result of results) {
        const q = qMap.get(result.questionId);
        if (!q) continue;
        nextMethods[q.id] = 'AI_SEMANTIC';
        nextDecisions[q.id] = result.decision;
        nextFeedback[q.id] = result.reasonBn;

        if (exam.examType === 'SENTENCE_MAKING') {
          const suggested = Math.round(q.points * result.scoreRatio * 2) / 2;
          nextScores[q.id] = Math.max(0, Math.min(q.points, suggested));
        } else if (result.decision === 'Correct') {
          nextScores[q.id] = q.points;
        } else if (result.decision === 'Incorrect') {
          nextScores[q.id] = 0;
        } else {
          const resolvedCorrect = result.scoreRatio >= 0.5 && result.confidence >= 65;
          nextDecisions[q.id] = resolvedCorrect ? 'Correct' : 'Incorrect';
          nextScores[q.id] = resolvedCorrect ? q.points : 0;
          if (!nextFeedback[q.id]?.trim()) {
            nextFeedback[q.id] = resolvedCorrect
              ? 'অর্থ ও ব্যবহার সঠিক হয়েছে।'
              : 'সঠিক বাংলা/জার্মান উত্তর লেখা হয়নি।';
          }
        }
      }

      const finalStatus: 'SUBMITTED' | 'AUTO_SUBMITTED' | 'PENDING_REVIEW' =
        needsManualReview
          ? 'PENDING_REVIEW'
          : isAutoSubmit
          ? 'AUTO_SUBMITTED'
          : 'SUBMITTED';

      await finalizeAttemptWithAiResults({
        attemptId,
        uid,
        totalMarks: exam.totalMarks,
        status: finalStatus,
        questionScores: nextScores,
        questionFeedback: nextFeedback,
        aiDecisions: nextDecisions,
        checkingMethods: nextMethods,
      });
    } catch {
      // Keep attempt safely in PENDING_REVIEW so resume watcher or instructor AI Check & Publish can finalize it
    } finally {
      activeCheckingAttemptIds.delete(attemptId);
      notifyCheckingListeners();
    }
  })();
}
