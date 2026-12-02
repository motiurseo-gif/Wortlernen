import { useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import { extractAlternativeMeanings } from '../lib/utils';
import { AiCheckDecision, AnswerCheckMethod, Exam, ExamAttempt, VocabularyWord } from '../types';
import { finalizeAttemptWithAiResults, gradeSentenceAttempt } from './firestoreService';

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

const aiCheckErrors = new Map<string, string>();
const errorListeners = new Set<() => void>();

function notifyCheckingListeners() {
  checkingListeners.forEach((cb) => cb());
}

function notifyErrorListeners() {
  errorListeners.forEach((cb) => cb());
}

export function clearAiCheckError(attemptId: string): void {
  if (aiCheckErrors.delete(attemptId)) {
    notifyErrorListeners();
  }
}

function setAiCheckError(attemptId: string, message: string): void {
  aiCheckErrors.set(attemptId, message);
  notifyErrorListeners();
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

export function useAiCheckErrors(): Record<string, string> {
  const [snapshot, setSnapshot] = useState<Record<string, string>>(() =>
    Object.fromEntries(aiCheckErrors.entries())
  );

  useEffect(() => {
    const sync = () => setSnapshot(Object.fromEntries(aiCheckErrors.entries()));
    errorListeners.add(sync);
    sync();
    return () => {
      errorListeners.delete(sync);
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
  if (now - lastWarmupAt < 45_000) return;
  lastWarmupAt = now;
  const apiBase = getApiBaseUrl();
  if (!apiBase && typeof window === 'undefined') return;
  fetch(`${apiBase}/api/health`, { method: 'GET' }).catch(() => {});
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatReadableAiError(err: unknown): string {
  if (err instanceof Error) {
    let raw = err.message || '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        raw = typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error);
      }
    } catch {
      // plain string
    }
    const lower = raw.toLowerCase();
    if (raw.includes('GEMINI_API_KEY')) {
      return 'AI সার্ভারে Gemini API Key কনফিগার করা নেই (GEMINI_API_KEY)।';
    }
    if (
      lower.includes('api_key_invalid') ||
      lower.includes('api key not valid') ||
      lower.includes('permission_denied')
    ) {
      return 'Render সার্ভারের GEMINI_API_KEY সঠিক নয় বা অনুমতি নেই — অনুগ্রহ করে সঠিক Google AI Studio API Key সেট করুন।';
    }
    if (
      lower.includes('high demand') ||
      lower.includes('unavailable') ||
      lower.includes('503')
    ) {
      return 'Gemini AI সার্ভারে এখন অতিরিক্ত চাপ থাকায় সাময়িকভাবে রেসপন্স পাওয়া যায়নি। কিছুক্ষণ পর “আবার AI যাচাই করুন” বাটনে ক্লিক করুন।';
    }
    if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
      return 'Gemini API-এর ফ্রি কোটা বা রেট লিমিট সাময়িকভাবে পূর্ণ হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।';
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return 'AI ব্যাকএন্ড সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট সংযোগ বা সার্ভার চালু আছে কি না দেখুন।';
    }
    return raw;
  }
  return 'AI ফলাফল যাচাই ও প্রকাশ করতে সমস্যা হয়েছে।';
}

async function ensureAiBackendAwake(apiBase: string): Promise<void> {
  if (!apiBase) return;
  const maxWaitMs = 50_000;
  const start = Date.now();

  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${apiBase}/api/health`, { method: 'GET' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          aiConfigured?: boolean;
        };
        if (data.aiConfigured === false) {
          throw new Error('GEMINI_API_KEY is not configured on the AI backend server.');
        }
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('GEMINI_API_KEY')) {
        throw err;
      }
    }
    await sleep(3000);
  }
}

export async function evaluateAnswersWithAi(
  items: AiGradeRequestItem[]
): Promise<AiGradeBatchResult> {
  if (items.length === 0) {
    return { results: [], staticFallback: false };
  }

  let idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  const apiBase = getApiBaseUrl();
  await ensureAiBackendAwake(apiBase);

  const gradeEndpoint = `${apiBase}/api/grade-answers`;

  const CHUNK_SIZE = 10;
  const chunks: AiGradeRequestItem[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    chunks.push(items.slice(i, i + CHUNK_SIZE));
  }

  let usedStaticFallback = false;

  const runChunk = async (chunk: AiGradeRequestItem[]): Promise<AiGradeResponseItem[]> => {
    const retryDelays = [2500, 5000, 8000, 12000, 15000];
    let lastErr: unknown;
    let refreshedTokenOnce = false;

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

        if (res.status === 401 && !refreshedTokenOnce && auth.currentUser) {
          refreshedTokenOnce = true;
          idToken = await auth.currentUser.getIdToken(true);
          continue;
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isTransientStatus =
          res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;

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
          msg.includes('load failed') ||
          msg.includes('aborted');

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
  for (let i = 0; i < chunks.length; i += 2) {
    const group = chunks.slice(i, i + 2);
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

  if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') {
    return { requestItems, hasExistingManualReview: false };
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
        ? decision === 'Review' || feedback.includes('AI যাচাই চলছে') || !decision || !method
        : (method !== 'EXACT' && method !== 'ALTERNATIVE' && !decision) ||
          decision === 'Review' ||
          feedback.includes('AI যাচাই চলছে');

    if (!needsAiCheck) continue;

    const word = vocabById.get(q.wordId);

    const examMode: AiExamGradeMode =
      exam.examType === 'SENTENCE_MAKING'
        ? 'SENTENCE_MAKING'
        : q.direction === 'BN_TO_DE'
        ? 'TRANSLATION_BN_TO_DE'
        : 'TRANSLATION_DE_TO_BN';

    const germanWord =
      word?.german ||
      (examMode === 'TRANSLATION_BN_TO_DE'
        ? '(Translate accurately from expectedBengali into German with proper article)'
        : q.prompt);

    const expectedBengali =
      word?.bengali ||
      (examMode === 'SENTENCE_MAKING'
        ? q.subPrompt?.replace(/^Meaning:\s*/i, '').split('—')[0]?.trim() || q.prompt
        : examMode === 'TRANSLATION_BN_TO_DE'
        ? q.prompt
        : '(Derive standard Bengali meaning from germanWord)');

    requestItems.push({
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
      studentAnswer: text,
    });
  }

  return { requestItems, hasExistingManualReview: false };
}

export function startBackgroundAiCheckForAttempt(params: {
  attempt?: ExamAttempt;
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
  actorMode?: 'STUDENT' | 'ADMIN';
  adminUid?: string;
}): void {
  const {
    attempt,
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
    actorMode = 'STUDENT',
    adminUid,
  } = params;

  if (activeCheckingAttemptIds.has(attemptId)) {
    return;
  }

  activeCheckingAttemptIds.add(attemptId);
  clearAiCheckError(attemptId);
  notifyCheckingListeners();

  void (async () => {
    try {
      const nextScores: Record<string, number> = { ...initialScores };
      const nextFeedback: Record<string, string> = { ...initialFeedback };
      const nextDecisions: Record<string, AiCheckDecision> = { ...initialDecisions };
      const nextMethods: Record<string, AnswerCheckMethod> = { ...initialMethods };

      if (requestItems.length > 0) {
        const { results, staticFallback } = await evaluateAnswersWithAi(requestItems);
        if (staticFallback || results.length === 0) {
          throw new Error(
            'AI ব্যাকএন্ড সার্ভার (/api/grade-answers) সংযুক্ত করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          );
        }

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
      }

      for (const q of exam.questions) {
        if (nextScores[q.id] === undefined) {
          nextScores[q.id] = 0;
        }
        if (nextDecisions[q.id] === 'Review' && exam.examType === 'TRANSLATION') {
          nextDecisions[q.id] = (nextScores[q.id] ?? 0) >= q.points ? 'Correct' : 'Incorrect';
        }
      }

      if (actorMode === 'ADMIN' && adminUid && attempt) {
        await gradeSentenceAttempt({
          attempt,
          questionScores: nextScores,
          questionFeedback: nextFeedback,
          aiDecisions: nextDecisions,
          checkingMethods: nextMethods,
          adminFeedback: attempt.adminFeedback || '',
          adminUid,
        });
      } else {
        const finalStatus: 'SUBMITTED' | 'AUTO_SUBMITTED' | 'PENDING_REVIEW' =
          hasExistingManualReview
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
      }
      clearAiCheckError(attemptId);
    } catch (err) {
      const message = formatReadableAiError(err);
      console.error('Background AI grading failed for attempt:', attemptId, err);
      setAiCheckError(attemptId, message);
    } finally {
      activeCheckingAttemptIds.delete(attemptId);
      notifyCheckingListeners();
    }
  })();
}
