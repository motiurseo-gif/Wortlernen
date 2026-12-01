import {
  BLUEPRINT_LIMITS,
  ExamAttempt,
  ExamDifficulty,
  ExamQuestion,
  ExamSolution,
  ExamType,
  VocabularyWord,
} from '../types';
import { buildMcqOptionsForWord, generateNonPatternedSlotIndices } from './mcqGenerator';

export function safeId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function truncate(text: string, max: number): string {
  return text.trim().slice(0, max);
}

export function normalizeGerman(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[.,!?;:"'()„“]+|[.,!?;:"'()„“]+$/g, '');
}

export function normalizeTranslationAnswer(text: string): string {
  return text
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:"'()„“।]+/g, '')
    .trim();
}

export function normalizeSpellingAnswer(text: string): string {
  return text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function splitLeadingGermanArticle(normalizedGermanText: string): {
  article: string | null;
  core: string;
} {
  const match = /^(der|die|das|ein|eine|einen|einem|einer)\s+(.+)$/i.exec(
    normalizedGermanText.trim()
  );
  if (!match) {
    return { article: null, core: normalizedGermanText.trim() };
  }
  return { article: match[1].toLowerCase(), core: match[2].trim() };
}

export function extractAlternativeMeanings(primary: string, acceptedVariants?: string[]): string[] {
  const candidates: string[] = [];
  const pushParts = (raw: string) => {
    const trimmed = raw.normalize('NFC').trim();
    if (!trimmed) return;
    candidates.push(trimmed);
    const withoutParens = trimmed.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (withoutParens && withoutParens !== trimmed) {
      candidates.push(withoutParens);
    }
    const parts = trimmed.split(/[\/,;|]+/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      candidates.push(part);
      const partNoParens = part.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      if (partNoParens && partNoParens !== part) {
        candidates.push(partNoParens);
      }
    }
  };

  pushParts(primary);
  for (const variant of acceptedVariants || []) {
    pushParts(variant);
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of candidates) {
    const norm = normalizeTranslationAnswer(item);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    unique.push(item);
  }
  return unique;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashAnswer(examId: string, questionId: string, answer: string): Promise<string> {
  return sha256Hex(`${examId}::${questionId}::${answer}`);
}

export function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getDurationSeconds(
  startedAt?: { toMillis?: () => number } | null,
  submittedAt?: { toMillis?: () => number } | null
): number | null {
  if (!startedAt?.toMillis || !submittedAt?.toMillis) return null;
  const diffSec = Math.round((submittedAt.toMillis() - startedAt.toMillis()) / 1000);
  return Math.max(1, diffSec);
}

export function formatDurationSeconds(totalSeconds: number | null): string {
  if (totalSeconds === null || Number.isNaN(totalSeconds)) return '—';
  const sec = Math.max(1, Math.round(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSecs = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${remSecs}s`;
  if (mins > 0) return `${mins}m ${remSecs}s`;
  return `${remSecs}s`;
}

export function formatDurationTaken(
  startedAt?: { toMillis?: () => number } | null,
  submittedAt?: { toMillis?: () => number } | null
): string {
  return formatDurationSeconds(getDurationSeconds(startedAt, submittedAt));
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hashStringToUint32(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seed: string): () => number {
  let state = hashStringToUint32(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffleArray<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  const rng = createSeededRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function selectFrontBackMiddleSerial<T>(items: T[], count: number): T[] {
  const n = items.length;
  const target = Math.max(0, Math.min(n, count));
  if (target === 0) return [];

  const result: T[] = [];
  const used = new Set<number>();
  let front = 0;
  let back = n - 1;
  const midBase = Math.floor((n - 1) / 2);
  let midStep = 0;

  const tryPickIndex = (idx: number): boolean => {
    if (idx < 0 || idx >= n || used.has(idx)) return false;
    used.add(idx);
    result.push(items[idx]);
    return true;
  };

  while (result.length < target) {
    let pickedAny = false;

    // 1. From front (সামনে থেকে)
    while (front < n && used.has(front)) front++;
    if (front < n && result.length < target && tryPickIndex(front)) {
      front++;
      pickedAny = true;
    }

    // 2. From back (পিছন থেকে)
    while (back >= 0 && used.has(back)) back--;
    if (back >= 0 && result.length < target && tryPickIndex(back)) {
      back--;
      pickedAny = true;
    }

    // 3. From middle (মাঝ থেকে)
    while (result.length < target) {
      const offset = midStep === 0 ? 0 : midStep % 2 === 1 ? Math.ceil(midStep / 2) : -Math.ceil(midStep / 2);
      const midIdx = midBase + offset;
      midStep++;
      if (midIdx < 0 && midBase - Math.ceil(midStep / 2) < 0 && midBase + Math.ceil(midStep / 2) >= n) {
        break;
      }
      if (midIdx >= 0 && midIdx < n && !used.has(midIdx)) {
        if (tryPickIndex(midIdx)) {
          pickedAny = true;
        }
        break;
      }
      if (midStep > n * 2) break;
    }

    if (!pickedAny) break;
  }

  return result;
}

export function getShuffledQuestionsForAttempt(
  questions: ExamQuestion[],
  attemptId: string
): ExamQuestion[] {
  if (!attemptId) return questions;

  let baseOrder: ExamQuestion[];
  if (questions.length > 1) {
    const deToBn = questions.filter((q) => q.direction === 'DE_TO_BN');
    const bnToDe = questions.filter((q) => q.direction === 'BN_TO_DE');
    if (deToBn.length > 0 && bnToDe.length > 0 && deToBn.length + bnToDe.length === questions.length) {
      // Keep alternating German -> Bengali -> German -> Bengali even when shuffled per student
      const shuffledDe = seededShuffleArray(deToBn, `${attemptId}_de`);
      const shuffledBn = seededShuffleArray(bnToDe, `${attemptId}_bn`);
      const interleaved: ExamQuestion[] = [];
      const maxLen = Math.max(shuffledDe.length, shuffledBn.length);
      for (let i = 0; i < maxLen; i++) {
        if (i < shuffledDe.length) interleaved.push(shuffledDe[i]);
        if (i < shuffledBn.length) interleaved.push(shuffledBn[i]);
      }
      baseOrder = interleaved;
    } else {
      baseOrder = seededShuffleArray(questions, `${attemptId}_questions`);
    }
  } else {
    baseOrder = [...questions];
  }

  return baseOrder.map((q, idx) => ({
    ...q,
    prompt:
      q.direction === 'MATCH'
        ? q.prompt.replace(/^Match Set \d+:/i, `Match Set ${idx + 1}:`)
        : q.prompt,
    options: q.options ? seededShuffleArray(q.options, `${attemptId}::q${idx}::${q.id}::opt`) : q.options,
    leftItems: q.leftItems
      ? seededShuffleArray(q.leftItems, `${attemptId}_${q.id}_left`)
      : q.leftItems,
    rightItems: q.rightItems
      ? seededShuffleArray(q.rightItems, `${attemptId}_${q.id}_right`)
      : q.rightItems,
  }));
}

export function getRankEmoji(rank: number): string {
  if (rank === 1) return '👑';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  if (rank <= 5) return '🔥';
  if (rank <= 10) return '⭐';
  if (rank <= 20) return '🚀';
  return '📘';
}

export function getWordExamplePair(
  word: Pick<VocabularyWord, 'german' | 'bengali' | 'partOfSpeech' | 'exampleSentence' | 'exampleSentenceBn'>
): { germanSentence: string; bengaliSentence: string } {
  const customDe = word.exampleSentence?.trim();
  const customBn = word.exampleSentenceBn?.trim();

  if (customDe && customBn) {
    return { germanSentence: customDe, bengaliSentence: customBn };
  }
  if (customDe) {
    return {
      germanSentence: customDe,
      bengaliSentence: `বাক্যে ব্যবহৃত শব্দ: "${word.german}" (${word.bengali})`,
    };
  }

  const cleanDe = word.german.trim();
  const cleanBn = word.bengali.trim();
  const pos = (word.partOfSpeech || '').trim().toLowerCase();

  if (/^(der|die|das)\s+/i.test(cleanDe)) {
    return {
      germanSentence: `Das ist ${cleanDe}.`,
      bengaliSentence: `এটি হলো ${cleanBn}।`,
    };
  }

  if (
    pos === 'verb' ||
    (!cleanDe.includes(' ') && /^[a-zäöüß]+(en|eln|ern)$/.test(cleanDe) && cleanDe.length > 4)
  ) {
    return {
      germanSentence: `Ich möchte heute „${cleanDe}“ lernen.`,
      bengaliSentence: `আজ আমি «${cleanDe}» (${cleanBn}) শিখতে চাই।`,
    };
  }

  return {
    germanSentence: `Im Alltag sagen wir oft „${cleanDe}“.`,
    bengaliSentence: `দৈনন্দিন কথোপকথনে আমরা প্রায়ই «${cleanDe}» (${cleanBn}) ব্যবহার করি।`,
  };
}

export interface ParsedBulkLine {
  lineNumber: number;
  raw: string;
  german: string;
  bengali: string;
  normalizedGerman: string;
  exampleSentence?: string;
  exampleSentenceBn?: string;
  partOfSpeech?: string;
  acceptedVariants?: string[];
  status: 'VALID' | 'DUPLICATE' | 'INVALID';
  reason?: string;
}

export interface BulkParseResult {
  valid: ParsedBulkLine[];
  duplicates: ParsedBulkLine[];
  invalid: ParsedBulkLine[];
}

const POS_KEYWORDS = new Set([
  'nomen',
  'noun',
  'verb',
  'adjektiv',
  'adjective',
  'adverb',
  'phrase',
  'präposition',
  'preposition',
  'pronomen',
  'konjunktion',
]);

export function parseBulkVocabulary(
  rawText: string,
  existingNormalizedGermanSet: Set<string>
): BulkParseResult {
  const lines = rawText.split(/\r?\n/);
  const seenInPaste = new Set<string>();
  const valid: ParsedBulkLine[] = [];
  const duplicates: ParsedBulkLine[] = [];
  const invalid: ParsedBulkLine[] = [];

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const eqIndex = trimmed.indexOf('=');
    const tabIndex = eqIndex === -1 ? trimmed.indexOf('\t') : -1;
    const sepIndex = eqIndex !== -1 ? eqIndex : tabIndex;
    if (sepIndex === -1) {
      invalid.push({
        lineNumber: idx + 1,
        raw: rawLine,
        german: trimmed,
        bengali: '',
        normalizedGerman: '',
        status: 'INVALID',
        reason: 'Missing "=" separator (expected German = Bengali)',
      });
      return;
    }

    const germanRaw = trimmed.slice(0, sepIndex).trim().replace(/\s+/g, ' ');
    const rightSide = trimmed.slice(sepIndex + 1).trim();
    const segments = rightSide.split('|').map((s) => s.trim());
    const bengaliRaw = (segments[0] || '').replace(/\s+/g, ' ');
    const exampleSentence = segments[1]
      ? truncate(segments[1], BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_MAX)
      : undefined;

    let exampleSentenceBn: string | undefined;
    let partOfSpeech: string | undefined;
    if (segments[2]) {
      if (!segments[3] && POS_KEYWORDS.has(segments[2].toLowerCase())) {
        partOfSpeech = truncate(segments[2], BLUEPRINT_LIMITS.PART_OF_SPEECH_MAX);
      } else {
        exampleSentenceBn = truncate(segments[2], BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_BN_MAX);
      }
    }
    if (segments[3]) {
      partOfSpeech = truncate(segments[3], BLUEPRINT_LIMITS.PART_OF_SPEECH_MAX);
    }

    if (!germanRaw || !bengaliRaw) {
      invalid.push({
        lineNumber: idx + 1,
        raw: rawLine,
        german: germanRaw,
        bengali: bengaliRaw,
        normalizedGerman: '',
        status: 'INVALID',
        reason: !germanRaw ? 'German word is empty' : 'Bengali translation is empty',
      });
      return;
    }

    if (germanRaw.length > BLUEPRINT_LIMITS.GERMAN_MAX || bengaliRaw.length > BLUEPRINT_LIMITS.BENGALI_MAX) {
      invalid.push({
        lineNumber: idx + 1,
        raw: rawLine,
        german: germanRaw,
        bengali: bengaliRaw,
        normalizedGerman: '',
        status: 'INVALID',
        reason: 'Exceeds maximum character length',
      });
      return;
    }

    const normalizedGerman = normalizeGerman(germanRaw);
    if (!normalizedGerman) {
      invalid.push({
        lineNumber: idx + 1,
        raw: rawLine,
        german: germanRaw,
        bengali: bengaliRaw,
        normalizedGerman: '',
        status: 'INVALID',
        reason: 'Invalid German characters',
      });
      return;
    }

    if (existingNormalizedGermanSet.has(normalizedGerman) || seenInPaste.has(normalizedGerman)) {
      duplicates.push({
        lineNumber: idx + 1,
        raw: rawLine,
        german: germanRaw,
        bengali: bengaliRaw,
        normalizedGerman,
        status: 'DUPLICATE',
        reason: existingNormalizedGermanSet.has(normalizedGerman)
          ? 'Already exists in vocabulary'
          : 'Duplicate inside pasted batch',
      });
      return;
    }

    seenInPaste.add(normalizedGerman);
    valid.push({
      lineNumber: idx + 1,
      raw: rawLine,
      german: germanRaw,
      bengali: bengaliRaw,
      normalizedGerman,
      exampleSentence,
      exampleSentenceBn,
      partOfSpeech,
      status: 'VALID',
    });
  });

  return { valid, duplicates, invalid };
}

export async function buildExamQuestionsFromVocab(params: {
  examId: string;
  examType: ExamType;
  vocabPool: VocabularyWord[];
  allVocabPool?: VocabularyWord[];
  questionCount: number;
  pointsPerQuestion: number;
  shuffleQuestions?: boolean;
  difficulty?: ExamDifficulty;
}): Promise<{ questions: ExamQuestion[]; solutions: ExamSolution['answers'] }> {
  const {
    examId,
    examType,
    vocabPool,
    allVocabPool,
    questionCount,
    pointsPerQuestion,
    shuffleQuestions,
    difficulty = 'MEDIUM',
  } = params;
  const clampedCount = Math.max(1, Math.min(200, Math.floor(questionCount)));
  const targetCount = Math.min(clampedCount, vocabPool.length);
  const selected = shuffleQuestions
    ? shuffleArray(vocabPool).slice(0, targetCount)
    : selectFrontBackMiddleSerial(vocabPool, targetCount);
  const questions: ExamQuestion[] = [];
  const solutions: ExamSolution['answers'] = {};
  const mcqSlotPositions = examType === 'MCQ' ? generateNonPatternedSlotIndices(selected.length) : [];

  if (examType === 'MATCHING') {
    const groupSize = 4;
    const totalGroups = Math.max(1, Math.ceil(selected.length / groupSize));
    for (let g = 0; g < totalGroups; g++) {
      const slice = selected.slice(g * groupSize, (g + 1) * groupSize);
      if (slice.length === 0) continue;
      const qId = `q_${g + 1}`;
      const leftItems = slice.map((w, idx) => ({ id: `L${idx + 1}`, text: w.german }));
      const rightItems = shuffleArray(
        slice.map((w, idx) => ({ id: `R_${w.id.slice(-6)}_${idx}`, text: w.bengali, matchLeftId: `L${idx + 1}` }))
      );
      const solutionMap: Record<string, string> = {};
      const answerHashes: string[] = [];
      for (const r of rightItems) {
        solutionMap[r.matchLeftId] = r.text;
        answerHashes.push(await hashAnswer(examId, qId, `${r.matchLeftId}=${r.text}`));
      }
      questions.push({
        id: qId,
        index: g,
        wordId: slice[0].id,
        direction: 'MATCH',
        prompt: `Match Set ${g + 1}: Pair each German word with its Bengali meaning`,
        leftItems,
        rightItems: rightItems.map(({ id, text }) => ({ id, text })),
        points: slice.length * pointsPerQuestion,
        answerHashes,
      });
      solutions[qId] = solutionMap;
    }
    return { questions, solutions };
  }

  for (let i = 0; i < selected.length; i++) {
    const w = selected[i];
    const qId = `q_${i + 1}`;

    if (examType === 'MCQ') {
      const deToBn = i % 2 === 0;
      const direction = deToBn ? 'DE_TO_BN' : 'BN_TO_DE';
      const { options, correctAnswer } = buildMcqOptionsForWord({
        word: w,
        direction,
        difficulty,
        vocabPool,
        allVocabPool,
        targetSlotIndex: mcqSlotPositions[i] ?? Math.floor(Math.random() * 4),
      });

      if (deToBn) {
        questions.push({
          id: qId,
          index: i,
          wordId: w.id,
          direction: 'DE_TO_BN',
          prompt: `${w.german} এর বাংলা অর্থ কী?`,
          subPrompt: 'সঠিক বাংলা অর্থ নির্বাচন করুন',
          options,
          points: pointsPerQuestion,
          answerHashes: [await hashAnswer(examId, qId, normalizeTranslationAnswer(correctAnswer))],
        });
        solutions[qId] = correctAnswer;
      } else {
        questions.push({
          id: qId,
          index: i,
          wordId: w.id,
          direction: 'BN_TO_DE',
          prompt: `${w.bengali} এর জার্মান শব্দ কোনটি?`,
          subPrompt: 'সঠিক জার্মান শব্দ নির্বাচন করুন',
          options,
          points: pointsPerQuestion,
          answerHashes: [await hashAnswer(examId, qId, normalizeTranslationAnswer(correctAnswer))],
        });
        solutions[qId] = correctAnswer;
      }
    } else if (examType === 'TRANSLATION') {
      const deToBn = i % 2 === 0;
      if (deToBn) {
        const accepted = extractAlternativeMeanings(w.bengali, w.acceptedVariants)
          .map(normalizeTranslationAnswer)
          .filter(Boolean);
        const hashes = await Promise.all(
          Array.from(new Set(accepted)).map((ans) => hashAnswer(examId, qId, ans))
        );
        questions.push({
          id: qId,
          index: i,
          wordId: w.id,
          direction: 'DE_TO_BN',
          prompt: w.german,
          subPrompt: 'Translate into Bengali (বাংলায় অনুবাদ করুন)',
          points: pointsPerQuestion,
          answerHashes: hashes,
        });
        solutions[qId] = w.bengali;
      } else {
        const accepted = extractAlternativeMeanings(w.german, [w.normalizedGerman, ...(w.acceptedVariants || [])])
          .map(normalizeTranslationAnswer)
          .filter(Boolean);
        const hashes = await Promise.all(
          Array.from(new Set(accepted)).map((ans) => hashAnswer(examId, qId, ans))
        );
        questions.push({
          id: qId,
          index: i,
          wordId: w.id,
          direction: 'BN_TO_DE',
          prompt: w.bengali,
          subPrompt: 'Translate into German (জার্মান ভাষায় অনুবাদ করুন)',
          points: pointsPerQuestion,
          answerHashes: hashes,
        });
        solutions[qId] = w.german;
      }
    } else if (examType === 'SPELLING') {
      const accepted = [w.german, ...(w.acceptedVariants || [])]
        .map(normalizeSpellingAnswer)
        .filter(Boolean);
      const hashes = await Promise.all(
        Array.from(new Set(accepted)).map((ans) => hashAnswer(examId, qId, ans))
      );
      questions.push({
        id: qId,
        index: i,
        wordId: w.id,
        direction: 'BN_TO_DE',
        prompt: w.bengali,
        subPrompt: 'Type the exact German spelling (including ä, ö, ü, ß)',
        points: pointsPerQuestion,
        answerHashes: hashes,
      });
      solutions[qId] = w.german;
    } else if (examType === 'FILL_BLANKS') {
      let blanked = '';
      if (w.exampleSentence && w.exampleSentence.toLowerCase().includes(w.german.toLowerCase())) {
        const escaped = w.german.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        blanked = w.exampleSentence.replace(new RegExp(escaped, 'i'), '_____');
      } else if (w.exampleSentence) {
        blanked = `${w.exampleSentence} (_____ )`;
      } else {
        blanked = `Ergänzen Sie das passende deutsche Wort für "${w.bengali}": _____`;
      }
      const accepted = [w.german, ...(w.acceptedVariants || [])]
        .map(normalizeTranslationAnswer)
        .filter(Boolean);
      const hashes = await Promise.all(
        Array.from(new Set(accepted)).map((ans) => hashAnswer(examId, qId, ans))
      );
      questions.push({
        id: qId,
        index: i,
        wordId: w.id,
        direction: 'BN_TO_DE',
        prompt: blanked,
        subPrompt: `Bengali cue: ${w.bengali}`,
        points: pointsPerQuestion,
        answerHashes: hashes,
      });
      solutions[qId] = w.german;
    } else if (examType === 'SENTENCE_MAKING') {
      questions.push({
        id: qId,
        index: i,
        wordId: w.id,
        direction: 'SENTENCE',
        prompt: w.german,
        subPrompt: `Meaning: ${w.bengali} — Write a complete German sentence using this word`,
        points: pointsPerQuestion,
        answerHashes: [],
      });
      solutions[qId] = w.exampleSentence || `Example using "${w.german}" (${w.bengali})`;
    }
  }

  return { questions, solutions };
}

export function exportAttemptsCsv(attempts: ExamAttempt[], filenamePrefix = 'wortlernen_results'): void {
  const headers = [
    'Attempt ID',
    'Exam Title',
    'Exam Type',
    'Member Name',
    'Status',
    'Attempt #',
    'Obtained Marks',
    'Total Marks',
    'Percentage (%)',
    'Time Taken',
    'Started At',
    'Submitted At',
    'Admin Feedback',
  ];
  const escape = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const rows = attempts.map((a) => [
    a.id,
    a.examTitle,
    a.examType,
    a.userName,
    a.status,
    a.attemptNumber,
    a.obtainedMarks,
    a.totalMarks,
    a.percentage,
    formatDurationTaken(a.startedAt, a.submittedAt),
    a.startedAt?.toDate ? a.startedAt.toDate().toISOString() : '',
    a.submittedAt?.toDate ? a.submittedAt.toDate().toISOString() : '',
    a.adminFeedback || '',
  ]);
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
