import { auth } from '../lib/firebase';
import { AiCheckDecision } from '../types';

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

  const apiBase = (
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || ''
  ).replace(/\/+$/, '');
  const gradeEndpoint = `${apiBase}/api/grade-answers`;

  const CHUNK_SIZE = 25;
  const chunks: AiGradeRequestItem[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    chunks.push(items.slice(i, i + CHUNK_SIZE));
  }

  let usedStaticFallback = false;

  const runChunk = async (chunk: AiGradeRequestItem[]): Promise<AiGradeResponseItem[]> => {
    const res = await fetch(gradeEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ items: chunk }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      usedStaticFallback = true;
      return chunk.map((item) => ({
        questionId: item.questionId,
        decision: 'Review',
        confidence: 0,
        scoreRatio: 0,
        reasonBn:
          'AI ব্যাকএন্ড সার্ভার সংযুক্ত না থাকায় (স্ট্যাটিক হোস্টিং) উত্তরটি ইনস্ট্রাক্টর রিভিউতে পাঠানো হয়েছে।',
      }));
    }

    const data = (await res.json().catch(() => ({}))) as {
      results?: AiGradeResponseItem[];
      error?: string;
    };

    if (!res.ok || !Array.isArray(data.results)) {
      throw new Error(data.error || `AI semantic checking failed (HTTP ${res.status}).`);
    }

    return data.results;
  };

  const allResults: AiGradeResponseItem[] = [];
  for (let i = 0; i < chunks.length; i += 3) {
    const group = chunks.slice(i, i + 3);
    const batchResults = await Promise.all(group.map((c) => runChunk(c)));
    batchResults.forEach((list) => allResults.push(...list));
  }

  return {
    results: allResults,
    staticFallback: usedStaticFallback,
  };
}
