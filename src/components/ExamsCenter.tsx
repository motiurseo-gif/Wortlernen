import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, CheckCircle2, Lock, Play, RotateCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { startExamAttempt } from '../services/firestoreService';
import { Exam, EXAM_TYPE_DEFAULTS, ExamAttempt, ExamType } from '../types';

interface ExamsCenterProps {
  selectedExam: Exam | null;
  onSelectExam: (exam: Exam | null) => void;
  onStartOrResumeAttempt: (exam: Exam, attempt: ExamAttempt) => void;
  initialBatchFilter?: string;
}

export const ExamsCenter: React.FC<ExamsCenterProps> = ({
  selectedExam,
  onSelectExam,
  onStartOrResumeAttempt,
  initialBatchFilter = 'ALL',
}) => {
  const { userProfile } = useAuth();
  const { batches, exams, examTypeConfigs, examUserStatuses, myAttempts } = useData();
  const [filterType, setFilterType] = useState<ExamType | 'ALL'>('ALL');
  const [filterBatchId, setFilterBatchId] = useState<string>(initialBatchFilter);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  React.useEffect(() => {
    setFilterBatchId(initialBatchFilter);
  }, [initialBatchFilter]);

  const publishedExams = useMemo(() => {
    return exams.filter((e) => {
      if (!e.published) return false;
      if (filterType !== 'ALL' && e.examType !== filterType) return false;
      if (filterBatchId !== 'ALL') {
        const selectedBatch = batches.find((b) => b.id === filterBatchId);
        const matchesId = e.batchIds.includes(filterBatchId);
        const matchesWeek = selectedBatch ? e.weekNumbers.includes(selectedBatch.weekNumber) : false;
        if (!matchesId && !matchesWeek) return false;
      }
      return true;
    });
  }, [exams, filterType, filterBatchId, batches]);

  // Keep selectedExam fresh with real-time onSnapshot data
  const liveSelectedExam = useMemo(() => {
    if (!selectedExam) return null;
    return exams.find((e) => e.id === selectedExam.id) || selectedExam;
  }, [exams, selectedExam]);

  const handleStartExam = async (exam: Exam) => {
    if (!userProfile) return;
    setStartError(null);

    const running = myAttempts.find((a) => a.examId === exam.id && a.status === 'RUNNING');
    if (running) {
      onStartOrResumeAttempt(exam, running);
      return;
    }

    const typeCfg = examTypeConfigs[exam.examType];
    const nowMs = Date.now();
    const fromMs = exam.availableFrom?.toMillis?.() || 0;
    const untilMs = exam.availableUntil?.toMillis?.() || 0;
    const userStatus = examUserStatuses[exam.id];

    const submittedAttempt = myAttempts.find((a) => a.examId === exam.id && a.status !== 'RUNNING');

    if (!exam.published || !exam.enabled || !typeCfg?.enabled) {
      setStartError('Locked — Wait for Admin to turn this exam ON.');
      return;
    }
    if (nowMs < fromMs || nowMs > untilMs) {
      setStartError('This examination is outside its scheduled availability window.');
      return;
    }
    if (userStatus?.completed || submittedAttempt || (userStatus?.attemptsUsed || 0) >= 1) {
      setStartError('You have already submitted this examination. Only one attempt is allowed.');
      return;
    }

    setStarting(true);
    try {
      const attempt = await startExamAttempt({
        exam,
        user: userProfile,
        existingStatus: userStatus,
      });
      onStartOrResumeAttempt(exam, attempt);
    } catch (err) {
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          if (parsed?.error) {
            setStartError(`${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`);
            return;
          }
        } catch {
          // plain error
        }
        setStartError(err.message);
      } else {
        setStartError('Unable to start exam.');
      }
    } finally {
      setStarting(false);
    }
  };

  if (liveSelectedExam) {
    const typeCfg = examTypeConfigs[liveSelectedExam.examType];
    const status = examUserStatuses[liveSelectedExam.id];
    const runningAttempt = myAttempts.find(
      (a) => a.examId === liveSelectedExam.id && a.status === 'RUNNING'
    );
    const submittedAttempt = myAttempts.find(
      (a) => a.examId === liveSelectedExam.id && a.status !== 'RUNNING'
    );
    const hasSubmitted = Boolean(
      status?.completed || submittedAttempt || (status?.attemptsUsed || 0) >= 1
    );
    const attemptsUsed = hasSubmitted || runningAttempt ? 1 : 0;
    const nowMs = Date.now();
    const fromMs = liveSelectedExam.availableFrom?.toMillis?.() || 0;
    const untilMs = liveSelectedExam.availableUntil?.toMillis?.() || 0;
    const withinWindow = nowMs >= fromMs && nowMs <= untilMs;

    const adminUnlocked = liveSelectedExam.published && liveSelectedExam.enabled && (typeCfg?.enabled ?? true);
    const attemptsRemaining = !hasSubmitted && !runningAttempt;
    const canStart = Boolean(runningAttempt) || (adminUnlocked && withinWindow && attemptsRemaining);

    let lockReason = '';
    if (!runningAttempt) {
      if (hasSubmitted) {
        lockReason = 'Already Submitted';
      } else if (!typeCfg?.enabled) {
        lockReason = `Locked — ${typeCfg.labelEn} mode is turned OFF by Admin`;
      } else if (!liveSelectedExam.enabled) {
        lockReason = 'Locked — Wait for Admin';
      } else if (!withinWindow) {
        lockReason = nowMs < fromMs ? 'Not Yet Open' : 'Deadline Passed';
      }
    }

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => {
            setStartError(null);
            onSelectExam(null);
          }}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Examinations
        </button>

        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#cfeae2] dark:border-[#183044] pb-6">
            <div>
              <p className="text-xs text-[#0f766e] dark:text-[#14b8a6] font-bengali">
                {typeCfg?.labelEn} · {typeCfg?.labelDe} · {typeCfg?.labelBn}
                {liveSelectedExam.examType === 'MCQ' && liveSelectedExam.difficulty
                  ? ` · ${liveSelectedExam.difficulty}`
                  : ''}
              </p>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {liveSelectedExam.title}
              </h2>
              {liveSelectedExam.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                  {liveSelectedExam.description}
                </p>
              )}
            </div>

            <div className="shrink-0 text-left sm:text-right">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  adminUnlocked
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {adminUnlocked ? <Play className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {adminUnlocked ? 'Exam Unlocked (ON)' : 'Locked by Admin (OFF)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Duration</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {liveSelectedExam.durationMinutes} min
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Marks</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {liveSelectedExam.totalMarks}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Questions</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {liveSelectedExam.questionCount}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Attempt Status</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6] mt-1">
                {attemptsUsed} / 1
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#0f766e] dark:text-[#14b8a6] shrink-0" />
              <span className="tabular-nums">
                Window: {liveSelectedExam.availableFrom?.toDate?.().toLocaleString()} —{' '}
                {liveSelectedExam.availableUntil?.toDate?.().toLocaleString()}
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Weeks included:{' '}
              {liveSelectedExam.weekNumbers
                .map((w) => `Week ${String(w).padStart(2, '0')}`)
                .join(', ')}
            </p>
          </div>

          {liveSelectedExam.instructions && (
            <div className="p-4 rounded-lg bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] font-bengali">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                পরীক্ষার নির্দেশাবলি
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {liveSelectedExam.instructions ===
                'Answer carefully within the allocated time. Objective scores update live; once submitted or when the timer reaches 00:00, your answer sheet locks automatically.'
                  ? 'নির্ধারিত সময়ের মধ্যে মনোযোগ দিয়ে উত্তর দিন। একটি প্রশ্নের উত্তর লক হয়ে গেলে তা আর পরিবর্তন করা যাবে না; সাবমিট করলে বা সময় 00:00 হলে উত্তরপত্র স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।'
                  : liveSelectedExam.instructions}
              </p>
            </div>
          )}

          {startError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {startError}
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bengali">
              {runningAttempt
                ? 'আপনার একটি পরীক্ষা বর্তমানে চলছে। সময় শেষ হওয়ার আগেই রিজিউম করুন।'
                : hasSubmitted
                ? 'আপনি ইতিমধ্যে এই পরীক্ষাটি সাবমিট করেছেন। My Results থেকে আপনার নম্বর দেখুন।'
                : canStart
                ? 'Start Exam বাটনে ক্লিক করার সাথে সাথে টাইমার শুরু হবে। উত্তর নির্বাচন বা লক করলে প্রতিটি প্রশ্ন স্থায়ীভাবে লক হয়ে যাবে।'
                : 'অ্যাডমিন পরীক্ষাটি চালু (ON) করলে এই বাটনটি স্বয়ংক্রিয়ভাবে আনলক হবে।'}
            </p>

            <button
              type="button"
              disabled={!canStart || starting}
              onClick={() => handleStartExam(liveSelectedExam)}
              className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                canStart
                  ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer shadow-sm'
                  : hasSubmitted
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-not-allowed'
                  : 'bg-[#f0fdf9] dark:bg-[#102233] text-slate-500 dark:text-slate-400 border border-[#cfeae2] dark:border-[#183044] cursor-not-allowed opacity-80'
              }`}
            >
              {runningAttempt ? (
                <>
                  <RotateCw className="w-4 h-4" />
                  Resume Running Exam
                </>
              ) : canStart ? (
                <>
                  <Play className="w-4 h-4" />
                  {starting ? 'Starting...' : 'Start Exam'}
                </>
              ) : hasSubmitted ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  {lockReason}
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  {lockReason}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mode & Weekly Filter Bar (Responsive Wrap — Zero Side Scrolling) */}
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Filter by Exam Mode &amp; Weekly Batch
          </p>
          <select
            value={filterBatchId}
            onChange={(e) => setFilterBatchId(e.target.value)}
            aria-label="Filter exams by weekly batch"
            className="w-full sm:w-64 min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
          >
            <option value="ALL">All Weekly Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                Week {String(b.weekNumber).padStart(2, '0')} — {b.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer text-center ${
              filterType === 'ALL'
                ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white font-semibold'
                : 'bg-[#f0fdf9] dark:bg-[#07111a] sm:bg-transparent text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738]'
            }`}
          >
            All Modes
          </button>
          {EXAM_TYPE_DEFAULTS.map((meta) => {
            const cfg = examTypeConfigs[meta.type];
            const active = filterType === meta.type;
            return (
              <button
                key={meta.type}
                type="button"
                onClick={() => setFilterType(meta.type)}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer text-center ${
                  active
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white font-semibold'
                    : 'bg-[#f0fdf9] dark:bg-[#07111a] sm:bg-transparent text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738]'
                }`}
              >
                {!cfg?.enabled && <Lock className="w-3 h-3 opacity-75 shrink-0" />}
                <span className="truncate">{meta.labelEn}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Exams Grid */}
      {publishedExams.length === 0 ? (
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No published examinations match this filter
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try switching to All Weekly Batches or another exam mode above.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {publishedExams.map((exam) => {
            const cfg = examTypeConfigs[exam.examType];
            const isUnlocked = exam.enabled && (cfg?.enabled ?? true);
            const status = examUserStatuses[exam.id];
            const running = myAttempts.find((a) => a.examId === exam.id && a.status === 'RUNNING');
            const submitted = myAttempts.find((a) => a.examId === exam.id && a.status !== 'RUNNING');
            const hasSubmitted = Boolean(status?.completed || submitted || (status?.attemptsUsed || 0) >= 1);

            return (
              <div
                key={exam.id}
                className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium truncate">{cfg?.labelEn || exam.examType}</span>
                    {hasSubmitted ? (
                      <span className="inline-flex items-center gap-1 font-semibold shrink-0 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" />
                        Submitted
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                          isUnlocked
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isUnlocked ? <Play className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {isUnlocked ? 'Unlocked' : 'Locked'}
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-2">
                    {exam.title}
                  </h3>
                  {exam.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                      {exam.description}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    <span>{exam.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>{exam.totalMarks} marks</span>
                    <span aria-hidden="true">·</span>
                    <span>{exam.questionCount} Qs</span>
                    <span aria-hidden="true">·</span>
                    <span>{hasSubmitted || running ? '1/1 used' : '0/1 used'}</span>
                  </div>
                  <p className="mt-2 text-[11px] text-[#0f766e] dark:text-[#14b8a6]">
                    {exam.weekNumbers.map((w) => `Week ${String(w).padStart(2, '0')}`).join(', ')}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#e2f4ee] dark:border-[#132738] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectExam(exam)}
                    className="min-h-[40px] sm:min-h-0 px-3 py-2 sm:p-0 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] sm:border-0 text-slate-700 dark:text-slate-300 hover:text-[#0f766e] dark:hover:text-[#14b8a6] cursor-pointer text-center"
                  >
                    Exam Info &amp; Rules
                  </button>

                  {running ? (
                    <button
                      type="button"
                      onClick={() => onStartOrResumeAttempt(exam, running)}
                      className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Resume
                    </button>
                  ) : hasSubmitted ? (
                    <button
                      type="button"
                      disabled
                      className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Completed
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => onSelectExam(exam)}
                      className={`w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
                        isUnlocked
                          ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer'
                          : 'bg-[#f0fdf9] dark:bg-[#102233] text-slate-500 dark:text-slate-400 border border-[#cfeae2] dark:border-[#183044] cursor-not-allowed'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          <Play className="w-3.5 h-3.5 shrink-0" />
                          Start Exam
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          Locked — Wait for Admin
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
