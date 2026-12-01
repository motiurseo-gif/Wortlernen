import { Timestamp } from 'firebase/firestore';

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'MEMBER';

export type ExamType =
  | 'MCQ'
  | 'TRANSLATION'
  | 'SPELLING'
  | 'FILL_BLANKS'
  | 'MATCHING'
  | 'SENTENCE_MAKING';

export type ExamDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type AttemptStatus =
  | 'RUNNING'
  | 'SUBMITTED'
  | 'AUTO_SUBMITTED'
  | 'PENDING_REVIEW'
  | 'GRADED';

export type AiCheckDecision = 'Correct' | 'Incorrect' | 'Review';

export type AnswerCheckMethod = 'EXACT' | 'ALTERNATIVE' | 'AI_SEMANTIC' | 'ADMIN';

export const SUPER_ADMIN_EMAIL = 'motiur.seo@gmail.com';

export const BLUEPRINT_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 160,
  PHOTO_URL_MAX: 500,
  BATCH_TITLE_MAX: 120,
  BATCH_DESC_MAX: 500,
  GERMAN_MAX: 160,
  BENGALI_MAX: 240,
  PART_OF_SPEECH_MAX: 40,
  EXAMPLE_SENTENCE_MAX: 300,
  EXAMPLE_SENTENCE_BN_MAX: 360,
  EXAM_TITLE_MAX: 140,
  EXAM_DESC_MAX: 600,
  EXAM_INSTRUCTIONS_MAX: 1200,
  ADMIN_FEEDBACK_MAX: 1000,
  NOTIF_TITLE_MAX: 140,
  NOTIF_MSG_MAX: 500,
} as const;

export interface ExamTypeMeta {
  type: ExamType;
  labelEn: string;
  labelDe: string;
  labelBn: string;
  description: string;
}

export const EXAM_TYPE_DEFAULTS: ExamTypeMeta[] = [
  {
    type: 'MCQ',
    labelEn: 'MCQ Exam',
    labelDe: 'Multiple-Choice-Test',
    labelBn: 'বহুনির্বাচনী পরীক্ষা',
    description: 'Four-option multiple choice mixing German-to-Bengali and Bengali-to-German.',
  },
  {
    type: 'TRANSLATION',
    labelEn: 'Translation Exam',
    labelDe: 'Übersetzungstest',
    labelBn: 'অনুবাদ পরীক্ষা',
    description: 'Translate words and phrases between German and Bengali with accepted variants.',
  },
  {
    type: 'SPELLING',
    labelEn: 'Spelling Exam',
    labelDe: 'Rechtschreibtest',
    labelBn: 'বানান পরীক্ষা',
    description: 'Write the exact German spelling including umlauts and Eszett from Bengali prompts.',
  },
  {
    type: 'FILL_BLANKS',
    labelEn: 'Fill in the Blanks',
    labelDe: 'Lückentext',
    labelBn: 'শূন্যস্থান পূরণ',
    description: 'Complete German sentences with the missing vocabulary word using Bengali context.',
  },
  {
    type: 'MATCHING',
    labelEn: 'Matching Exam',
    labelDe: 'Zuordnungstest',
    labelBn: 'শব্দ মিলানো পরীক্ষা',
    description: 'Pair German vocabulary terms with their corresponding Bengali meanings.',
  },
  {
    type: 'SENTENCE_MAKING',
    labelEn: 'Sentence Making',
    labelDe: 'Satzbildungstest',
    labelBn: 'বাক্য গঠন পরীক্ষা',
    description: 'Write original German sentences using target words; manually graded by Admin.',
  },
];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  approved: boolean;
  totalScore: number;
  totalPossible: number;
  completedExams: number;
  highestPercentage: number;
  averagePercentage: number;
  lastNotifReadAt?: Timestamp;
  lastNotifClearedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AdminInvite {
  email: string;
  role: 'ADMIN';
  active: boolean;
  invitedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  approved: boolean;
  totalScore: number;
  totalPossible: number;
  weeklyScore: number;
  weeklyPossible: number;
  monthlyScore: number;
  monthlyPossible: number;
  weekKey: string;
  monthKey: string;
  completedExams: number;
  highestPercentage: number;
  averagePercentage: number;
  totalTimeSeconds?: number;
  weeklyTimeSeconds?: number;
  monthlyTimeSeconds?: number;
  updatedAt: Timestamp;
}

export interface VocabBatch {
  id: string;
  weekNumber: number;
  title: string;
  description?: string;
  wordCount: number;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VocabularyWord {
  id: string;
  german: string;
  bengali: string;
  normalizedGerman: string;
  batchId: string;
  weekNumber: number;
  partOfSpeech?: string;
  exampleSentence?: string;
  exampleSentenceBn?: string;
  acceptedVariants?: string[];
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExamTypeConfig {
  type: ExamType;
  labelEn: string;
  labelDe: string;
  labelBn: string;
  description?: string;
  enabled: boolean;
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface MatchingItem {
  id: string;
  text: string;
}

export interface ExamQuestion {
  id: string;
  index: number;
  wordId: string;
  direction: 'DE_TO_BN' | 'BN_TO_DE' | 'SENTENCE' | 'MATCH';
  prompt: string;
  subPrompt?: string;
  options?: string[];
  leftItems?: MatchingItem[];
  rightItems?: MatchingItem[];
  points: number;
  answerHashes: string[];
}

export interface Exam {
  id: string;
  title: string;
  description?: string;
  instructions?: string;
  examType: ExamType;
  batchIds: string[];
  weekNumbers: number[];
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
  maxAttempts: number;
  published: boolean;
  enabled: boolean;
  allowAnswerReview: boolean;
  shuffleQuestions?: boolean;
  difficulty?: ExamDifficulty;
  availableFrom: Timestamp;
  availableUntil: Timestamp;
  questions: ExamQuestion[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExamSolution {
  examId: string;
  answers: Record<string, string | Record<string, string>>;
  updatedAt: Timestamp;
}

export interface ExamUserStatus {
  id: string;
  examId: string;
  uid: string;
  attemptsUsed: number;
  completed: boolean;
  latestAttemptId?: string;
  updatedAt: Timestamp;
}

export type AnswerValue = string | Record<string, string>;

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  uid: string;
  userName: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: Timestamp;
  deadlineAt: Timestamp;
  submittedAt?: Timestamp;
  answers: Record<string, AnswerValue>;
  questionScores: Record<string, number>;
  questionFeedback: Record<string, string>;
  aiDecisions?: Record<string, AiCheckDecision>;
  checkingMethods?: Record<string, AnswerCheckMethod>;
  answeredCount: number;
  totalQuestions: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  adminFeedback?: string;
  gradedBy?: string;
  gradedAt?: Timestamp;
  updatedAt: Timestamp;
}

export interface AppNotification {
  id: string;
  targetUid: string;
  title: string;
  message: string;
  type: 'EXAM_ENABLED' | 'GRADE_PUBLISHED' | 'ADMIN_NOTICE' | 'SYSTEM';
  linkView?: string;
  createdBy: string;
  createdAt: Timestamp;
}

export type AppView =
  | 'dashboard'
  | 'vocabulary'
  | 'exams'
  | 'leaderboard'
  | 'attempts'
  | 'admin';
