import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface FirebaseAppletConfig {
  projectId?: string;
}

type ExamGradeMode = 'TRANSLATION_DE_TO_BN' | 'TRANSLATION_BN_TO_DE' | 'SENTENCE_MAKING';

interface GradeItemInput {
  questionId: string;
  examMode: ExamGradeMode;
  germanWord: string;
  expectedBengali: string;
  partOfSpeech?: string;
  exampleGerman?: string;
  exampleBengali?: string;
  alternativeMeanings?: string[];
  studentAnswer: string;
}

type AiDecision = 'Correct' | 'Incorrect' | 'Review';

interface GradedItemOutput {
  questionId: string;
  decision: AiDecision;
  confidence: number;
  scoreRatio: number;
  reasonBn: string;
}

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing.');
  }
  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
  const projectId = parsed.projectId?.trim() || '';
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured in firebase-applet-config.json.');
  }
  return projectId;
}

const projectId = loadFirebaseProjectId();
const firebaseApp = getApps().length ? getApp() : initializeApp({ projectId });

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.normalize('NFC').trim().slice(0, maxLen);
}

function sanitizeExamMode(val: unknown): ExamGradeMode {
  if (val === 'TRANSLATION_BN_TO_DE' || val === 'SENTENCE_MAKING') {
    return val;
  }
  return 'TRANSLATION_DE_TO_BN';
}

