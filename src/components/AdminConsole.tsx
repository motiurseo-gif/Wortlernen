import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  Download,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  exportAttemptsCsv,
  extractAlternativeMeanings,
  formatCountdown,
  formatDurationSeconds,
  getDurationSeconds,
  getRankEmoji,
} from '../lib/utils';
import {
  AiExamGradeMode,
  AiGradeRequestItem,
  evaluateAnswersWithAi,
  warmUpAiBackend,
} from '../services/aiGradingService';
import {
  createExam,
  createVocabBatch,
  deleteExam,
  deleteExamAttempt,
  deleteVocabBatch,
  gradeSentenceAttempt,
  inviteAdminEmail,
  removeUserAccount,
  resetAllTestExamData,
  seedStarterGermanBengaliContent,
  sendBroadcastNotification,
  toggleAdminInvite,
  toggleExamFlag,
  toggleExamTypeConfig,
  updateExam,
  updateUserRoleOrApproval,
  updateVocabBatch,
} from '../services/firestoreService';
import {
  AiCheckDecision,
  AnswerCheckMethod,
  EXAM_TYPE_DEFAULTS,
  Exam,
  ExamAttempt,
  ExamDifficulty,
  ExamType,
  SUPER_ADMIN_EMAIL,
  UserProfile,
} from '../types';

type AdminTab = 'exams' | 'monitor' | 'grading' | 'vocabulary' | 'members';

