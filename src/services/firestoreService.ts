import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getApiBaseUrl } from './aiGradingService';
import {
  buildExamQuestionsFromVocab,
  getDurationSeconds,
  getMonthKey,
  getWeekKey,
  normalizeGerman,
  ParsedBulkLine,
  safeId,
  truncate,
} from '../lib/utils';
import {
  AiCheckDecision,
  AnswerCheckMethod,
  AnswerValue,
  AttemptStatus,
  BLUEPRINT_LIMITS,
  Exam,
  EXAM_TYPE_DEFAULTS,
  ExamAttempt,
  ExamDifficulty,
  ExamSolution,
  ExamType,
  ExamTypeConfig,
  ExamUserStatus,
  LeaderboardEntry,
  SUPER_ADMIN_EMAIL,
  UserProfile,
  UserRole,
  VocabBatch,
  VocabularyWord,
} from '../types';

const inFlightProvision = new Map<string, Promise<UserProfile>>();

export async function ensureUserProvisioned(firebaseUser: User): Promise<UserProfile> {
  const existingPromise = inFlightProvision.get(firebaseUser.uid);
  if (existingPromise) return existingPromise;

  const task = runEnsureUserProvisioned(firebaseUser).finally(() => {
    inFlightProvision.delete(firebaseUser.uid);
  });
  inFlightProvision.set(firebaseUser.uid, task);
  return task;
}

async function runEnsureUserProvisioned(firebaseUser: User): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim();
  const emailLower = email.toLowerCase();
  const displayName = truncate(
    (firebaseUser.displayName || '').trim() || email.split('@')[0] || 'DeutschLab Learner',
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
  );
  const photoURL = firebaseUser.photoURL?.trim()
    ? truncate(firebaseUser.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX)
    : undefined;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (userSnap.exists()) {
    let existing = userSnap.data() as UserProfile;
    const isSuperEmail = emailLower === SUPER_ADMIN_EMAIL;
    const needsSuperHeal = isSuperEmail && (existing.role !== 'SUPER_ADMIN' || !existing.approved);

    if (needsSuperHeal) {
      try {
        await updateDoc(userRef, {
          role: 'SUPER_ADMIN',
          approved: true,
          updatedAt: serverTimestamp(),
        });
        existing = { ...existing, role: 'SUPER_ADMIN', approved: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }

    // Ensure leaderboard entry also exists and stays in sync for Super Admin
    try {
      const lbSnap = await getDoc(lbRef);
      if (!lbSnap.exists()) {
        const lbPayload: Record<string, unknown> = {
          uid,
          displayName: existing.displayName || displayName,
          role: isSuperEmail ? 'SUPER_ADMIN' : existing.role,
          approved: isSuperEmail ? true : existing.approved,
          totalScore: existing.totalScore || 0,
          totalPossible: existing.totalPossible || 0,
          weeklyScore: 0,
          weeklyPossible: 0,
          monthlyScore: 0,
          monthlyPossible: 0,
          weekKey: getWeekKey(),
          monthKey: getMonthKey(),
          completedExams: existing.completedExams || 0,
          highestPercentage: existing.highestPercentage || 0,
          averagePercentage: existing.averagePercentage || 0,
          totalTimeSeconds: 0,
          weeklyTimeSeconds: 0,
          monthlyTimeSeconds: 0,
          updatedAt: serverTimestamp(),
        };
        if (existing.photoURL) lbPayload.photoURL = existing.photoURL;
        await setDoc(lbRef, lbPayload);
      } else if (needsSuperHeal) {
        await updateDoc(lbRef, {
          role: 'SUPER_ADMIN',
          approved: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `leaderboard/${uid}`);
    }
    return existing;
  }

  let assignedRole: UserRole = 'MEMBER';
  if (emailLower === SUPER_ADMIN_EMAIL) {
    assignedRole = 'SUPER_ADMIN';
  } else {
    try {
      const inviteSnap = await getDoc(doc(db, 'adminInvites', emailLower));
      if (inviteSnap.exists() && inviteSnap.data().active === true) {
        assignedRole = 'ADMIN';
      }
    } catch {
      assignedRole = 'MEMBER';
    }
  }

  let lbExists = false;
  try {
    const lbSnap = await getDoc(lbRef);
    lbExists = lbSnap.exists();
  } catch {
    lbExists = false;
  }

  const batch = writeBatch(db);
  const userPayload: Record<string, unknown> = {
    uid,
    email,
    displayName,
    role: assignedRole,
    approved: true,
    totalScore: 0,
    totalPossible: 0,
    completedExams: 0,
    highestPercentage: 0,
    averagePercentage: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoURL) userPayload.photoURL = photoURL;

  const lbPayload: Record<string, unknown> = {
    uid,
    displayName,
    role: assignedRole,
    approved: true,
    totalScore: 0,
    totalPossible: 0,
    weeklyScore: 0,
    weeklyPossible: 0,
    monthlyScore: 0,
    monthlyPossible: 0,
    weekKey: getWeekKey(),
    monthKey: getMonthKey(),
    completedExams: 0,
    highestPercentage: 0,
    averagePercentage: 0,
    totalTimeSeconds: 0,
    weeklyTimeSeconds: 0,
    monthlyTimeSeconds: 0,
    updatedAt: serverTimestamp(),
  };
  if (photoURL) lbPayload.photoURL = photoURL;

  batch.set(userRef, userPayload);
  if (lbExists) {
    batch.update(lbRef, lbPayload);
  } else {
    batch.set(lbRef, lbPayload);
  }

  try {
    await batch.commit();
    const fresh = await getDoc(userRef);
    return fresh.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function ensureExamTypeConfigsSeeded(adminUid: string): Promise<void> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'examTypeConfigs'),
        where('type', 'in', EXAM_TYPE_DEFAULTS.map((cfg) => cfg.type))
      )
    );
    const existingTypes = new Set(snap.docs.map((d) => d.id));
    const missing = EXAM_TYPE_DEFAULTS.filter((cfg) => !existingTypes.has(cfg.type));
    if (missing.length === 0) return;

    const batch = writeBatch(db);
    for (const cfg of missing) {
      batch.set(doc(db, 'examTypeConfigs', cfg.type), {
        type: cfg.type,
        labelEn: cfg.labelEn,
        labelDe: cfg.labelDe,
        labelBn: cfg.labelBn,
        description: cfg.description,
        enabled: true,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'examTypeConfigs');
  }
}

export async function toggleExamTypeConfig(
  examType: ExamType,
  enabled: boolean,
  adminUid: string,
  meta?: Partial<ExamTypeConfig>
): Promise<void> {
  const actorUid = auth.currentUser?.uid || adminUid;
  const ref = doc(db, 'examTypeConfigs', examType);
  const defaults = EXAM_TYPE_DEFAULTS.find((d) => d.type === examType)!;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        type: examType,
        labelEn: truncate(meta?.labelEn || defaults.labelEn, 80),
        labelDe: truncate(meta?.labelDe || defaults.labelDe, 80),
        labelBn: truncate(meta?.labelBn || defaults.labelBn, 80),
        description: truncate(meta?.description || defaults.description, 300),
        enabled,
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        enabled,
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `examTypeConfigs/${examType}`);
  }
}