function isValidQuestionId(id: string): boolean {
  return id.length >= 1 && id.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isTransientGeminiError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (err instanceof SyntaxError) return true;
  const maybe = err as { status?: number; message?: string };
  if (maybe.status === 429 || maybe.status === 503 || maybe.status === 502 || maybe.status === 500) {
    return true;
  }
  const msg = (maybe.message || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('temporarily') ||
    msg.includes('unavailable') ||
    msg.includes('incomplete grading response') ||
    msg.includes('empty response') ||
    msg.includes('unexpected response format')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybe = err as { status?: number; message?: string };
  if (maybe.status === 404) return true;
  const msg = (maybe.message || '').toLowerCase();
  return msg.includes('404') || msg.includes('not_found') || msg.includes('is not found');
}

function extractJsonArrayText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SYSTEM_INSTRUCTION = [
  'You are an expert bilingual German-Bengali university examiner and linguist evaluating student exam answers.',
  'Each item provides: questionId, examMode, germanWord, expectedBengali, partOfSpeech (if known), exampleGerman/exampleBengali (if known), alternativeMeanings, and studentAnswer.',
  '',
  'MODE 1 — examMode = "TRANSLATION_DE_TO_BN" (German -> Bengali translation):',
  '- Evaluate deep semantic equivalence in Bengali, using partOfSpeech and example context to disambiguate polysemous words.',
  '- ACCEPT genuine Bengali synonyms, natural equivalent expressions, and valid Bengali sentences conveying the exact meaning (e.g., Guten Morgen: সুপ্রভাত / শুভ সকাল -> Correct; Danke: ধন্যবাদ / কৃতজ্ঞতা -> Correct; Das Haus: বাড়ি / ঘর / গৃহ -> Correct; Glücklich: সুখী / আনন্দিত / খুশি -> Correct; Wasser: পানি / জল -> Correct; schnell: দ্রুত / তাড়াতাড়ি -> Correct).',
  '- ACCEPT both সাধু and চলিত Bengali verb/noun forms if meaning matches and spelling is accurate.',
  '- ACCEPT canonical Bengali Unicode equivalence and historic ি/ী variants like বাড়ি vs বাড়ী.',
  '- REJECT genuine Bengali spelling mistakes (অপ্রয়োজনীয় বানান ভুল গ্রহণ করবে না — mark "Incorrect", scoreRatio 0). Examples of errors to reject: সুপ্রভাদ, শুভ শকাল, ধন্নবাদ, বারি (for বাড়ি), পরাশোনা (for পড়াশোনা), wrong যুক্তাক্ষর/কার. Mention the correct Bengali spelling in reasonBn.',
  '- REJECT Romanized Banglish (e.g., "shuvo sokal", "bari", "pani") or English words (e.g., "good morning", "house") when Bengali meaning is expected -> ALWAYS mark "Incorrect" (scoreRatio 0) and explain in reasonBn that Bengali script is required.',
  '- REJECT factually wrong, opposite, unrelated, or wild-guess meanings -> "Incorrect".',
  '- DECISIVENESS RULE FOR MODE 1: NEVER return "Review" for TRANSLATION_DE_TO_BN. Always decide decisively either "Correct" or "Incorrect".',
  '',
  'MODE 2 — examMode = "TRANSLATION_BN_TO_DE" (Bengali -> German translation):',
  '- STRICT GERMAN ARTICLE RULE: If germanWord includes a definite/indefinite article (der, die, das, ein, eine), the student MUST include the exact matching article (e.g., for "der Montag", writing only "Montag" without "der", or writing "die Montag", MUST be marked "Incorrect" with reasonBn explaining the missing/wrong article).',
  '- ACCEPT valid German synonyms and natural equivalents matching expectedBengali & partOfSpeech (with the right article if it is a noun, e.g., "toll"/"prima" for চমৎকার, "beginnen"/"anfangen" for শুরু করা).',
  '- REJECT genuine German spelling errors or wrong umlauts that corrupt or alter the word (e.g., "schon" vs "schön", "Hous", wrong consonant/vowel) -> "Incorrect" with the corrected German word in reasonBn.',
  '- REJECT English, Bengali, Banglish, or wrong meanings when German is expected -> "Incorrect".',
  '- DECISIVENESS RULE FOR MODE 2: NEVER return "Review" for TRANSLATION_BN_TO_DE. Always decide decisively either "Correct" or "Incorrect".',
  '',
  'MODE 3 — examMode = "SENTENCE_MAKING" (Write a German sentence using germanWord):',
  '- Check 3 criteria: (1) Target word germanWord (or valid conjugated/declined form) is actually used meaningfully; (2) German grammar, V2/verb-final word order, verb conjugation, noun capitalization, articles/cases, and spelling; (3) Sentence makes natural sense.',
  '- "Correct" (scoreRatio: 1.0): Accurate usage of target word + sound German grammar and spelling.',
  '- "Review" (scoreRatio: 0.5): Target word used meaningfully and sentence is understandable, but contains minor grammar, article/case, capitalization, or punctuation mistakes.',
  '- "Incorrect" (scoreRatio: 0.0): Target word missing/misused, incomprehensible text, or severe grammatical breakdown.',
  '',
  '- GLOBAL RULES:',
  '- For TRANSLATION_DE_TO_BN and TRANSLATION_BN_TO_DE, you MUST output strictly "Correct" or "Incorrect" (never "Review").',
  '- Provide confidence (integer 0 to 100) reflecting certainty of your evaluation.',
  '- Provide scoreRatio (number 0.0 to 1.0): 1 for Correct, 0 for Incorrect, and 0.5 for SENTENCE_MAKING Review.',
  '- Provide reasonBn: clear, specific 1-sentence feedback in Bengali (max 160 chars) stating WHY (e.g., সমার্থক শব্দ সঠিক / বাংলা হরফে উত্তর লিখতে হবে — ইংরেজি বা বাংলিশ গ্রহণযোগ্য নয় / বানান ভুল: "..." / ব্যাকরণ ও ব্যবহার সঠিক).',
  '- Evaluate EVERY item in the input array and preserve exact questionId.',
].join('\n');

async function evaluateWithGemini(items: GradeItemInput[]): Promise<GradedItemOutput[]> {
  const ai = getGeminiClient();

  const promptPayload = items.map((item) => {
    const row: Record<string, unknown> = {
      questionId: item.questionId,
      examMode: item.examMode,
      germanWord: item.germanWord,
      expectedBengali: item.expectedBengali,
      studentAnswer: item.studentAnswer,
    };
    if (item.partOfSpeech) row.partOfSpeech = item.partOfSpeech;
    if (item.exampleGerman) row.exampleGerman = item.exampleGerman;
    if (item.exampleBengali) row.exampleBengali = item.exampleBengali;
    if (item.alternativeMeanings && item.alternativeMeanings.length > 0) {
      row.alternativeMeanings = item.alternativeMeanings;
    }
    return row;
  });

  const modelCandidates = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let modelIndex = 0;
  let lastError: unknown;
  const retryDelays = [1000, 2000, 3500, 5000];
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    const activeModel = modelCandidates[modelIndex] || 'gemini-3.1-flash-lite';
    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          ...(activeModel === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: {
                  type: Type.STRING,
                  description: 'Exact questionId from the input item.',
                },
                decision: {
                  type: Type.STRING,
                  enum: ['Correct', 'Incorrect', 'Review'],
                  description: 'Evaluation result: Correct, Incorrect, or Review.',
                },
                confidence: {
                  type: Type.INTEGER,
                  description: 'Certainty percentage from 0 to 100.',
                },
                scoreRatio: {
                  type: Type.NUMBER,
                  description: 'Suggested score multiplier from 0.0 to 1.0.',
                },
                reasonBn: {
                  type: Type.STRING,
                  description: 'Concise 1-sentence Bengali diagnostic feedback (under 160 chars).',
                },
              },
              required: ['questionId', 'decision', 'confidence', 'scoreRatio', 'reasonBn'],
            },
          },
        },
      });

      const rawText = extractJsonArrayText(response.text ?? '');
      if (!rawText) {
        throw new Error('Empty response from Gemini semantic grading service.');
      }

      const parsed = JSON.parse(rawText) as Array<{
        questionId?: unknown;
        decision?: unknown;
        confidence?: unknown;
        scoreRatio?: unknown;
        reasonBn?: unknown;
      }>;
      if (!Array.isArray(parsed)) {
        throw new Error('Unexpected response format from Gemini grading service.');
      }

      const inputById = new Map(items.map((item) => [item.questionId, item]));
      const byId = new Map<string, GradedItemOutput>();

      for (const entry of parsed) {
        if (!entry || typeof entry.questionId !== 'string') continue;
        const qId = entry.questionId.trim();
        const reqItem = inputById.get(qId);
        let decision: AiDecision =
          entry.decision === 'Correct' || entry.decision === 'Incorrect' || entry.decision === 'Review'
            ? entry.decision
            : 'Review';

        const rawConfidence = typeof entry.confidence === 'number' && Number.isFinite(entry.confidence)
          ? Math.max(0, Math.min(100, Math.round(entry.confidence)))
          : 80;

        const rawRatio = typeof entry.scoreRatio === 'number' && Number.isFinite(entry.scoreRatio)
          ? Math.max(0, Math.min(1, entry.scoreRatio))
          : decision === 'Correct'
          ? 1
          : decision === 'Review' && reqItem?.examMode === 'SENTENCE_MAKING'
          ? 0.5
          : 0;

        // Enforce decisive Correct/Incorrect verdict for all Translation modes (no Review limbo)
        if (reqItem && reqItem.examMode !== 'SENTENCE_MAKING' && decision === 'Review') {
          decision = rawRatio >= 0.5 && rawConfidence >= 65 ? 'Correct' : 'Incorrect';
        }

        let calibratedRatio = 0;
        if (decision === 'Correct') {
          calibratedRatio = 1;
        } else if (decision === 'Incorrect') {
          calibratedRatio = 0;
        } else if (reqItem?.examMode === 'SENTENCE_MAKING') {
          calibratedRatio = rawRatio >= 0.25 ? 0.5 : 0;
        } else {
          calibratedRatio = 0;
        }

        const defaultReason =
          decision === 'Correct'
            ? 'অর্থ ও ব্যবহার সঠিক হয়েছে।'
            : decision === 'Incorrect'
            ? 'অর্থ বা বানান সঠিক নয়।'
            : 'আংশিক সঠিক — ব্যাকরণ ও ব্যবহারের ভিত্তিতে নম্বর দেওয়া হয়েছে।';

        byId.set(qId, {
          questionId: qId,
          decision,
          confidence: rawConfidence,
          scoreRatio: calibratedRatio,
          reasonBn: sanitizeText(entry.reasonBn, 200) || defaultReason,
        });
      }

      const results: GradedItemOutput[] = [];
      for (const reqItem of items) {
        const matched = byId.get(reqItem.questionId);
        if (!matched) {
          throw new Error(`Incomplete grading response: missing evaluation for ${reqItem.questionId}.`);
        }
        results.push(matched);
      }
      return results;
    } catch (err) {
      lastError = err;
      const transient = isTransientGeminiError(err);
      if (modelIndex < modelCandidates.length - 1 && (isModelNotFoundError(err) || transient)) {
        modelIndex += 1;
        await sleep(500);
        continue;
      }
      if (attempt < retryDelays.length && transient) {
        await sleep(retryDelays[attempt]);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to evaluate answers.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  const allowedOrigins = new Set(
    [
      'https://wortlernen.web.app',
      'https://wortlernen.firebaseapp.com',
      process.env.APP_URL?.replace(/\/+$/, ''),
    ].filter((v): v is string => Boolean(v))
  );

  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (allowedOrigins.has(origin) ||
        /^http:\/\/localhost(:\d+)?$/.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.(?:a\.)?run\.app$/i.test(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/grade-answers', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const match = /^Bearer\s+(.+)$/i.exec(authHeader);
      if (!match) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const idToken = match[1].trim();
      let decoded;
      try {
        decoded = await getAuth(firebaseApp).verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }

      if (decoded.email_verified !== true) {
        res.status(403).json({ error: 'Verified email required to evaluate answers.' });
        return;
      }

      const body = req.body as { items?: unknown };
      if (!body || !Array.isArray(body.items) || body.items.length === 0) {
        res.status(400).json({ error: 'Request must include a non-empty items array.' });
        return;
      }

      if (body.items.length > 50) {
        res.status(400).json({ error: 'Maximum 50 answers can be evaluated per batch.' });
        return;
      }

      const sanitizedItems: GradeItemInput[] = [];
      for (const raw of body.items) {
        if (!raw || typeof raw !== 'object') {
          res.status(400).json({ error: 'Invalid item structure in request.' });
          return;
        }
        const item = raw as Record<string, unknown>;
        const questionId = sanitizeText(item.questionId, 64);
        const examMode = sanitizeExamMode(item.examMode);
        const germanWord = sanitizeText(item.germanWord, 200);
        const rawExpectedBengali = sanitizeText(item.expectedBengali, 300);
        const expectedBengali =
          rawExpectedBengali ||
          (examMode === 'TRANSLATION_DE_TO_BN'
            ? '(Derive standard Bengali meaning from germanWord)'
            : '');
        const partOfSpeech = sanitizeText(item.partOfSpeech, 40);
        const exampleGerman = sanitizeText(item.exampleGerman, 300);
        const exampleBengali = sanitizeText(item.exampleBengali, 300);
        const studentAnswer = sanitizeText(item.studentAnswer, 500);

        if (!isValidQuestionId(questionId) || !germanWord || !expectedBengali || !studentAnswer) {
          res.status(400).json({ error: 'Each item requires valid questionId, germanWord, expectedBengali, and studentAnswer.' });
          return;
        }

        const altRaw = Array.isArray(item.alternativeMeanings) ? item.alternativeMeanings : [];
        const alternativeMeanings = altRaw
          .map((v) => sanitizeText(v, 200))
          .filter(Boolean)
          .slice(0, 20);

        sanitizedItems.push({
          questionId,
          examMode,
          germanWord,
          expectedBengali,
          partOfSpeech: partOfSpeech || undefined,
          exampleGerman: exampleGerman || undefined,
          exampleBengali: exampleBengali || undefined,
          alternativeMeanings,
          studentAnswer,
        });
      }

      const results = await evaluateWithGemini(sanitizedItems);
      res.json({ results });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Semantic answer evaluation failed.';
      const status =
        message.includes('GEMINI_API_KEY')
          ? 503
          : isTransientGeminiError(err)
          ? 503
          : 500;
      res.status(status).json({ error: message });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    if (process.env.ENABLE_HMR !== 'true') {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.ENABLE_HMR === 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`WortLernen server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WortLernen server:', err);
  process.exit(1);
});