interface AdminConsoleProps {
  preselectedBatchId?: string | null;
  onClearPreselectedBatch?: () => void;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  preselectedBatchId,
  onClearPreselectedBatch,
}) => {
  const { userProfile, isSuperAdmin } = useAuth();
  const {
    batches,
    vocabulary,
    examTypeConfigs,
    exams,
    allAttempts,
    allUsers,
    adminInvites,
  } = useData();

  const [activeTab, setActiveTab] = useState<AdminTab>('exams');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Exam Builder State
  const [examTitle, setExamTitle] = useState('');
  const [examDesc, setExamDesc] = useState('');
  const [examInstructions, setExamInstructions] = useState(
    'নির্ধারিত সময়ের মধ্যে মনোযোগ দিয়ে উত্তর দিন। একটি প্রশ্নের উত্তর লক হয়ে গেলে তা আর পরিবর্তন করা যাবে না; সাবমিট করলে বা সময় 00:00 হলে উত্তরপত্র স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।'
  );
  const [examType, setExamType] = useState<ExamType>('MCQ');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState(10);
  const [pointsPerQuestion, setPointsPerQuestion] = useState(2);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [published, setPublished] = useState(true);
  const [allowReview, setAllowReview] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [difficulty, setDifficulty] = useState<ExamDifficulty>('MEDIUM');
  const [windowHours, setWindowHours] = useState(72);
  const [creatingExam, setCreatingExam] = useState(false);
  const [batchDropdownOpen, setBatchDropdownOpen] = useState(false);
  const [manageExamsOpen, setManageExamsOpen] = useState(false);
  const [togglingModeType, setTogglingModeType] = useState<ExamType | null>(null);
  const [togglingExamKey, setTogglingExamKey] = useState<string | null>(null);
  const [manageExamFeedback, setManageExamFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const batchDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!batchDropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (batchDropdownRef.current && !batchDropdownRef.current.contains(e.target as Node)) {
        setBatchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [batchDropdownOpen]);

  // Weekly Batch State
  const [newWeekNum, setNewWeekNum] = useState(() => (batches.length ? batches[batches.length - 1].weekNumber + 1 : 1));
  const [newBatchTitle, setNewBatchTitle] = useState('');
  const [newBatchDesc, setNewBatchDesc] = useState('');
  const [confirmDeleteBatchId, setConfirmDeleteBatchId] = useState<string | null>(null);
  const [deletingBatchId, setDeletingBatchId] = useState<string | null>(null);

  // Edit Exam Modal State
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editExamType, setEditExamType] = useState<ExamType>('MCQ');
  const [editBatchIds, setEditBatchIds] = useState<string[]>([]);
  const [editQuestionCount, setEditQuestionCount] = useState(10);
  const [editPointsPerQuestion, setEditPointsPerQuestion] = useState(2);
  const [editDurationMinutes, setEditDurationMinutes] = useState(15);
  const [editWindowHours, setEditWindowHours] = useState(72);
  const [editPublished, setEditPublished] = useState(true);
  const [editAllowReview, setEditAllowReview] = useState(true);
  const [editShuffleQuestions, setEditShuffleQuestions] = useState(false);
  const [editDifficulty, setEditDifficulty] = useState<ExamDifficulty>('MEDIUM');
  const [editRegenerateQuestions, setEditRegenerateQuestions] = useState(false);
  const [editBatchDropdownOpen, setEditBatchDropdownOpen] = useState(false);
  const [savingEditExam, setSavingEditExam] = useState(false);

  // Sentence Grading State
  const [gradingAttempt, setGradingAttempt] = useState<ExamAttempt | null>(null);
  const [qScoresDraft, setQScoresDraft] = useState<Record<string, number>>({});
  const [qFeedbackDraft, setQFeedbackDraft] = useState<Record<string, string>>({});
  const [aiDecisionsDraft, setAiDecisionsDraft] = useState<Record<string, AiCheckDecision>>({});
  const [checkingMethodsDraft, setCheckingMethodsDraft] = useState<Record<string, AnswerCheckMethod>>({});
  const [overallFeedback, setOverallFeedback] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);
  const [runningAiCheck, setRunningAiCheck] = useState(false);
  const [publishingAiId, setPublishingAiId] = useState<string | null>(null);
  const [bulkPublishingAi, setBulkPublishingAi] = useState(false);

  // Members & Invites & Notice State
  const [inviteEmail, setInviteEmail] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  // Test Exam Data Reset State
  const [confirmResetTestData, setConfirmResetTestData] = useState(false);
  const [resettingTestData, setResettingTestData] = useState(false);
  const [deletingAttemptId, setDeletingAttemptId] = useState<string | null>(null);

  // Live Monitor Filter & Rank State
  const [monitorExamFilter, setMonitorExamFilter] = useState<string>('ALL');
  const [monitorSortByRank, setMonitorSortByRank] = useState<boolean>(true);

  useEffect(() => {
    if (!preselectedBatchId) return;
    setActiveTab('exams');
    setSelectedBatchIds([preselectedBatchId]);
    onClearPreselectedBatch?.();
  }, [preselectedBatchId, onClearPreselectedBatch]);

  const selectedBatchesVocabPool = useMemo(() => {
    if (selectedBatchIds.length === 0) return [];
    const set = new Set(selectedBatchIds);
    return vocabulary.filter((w) => w.active && set.has(w.batchId));
  }, [selectedBatchIds, vocabulary]);

  const pendingReviewAttempts = useMemo(
    () => allAttempts.filter((a) => a.status === 'PENDING_REVIEW'),
    [allAttempts]
  );

  const gradedManualAttempts = useMemo(
    () =>
      allAttempts.filter(
        (a) =>
          (a.examType === 'SENTENCE_MAKING' || a.examType === 'TRANSLATION') &&
          (a.status === 'GRADED' || a.status === 'SUBMITTED' || a.status === 'AUTO_SUBMITTED')
      ),
    [allAttempts]
  );

  const monitorAttempts = useMemo(() => {
    const base =
      monitorExamFilter === 'ALL'
        ? allAttempts
        : allAttempts.filter((a) => a.examId === monitorExamFilter);

    if (!monitorSortByRank) {
      return base.map((attempt) => ({
        attempt,
        rank: null as number | null,
        durationSec: getDurationSeconds(attempt.startedAt, attempt.submittedAt),
      }));
    }

    const sorted = [...base].sort((a, b) => {
      const aFinished = a.status !== 'RUNNING';
      const bFinished = b.status !== 'RUNNING';
      if (aFinished !== bFinished) return aFinished ? -1 : 1;

      const scoreDiff = b.obtainedMarks - a.obtainedMarks;
      if (scoreDiff !== 0) return scoreDiff;

      const pctDiff = b.percentage - a.percentage;
      if (pctDiff !== 0) return pctDiff;

      if (aFinished && bFinished) {
        const timeA = getDurationSeconds(a.startedAt, a.submittedAt) ?? Number.MAX_SAFE_INTEGER;
        const timeB = getDurationSeconds(b.startedAt, b.submittedAt) ?? Number.MAX_SAFE_INTEGER;
        if (timeA !== timeB) return timeA - timeB;
      }

      return (a.startedAt?.toMillis?.() || 0) - (b.startedAt?.toMillis?.() || 0);
    });

    let finishedRank = 0;
    return sorted.map((attempt) => {
      const isFinished = attempt.status !== 'RUNNING';
      if (isFinished) finishedRank += 1;
      return {
        attempt,
        rank: isFinished ? finishedRank : null,
        durationSec: getDurationSeconds(attempt.startedAt, attempt.submittedAt),
      };
    });
  }, [allAttempts, monitorExamFilter, monitorSortByRank]);

  const notify = (msg: string) => {
    setErrorBanner(null);
    setStatusBanner(msg);
  };

  const formatErrMessage = (err: unknown): string => {
    if (typeof err === 'string') return err;
    if (err instanceof Error) {
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.error) {
          return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
        }
      } catch {
        // plain error message
      }
      return err.message;
    }
    return 'Action failed.';
  };

  const fail = (err: unknown) => {
    setStatusBanner(null);
    setErrorBanner(formatErrMessage(err));
  };

  const handleToggleExamMode = async (meta: (typeof EXAM_TYPE_DEFAULTS)[number], enabled: boolean) => {
    if (!userProfile || togglingModeType) return;
    setTogglingModeType(meta.type);
    try {
      await toggleExamTypeConfig(meta.type, !enabled, userProfile.uid, examTypeConfigs[meta.type]);
      notify(`${meta.labelEn} switched ${!enabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      fail(err);
    } finally {
      setTogglingModeType(null);
    }
  };

  const handleToggleExamFlag = async (
    ex: Exam,
    field: 'enabled' | 'published' | 'allowAnswerReview',
    nextVal: boolean
  ) => {
    if (!userProfile || togglingExamKey) return;
    const key = `${ex.id}:${field}`;
    setTogglingExamKey(key);
    setManageExamFeedback(null);
    try {
      await toggleExamFlag(ex, field, nextVal, userProfile.uid);
      const msg =
        field === 'enabled'
          ? `Exam "${ex.title}" Start Lock switched ${nextVal ? 'ON (Unlocked)' : 'OFF (Locked)'}.`
          : field === 'published'
          ? `Exam "${ex.title}" ${nextVal ? 'Published to members' : 'moved to Draft'}.`
          : `Exam "${ex.title}" Review Key ${nextVal ? 'Allowed' : 'Hidden'}.`;
      notify(msg);
      setManageExamFeedback({ type: 'ok', text: msg });
    } catch (err) {
      const errMsg = formatErrMessage(err);
      fail(errMsg);
      setManageExamFeedback({ type: 'err', text: errMsg });
    } finally {
      setTogglingExamKey(null);
    }
  };

  const handleToggleBatchSelect = (id: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (selectedBatchIds.length === 0) {
      fail('Select at least one weekly batch to generate exam questions.');
      return;
    }
    if (selectedBatchesVocabPool.length === 0) {
      fail('Selected batches have no active vocabulary words.');
      return;
    }
    setCreatingExam(true);
    try {
      const selectedBatches = batches.filter((b) => selectedBatchIds.includes(b.id));
      const now = new Date();
      const until = new Date(now.getTime() + windowHours * 3600 * 1000);
      await createExam({
        title: examTitle,
        description: examDesc,
        instructions: examInstructions,
        examType,
        selectedBatches,
        vocabPool: selectedBatchesVocabPool,
        allVocabPool: vocabulary.filter((w) => w.active),
        questionCount,
        pointsPerQuestion,
        durationMinutes,
        maxAttempts: 1,
        published,
        allowAnswerReview: allowReview,
        shuffleQuestions,
        difficulty: examType === 'MCQ' ? difficulty : undefined,
        availableFrom: now,
        availableUntil: until,
        adminUid: userProfile.uid,
      });
      setExamTitle('');
      setExamDesc('');
      setBatchDropdownOpen(false);
      setManageExamsOpen(true);
      notify('Exam created with Start Lock OFF (Locked). Turn the Start switch ON when ready for members.');
    } catch (err) {
      fail(err);
    } finally {
      setCreatingExam(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    try {
      await createVocabBatch({
        weekNumber: newWeekNum,
        title: newBatchTitle || `Week ${String(newWeekNum).padStart(2, '0')}`,
        description: newBatchDesc,
        adminUid: userProfile.uid,
      });
      setNewBatchTitle('');
      setNewBatchDesc('');
      setNewWeekNum((n) => n + 1);
      notify('Weekly batch created. Add words to it from the Vocabulary (Word List) page.');
    } catch (err) {
      fail(err);
    }
  };

  const handleDeleteBatch = async (batchId: string, batchTitle: string) => {
    setDeletingBatchId(batchId);
    try {
      const res = await deleteVocabBatch(batchId);
      setConfirmDeleteBatchId(null);
      setSelectedBatchIds((prev) => prev.filter((id) => id !== batchId));
      notify(`Deleted batch "${batchTitle}" and ${res.deletedWords} word(s).`);
    } catch (err) {
      fail(err);
    } finally {
      setDeletingBatchId(null);
    }
  };

  const editBatchesVocabPool = useMemo(() => {
    if (editBatchIds.length === 0) return [];
    const set = new Set(editBatchIds);
    return vocabulary.filter((w) => w.active && set.has(w.batchId));
  }, [editBatchIds, vocabulary]);

  const openEditExam = (ex: Exam) => {
    const unitCount = Math.max(
      1,
      ex.questions.reduce((acc, q) => acc + (q.leftItems?.length || 1), 0)
    );
    const derivedPoints = Math.max(1, Math.round(ex.totalMarks / unitCount));
    const fromMs = ex.availableFrom?.toMillis?.() || Date.now();
    const untilMs = ex.availableUntil?.toMillis?.() || fromMs + 72 * 3600 * 1000;
    const derivedWindowHrs = Math.max(1, Math.round((untilMs - fromMs) / 3600000));

    setEditingExam(ex);
    setEditTitle(ex.title);
    setEditDesc(ex.description || '');
    setEditInstructions(ex.instructions || '');
    setEditExamType(ex.examType);
    setEditBatchIds([...ex.batchIds]);
    setEditQuestionCount(ex.questionCount);
    setEditPointsPerQuestion(derivedPoints);
    setEditDurationMinutes(ex.durationMinutes);
    setEditWindowHours(derivedWindowHrs);
    setEditPublished(ex.published);
    setEditAllowReview(ex.allowAnswerReview);
    setEditShuffleQuestions(Boolean(ex.shuffleQuestions));
    setEditDifficulty(ex.difficulty || 'MEDIUM');
    setEditRegenerateQuestions(false);
    setEditBatchDropdownOpen(false);
  };

  const handleSaveEditExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam) return;
    if (editBatchIds.length === 0) {
      fail('Select at least one weekly batch for this examination.');
      return;
    }

    const selectedBatches = batches.filter((b) => editBatchIds.includes(b.id));
    if (selectedBatches.length === 0) {
      fail('The selected weekly batches no longer exist. Please select valid batches.');
      return;
    }

    setSavingEditExam(true);
    try {
      const existingFromMs = editingExam.availableFrom?.toMillis?.() || Date.now();
      const baseFrom = new Date(existingFromMs);
      const nextUntil = new Date(existingFromMs + editWindowHours * 3600 * 1000);
      const now = new Date();
      const finalFrom = nextUntil.getTime() < now.getTime() ? now : baseFrom;
      const finalUntil =
        nextUntil.getTime() < now.getTime()
          ? new Date(now.getTime() + editWindowHours * 3600 * 1000)
          : nextUntil;

      await updateExam({
        existingExam: editingExam,
        title: editTitle,
        description: editDesc,
        instructions: editInstructions,
        examType: editExamType,
        selectedBatches,
        vocabPool: editBatchesVocabPool,
        allVocabPool: vocabulary.filter((w) => w.active),
        questionCount: editQuestionCount,
        pointsPerQuestion: editPointsPerQuestion,
        durationMinutes: editDurationMinutes,
        published: editPublished,
        allowAnswerReview: editAllowReview,
        shuffleQuestions: editShuffleQuestions,
        difficulty: editExamType === 'MCQ' ? editDifficulty : undefined,
        availableFrom: finalFrom,
        availableUntil: finalUntil,
        regenerateQuestions: editRegenerateQuestions,
      });
      setEditingExam(null);
      notify(`Updated examination "${editTitle}".`);
    } catch (err) {
      fail(err);
    } finally {
      setSavingEditExam(false);
    }
  };

  const handleResetTestData = async () => {
    setResettingTestData(true);
    try {
      const res = await resetAllTestExamData();
      setConfirmResetTestData(false);
      notify(
        `Reset complete: cleared ${res.deletedAttempts} exam attempts, ${res.deletedStatuses} status locks, and reset scores for ${res.resetUsers} users to 0.`
      );
    } catch (err) {
      fail(err);
    } finally {
      setResettingTestData(false);
    }
  };

  const handleDeleteAttempt = async (att: ExamAttempt) => {
    setDeletingAttemptId(att.id);
    try {
      await deleteExamAttempt(att);
      notify(`Removed attempt by ${att.userName} for "${att.examTitle}".`);
    } catch (err) {
      fail(err);
    } finally {
      setDeletingAttemptId(null);
    }
  };

  const handleJumpCreateExamFromBatch = (batchId: string) => {
    setSelectedBatchIds([batchId]);
    setActiveTab('exams');
    notify('Selected weekly batch in Exam Builder below.');
  };

  const handleSeedStarter = async () => {
    if (!userProfile) return;
    try {
      const res = await seedStarterGermanBengaliContent(userProfile.uid);
      notify(`Seeded ${res.batches} weekly batches and ${res.words} German-Bengali words.`);
    } catch (err) {
      fail(err);
    }
  };

  const openGradingAttempt = (att: ExamAttempt) => {
    warmUpAiBackend();
    const exam = exams.find((e) => e.id === att.examId);
    const initialScores: Record<string, number> = { ...att.questionScores };
    if (exam) {
      for (const q of exam.questions) {
        if (initialScores[q.id] === undefined) {
          initialScores[q.id] = 0;
        }
      }
    }
    setGradingAttempt(att);
    setQScoresDraft(initialScores);
    setQFeedbackDraft(att.questionFeedback || {});
    setAiDecisionsDraft(att.aiDecisions || {});
    setCheckingMethodsDraft(att.checkingMethods || {});
    setOverallFeedback(att.adminFeedback || '');
  };

  const handleRunAiAutoCheck = async () => {
    if (!gradingAttempt || runningAiCheck) return;
    const exam = exams.find((e) => e.id === gradingAttempt.examId);
    if (!exam) {
      fail(new Error('Exam definition not found for this attempt.'));
      return;
    }

    const requestItems: AiGradeRequestItem[] = [];
    for (const q of exam.questions) {
      const ans = gradingAttempt.answers[q.id];
      const text = typeof ans === 'string' ? ans.trim() : '';
      if (!text) continue;
      if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') continue;
      const currentMethod = checkingMethodsDraft[q.id] || gradingAttempt.checkingMethods?.[q.id];
      if (
        exam.examType === 'TRANSLATION' &&
        (currentMethod === 'EXACT' || currentMethod === 'ALTERNATIVE')
      ) {
        continue;
      }
      const word = vocabulary.find((w) => w.id === q.wordId);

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

    if (requestItems.length === 0) {
      notify('No written answers require AI evaluation in this submission.');
      return;
    }

    setRunningAiCheck(true);
    try {
      const { results, staticFallback } = await evaluateAnswersWithAi(requestItems);
      if (staticFallback) {
        fail(
          new Error(
            'AI backend server (/api/grade-answers) is not connected on this host. Run on AI Studio / Node server or configure VITE_API_BASE_URL.'
          )
        );
        return;
      }

      const qMap = new Map(exam.questions.map((q) => [q.id, q]));
      const nextScores = { ...qScoresDraft };
      const nextFeedback = { ...qFeedbackDraft };
      const nextDecisions = { ...aiDecisionsDraft };
      const nextMethods = { ...checkingMethodsDraft };

      for (const r of results) {
        const q = qMap.get(r.questionId);
        if (!q) continue;
        nextDecisions[q.id] = r.decision;
        nextMethods[q.id] = 'AI_SEMANTIC';
        nextFeedback[q.id] = r.reasonBn;
        const suggested = Math.round(q.points * r.scoreRatio * 2) / 2;
        nextScores[q.id] = Math.max(0, Math.min(q.points, suggested));
      }

      setQScoresDraft(nextScores);
      setQFeedbackDraft(nextFeedback);
      setAiDecisionsDraft(nextDecisions);
      setCheckingMethodsDraft(nextMethods);
      notify(`AI evaluated ${results.length} answer(s). Review the marks and click Publish Grade.`);
    } catch (err) {
      fail(err);
    } finally {
      setRunningAiCheck(false);
    }
  };

  const handlePublishGrade = async () => {
    if (!userProfile || !gradingAttempt) return;
    setSavingGrade(true);
    try {
      const exam = exams.find((e) => e.id === gradingAttempt.examId);
      const nextDecisions: Record<string, AiCheckDecision> = { ...aiDecisionsDraft };
      const nextMethods: Record<string, AnswerCheckMethod> = { ...checkingMethodsDraft };

      if (exam) {
        for (const q of exam.questions) {
          const score = Number(qScoresDraft[q.id] ?? 0);
          if (nextDecisions[q.id] === 'Review' || score !== (gradingAttempt.questionScores[q.id] ?? 0)) {
            nextDecisions[q.id] = score >= q.points ? 'Correct' : 'Incorrect';
            nextMethods[q.id] = 'ADMIN';
          }
        }
      }

      await gradeSentenceAttempt({
        attempt: gradingAttempt,
        questionScores: qScoresDraft,
        questionFeedback: qFeedbackDraft,
        aiDecisions: nextDecisions,
        checkingMethods: nextMethods,
        adminFeedback: overallFeedback,
        adminUid: userProfile.uid,
      });
      setGradingAttempt(null);
      notify(`Published grade for ${gradingAttempt.userName}.`);
    } catch (err) {
      fail(err);
    } finally {
      setSavingGrade(false);
    }
  };

  const evaluateAttemptWithAiAndPublish = async (
    att: ExamAttempt,
    customOverallFeedback?: string
  ): Promise<boolean> => {
    if (!userProfile) return false;
    const exam = exams.find((e) => e.id === att.examId);
    if (!exam) {
      throw new Error(`Exam definition not found for "${att.examTitle}".`);
    }
    if (exam.examType !== 'SENTENCE_MAKING' && exam.examType !== 'TRANSLATION') {
      return false;
    }

    const requestItems: AiGradeRequestItem[] = [];
    for (const q of exam.questions) {
      const ans = att.answers[q.id];
      const text = typeof ans === 'string' ? ans.trim() : '';
      if (!text) continue;
      const currentMethod = att.checkingMethods?.[q.id];
      if (
        exam.examType === 'TRANSLATION' &&
        (currentMethod === 'EXACT' || currentMethod === 'ALTERNATIVE')
      ) {
        continue;
      }
      const word = vocabulary.find((w) => w.id === q.wordId);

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

    const nextScores: Record<string, number> = { ...att.questionScores };
    const nextFeedback: Record<string, string> = { ...(att.questionFeedback || {}) };
    const nextDecisions: Record<string, AiCheckDecision> = { ...(att.aiDecisions || {}) };
    const nextMethods: Record<string, AnswerCheckMethod> = { ...(att.checkingMethods || {}) };

    if (requestItems.length > 0) {
      const { results, staticFallback } = await evaluateAnswersWithAi(requestItems);
      if (staticFallback) {
        throw new Error(
          'AI backend server (/api/grade-answers) is not connected on this host. Run on AI Studio / Node server or configure VITE_API_BASE_URL.'
        );
      }

      const qMap = new Map(exam.questions.map((q) => [q.id, q]));
      for (const r of results) {
        const q = qMap.get(r.questionId);
        if (!q) continue;
        nextDecisions[q.id] = r.decision;
        nextMethods[q.id] = 'AI_SEMANTIC';
        nextFeedback[q.id] = r.reasonBn;
        const suggested = Math.round(q.points * r.scoreRatio * 2) / 2;
        nextScores[q.id] = Math.max(0, Math.min(q.points, suggested));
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

    await gradeSentenceAttempt({
      attempt: att,
      questionScores: nextScores,
      questionFeedback: nextFeedback,
      aiDecisions: nextDecisions,
      checkingMethods: nextMethods,
      adminFeedback: (customOverallFeedback ?? att.adminFeedback ?? '').trim(),
      adminUid: userProfile.uid,
    });
    return true;
  };

  const handleAiCheckAndPublishSingle = async (att: ExamAttempt, fromModal = false) => {
    if (publishingAiId || bulkPublishingAi || savingGrade) return;
    warmUpAiBackend();
    setPublishingAiId(att.id);
    try {
      const ok = await evaluateAttemptWithAiAndPublish(
        att,
        fromModal ? overallFeedback : att.adminFeedback
      );
      if (ok) {
        if (fromModal) {
          setGradingAttempt(null);
        }
        notify(`AI reviewed and published grade for ${att.userName}.`);
      }
    } catch (err) {
      fail(err);
    } finally {
      setPublishingAiId(null);
    }
  };

  const handleAiCheckAndPublishAll = async () => {
    const eligible = pendingReviewAttempts.filter(
      (a) => a.examType === 'SENTENCE_MAKING' || a.examType === 'TRANSLATION'
    );
    if (eligible.length === 0 || bulkPublishingAi || publishingAiId) return;
    warmUpAiBackend();
    setBulkPublishingAi(true);
    let publishedCount = 0;
    try {
      for (const att of eligible) {
        const ok = await evaluateAttemptWithAiAndPublish(att, att.adminFeedback);
        if (ok) publishedCount += 1;
      }
      notify(`AI reviewed and published ${publishedCount} pending submission(s).`);
    } catch (err) {
      fail(err);
    } finally {
      setBulkPublishingAi(false);
    }
  };

  const handleInviteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    try {
      await inviteAdminEmail(inviteEmail, userProfile.uid);
      setInviteEmail('');
      notify('Admin allowlist invite saved.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSendNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    try {
      await sendBroadcastNotification({
        title: noticeTitle,
        message: noticeMessage,
        adminUid: userProfile.uid,
      });
      setNoticeTitle('');
      setNoticeMessage('');
      notify('Broadcast notification sent to all members.');
    } catch (err) {
      fail(err);
    }
  };

  const handleRemoveUser = async (targetUser: UserProfile) => {
    setRemovingUid(targetUser.uid);
    try {
      await removeUserAccount(targetUser);
      setConfirmRemoveUid(null);
      notify(`Removed user ${targetUser.displayName} (${targetUser.email}).`);
    } catch (err) {
      fail(err);
    } finally {
      setRemovingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs (wraps cleanly on mobile, zero horizontal sliding) */}
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-2.5 sm:p-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch gap-1.5">
          {(
            [
              { id: 'exams', label: 'Exam Controls & Builder', mobileLabel: 'Exam Controls' },
              {
                id: 'monitor',
                label: `Live Monitor (${allAttempts.filter((a) => a.status === 'RUNNING').length})`,
                mobileLabel: `Live (${allAttempts.filter((a) => a.status === 'RUNNING').length})`,
              },
              {
                id: 'grading',
                label: `Grading & AI Review (${pendingReviewAttempts.length})`,
                mobileLabel: `Review (${pendingReviewAttempts.length})`,
              },
              { id: 'vocabulary', label: 'Weekly Batches', mobileLabel: 'Batches' },
              {
                id: 'members',
                label: `Members & Invites (${allUsers.length})`,
                mobileLabel: `Members (${allUsers.length})`,
              },
            ] as const
          ).map((tab, idx) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-3 sm:px-4 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer text-center ${
                idx === 4 ? 'col-span-2 sm:col-span-1' : ''
              } ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 bg-[#f0fdf9]/80 sm:bg-transparent dark:bg-[#07111a]/70 sm:dark:bg-transparent hover:bg-teal-50 dark:hover:bg-[#132738]'
              }`}
            >
              <span className="sm:hidden">{tab.mobileLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </section>

      {statusBanner && (
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{statusBanner}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Exam Controls & Builder */}
      {activeTab === 'exams' && (
        <div className="space-y-6">
          {/* Six Global Exam Mode ON/OFF Switches */}
          <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Global Exam Mode Switches (6 Independent Modes)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
              Turning a mode OFF immediately locks all exams of that type across UI and Firestore Security Rules.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {EXAM_TYPE_DEFAULTS.map((meta) => {
                const cfg = examTypeConfigs[meta.type];
                const enabled = cfg?.enabled ?? true;
                return (
                  <div
                    key={meta.type}
                    className="p-4 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/80 dark:bg-[#07111a]/70 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {meta.labelEn}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bengali truncate">
                        {meta.labelDe} · {meta.labelBn}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingModeType === meta.type}
                      onClick={() => handleToggleExamMode(meta, enabled)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                        enabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-200 dark:bg-[#132738] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {togglingModeType === meta.type ? '...' : enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Create Exam Form */}
          <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Create New Examination
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Combines one or more Weekly Vocabulary Batches. New exams always default to Start Lock OFF.
                </p>
              </div>
              {batches.length === 0 && (
                <button
                  type="button"
                  onClick={handleSeedStarter}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#14b8a6]/15 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Load Starter Week 01–02 Vocab
                </button>
              )}
            </div>

            <form onSubmit={handleCreateExam} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Exam Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="e.g. Week 01–02 Vocabulary Mastery Test"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Examination Mode
                  </label>
                  <select
                    value={examType}
                    onChange={(e) => setExamType(e.target.value as ExamType)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  >
                    {EXAM_TYPE_DEFAULTS.map((m) => (
                      <option key={m.type} value={m.type}>
                        {m.labelEn} — {m.labelDe}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {examType === 'MCQ' && (
                <div className="p-3.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-bengali">
                      MCQ Difficulty Level (প্রশ্নের কঠিনতার মান)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'EASY', label: 'Easy (সহজ)' },
                          { id: 'MEDIUM', label: 'Medium (মাঝারি)' },
                          { id: 'HARD', label: 'Hard (কঠিন)' },
                        ] as const
                      ).map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setDifficulty(lvl.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer font-bengali ${
                            difficulty === lvl.id
                              ? 'bg-[#0f766e] text-white border-[#0f766e] dark:bg-[#14b8a6] dark:text-[#07111a] dark:border-[#14b8a6]'
                              : 'bg-white dark:bg-[#0c1a27] text-slate-700 dark:text-slate-300 border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50 dark:hover:bg-[#132738]'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bengali">
                    {difficulty === 'EASY'
                      ? 'Easy: একই ক্যাটাগরি বা কাছাকাছি গ্রুপ থেকে তুলনামূলক সহজ অপশন।'
                      : difficulty === 'HARD'
                      ? 'Hard: একই সাব-ক্যাটাগরির অত্যন্ত কাছাকাছি অর্থ, বানান ও আর্টিকেলযুক্ত বিভ্রান্তিকর অপশন।'
                      : 'Medium: একই ক্যাটাগরির বিভ্রান্তিকর অপশন (প্রতিটি অপশনই সমগোত্রীয় জার্মান শব্দ থেকে)।'}
                  </p>
                </div>
              )}

              <div ref={batchDropdownRef} className="relative">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Weekly Vocabulary Batches ({selectedBatchesVocabPool.length} active words selected)
                </label>
                {batches.length === 0 ? (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    No weekly batches exist yet. Create a batch in the Vocabulary tab or click Load Starter Vocab above.
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setBatchDropdownOpen((v) => !v)}
                      aria-expanded={batchDropdownOpen}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-left flex items-center justify-between gap-2 hover:border-[#0d9488] dark:hover:border-[#14b8a6] cursor-pointer"
                    >
                      <span
                        className={`truncate ${
                          selectedBatchIds.length === 0
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100 font-medium'
                        }`}
                      >
                        {selectedBatchIds.length === 0
                          ? 'Click to select weekly vocabulary batches...'
                          : batches
                              .filter((b) => selectedBatchIds.includes(b.id))
                              .map((b) => `W${String(b.weekNumber).padStart(2, '0')}: ${b.title} (${b.wordCount})`)
                              .join(', ')}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          batchDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {batchDropdownOpen && (
                      <div className="mt-1.5 rounded-xl border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#0c1a27] shadow-lg overflow-hidden">
                        <div className="px-3 py-2 border-b border-[#e2f4ee] dark:border-[#183044] flex items-center justify-between text-xs bg-[#f0fdf9] dark:bg-[#07111a]">
                          <span className="text-slate-500 dark:text-slate-400 font-medium">
                            {selectedBatchIds.length} of {batches.length} batches selected
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setSelectedBatchIds(batches.map((b) => b.id))}
                              className="text-[#0f766e] dark:text-[#14b8a6] font-medium hover:underline cursor-pointer"
                            >
                              Select All
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedBatchIds([])}
                              className="text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              onClick={() => setBatchDropdownOpen(false)}
                              className="px-2.5 py-0.5 rounded bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white font-medium cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                          {batches.map((b) => {
                            const active = selectedBatchIds.includes(b.id);
                            return (
                              <label
                                key={b.id}
                                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={() => handleToggleBatchSelect(b.id)}
                                    className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6] shrink-0"
                                  />
                                  <span className="font-medium truncate">
                                    Week {String(b.weekNumber).padStart(2, '0')} — {b.title}
                                  </span>
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                                  {b.wordCount} words
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Questions (1–200)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Marks / Word
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={pointsPerQuestion}
                    onChange={(e) => setPointsPerQuestion(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Window (hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={windowHours}
                    onChange={(e) => setWindowHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Strict Single-Attempt Policy: Each member can submit each exam once only (no retakes, and answers lock sequentially).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={examDesc}
                    onChange={(e) => setExamDesc(e.target.value)}
                    placeholder="Short overview shown on exam cards"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Instructions
                  </label>
                  <input
                    type="text"
                    maxLength={1200}
                    value={examInstructions}
                    onChange={(e) => setExamInstructions(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-5 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={published}
                      onChange={(e) => setPublished(e.target.checked)}
                      className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                    />
                    Publish exam card to members (still Locked until Start is ON)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowReview}
                      onChange={(e) => setAllowReview(e.target.checked)}
                      className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                    />
                    Allow post-submission answer key review
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-bengali">
                    <input
                      type="checkbox"
                      checked={shuffleQuestions}
                      onChange={(e) => setShuffleQuestions(e.target.checked)}
                      className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                    />
                    Shuffle questions per student (টিক দিলে সবার কাছে আলাদা সিরিয়ালে প্রশ্ন যাবে; না দিলে সবার কাছে একই সিরিয়াল থাকবে)
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={creatingExam || batches.length === 0}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-50 cursor-pointer shadow-xs transition-all"
                >
                  <Plus className="w-4 h-4" />
                  {creatingExam ? 'Creating...' : 'Create Exam (Starts Locked)'}
                </button>
              </div>
            </form>
          </section>

          {/* Existing Exams Collapsible Dropdown / Table / Mobile Cards */}
          <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
            <div
              className={`px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                manageExamsOpen ? 'border-b border-[#cfeae2] dark:border-[#183044]' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setManageExamsOpen((v) => !v)}
                aria-expanded={manageExamsOpen}
                className="flex items-center justify-between sm:justify-start gap-3 text-left cursor-pointer group flex-1 min-w-0"
              >
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0f766e] dark:group-hover:text-[#14b8a6] transition-colors">
                    Manage Examinations ({exams.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {manageExamsOpen
                      ? 'Click to collapse created examinations'
                      : 'Click here to view and manage created examinations'}
                  </p>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 group-hover:text-[#0f766e] dark:group-hover:text-[#14b8a6] shrink-0 transition-transform ${
                    manageExamsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => exportAttemptsCsv(allAttempts, 'wortlernen_all_results')}
                disabled={allAttempts.length === 0}
                className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export All Results CSV
              </button>
            </div>

            {manageExamsOpen && (
              <>
              {manageExamFeedback && (
                <div
                  className={`mx-4 sm:mx-6 mt-4 p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                    manageExamFeedback.type === 'ok'
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <span>{manageExamFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setManageExamFeedback(null)}
                    className="underline cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {exams.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No examinations created yet.
                </div>
              ) : (
                <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                  {exams.map((ex) => {
                    const exAttempts = allAttempts.filter((a) => a.examId === ex.id);
                    return (
                      <div key={ex.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                              {ex.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {ex.examType.replace('_', ' ')}
                              {ex.examType === 'MCQ' && ex.difficulty ? ` (${ex.difficulty})` : ''} · {ex.durationMinutes} min · {ex.totalMarks} marks · {exAttempts.length} attempts
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={togglingExamKey === `${ex.id}:enabled`}
                            onClick={() => handleToggleExamFlag(ex, 'enabled', !ex.enabled)}
                            className={`col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-60 ${
                              ex.enabled
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {ex.enabled ? <Play className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {togglingExamKey === `${ex.id}:enabled`
                              ? 'Updating...'
                              : ex.enabled
                              ? 'Exam Start: ON (Unlocked)'
                              : 'Exam Start: OFF (Locked)'}
                          </button>

                          <button
                            type="button"
                            disabled={togglingExamKey === `${ex.id}:published`}
                            onClick={() => handleToggleExamFlag(ex, 'published', !ex.published)}
                            className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-60 ${
                              ex.published
                                ? 'bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                                : 'bg-slate-100 dark:bg-[#132738] text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {togglingExamKey === `${ex.id}:published`
                              ? 'Saving...'
                              : ex.published
                              ? 'Published'
                              : 'Draft'}
                          </button>

                          <button
                            type="button"
                            disabled={togglingExamKey === `${ex.id}:allowAnswerReview`}
                            onClick={() => handleToggleExamFlag(ex, 'allowAnswerReview', !ex.allowAnswerReview)}
                            className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer disabled:opacity-60"
                          >
                            Key: {ex.allowAnswerReview ? 'Allowed' : 'Hidden'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditExam(ex)}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#14b8a6]/15 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit Exam
                          </button>

                          <button
                            type="button"
                            disabled={exAttempts.length === 0}
                            onClick={() => exportAttemptsCsv(exAttempts, ex.id)}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Export CSV
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              deleteExam(ex.id)
                                .then(() => notify('Exam deleted.'))
                                .catch(fail)
                            }
                            className="col-span-2 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-5">Exam Title</th>
                        <th className="py-3 px-5">Mode</th>
                        <th className="py-3 px-5">Published</th>
                        <th className="py-3 px-5">Start Exam Lock</th>
                        <th className="py-3 px-5">Review Key</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                      {exams.map((ex) => {
                        const exAttempts = allAttempts.filter((a) => a.examId === ex.id);
                        return (
                          <tr key={ex.id} className="hover:bg-teal-50/40 dark:hover:bg-[#102233]/50">
                            <td className="py-3.5 px-5">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {ex.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {ex.durationMinutes} min · {ex.totalMarks} marks · {exAttempts.length} attempts
                              </p>
                            </td>
                            <td className="py-3.5 px-5 text-xs text-slate-600 dark:text-slate-300">
                              {ex.examType.replace('_', ' ')}
                              {ex.examType === 'MCQ' && ex.difficulty ? ` · ${ex.difficulty}` : ''}
                            </td>
                            <td className="py-3.5 px-5">
                              <button
                                type="button"
                                disabled={togglingExamKey === `${ex.id}:published`}
                                onClick={() => handleToggleExamFlag(ex, 'published', !ex.published)}
                                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer disabled:opacity-60 ${
                                  ex.published
                                    ? 'bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                                    : 'bg-slate-100 dark:bg-[#132738] text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {togglingExamKey === `${ex.id}:published`
                                  ? 'Saving...'
                                  : ex.published
                                  ? 'Published'
                                  : 'Draft'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5">
                              <button
                                type="button"
                                disabled={togglingExamKey === `${ex.id}:enabled`}
                                onClick={() => handleToggleExamFlag(ex, 'enabled', !ex.enabled)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-60 ${
                                  ex.enabled
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {ex.enabled ? <Play className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                {togglingExamKey === `${ex.id}:enabled`
                                  ? 'Updating...'
                                  : ex.enabled
                                  ? 'ON (Unlocked)'
                                  : 'OFF (Locked)'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5">
                              <button
                                type="button"
                                disabled={togglingExamKey === `${ex.id}:allowAnswerReview`}
                                onClick={() => handleToggleExamFlag(ex, 'allowAnswerReview', !ex.allowAnswerReview)}
                                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer disabled:opacity-60"
                              >
                                {ex.allowAnswerReview ? 'Allowed' : 'Hidden'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditExam(ex)}
                                  title="Edit exam"
                                  className="p-2 rounded-lg text-slate-500 hover:text-[#0f766e] dark:hover:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#14b8a6]/15 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={exAttempts.length === 0}
                                  onClick={() => exportAttemptsCsv(exAttempts, ex.id)}
                                  title="Export exam CSV"
                                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-teal-50/70 dark:hover:bg-[#132738] disabled:opacity-40 cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteExam(ex.id)
                                      .then(() => notify('Exam deleted.'))
                                      .catch(fail)
                                  }
                                  title="Delete exam"
                                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
              )}
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Live Exam Monitor */}
      {activeTab === 'monitor' && (
        <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-[#cfeae2] dark:border-[#183044] flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Live Exam Monitor ({monitorAttempts.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {monitorSortByRank
                    ? 'Ranked by highest score, then fastest submission time'
                    : 'Real-time stream of member progress, completion duration, and live marks'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportAttemptsCsv(
                      monitorAttempts.map((item) => item.attempt),
                      monitorExamFilter === 'ALL' ? 'wortlernen_monitor' : `wortlernen_${monitorExamFilter}`
                    )
                  }
                  disabled={monitorAttempts.length === 0}
                  className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>

                {confirmResetTestData ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={resettingTestData}
                      onClick={handleResetTestData}
                      className="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                    >
                      {resettingTestData ? 'Resetting...' : 'Confirm Reset All'}
                    </button>
                    <button
                      type="button"
                      disabled={resettingTestData}
                      onClick={() => setConfirmResetTestData(false)}
                      className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetTestData(true)}
                    className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Test Exam Data
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <select
                value={monitorExamFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setMonitorExamFilter(val);
                  if (val !== 'ALL') setMonitorSortByRank(true);
                }}
                aria-label="Filter monitor by examination"
                className="w-full sm:w-72 px-3 py-2 text-xs rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
              >
                <option value="ALL">All Examinations ({allAttempts.length} attempts)</option>
                {exams.map((ex) => {
                  const count = allAttempts.filter((a) => a.examId === ex.id).length;
                  return (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({count})
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                onClick={() => setMonitorSortByRank((v) => !v)}
                className={`w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  monitorSortByRank
                    ? 'border-[#0d9488] dark:border-[#14b8a6] bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                    : 'border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                }`}
              >
                <span>{monitorSortByRank ? 'Rank by Score & Time: ON' : 'Rank by Score & Time: OFF'}</span>
              </button>
            </div>
          </div>

          {monitorAttempts.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {allAttempts.length === 0
                ? 'No exam attempts recorded yet.'
                : 'No attempts recorded for this examination yet.'}
            </div>
          ) : (
            <>
              {/* Mobile Monitor Cards */}
              <div className="md:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                {monitorAttempts.map(({ attempt: att, rank, durationSec }) => {
                  const deadlineMs = att.deadlineAt?.toMillis?.() || 0;
                  const leftMs = Math.max(0, deadlineMs - Date.now());
                  const durationTaken = durationSec !== null ? formatDurationSeconds(durationSec) : null;
                  return (
                    <div key={att.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {monitorSortByRank && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#0f766e] dark:text-[#14b8a6] bg-teal-50 dark:bg-[#14b8a6]/15 px-2 py-0.5 rounded shrink-0 mt-0.5">
                              {rank ? (
                                <>
                                  <span aria-hidden="true">{getRankEmoji(rank)}</span>
                                  <span>#{rank}</span>
                                </>
                              ) : (
                                '—'
                              )}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {att.userName}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                              {att.examTitle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            att.status === 'RUNNING'
                              ? 'text-[#0f766e] dark:text-[#14b8a6]'
                              : att.status === 'PENDING_REVIEW'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {att.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {att.answeredCount}/{att.totalQuestions} answered ·{' '}
                          {att.status === 'RUNNING'
                            ? `${formatCountdown(leftMs)} left`
                            : durationTaken
                            ? `Time: ${durationTaken}`
                            : 'Completed'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {att.obtainedMarks}/{att.totalMarks} ({att.percentage}%)
                          </span>
                          <button
                            type="button"
                            disabled={deletingAttemptId === att.id}
                            onClick={() => handleDeleteAttempt(att)}
                            title="Delete this exam attempt"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {monitorSortByRank && <th className="py-3 px-5">Rank</th>}
                      <th className="py-3 px-5">Member</th>
                      <th className="py-3 px-5">Examination</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Progress</th>
                      <th className="py-3 px-5">Start / Time Taken</th>
                      <th className="py-3 px-5 text-right">Live Marks</th>
                      <th className="py-3 px-5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                    {monitorAttempts.map(({ attempt: att, rank, durationSec }) => {
                      const deadlineMs = att.deadlineAt?.toMillis?.() || 0;
                      const leftMs = Math.max(0, deadlineMs - Date.now());
                      const durationTaken = durationSec !== null ? formatDurationSeconds(durationSec) : null;
                      return (
                        <tr key={att.id} className="hover:bg-teal-50/40 dark:hover:bg-[#102233]/50">
                          {monitorSortByRank && (
                            <td className="py-3.5 px-5 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {rank ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span aria-hidden="true">{getRankEmoji(rank)}</span>
                                  <span>#{rank}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 font-normal">—</span>
                              )}
                            </td>
                          )}
                          <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-slate-100">
                            {att.userName}
                          </td>
                          <td className="py-3.5 px-5">
                            <p className="text-slate-800 dark:text-slate-200">{att.examTitle}</p>
                            <p className="text-xs text-slate-400">{att.examType.replace('_', ' ')}</p>
                          </td>
                          <td className="py-3.5 px-5 text-xs font-medium">
                            <span
                              className={
                                att.status === 'RUNNING'
                                  ? 'text-[#0f766e] dark:text-[#14b8a6]'
                                  : att.status === 'PENDING_REVIEW'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }
                            >
                              {att.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs">
                            {att.answeredCount}/{att.totalQuestions}
                          </td>
                          <td className="py-3.5 px-5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {att.startedAt?.toDate ? att.startedAt.toDate().toLocaleTimeString() : '—'}
                            {att.status === 'RUNNING' ? (
                              <span className="ml-2 font-mono text-[#0f766e] dark:text-[#14b8a6]">
                                ({formatCountdown(leftMs)} left)
                              </span>
                            ) : durationTaken ? (
                              <span className="ml-2 font-mono font-semibold text-slate-700 dark:text-slate-200">
                                · {durationTaken}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold">
                            {att.obtainedMarks}/{att.totalMarks} ({att.percentage}%)
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              disabled={deletingAttemptId === att.id}
                              onClick={() => handleDeleteAttempt(att)}
                              title="Delete attempt"
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 3: Manual & AI Review Queue */}
      {activeTab === 'grading' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Grading &amp; AI Review Queue ({pendingReviewAttempts.length} Pending)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Let AI review &amp; publish pending exams in one click, or manually inspect marks before publishing.
                </p>
              </div>
              {pendingReviewAttempts.some(
                (a) => a.examType === 'SENTENCE_MAKING' || a.examType === 'TRANSLATION'
              ) && (
                <button
                  type="button"
                  disabled={bulkPublishingAi || Boolean(publishingAiId)}
                  onClick={handleAiCheckAndPublishAll}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer shrink-0 shadow-xs transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {bulkPublishingAi ? 'AI Reviewing & Publishing...' : 'AI Check & Publish All'}
                </button>
              )}
            </div>

            {pendingReviewAttempts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No submissions are currently waiting for manual or AI review.
              </p>
            ) : (
              <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                {pendingReviewAttempts.map((att) => {
                  const reviewFlagCount = Object.values(att.aiDecisions || {}).filter(
                    (d) => d === 'Review'
                  ).length;
                  const canAiPublish =
                    att.examType === 'SENTENCE_MAKING' || att.examType === 'TRANSLATION';
                  const isPublishingThis = publishingAiId === att.id;
                  return (
                    <div key={att.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {att.userName} — {att.examTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {att.examType.replace('_', ' ')} · {att.answeredCount}/{att.totalQuestions} answered
                          {reviewFlagCount > 0 ? ` · ${reviewFlagCount} AI Review item(s)` : ''} ·{' '}
                          {att.submittedAt?.toDate ? att.submittedAt.toDate().toLocaleString() : 'Just now'}
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        {canAiPublish && (
                          <button
                            type="button"
                            disabled={isPublishingThis || bulkPublishingAi}
                            onClick={() => handleAiCheckAndPublishSingle(att)}
                            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer shrink-0 shadow-xs transition-all"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isPublishingThis ? 'AI Publishing...' : 'AI Check & Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openGradingAttempt(att)}
                          className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer shrink-0 transition-all"
                        >
                          Review &amp; Grade
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {gradedManualAttempts.length > 0 && (
            <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Recently Graded / Reviewed Exams
              </h3>
              <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                {gradedManualAttempts.slice(0, 10).map((att) => (
                  <div key={att.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {att.userName}
                      </span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">· {att.examTitle}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        {att.obtainedMarks}/{att.totalMarks} ({att.percentage}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => openGradingAttempt(att)}
                        className="text-[#0f766e] dark:text-[#14b8a6] hover:underline cursor-pointer"
                      >
                        Edit Grade
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: Weekly Batches Only */}
      {activeTab === 'vocabulary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5">
            <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Create Weekly Batch
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Create weekly batches here, then add words from the Word List page.
                  </p>
                </div>
                {batches.length === 0 && (
                  <button
                    type="button"
                    onClick={handleSeedStarter}
                    className="text-xs font-medium text-[#0f766e] dark:text-[#14b8a6] hover:underline cursor-pointer shrink-0"
                  >
                    Load Starter W01–W02
                  </button>
                )}
              </div>
              <form onSubmit={handleCreateBatch} className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Week #
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={520}
                      required
                      value={newWeekNum}
                      onChange={(e) => setNewWeekNum(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Batch Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={newBatchTitle}
                      onChange={(e) => setNewBatchTitle(e.target.value)}
                      placeholder="e.g. Week 03: Reisen & Stadt"
                      className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={newBatchDesc}
                    onChange={(e) => setNewBatchDesc(e.target.value)}
                    placeholder="Topics covered in this week"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] py-2.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer shadow-xs transition-all"
                >
                  Create Weekly Batch
                </button>
              </form>
            </div>
          </section>

          <section className="lg:col-span-7 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Existing Weekly Batches ({batches.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  To add German–Bengali words into any batch below, open Vocabulary → Word List and choose the batch from the dropdown.
                </p>
              </div>
            </div>

            {batches.length === 0 ? (
              <div className="p-8 rounded-lg border border-dashed border-[#cfeae2] dark:border-[#183044] text-center text-xs text-slate-500 dark:text-slate-400">
                No weekly batches created yet. Use the form on the left to create Week 01.
              </div>
            ) : (
              <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                {batches.map((b) => {
                  const isConfirmingDelete = confirmDeleteBatchId === b.id;
                  const isDeleting = deletingBatchId === b.id;
                  return (
                    <div key={b.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          W{String(b.weekNumber).padStart(2, '0')} — {b.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {b.wordCount} words{b.description ? ` · ${b.description}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={b.wordCount === 0}
                          onClick={() => handleJumpCreateExamFromBatch(b.id)}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#14b8a6]/15 disabled:opacity-40 cursor-pointer"
                        >
                          Create Exam
                        </button>
                        <button
                          type="button"
                          onClick={() => updateVocabBatch(b.id, { active: !b.active }).catch(fail)}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                            b.active
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-[#132738] text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {b.active ? 'Active' : 'Hidden'}
                        </button>
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteBatch(b.id, b.title)}
                              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteBatchId(null)}
                              className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBatchId(b.id)}
                            title="Delete weekly batch and its words"
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: Members, Invites & Broadcast */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Admin Invite Allowlist */}
            <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0f766e] dark:text-[#14b8a6]" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pre-Assign Admin Invite Allowlist
                </h2>
              </div>
              <form onSubmit={handleInviteAdmin} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@example.com"
                  className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer whitespace-nowrap shadow-xs transition-all"
                >
                  Invite Admin
                </button>
              </form>
              <div className="divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                {adminInvites.map((inv) => (
                  <div key={inv.email} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-800 dark:text-slate-200 truncate">{inv.email}</span>
                    <button
                      type="button"
                      onClick={() => toggleAdminInvite(inv.email, !inv.active).catch(fail)}
                      className={`min-h-[34px] px-3 py-1 rounded font-medium cursor-pointer shrink-0 ${
                        inv.active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-[#132738] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {inv.active ? 'Active' : 'Revoked'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Broadcast Notification */}
            <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0f766e] dark:text-[#14b8a6]" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Broadcast Notification to All Members
                </h2>
              </div>
              <form onSubmit={handleSendNotice} className="space-y-3">
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Announcement title"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  value={noticeMessage}
                  onChange={(e) => setNoticeMessage(e.target.value)}
                  placeholder="Write message for learners..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer shadow-xs transition-all"
                >
                  Send Notice
                </button>
              </form>
            </section>
          </div>

          {/* Member Roster */}
          <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#cfeae2] dark:border-[#183044]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Registered Members ({allUsers.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage member approvals, admin roles, or remove accounts from the app roster. Note: Users who signed in with Google before this database was provisioned will automatically appear here as soon as they open the app or sign in once.
              </p>
            </div>

            {/* Mobile User Cards */}
            <div className="md:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
              {allUsers.map((u) => {
                const isProtectedSuper = u.email.toLowerCase() === SUPER_ADMIN_EMAIL || u.role === 'SUPER_ADMIN';
                const canRemove = !isProtectedSuper && (isSuperAdmin || u.role === 'MEMBER');
                const isConfirming = confirmRemoveUid === u.uid;
                const isRemoving = removingUid === u.uid;

                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] font-semibold text-[#0f766e] dark:text-[#14b8a6]">
                          {u.role}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            u.approved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {u.approved ? 'Approved' : 'Suspended'}
                        </p>
                      </div>
                    </div>

                    {!isProtectedSuper && (
                      <div className="flex flex-wrap gap-2">
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              updateUserRoleOrApproval({
                                targetUser: u,
                                role: u.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                              })
                                .then(() => notify(`Updated ${u.displayName} role.`))
                                .catch(fail)
                            }
                            className="flex-1 min-w-[120px] min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                          >
                            {u.role === 'ADMIN' ? 'Demote Member' : 'Make Admin'}
                          </button>
                        )}
                        {(isSuperAdmin || u.role === 'MEMBER') && (
                          <button
                            type="button"
                            onClick={() =>
                              updateUserRoleOrApproval({
                                targetUser: u,
                                approved: !u.approved,
                              })
                                .then(() =>
                                  notify(
                                    `${u.displayName} ${u.approved ? 'suspended' : 're-approved'}.`
                                  )
                                )
                                .catch(fail)
                            }
                            className={`flex-1 min-w-[110px] min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer ${
                              u.approved
                                ? 'text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                : 'text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            {u.approved ? (
                              <>
                                <ShieldAlert className="w-3.5 h-3.5" /> Suspend
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                              </>
                            )}
                          </button>
                        )}
                        {canRemove && (
                          isConfirming ? (
                            <div className="w-full grid grid-cols-2 gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isRemoving}
                                onClick={() => handleRemoveUser(u)}
                                className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                              >
                                {isRemoving ? 'Removing...' : 'Confirm Remove'}
                              </button>
                              <button
                                type="button"
                                disabled={isRemoving}
                                onClick={() => setConfirmRemoveUid(null)}
                                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveUid(u.uid)}
                              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove User
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-5">Email</th>
                    <th className="py-3 px-5">Role</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                  {allUsers.map((u) => {
                    const isProtectedSuper = u.email.toLowerCase() === SUPER_ADMIN_EMAIL || u.role === 'SUPER_ADMIN';
                    const canRemove = !isProtectedSuper && (isSuperAdmin || u.role === 'MEMBER');
                    const isConfirming = confirmRemoveUid === u.uid;
                    const isRemoving = removingUid === u.uid;

                    return (
                      <tr key={u.uid} className="hover:bg-teal-50/40 dark:hover:bg-[#102233]/50">
                        <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-slate-100">
                          {u.displayName}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-slate-500 dark:text-slate-400">
                          {u.email}
                        </td>
                        <td className="py-3.5 px-5 text-xs font-semibold text-[#0f766e] dark:text-[#14b8a6]">
                          {u.role}
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          <span
                            className={
                              u.approved
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-rose-600 dark:text-rose-400 font-medium'
                            }
                          >
                            {u.approved ? 'Approved' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {!isProtectedSuper && (
                            <div className="inline-flex items-center gap-2">
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateUserRoleOrApproval({
                                      targetUser: u,
                                      role: u.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                                    })
                                      .then(() => notify(`Updated ${u.displayName} role.`))
                                      .catch(fail)
                                  }
                                  className="px-2.5 py-1.5 text-xs rounded border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                                >
                                  {u.role === 'ADMIN' ? 'Demote to Member' : 'Make Admin'}
                                </button>
                              )}
                              {(isSuperAdmin || u.role === 'MEMBER') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateUserRoleOrApproval({
                                      targetUser: u,
                                      approved: !u.approved,
                                    })
                                      .then(() =>
                                        notify(
                                          `${u.displayName} ${u.approved ? 'suspended' : 're-approved'}.`
                                        )
                                      )
                                      .catch(fail)
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded cursor-pointer ${
                                    u.approved
                                      ? 'text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                      : 'text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                  }`}
                                >
                                  {u.approved ? (
                                    <>
                                      <ShieldAlert className="w-3 h-3" /> Suspend
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" /> Approve
                                    </>
                                  )}
                                </button>
                              )}
                              {canRemove && (
                                isConfirming ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isRemoving}
                                      onClick={() => handleRemoveUser(u)}
                                      className="px-2.5 py-1.5 text-xs font-semibold rounded bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                                    >
                                      {isRemoving ? 'Removing...' : 'Confirm Remove'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isRemoving}
                                      onClick={() => setConfirmRemoveUid(null)}
                                      className="px-2.5 py-1.5 text-xs rounded border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveUid(u.uid)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> Remove
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Manual & AI Review Grading Modal */}
      {gradingAttempt && (
        <div className="fixed inset-0 z-50 bg-[#07111a]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="max-w-3xl w-full max-h-[92vh] sm:max-h-[90vh] bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-6 py-4 border-b border-[#cfeae2] dark:border-[#183044] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                  {gradingAttempt.examType === 'SENTENCE_MAKING'
                    ? 'Grade Sentence Making'
                    : 'Review & Grade Translation'}{' '}
                  — {gradingAttempt.userName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {gradingAttempt.examTitle} · Max {gradingAttempt.totalMarks} marks
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(gradingAttempt.examType === 'SENTENCE_MAKING' ||
                  gradingAttempt.examType === 'TRANSLATION') && (
                  <button
                    type="button"
                    disabled={runningAiCheck}
                    onClick={handleRunAiAutoCheck}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer shadow-xs transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {runningAiCheck ? 'AI Checking...' : 'AI Auto-Check'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGradingAttempt(null)}
                  className="min-h-[36px] px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {(exams.find((e) => e.id === gradingAttempt.examId)?.questions || []).map((q, idx) => {
                const aiDecision = aiDecisionsDraft[q.id];
                const vocabWord = vocabulary.find((w) => w.id === q.wordId);
                const isReviewFlagged = aiDecision === 'Review';

                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border space-y-3 ${
                      isReviewFlagged
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20'
                        : 'border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/80 dark:bg-[#07111a]/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs text-[#0f766e] dark:text-[#14b8a6] font-medium">
                            Prompt {idx + 1} · Max {q.points} marks
                          </p>
                          {aiDecision && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                aiDecision === 'Correct'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : aiDecision === 'Review'
                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              }`}
                            >
                              AI: {aiDecision}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words mt-1">
                          {q.prompt} — <span className="font-bengali font-normal">{q.subPrompt}</span>
                        </p>
                        {vocabWord && gradingAttempt.examType === 'TRANSLATION' && (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-bengali mt-1">
                            Database Answer:{' '}
                            <span className="font-semibold">
                              {q.direction === 'DE_TO_BN' ? vocabWord.bengali : vocabWord.german}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] text-sm font-bengali text-slate-800 dark:text-slate-200 break-words">
                      {typeof gradingAttempt.answers[q.id] === 'string' &&
                      (gradingAttempt.answers[q.id] as string).trim()
                        ? (gradingAttempt.answers[q.id] as string)
                        : '(No answer written)'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Marks (0 – {q.points})
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={q.points}
                            step={0.5}
                            value={qScoresDraft[q.id] ?? 0}
                            onChange={(e) =>
                              setQScoresDraft((prev) => ({
                                ...prev,
                                [q.id]: Math.max(0, Math.min(q.points, Number(e.target.value))),
                              }))
                            }
                            className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#0c1a27] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setQScoresDraft((prev) => ({ ...prev, [q.id]: q.points }))
                            }
                            title="Award full marks"
                            className="min-h-[40px] px-2.5 text-[11px] font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer shrink-0"
                          >
                            +{q.points}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQScoresDraft((prev) => ({ ...prev, [q.id]: 0 }))
                            }
                            title="Set zero marks"
                            className="min-h-[40px] px-2.5 text-[11px] font-semibold rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          >
                            0
                          </button>
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Feedback / Note (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={qFeedbackDraft[q.id] || ''}
                          onChange={(e) =>
                            setQFeedbackDraft((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Meaning, spelling, or grammar note..."
                          className="w-full min-h-[40px] px-3 py-1.5 text-sm font-bengali rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#0c1a27] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Overall Instructor Feedback
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={overallFeedback}
                  onChange={(e) => setOverallFeedback(e.target.value)}
                  placeholder="Summary feedback visible to the learner..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-4 border-t border-[#cfeae2] dark:border-[#183044] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-sm font-mono font-bold tabular-nums">
                Total:{' '}
                {Object.values(qScoresDraft).reduce((s, n) => s + (Number(n) || 0), 0)} /{' '}
                {gradingAttempt.totalMarks}
              </span>
              <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setGradingAttempt(null)}
                  className="min-h-[42px] px-4 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                >
                  Cancel
                </button>
                {(gradingAttempt.examType === 'SENTENCE_MAKING' ||
                  gradingAttempt.examType === 'TRANSLATION') &&
                  gradingAttempt.status === 'PENDING_REVIEW' && (
                    <button
                      type="button"
                      disabled={
                        savingGrade ||
                        runningAiCheck ||
                        publishingAiId === gradingAttempt.id ||
                        bulkPublishingAi
                      }
                      onClick={() => handleAiCheckAndPublishSingle(gradingAttempt, true)}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#0d9488] text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-50/80 dark:hover:bg-[#14b8a6]/10 disabled:opacity-60 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {publishingAiId === gradingAttempt.id
                        ? 'AI Publishing...'
                        : 'AI Check & Publish'}
                    </button>
                  )}
                <button
                  type="button"
                  disabled={savingGrade || publishingAiId === gradingAttempt.id}
                  onClick={handlePublishGrade}
                  className="min-h-[42px] px-5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer shadow-xs transition-all"
                >
                  {savingGrade ? 'Publishing...' : 'Publish Grade'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Edit Examination Modal */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-[#07111a]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveEditExam}
            className="max-w-2xl w-full max-h-[92vh] sm:max-h-[90vh] bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-[#cfeae2] dark:border-[#183044] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                  Edit Examination
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {editingExam.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="min-h-[36px] px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {allAttempts.some((a) => a.examId === editingExam.id) && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  Members already have attempts for this exam. Updating title, duration, instructions, or availability window is safe; avoid changing exam mode or regenerating questions mid-test.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Exam Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Examination Mode
                  </label>
                  <select
                    value={editExamType}
                    onChange={(e) => setEditExamType(e.target.value as ExamType)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  >
                    {EXAM_TYPE_DEFAULTS.map((m) => (
                      <option key={m.type} value={m.type}>
                        {m.labelEn} — {m.labelDe}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editExamType === 'MCQ' && (
                <div className="p-3 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-bengali">
                      MCQ Difficulty Level
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'EASY', label: 'Easy' },
                          { id: 'MEDIUM', label: 'Medium' },
                          { id: 'HARD', label: 'Hard' },
                        ] as const
                      ).map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setEditDifficulty(lvl.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            editDifficulty === lvl.id
                              ? 'bg-[#0f766e] text-white border-[#0f766e] dark:bg-[#14b8a6] dark:text-[#07111a] dark:border-[#14b8a6]'
                              : 'bg-white dark:bg-[#0c1a27] text-slate-700 dark:text-slate-300 border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50 dark:hover:bg-[#132738]'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bengali">
                    Difficulty পরিবর্তন করলে সংরক্ষণের সময় একই ক্যাটাগরির নতুন অপশনসহ প্রশ্ন স্বয়ংক্রিয়ভাবে রিজেনারেট হবে।
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Weekly Vocabulary Batches ({editBatchesVocabPool.length} active words)
                </label>
                <button
                  type="button"
                  onClick={() => setEditBatchDropdownOpen((v) => !v)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-left flex items-center justify-between gap-2 hover:border-[#0d9488] dark:hover:border-[#14b8a6] cursor-pointer"
                >
                  <span className="truncate text-slate-900 dark:text-slate-100 font-medium">
                    {editBatchIds.length === 0
                      ? 'Select weekly batches...'
                      : batches
                          .filter((b) => editBatchIds.includes(b.id))
                          .map((b) => `W${String(b.weekNumber).padStart(2, '0')}: ${b.title}`)
                          .join(', ') || `${editBatchIds.length} batch(es)`}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      editBatchDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {editBatchDropdownOpen && (
                  <div className="mt-1.5 rounded-xl border border-[#cfeae2] dark:border-[#183044] bg-white dark:bg-[#0c1a27] max-h-48 overflow-y-auto divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                    {batches.map((b) => {
                      const active = editBatchIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs cursor-pointer ${
                            active
                              ? 'bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() =>
                                setEditBatchIds((prev) =>
                                  prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                                )
                              }
                              className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                            />
                            <span className="truncate font-medium">
                              Week {String(b.weekNumber).padStart(2, '0')} — {b.title}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            {b.wordCount} words
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Questions (1–200)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={editQuestionCount}
                    onChange={(e) => setEditQuestionCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Marks / Word
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={editPointsPerQuestion}
                    onChange={(e) => setEditPointsPerQuestion(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={editDurationMinutes}
                    onChange={(e) => setEditDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Window (hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={editWindowHours}
                    onChange={(e) => setEditWindowHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description (optional)
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Instructions
                </label>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
              </div>

              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPublished}
                    onChange={(e) => setEditPublished(e.target.checked)}
                    className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                  />
                  Publish exam card to members
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editAllowReview}
                    onChange={(e) => setEditAllowReview(e.target.checked)}
                    className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                  />
                  Allow post-submission answer key review
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-bengali">
                  <input
                    type="checkbox"
                    checked={editShuffleQuestions}
                    onChange={(e) => setEditShuffleQuestions(e.target.checked)}
                    className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                  />
                  Shuffle questions per student (টিক দিলে সবার কাছে আলাদা সিরিয়ালে প্রশ্ন যাবে; না দিলে সবার কাছে একই সিরিয়াল থাকবে)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editRegenerateQuestions}
                    onChange={(e) => setEditRegenerateQuestions(e.target.checked)}
                    className="rounded border-[#cfeae2] dark:border-[#183044] accent-[#0d9488] dark:accent-[#14b8a6]"
                  />
                  Regenerate new random questions from selected batches (also auto-runs if mode, batches, count, or marks change)
                </label>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-4 border-t border-[#cfeae2] dark:border-[#183044] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="min-h-[42px] px-4 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEditExam}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer shadow-xs transition-all"
              >
                {savingEditExam ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