export async function createVocabBatch(params: {
  weekNumber: number;
  title: string;
  description?: string;
  adminUid: string;
}): Promise<string> {
  const id = safeId(`week_${String(params.weekNumber).padStart(2, '0')}`);
  const payload: Record<string, unknown> = {
    id,
    weekNumber: Math.max(1, Math.min(520, Math.floor(params.weekNumber))),
    title: truncate(params.title, BLUEPRINT_LIMITS.BATCH_TITLE_MAX),
    wordCount: 0,
    active: true,
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.description?.trim()) {
    payload.description = truncate(params.description, BLUEPRINT_LIMITS.BATCH_DESC_MAX);
  }
  try {
    await setDoc(doc(db, 'vocabBatches', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `vocabBatches/${id}`);
  }
}

export async function updateVocabBatch(
  batchId: string,
  updates: { weekNumber?: number; title?: string; description?: string; active?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.weekNumber !== undefined) payload.weekNumber = updates.weekNumber;
  if (updates.title !== undefined) payload.title = truncate(updates.title, BLUEPRINT_LIMITS.BATCH_TITLE_MAX);
  if (updates.description !== undefined) payload.description = truncate(updates.description, BLUEPRINT_LIMITS.BATCH_DESC_MAX);
  if (updates.active !== undefined) payload.active = updates.active;

  try {
    await updateDoc(doc(db, 'vocabBatches', batchId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vocabBatches/${batchId}`);
  }
}

export async function deleteVocabBatch(batchId: string): Promise<{ deletedWords: number }> {
  try {
    const wordsSnap = await getDocs(
      query(collection(db, 'vocabulary'), where('batchId', '==', batchId))
    );
    const refs = [...wordsSnap.docs.map((d) => d.ref), doc(db, 'vocabBatches', batchId)];
    for (let i = 0; i < refs.length; i += 380) {
      const wb = writeBatch(db);
      for (const ref of refs.slice(i, i + 380)) {
        wb.delete(ref);
      }
      await wb.commit();
    }
    return { deletedWords: wordsSnap.size };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vocabBatches/${batchId}`);
  }
}

export async function bulkUploadVocabulary(params: {
  batch: VocabBatch;
  lines: ParsedBulkLine[];
  adminUid: string;
}): Promise<number> {
  const validLines = params.lines.filter((l) => l.status === 'VALID');
  if (validLines.length === 0) return 0;

  const CHUNK_SIZE = 380;
  let savedCount = 0;

  try {
    for (let i = 0; i < validLines.length; i += CHUNK_SIZE) {
      const chunk = validLines.slice(i, i + CHUNK_SIZE);
      const batchWrite = writeBatch(db);
      for (const item of chunk) {
        const wordId = safeId('w');
        const payload: Record<string, unknown> = {
          id: wordId,
          german: truncate(item.german, BLUEPRINT_LIMITS.GERMAN_MAX),
          bengali: truncate(item.bengali, BLUEPRINT_LIMITS.BENGALI_MAX),
          normalizedGerman: truncate(item.normalizedGerman, BLUEPRINT_LIMITS.GERMAN_MAX),
          batchId: params.batch.id,
          weekNumber: params.batch.weekNumber,
          active: true,
          createdBy: params.adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (item.partOfSpeech) payload.partOfSpeech = truncate(item.partOfSpeech, BLUEPRINT_LIMITS.PART_OF_SPEECH_MAX);
        if (item.exampleSentence) payload.exampleSentence = truncate(item.exampleSentence, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_MAX);
        if (item.exampleSentenceBn) payload.exampleSentenceBn = truncate(item.exampleSentenceBn, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_BN_MAX);
        if (item.acceptedVariants && item.acceptedVariants.length > 0) {
          payload.acceptedVariants = item.acceptedVariants.slice(0, 10);
        }
        batchWrite.set(doc(db, 'vocabulary', wordId), payload);
        savedCount += 1;
      }
      await batchWrite.commit();
    }

    await updateDoc(doc(db, 'vocabBatches', params.batch.id), {
      wordCount: (params.batch.wordCount || 0) + savedCount,
      updatedAt: serverTimestamp(),
    });
    return savedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vocabulary');
  }
}

export async function saveVocabularyWord(params: {
  existing?: VocabularyWord;
  german: string;
  bengali: string;
  batch: VocabBatch;
  partOfSpeech?: string;
  exampleSentence?: string;
  exampleSentenceBn?: string;
  acceptedVariants?: string[];
  adminUid: string;
}): Promise<void> {
  const id = params.existing ? params.existing.id : safeId('w');
  const cleanGerman = truncate(params.german, BLUEPRINT_LIMITS.GERMAN_MAX);
  const cleanBengali = truncate(params.bengali, BLUEPRINT_LIMITS.BENGALI_MAX);
  const normalizedGerman = truncate(normalizeGerman(cleanGerman), BLUEPRINT_LIMITS.GERMAN_MAX);

  try {
    if (params.existing) {
      const payload: Record<string, unknown> = {
        german: cleanGerman,
        bengali: cleanBengali,
        normalizedGerman,
        batchId: params.batch.id,
        weekNumber: params.batch.weekNumber,
        active: true,
        updatedAt: serverTimestamp(),
      };
      if (params.partOfSpeech?.trim()) payload.partOfSpeech = truncate(params.partOfSpeech, BLUEPRINT_LIMITS.PART_OF_SPEECH_MAX);
      if (params.exampleSentence?.trim()) payload.exampleSentence = truncate(params.exampleSentence, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_MAX);
      if (params.exampleSentenceBn?.trim()) payload.exampleSentenceBn = truncate(params.exampleSentenceBn, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_BN_MAX);
      if (params.acceptedVariants && params.acceptedVariants.length > 0) {
        payload.acceptedVariants = params.acceptedVariants.slice(0, 10);
      }
      await updateDoc(doc(db, 'vocabulary', id), payload);
    } else {
      const payload: Record<string, unknown> = {
        id,
        german: cleanGerman,
        bengali: cleanBengali,
        normalizedGerman,
        batchId: params.batch.id,
        weekNumber: params.batch.weekNumber,
        active: true,
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.partOfSpeech?.trim()) payload.partOfSpeech = truncate(params.partOfSpeech, BLUEPRINT_LIMITS.PART_OF_SPEECH_MAX);
      if (params.exampleSentence?.trim()) payload.exampleSentence = truncate(params.exampleSentence, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_MAX);
      if (params.exampleSentenceBn?.trim()) payload.exampleSentenceBn = truncate(params.exampleSentenceBn, BLUEPRINT_LIMITS.EXAMPLE_SENTENCE_BN_MAX);
      if (params.acceptedVariants && params.acceptedVariants.length > 0) {
        payload.acceptedVariants = params.acceptedVariants.slice(0, 10);
      }
      const batch = writeBatch(db);
      batch.set(doc(db, 'vocabulary', id), payload);
      batch.update(doc(db, 'vocabBatches', params.batch.id), {
        wordCount: (params.batch.wordCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vocabulary/${id}`);
  }
}

export async function deleteVocabularyWord(word: VocabularyWord, batch?: VocabBatch): Promise<void> {
  try {
    const wb = writeBatch(db);
    wb.delete(doc(db, 'vocabulary', word.id));
    if (batch) {
      wb.update(doc(db, 'vocabBatches', batch.id), {
        wordCount: Math.max(0, (batch.wordCount || 1) - 1),
        updatedAt: serverTimestamp(),
      });
    }
    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vocabulary/${word.id}`);
  }
}

export async function createExam(params: {
  title: string;
  description?: string;
  instructions?: string;
  examType: ExamType;
  selectedBatches: VocabBatch[];
  vocabPool: VocabularyWord[];
  allVocabPool?: VocabularyWord[];
  questionCount: number;
  pointsPerQuestion: number;
  durationMinutes: number;
  maxAttempts: number;
  published: boolean;
  allowAnswerReview: boolean;
  shuffleQuestions?: boolean;
  difficulty?: ExamDifficulty;
  availableFrom: Date;
  availableUntil: Date;
  adminUid: string;
}): Promise<string> {
  const examId = safeId('exam');
  const difficulty: ExamDifficulty = params.difficulty || 'MEDIUM';
  const { questions, solutions } = await buildExamQuestionsFromVocab({
    examId,
    examType: params.examType,
    vocabPool: params.vocabPool,
    allVocabPool: params.allVocabPool,
    questionCount: params.questionCount,
    pointsPerQuestion: params.pointsPerQuestion,
    shuffleQuestions: Boolean(params.shuffleQuestions),
    difficulty,
  });

  if (questions.length === 0) {
    throw new Error('Selected weekly batches contain no active vocabulary words.');
  }

  const totalMarks = questions.reduce((acc, q) => acc + q.points, 0);
  const batchIds = params.selectedBatches.map((b) => b.id).slice(0, 20);
  const weekNumbers = Array.from(new Set(params.selectedBatches.map((b) => b.weekNumber))).slice(0, 20);

  const examPayload: Record<string, unknown> = {
    id: examId,
    title: truncate(params.title, BLUEPRINT_LIMITS.EXAM_TITLE_MAX),
    examType: params.examType,
    batchIds,
    weekNumbers,
    durationMinutes: Math.max(1, Math.min(240, Math.floor(params.durationMinutes))),
    totalMarks,
    questionCount: questions.length,
    maxAttempts: 1,
    published: params.published,
    enabled: false, // STRICT RULE: newly created exams ALWAYS default to enabled: false (OFF / Locked)
    allowAnswerReview: params.allowAnswerReview,
    shuffleQuestions: Boolean(params.shuffleQuestions),
    availableFrom: Timestamp.fromDate(params.availableFrom),
    availableUntil: Timestamp.fromDate(params.availableUntil),
    questions,
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.examType === 'MCQ') {
    examPayload.difficulty = difficulty;
  }

  if (params.description?.trim()) {
    examPayload.description = truncate(params.description, BLUEPRINT_LIMITS.EXAM_DESC_MAX);
  }
  if (params.instructions?.trim()) {
    examPayload.instructions = truncate(params.instructions, BLUEPRINT_LIMITS.EXAM_INSTRUCTIONS_MAX);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'exams', examId), examPayload);
  batch.set(doc(db, 'exams', examId, 'solutions', 'data'), {
    examId,
    answers: solutions,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return examId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `exams/${examId}`);
  }
}

export async function updateExam(params: {
  existingExam: Exam;
  title: string;
  description?: string;
  instructions?: string;
  examType: ExamType;
  selectedBatches: VocabBatch[];
  vocabPool: VocabularyWord[];
  allVocabPool?: VocabularyWord[];
  questionCount: number;
  pointsPerQuestion: number;
  durationMinutes: number;
  published: boolean;
  allowAnswerReview: boolean;
  shuffleQuestions?: boolean;
  difficulty?: ExamDifficulty;
  availableFrom: Date;
  availableUntil: Date;
  regenerateQuestions: boolean;
}): Promise<void> {
  const { existingExam } = params;
  const batchIds = params.selectedBatches.map((b) => b.id).slice(0, 20);
  const weekNumbers = Array.from(new Set(params.selectedBatches.map((b) => b.weekNumber))).slice(0, 20);

  const sameBatches =
    batchIds.length === existingExam.batchIds.length &&
    batchIds.every((id) => existingExam.batchIds.includes(id));
  const currentPointsPerUnit = Math.max(
    1,
    Math.round(
      existingExam.totalMarks /
        Math.max(
          1,
          existingExam.questions.reduce((acc, q) => acc + (q.leftItems?.length || 1), 0)
        )
    )
  );
  const nextDifficulty: ExamDifficulty = params.difficulty || existingExam.difficulty || 'MEDIUM';
  const difficultyChanged =
    params.examType === 'MCQ' && nextDifficulty !== (existingExam.difficulty || 'MEDIUM');
  const rebuildNeeded =
    params.regenerateQuestions ||
    params.examType !== existingExam.examType ||
    difficultyChanged ||
    !sameBatches ||
    params.questionCount !== existingExam.questionCount ||
    params.pointsPerQuestion !== currentPointsPerUnit;

  let nextQuestions = existingExam.questions;
  let nextTotalMarks = existingExam.totalMarks;
  let nextQuestionCount = existingExam.questionCount;
  let nextSolutions: ExamSolution['answers'] | null = null;

  if (rebuildNeeded) {
    const built = await buildExamQuestionsFromVocab({
      examId: existingExam.id,
      examType: params.examType,
      vocabPool: params.vocabPool,
      allVocabPool: params.allVocabPool,
      questionCount: params.questionCount,
      pointsPerQuestion: params.pointsPerQuestion,
      shuffleQuestions: Boolean(params.shuffleQuestions),
      difficulty: nextDifficulty,
    });
    if (built.questions.length === 0) {
      throw new Error('Selected weekly batches contain no active vocabulary words.');
    }
    nextQuestions = built.questions;
    nextTotalMarks = built.questions.reduce((acc, q) => acc + q.points, 0);
    nextQuestionCount = built.questions.length;
    nextSolutions = built.solutions;
  }

  const updatePayload: Record<string, unknown> = {
    title: truncate(params.title, BLUEPRINT_LIMITS.EXAM_TITLE_MAX),
    description: truncate(params.description || '', BLUEPRINT_LIMITS.EXAM_DESC_MAX),
    instructions: truncate(params.instructions || '', BLUEPRINT_LIMITS.EXAM_INSTRUCTIONS_MAX),
    examType: params.examType,
    batchIds,
    weekNumbers,
    durationMinutes: Math.max(1, Math.min(240, Math.floor(params.durationMinutes))),
    totalMarks: nextTotalMarks,
    questionCount: nextQuestionCount,
    published: params.published,
    allowAnswerReview: params.allowAnswerReview,
    shuffleQuestions: Boolean(params.shuffleQuestions),
    availableFrom: Timestamp.fromDate(params.availableFrom),
    availableUntil: Timestamp.fromDate(params.availableUntil),
    questions: nextQuestions,
    updatedAt: serverTimestamp(),
  };

  if (params.examType === 'MCQ') {
    updatePayload.difficulty = nextDifficulty;
  }

  try {
    if (nextSolutions) {
      const wb = writeBatch(db);
      wb.update(doc(db, 'exams', existingExam.id), updatePayload);
      wb.update(doc(db, 'exams', existingExam.id, 'solutions', 'data'), {
        answers: nextSolutions,
        updatedAt: serverTimestamp(),
      });
      await wb.commit();
    } else {
      await updateDoc(doc(db, 'exams', existingExam.id), updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `exams/${existingExam.id}`);
  }
}

export async function toggleExamFlag(
  exam: Exam,
  field: 'enabled' | 'published' | 'allowAnswerReview',
  value: boolean,
  adminUid: string
): Promise<void> {
  const actorUid = auth.currentUser?.uid || adminUid;
  const updateFields: Record<string, unknown> = {
    [field]: value,
    updatedAt: serverTimestamp(),
  };

  if (field === 'enabled' && value === true) {
    const nowMs = Date.now();
    const fromMs = exam.availableFrom?.toMillis?.() || 0;
    const untilMs = exam.availableUntil?.toMillis?.() || 0;
    if (fromMs > nowMs) {
      updateFields.availableFrom = Timestamp.fromDate(new Date(nowMs - 60_000));
    }
    if (untilMs <= nowMs + 60_000) {
      updateFields.availableUntil = Timestamp.fromDate(new Date(nowMs + 72 * 3600 * 1000));
    }
  }

  try {
    await updateDoc(doc(db, 'exams', exam.id), updateFields);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `exams/${exam.id}`);
  }

  if (field === 'enabled' && value === true && exam.published) {
    const notifId = safeId('notif');
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      targetUid: 'ALL',
      title: truncate(`Exam Unlocked: ${exam.title}`, BLUEPRINT_LIMITS.NOTIF_TITLE_MAX),
      message: truncate(
        `Admin has turned ON "${exam.title}" (${exam.durationMinutes} min · ${exam.totalMarks} marks). You can start your attempt now.`,
        BLUEPRINT_LIMITS.NOTIF_MSG_MAX
      ),
      type: 'EXAM_ENABLED',
      linkView: 'exams',
      createdBy: actorUid,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }
}

export async function deleteExam(examId: string): Promise<void> {
  try {
    const [attemptsSnap, statusesSnap] = await Promise.all([
      getDocs(query(collection(db, 'examAttempts'), where('examId', '==', examId))),
      getDocs(query(collection(db, 'examUserStatus'), where('examId', '==', examId))),
    ]);
    const affectedUids = Array.from(
      new Set(attemptsSnap.docs.map((d) => (d.data() as ExamAttempt).uid).filter(Boolean))
    );

    const refs = [
      ...attemptsSnap.docs.map((d) => d.ref),
      ...statusesSnap.docs.map((d) => d.ref),
    ];
    for (let i = 0; i < refs.length; i += 380) {
      const wb = writeBatch(db);
      for (const ref of refs.slice(i, i + 380)) {
        wb.delete(ref);
      }
      await wb.commit();
    }

    await deleteDoc(doc(db, 'exams', examId, 'solutions', 'data')).catch(() => {});
    await deleteDoc(doc(db, 'exams', examId));

    for (const uid of affectedUids) {
      await recomputeAndSyncUserStats(uid).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `exams/${examId}`);
  }
}

export async function deleteExamAttempt(attempt: ExamAttempt): Promise<void> {
  try {
    const statusId = `${attempt.examId}_${attempt.uid}`;
    const wb = writeBatch(db);
    wb.delete(doc(db, 'examAttempts', attempt.id));
    wb.delete(doc(db, 'examUserStatus', statusId));
    await wb.commit();
    await recomputeAndSyncUserStats(attempt.uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `examAttempts/${attempt.id}`);
  }
}

export async function startExamAttempt(params: {
  exam: Exam;
  user: UserProfile;
  existingStatus?: ExamUserStatus;
}): Promise<ExamAttempt> {
  const { exam, user, existingStatus } = params;
  const attemptId = safeId('att');
  const statusId = `${exam.id}_${user.uid}`;

  // Ensure auth token (especially email_verified claim) is fresh on the Firestore client
  if (auth.currentUser) {
    await auth.currentUser.getIdToken(true).catch(() => {});
    const tokenRes = await auth.currentUser.getIdTokenResult().catch(() => null);
    if (tokenRes && tokenRes.claims?.email_verified !== true) {
      throw new Error(
        'Your email verification session is not active yet. Please verify your email, sign out, and sign in again.'
      );
    }
  }

  // Authoritative server checks: prevent stale cache, race conditions, or cryptic rule errors
  let freshExamSnap;
  let freshUserSnap;
  let freshStatusSnap;
  let existingAttemptsSnap;
  try {
    [freshExamSnap, freshUserSnap, freshStatusSnap, existingAttemptsSnap] = await Promise.all([
      getDocFromServer(doc(db, 'exams', exam.id)).catch(() => getDoc(doc(db, 'exams', exam.id))),
      getDocFromServer(doc(db, 'users', user.uid)).catch(() => getDoc(doc(db, 'users', user.uid))),
      getDocFromServer(doc(db, 'examUserStatus', statusId)).catch(() =>
        getDoc(doc(db, 'examUserStatus', statusId))
      ),
      getDocsFromServer(
        query(
          collection(db, 'examAttempts'),
          where('examId', '==', exam.id),
          where('uid', '==', user.uid)
        )
      ).catch(() =>
        getDocs(
          query(
            collection(db, 'examAttempts'),
            where('examId', '==', exam.id),
            where('uid', '==', user.uid)
          )
        )
      ),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `examUserStatus/${statusId}`);
  }

  const attemptsList = existingAttemptsSnap.docs.map((d) => d.data() as ExamAttempt);
  const runningAttempt = attemptsList.find((a) => a.status === 'RUNNING');
  if (runningAttempt) {
    return runningAttempt;
  }

  const serverStatus = freshStatusSnap.exists()
    ? (freshStatusSnap.data() as ExamUserStatus)
    : existingStatus;
  if (
    freshStatusSnap.exists() ||
    attemptsList.length > 0 ||
    serverStatus?.completed ||
    (serverStatus?.attemptsUsed || 0) >= 1
  ) {
    throw new Error(
      'You have already started or submitted this examination. Each exam can only be taken once (ask Admin to reset your attempt if needed).'
    );
  }

  if (!freshUserSnap.exists() || freshUserSnap.data()?.approved !== true) {
    throw new Error(
      'Your account is suspended or not yet synced. Please sign out and sign in again, or contact Admin.'
    );
  }

  if (!freshExamSnap.exists()) {
    throw new Error('This examination is no longer available.');
  }
  const liveExam = freshExamSnap.data() as Exam;
  if (!liveExam.published || !liveExam.enabled) {
    throw new Error('Locked — Admin has turned this exam OFF or unpublished it.');
  }

  const typeCfgSnap = await getDocFromServer(doc(db, 'examTypeConfigs', liveExam.examType)).catch(
    () => getDoc(doc(db, 'examTypeConfigs', liveExam.examType))
  );
  if (typeCfgSnap.exists() && (typeCfgSnap.data() as ExamTypeConfig).enabled === false) {
    throw new Error(`Locked — ${liveExam.examType.replace('_', ' ')} mode is turned OFF by Admin.`);
  }

  // Anchor deadline to Firestore server time so skewed phone clocks never trigger rules denial
  let serverNowMs: number | null = null;
  try {
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, { updatedAt: serverTimestamp() });
    const stampedUserSnap = await getDocFromServer(userRef);
    const serverTs = stampedUserSnap.data()?.updatedAt?.toMillis?.();
    if (typeof serverTs === 'number' && serverTs > 0) {
      serverNowMs = serverTs;
    }
  } catch {
    serverNowMs = null;
  }

  if (serverNowMs === null) {
    try {
      const apiBase = getApiBaseUrl();
      const healthUrl = apiBase ? `${apiBase}/api/health` : '/api/health';
      const resp = await fetch(healthUrl, { method: 'GET' });
      const dateHeader = resp.headers.get('date');
      if (dateHeader) {
        const parsedMs = Date.parse(dateHeader);
        if (Number.isFinite(parsedMs) && parsedMs > 0) {
          serverNowMs = parsedMs;
        }
      }
    } catch {
      // fallback below
    }
  }

  const effectiveNowMs = serverNowMs ?? Date.now();
  const fromMs = liveExam.availableFrom?.toMillis?.() || 0;
  const untilMs = liveExam.availableUntil?.toMillis?.() || 0;
  if ((fromMs && effectiveNowMs < fromMs) || (untilMs && effectiveNowMs > untilMs)) {
    throw new Error(
      'This examination schedule window is closed or not open yet on the server. Ask Admin to extend/re-toggle Start ON, and make sure your phone Date & Time is set to Automatic.'
    );
  }

  const deadlineTs = Timestamp.fromMillis(effectiveNowMs + liveExam.durationMinutes * 60 * 1000);
  const freshUserProfile = freshUserSnap.data() as UserProfile;
  const safeUserName =
    truncate(
      (freshUserProfile.displayName || user.displayName || '').trim() ||
        (user.email || '').split('@')[0] ||
        'DeutschLab Learner',
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
    ) || 'Learner';
  const safeExamTitle = truncate(liveExam.title || exam.title || 'Exam', BLUEPRINT_LIMITS.EXAM_TITLE_MAX) || 'Exam';

  const attemptPayload = {
    id: attemptId,
    examId: liveExam.id,
    examTitle: safeExamTitle,
    examType: liveExam.examType,
    uid: user.uid,
    userName: safeUserName,
    attemptNumber: 1,
    status: 'RUNNING' as AttemptStatus,
    startedAt: serverTimestamp(),
    deadlineAt: deadlineTs,
    answers: {},
    questionScores: {},
    questionFeedback: {},
    answeredCount: 0,
    totalQuestions: liveExam.questionCount,
    obtainedMarks: 0,
    totalMarks: liveExam.totalMarks,
    percentage: 0,
    updatedAt: serverTimestamp(),
  };

  const statusPayload = {
    id: statusId,
    examId: liveExam.id,
    uid: user.uid,
    attemptsUsed: 1,
    completed: false,
    latestAttemptId: attemptId,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'examUserStatus', statusId), statusPayload);
  batch.set(doc(db, 'examAttempts', attemptId), attemptPayload);

  try {
    await batch.commit();
    const created = await getDocFromServer(doc(db, 'examAttempts', attemptId)).catch(() =>
      getDoc(doc(db, 'examAttempts', attemptId))
    );
    return created.data() as ExamAttempt;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied' || (err instanceof Error && err.message.toLowerCase().includes('permission'))) {
      throw new Error(
        `Could not start exam due to server permission check (${attemptId}). Check that: (1) phone Date & Time is Automatic, (2) Exam window has not expired on server, and (3) you have not already started this exam.`
      );
    }
    handleFirestoreError(err, OperationType.CREATE, `examAttempts/${attemptId}`);
  }
}

export async function saveExamProgress(params: {
  attemptId: string;
  answers: Record<string, AnswerValue>;
  questionScores: Record<string, number>;
  answeredCount: number;
  obtainedMarks: number;
  totalMarks: number;
}): Promise<void> {
  const percentage = params.totalMarks > 0
    ? Math.min(100, Math.round((params.obtainedMarks / params.totalMarks) * 1000) / 10)
    : 0;
  try {
    await updateDoc(doc(db, 'examAttempts', params.attemptId), {
      answers: params.answers,
      questionScores: params.questionScores,
      answeredCount: params.answeredCount,
      obtainedMarks: params.obtainedMarks,
      percentage,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `examAttempts/${params.attemptId}`);
  }
}

export async function recomputeAndSyncUserStats(uid: string): Promise<void> {
  try {
    const attemptsSnap = await getDocs(
      query(collection(db, 'examAttempts'), where('uid', '==', uid))
    );
    const finalized = attemptsSnap.docs
      .map((d) => d.data() as ExamAttempt)
      .filter((a) => ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status));

    const currentWeekKey = getWeekKey();
    const currentMonthKey = getMonthKey();

    let totalScore = 0;
    let totalPossible = 0;
    let weeklyScore = 0;
    let weeklyPossible = 0;
    let monthlyScore = 0;
    let monthlyPossible = 0;
    let totalTimeSeconds = 0;
    let weeklyTimeSeconds = 0;
    let monthlyTimeSeconds = 0;
    let highestPercentage = 0;
    let pctSum = 0;

    for (const att of finalized) {
      totalScore += att.obtainedMarks || 0;
      totalPossible += att.totalMarks || 0;
      const durSec = getDurationSeconds(att.startedAt, att.submittedAt) || 0;
      totalTimeSeconds += durSec;

      const pct = att.percentage || 0;
      if (pct > highestPercentage) highestPercentage = pct;
      pctSum += pct;

      const refDate = att.submittedAt?.toDate ? att.submittedAt.toDate() : att.startedAt?.toDate ? att.startedAt.toDate() : new Date();
      if (getWeekKey(refDate) === currentWeekKey) {
        weeklyScore += att.obtainedMarks || 0;
        weeklyPossible += att.totalMarks || 0;
        weeklyTimeSeconds += durSec;
      }
      if (getMonthKey(refDate) === currentMonthKey) {
        monthlyScore += att.obtainedMarks || 0;
        monthlyPossible += att.totalMarks || 0;
        monthlyTimeSeconds += durSec;
      }
    }

    const completedExams = finalized.length;
    const averagePercentage = completedExams > 0 ? Math.round((pctSum / completedExams) * 10) / 10 : 0;

    const lbRef = doc(db, 'leaderboard', uid);
    const lbSnap = await getDoc(lbRef).catch(() => null);

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      totalScore: Math.round(totalScore * 10) / 10,
      totalPossible: Math.round(totalPossible * 10) / 10,
      completedExams,
      highestPercentage: Math.round(highestPercentage * 10) / 10,
      averagePercentage,
      updatedAt: serverTimestamp(),
    });
    if (lbSnap && lbSnap.exists()) {
      batch.update(lbRef, {
        totalScore: Math.round(totalScore * 10) / 10,
        totalPossible: Math.round(totalPossible * 10) / 10,
        weeklyScore: Math.round(weeklyScore * 10) / 10,
        weeklyPossible: Math.round(weeklyPossible * 10) / 10,
        monthlyScore: Math.round(monthlyScore * 10) / 10,
        monthlyPossible: Math.round(monthlyPossible * 10) / 10,
        weekKey: currentWeekKey,
        monthKey: currentMonthKey,
        completedExams,
        highestPercentage: Math.round(highestPercentage * 10) / 10,
        averagePercentage,
        totalTimeSeconds: Math.max(0, Math.round(totalTimeSeconds)),
        weeklyTimeSeconds: Math.max(0, Math.round(weeklyTimeSeconds)),
        monthlyTimeSeconds: Math.max(0, Math.round(monthlyTimeSeconds)),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leaderboard/${uid}`);
  }
}

export async function submitExamAttempt(params: {
  attempt: ExamAttempt;
  exam: Exam;
  answers: Record<string, AnswerValue>;
  questionScores: Record<string, number>;
  questionFeedback?: Record<string, string>;
  aiDecisions?: Record<string, AiCheckDecision>;
  checkingMethods?: Record<string, AnswerCheckMethod>;
  needsManualReview?: boolean;
  answeredCount: number;
  obtainedMarks: number;
  isAutoSubmit: boolean;
  deadlineExpiredOnServer?: boolean;
}): Promise<AttemptStatus> {
  const { attempt, exam, isAutoSubmit, deadlineExpiredOnServer } = params;
  const targetStatus: AttemptStatus =
    params.needsManualReview
      ? 'PENDING_REVIEW'
      : isAutoSubmit
      ? 'AUTO_SUBMITTED'
      : 'SUBMITTED';

  const statusId = `${exam.id}_${attempt.uid}`;
  const percentage =
    attempt.totalMarks > 0
      ? Math.min(100, Math.round((params.obtainedMarks / attempt.totalMarks) * 1000) / 10)
      : 0;

  const cleanFeedbackMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.questionFeedback || {})) {
    if (v && v.trim()) {
      cleanFeedbackMap[k] = truncate(v, 300);
    }
  }

  try {
    const batch = writeBatch(db);
    if (deadlineExpiredOnServer) {
      // Strictly preserves already-saved answers when past deadlineAt
      batch.update(doc(db, 'examAttempts', attempt.id), {
        status: targetStatus,
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const attemptUpdate: Record<string, unknown> = {
        status: targetStatus,
        submittedAt: serverTimestamp(),
        answers: params.answers,
        questionScores: params.questionScores,
        questionFeedback: cleanFeedbackMap,
        answeredCount: params.answeredCount,
        obtainedMarks: params.obtainedMarks,
        percentage,
        updatedAt: serverTimestamp(),
      };
      if (params.aiDecisions && Object.keys(params.aiDecisions).length > 0) {
        attemptUpdate.aiDecisions = params.aiDecisions;
      }
      if (params.checkingMethods && Object.keys(params.checkingMethods).length > 0) {
        attemptUpdate.checkingMethods = params.checkingMethods;
      }
      batch.update(doc(db, 'examAttempts', attempt.id), attemptUpdate);
    }

    batch.update(doc(db, 'examUserStatus', statusId), {
      completed: true,
      latestAttemptId: attempt.id,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    if (targetStatus !== 'PENDING_REVIEW') {
      await recomputeAndSyncUserStats(attempt.uid);
    }
    return targetStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `examAttempts/${attempt.id}`);
  }
}

export async function finalizeAttemptWithAiResults(params: {
  attemptId: string;
  uid: string;
  totalMarks: number;
  status: 'SUBMITTED' | 'AUTO_SUBMITTED' | 'PENDING_REVIEW';
  questionScores: Record<string, number>;
  questionFeedback: Record<string, string>;
  aiDecisions: Record<string, AiCheckDecision>;
  checkingMethods: Record<string, AnswerCheckMethod>;
}): Promise<void> {
  const {
    attemptId,
    uid,
    totalMarks,
    status,
    questionScores,
    questionFeedback,
    aiDecisions,
    checkingMethods,
  } = params;

  const obtainedMarks = Object.values(questionScores).reduce((sum, s) => sum + (Number(s) || 0), 0);
  const clampedMarks = Math.max(0, Math.min(totalMarks, Math.round(obtainedMarks * 10) / 10));
  const percentage =
    totalMarks > 0
      ? Math.min(100, Math.round((clampedMarks / totalMarks) * 1000) / 10)
      : 0;

  const cleanFeedbackMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(questionFeedback)) {
    if (v && v.trim()) {
      cleanFeedbackMap[k] = truncate(v, 300);
    }
  }

  try {
    const attemptRef = doc(db, 'examAttempts', attemptId);
    const liveSnap = await getDocFromServer(attemptRef).catch(() => getDoc(attemptRef));
    if (liveSnap.exists() && (liveSnap.data() as ExamAttempt).status !== 'PENDING_REVIEW') {
      return;
    }

    const updatePayload: Record<string, unknown> = {
      status,
      questionScores,
      questionFeedback: cleanFeedbackMap,
      obtainedMarks: clampedMarks,
      percentage,
      updatedAt: serverTimestamp(),
    };
    if (Object.keys(aiDecisions).length > 0) {
      updatePayload.aiDecisions = aiDecisions;
    }
    if (Object.keys(checkingMethods).length > 0) {
      updatePayload.checkingMethods = checkingMethods;
    }

    await updateDoc(attemptRef, updatePayload);
    if (status !== 'PENDING_REVIEW') {
      await recomputeAndSyncUserStats(uid);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `examAttempts/${attemptId}`);
  }
}

export async function gradeSentenceAttempt(params: {
  attempt: ExamAttempt;
  questionScores: Record<string, number>;
  questionFeedback: Record<string, string>;
  aiDecisions?: Record<string, AiCheckDecision>;
  checkingMethods?: Record<string, AnswerCheckMethod>;
  adminFeedback: string;
  adminUid: string;
}): Promise<void> {
  const { attempt, questionScores, questionFeedback, aiDecisions, checkingMethods, adminFeedback, adminUid } = params;
  const obtainedMarks = Object.values(questionScores).reduce((sum, s) => sum + (Number(s) || 0), 0);
  const clampedMarks = Math.max(0, Math.min(attempt.totalMarks, Math.round(obtainedMarks * 10) / 10));
  const percentage = attempt.totalMarks > 0
    ? Math.min(100, Math.round((clampedMarks / attempt.totalMarks) * 1000) / 10)
    : 0;

  const cleanFeedbackMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(questionFeedback)) {
    cleanFeedbackMap[k] = truncate(v || '', 300);
  }

  const updatePayload: Record<string, unknown> = {
    status: 'GRADED',
    questionScores,
    questionFeedback: cleanFeedbackMap,
    obtainedMarks: clampedMarks,
    percentage,
    adminFeedback: truncate(adminFeedback, BLUEPRINT_LIMITS.ADMIN_FEEDBACK_MAX),
    gradedBy: adminUid,
    gradedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (aiDecisions && Object.keys(aiDecisions).length > 0) {
    updatePayload.aiDecisions = aiDecisions;
  }
  if (checkingMethods && Object.keys(checkingMethods).length > 0) {
    updatePayload.checkingMethods = checkingMethods;
  }

  const examLabel = attempt.examType === 'SENTENCE_MAKING' ? 'Sentence Making' : 'Translation';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'examAttempts', attempt.id), updatePayload);

    const notifId = safeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      targetUid: attempt.uid,
      title: truncate(`Grade Published: ${attempt.examTitle}`, BLUEPRINT_LIMITS.NOTIF_TITLE_MAX),
      message: truncate(
        `Your ${examLabel} exam was graded: ${clampedMarks}/${attempt.totalMarks} (${percentage}%).`,
        BLUEPRINT_LIMITS.NOTIF_MSG_MAX
      ),
      type: 'GRADE_PUBLISHED',
      linkView: 'attempts',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await recomputeAndSyncUserStats(attempt.uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `examAttempts/${attempt.id}`);
  }
}

export async function fetchExamSolutions(examId: string): Promise<ExamSolution | null> {
  try {
    const snap = await getDoc(doc(db, 'exams', examId, 'solutions', 'data'));
    return snap.exists() ? (snap.data() as ExamSolution) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `exams/${examId}/solutions/data`);
  }
}

export async function updateUserRoleOrApproval(params: {
  targetUser: UserProfile;
  role?: UserRole;
  approved?: boolean;
}): Promise<void> {
  const { targetUser, role, approved } = params;
  const userUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const lbUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (role !== undefined) {
    userUpdates.role = role;
    lbUpdates.role = role;
  }
  if (approved !== undefined) {
    userUpdates.approved = approved;
    lbUpdates.approved = approved;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), userUpdates);
    batch.update(doc(db, 'leaderboard', targetUser.uid), lbUpdates);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function removeUserAccount(targetUser: UserProfile): Promise<void> {
  if (targetUser.email.toLowerCase() === SUPER_ADMIN_EMAIL || targetUser.role === 'SUPER_ADMIN') {
    throw new Error('The protected Super Admin account cannot be removed.');
  }

  try {
    const [attemptsSnap, statusesSnap] = await Promise.all([
      getDocs(query(collection(db, 'examAttempts'), where('uid', '==', targetUser.uid))),
      getDocs(query(collection(db, 'examUserStatus'), where('uid', '==', targetUser.uid))),
    ]);

    const refsToDelete = [
      doc(db, 'users', targetUser.uid),
      doc(db, 'leaderboard', targetUser.uid),
      ...attemptsSnap.docs.map((d) => d.ref),
      ...statusesSnap.docs.map((d) => d.ref),
    ];

    const CHUNK_SIZE = 400;
    for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + CHUNK_SIZE)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${targetUser.uid}`);
  }
}

export async function inviteAdminEmail(email: string, adminUid: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    await setDoc(doc(db, 'adminInvites', emailLower), {
      email: emailLower,
      role: 'ADMIN',
      active: true,
      invitedBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminInvites/${emailLower}`);
  }
}

export async function toggleAdminInvite(emailId: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'adminInvites', emailId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminInvites/${emailId}`);
  }
}

export async function sendBroadcastNotification(params: {
  title: string;
  message: string;
  adminUid: string;
  targetUid?: string;
}): Promise<void> {
  const id = safeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      targetUid: params.targetUid || 'ALL',
      title: truncate(params.title, BLUEPRINT_LIMITS.NOTIF_TITLE_MAX),
      message: truncate(params.message, BLUEPRINT_LIMITS.NOTIF_MSG_MAX),
      type: 'ADMIN_NOTICE',
      linkView: 'dashboard',
      createdBy: params.adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationsRead(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastNotifReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function clearUserNotifications(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastNotifReadAt: serverTimestamp(),
      lastNotifClearedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function clearAllUsersNotifications(): Promise<number> {
  let notifsSnap;
  try {
    notifsSnap = await getDocs(collection(db, 'notifications'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }

  const docs = notifsSnap.docs;
  if (docs.length === 0) return 0;

  try {
    const CHUNK = 450;
    for (let i = 0; i < docs.length; i += CHUNK) {
      const wb = writeBatch(db);
      docs.slice(i, i + CHUNK).forEach((d) => wb.delete(d.ref));
      await wb.commit();
    }
    return docs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'notifications');
  }
}

export async function resetAllTestExamData(): Promise<{
  deletedAttempts: number;
  deletedStatuses: number;
  resetUsers: number;
}> {
  let attemptsSnap;
  try {
    attemptsSnap = await getDocs(collection(db, 'examAttempts'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'examAttempts');
  }

  let statusesSnap;
  try {
    statusesSnap = await getDocs(collection(db, 'examUserStatus'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'examUserStatus');
  }

  let usersSnap;
  try {
    usersSnap = await getDocs(collection(db, 'users'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }

  let lbSnap;
  try {
    lbSnap = await getDocs(collection(db, 'leaderboard'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard');
  }

  const CHUNK_SIZE = 380;

  try {
    for (let i = 0; i < attemptsSnap.docs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const d of attemptsSnap.docs.slice(i, i + CHUNK_SIZE)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'examAttempts');
  }

  try {
    for (let i = 0; i < statusesSnap.docs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const d of statusesSnap.docs.slice(i, i + CHUNK_SIZE)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'examUserStatus');
  }

  try {
    const userDocsToUpdate = usersSnap.docs.filter((d) => {
      const u = d.data() as UserProfile;
      return (
        (u.totalScore || 0) !== 0 ||
        (u.totalPossible || 0) !== 0 ||
        (u.completedExams || 0) !== 0 ||
        (u.highestPercentage || 0) !== 0 ||
        (u.averagePercentage || 0) !== 0
      );
    });
    for (let i = 0; i < userDocsToUpdate.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const d of userDocsToUpdate.slice(i, i + CHUNK_SIZE)) {
        batch.update(d.ref, {
          totalScore: 0,
          totalPossible: 0,
          completedExams: 0,
          highestPercentage: 0,
          averagePercentage: 0,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'users');
  }

  try {
    const currentWeekKey = getWeekKey();
    const currentMonthKey = getMonthKey();
    const lbExistingIds = new Set(lbSnap.docs.map((d) => d.id));
    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const lbOps: BatchOp[] = [];

    for (const d of usersSnap.docs) {
      const userData = d.data() as UserProfile;
      if (lbExistingIds.has(d.id)) {
        lbOps.push((b) =>
          b.update(doc(db, 'leaderboard', d.id), {
            totalScore: 0,
            totalPossible: 0,
            weeklyScore: 0,
            weeklyPossible: 0,
            monthlyScore: 0,
            monthlyPossible: 0,
            weekKey: currentWeekKey,
            monthKey: currentMonthKey,
            completedExams: 0,
            highestPercentage: 0,
            averagePercentage: 0,
            totalTimeSeconds: 0,
            weeklyTimeSeconds: 0,
            monthlyTimeSeconds: 0,
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        const lbPayload: Record<string, unknown> = {
          uid: userData.uid,
          displayName: truncate(userData.displayName || 'Learner', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
          role: userData.role,
          approved: userData.approved,
          totalScore: 0,
          totalPossible: 0,
          weeklyScore: 0,
          weeklyPossible: 0,
          monthlyScore: 0,
          monthlyPossible: 0,
          weekKey: currentWeekKey,
          monthKey: currentMonthKey,
          completedExams: 0,
          highestPercentage: 0,
          averagePercentage: 0,
          totalTimeSeconds: 0,
          weeklyTimeSeconds: 0,
          monthlyTimeSeconds: 0,
          updatedAt: serverTimestamp(),
        };
        if (userData.photoURL) {
          lbPayload.photoURL = truncate(userData.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX);
        }
        lbOps.push((b) => b.set(doc(db, 'leaderboard', d.id), lbPayload));
      }
    }

    for (let i = 0; i < lbOps.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const apply of lbOps.slice(i, i + CHUNK_SIZE)) {
        apply(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leaderboard');
  }

  return {
    deletedAttempts: attemptsSnap.size,
    deletedStatuses: statusesSnap.size,
    resetUsers: usersSnap.size,
  };
}

export async function seedStarterGermanBengaliContent(adminUid: string): Promise<{ batches: number; words: number }> {
  const week1Id = safeId('week_01');
  const week2Id = safeId('week_02');

  const week1Words = [
    {
      german: 'Hallo',
      bengali: 'হ্যালো',
      exampleSentence: 'Hallo, wie geht es dir heute?',
      exampleSentenceBn: 'হ্যালো, আজ তুমি কেমন আছো?',
      partOfSpeech: 'Phrase',
    },
    {
      german: 'Guten Morgen',
      bengali: 'সুপ্রভাত',
      exampleSentence: 'Guten Morgen, willkommen im Kurs.',
      exampleSentenceBn: 'সুপ্রভাত, কোর্সে স্বাগতম।',
      partOfSpeech: 'Phrase',
    },
    {
      german: 'Danke',
      bengali: 'ধন্যবাদ',
      exampleSentence: 'Danke für deine schnelle Hilfe.',
      exampleSentenceBn: 'তোমার দ্রুত সাহায্যের জন্য ধন্যবাদ।',
      partOfSpeech: 'Phrase',
    },
    {
      german: 'Bitte',
      bengali: 'দয়া করে',
      exampleSentence: 'Bitte sprechen Sie etwas langsamer.',
      exampleSentenceBn: 'দয়া করে একটু ধীরে কথা বলুন।',
      partOfSpeech: 'Phrase',
    },
    {
      german: 'das Buch',
      bengali: 'বই',
      exampleSentence: 'Ich lese jeden Abend das Buch.',
      exampleSentenceBn: 'আমি প্রতিদিন সন্ধ্যায় বইটি পড়ি।',
      partOfSpeech: 'Nomen',
    },
    {
      german: 'die Sprache',
      bengali: 'ভাষা',
      exampleSentence: 'Deutsch ist eine präzise Sprache.',
      exampleSentenceBn: 'জার্মান একটি সুনির্দিষ্ট ভাষা।',
      partOfSpeech: 'Nomen',
    },
    {
      german: 'lernen',
      bengali: 'শেখা',
      exampleSentence: 'Wir lernen zusammen neue Wörter.',
      exampleSentenceBn: 'আমরা একসাথে নতুন শব্দ শিখি।',
      partOfSpeech: 'Verb',
    },
    {
      german: 'verstehen',
      bengali: 'বোঝা',
      exampleSentence: 'Ich kann den Satz gut verstehen.',
      exampleSentenceBn: 'আমি বাক্যটি ভালোভাবে বুঝতে পারি।',
      partOfSpeech: 'Verb',
    },
  ];

  const week2Words = [
    {
      german: 'der Bahnhof',
      bengali: 'রেলস্টেশন',
      exampleSentence: 'Der Zug fährt vom Bahnhof ab.',
      exampleSentenceBn: 'ট্রেনটি রেলস্টেশন থেকে ছাড়ে।',
      partOfSpeech: 'Nomen',
    },
    {
      german: 'die Arbeit',
      bengali: 'কাজ',
      exampleSentence: 'Die Arbeit beginnt um neun Uhr.',
      exampleSentenceBn: 'কাজ সকাল নয়টায় শুরু হয়।',
      partOfSpeech: 'Nomen',
    },
    {
      german: 'das Wasser',
      bengali: 'পানি',
      exampleSentence: 'Ich trinke ein Glas Wasser.',
      exampleSentenceBn: 'আমি এক গ্লাস পানি পান করছি।',
      partOfSpeech: 'Nomen',
    },
    {
      german: 'schreiben',
      bengali: 'লেখা',
      exampleSentence: 'Bitte schreiben Sie eine Antwort.',
      exampleSentenceBn: 'দয়া করে একটি উত্তর লিখুন।',
      partOfSpeech: 'Verb',
    },
    {
      german: 'schnell',
      bengali: 'দ্রুত',
      exampleSentence: 'Der Expresszug ist sehr schnell.',
      exampleSentenceBn: 'এক্সপ্রেস ট্রেনটি খুব দ্রুত চলে।',
      partOfSpeech: 'Adjektiv',
    },
    {
      german: 'wichtig',
      bengali: 'গুরুত্বপূর্ণ',
      exampleSentence: 'Dieses Wort ist sehr wichtig.',
      exampleSentenceBn: 'এই শব্দটি খুবই গুরুত্বপূর্ণ।',
      partOfSpeech: 'Adjektiv',
    },
  ];

  const batch = writeBatch(db);
  batch.set(doc(db, 'vocabBatches', week1Id), {
    id: week1Id,
    weekNumber: 1,
    title: 'Week 01: Grüße & Grundlagen',
    description: 'Essential German greetings, nouns, and core learning verbs with Bengali meanings.',
    wordCount: week1Words.length,
    active: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'vocabBatches', week2Id), {
    id: week2Id,
    weekNumber: 2,
    title: 'Week 02: Alltag & Unterwegs',
    description: 'Daily life, travel, and work vocabulary for A1–A2 learners.',
    wordCount: week2Words.length,
    active: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const w of week1Words) {
    const wid = safeId('w');
    batch.set(doc(db, 'vocabulary', wid), {
      id: wid,
      german: w.german,
      bengali: w.bengali,
      normalizedGerman: normalizeGerman(w.german),
      batchId: week1Id,
      weekNumber: 1,
      partOfSpeech: w.partOfSpeech,
      exampleSentence: w.exampleSentence,
      exampleSentenceBn: w.exampleSentenceBn,
      active: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const w of week2Words) {
    const wid = safeId('w');
    batch.set(doc(db, 'vocabulary', wid), {
      id: wid,
      german: w.german,
      bengali: w.bengali,
      normalizedGerman: normalizeGerman(w.german),
      batchId: week2Id,
      weekNumber: 2,
      partOfSpeech: w.partOfSpeech,
      exampleSentence: w.exampleSentence,
      exampleSentenceBn: w.exampleSentenceBn,
      active: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { batches: 2, words: week1Words.length + week2Words.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vocabBatches');
  }
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<string> {
  const cleanName = truncate(displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }

  try {
    const userRef = doc(db, 'users', uid);
    const lbRef = doc(db, 'leaderboard', uid);
    const lbSnap = await getDoc(lbRef);

    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    if (lbSnap.exists()) {
      batch.update(lbRef, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return cleanName;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export function getLeaderboardDisplayName(entry: LeaderboardEntry): string {
  return entry.displayName || 'Learner';
}
