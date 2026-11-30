import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Layers,
  Plus,
  RotateCw,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { getWordExamplePair, parseBulkVocabulary } from '../lib/utils';
import { speakGermanText, useGermanSpeech } from '../lib/germanSpeech';
import {
  bulkUploadVocabulary,
  deleteVocabularyWord,
  saveVocabularyWord,
} from '../services/firestoreService';
import { VocabularyWord } from '../types';

interface VocabularyHubProps {
  onGoToWeekExams?: (batchId: string) => void;
  onAdminCreateExamFromBatch?: (batchId: string) => void;
}

export const VocabularyHub: React.FC<VocabularyHubProps> = ({
  onGoToWeekExams,
  onAdminCreateExamFromBatch,
}) => {
  const { userProfile, isAdmin } = useAuth();
  const { batches, vocabulary } = useData();

  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [mode, setMode] = useState<'list' | 'flashcards'>('list');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Admin quick bulk paste panel state
  const [showBulkPanel, setShowBulkPanel] = useState(false);
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<{ type: 'ok' | 'err'; text: string; batchId?: string } | null>(
    null
  );

  // Admin single-word modal state
  const [editingWord, setEditingWord] = useState<VocabularyWord | null>(null);
  const [showWordModal, setShowWordModal] = useState(false);
  const [germanInput, setGermanInput] = useState('');
  const [bengaliInput, setBengaliInput] = useState('');
  const [batchInputId, setBatchInputId] = useState('');
  const [posInput, setPosInput] = useState('');
  const [exampleInput, setExampleInput] = useState('');
  const [exampleBnInput, setExampleBnInput] = useState('');
  const [variantsInput, setVariantsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const effectiveBulkBatchId =
    bulkBatchId || (selectedBatchId !== 'ALL' ? selectedBatchId : batches[0]?.id || '');

  const existingNormalizedSet = useMemo(
    () => new Set(vocabulary.map((v) => v.normalizedGerman)),
    [vocabulary]
  );

  const parsedBulk = useMemo(
    () => parseBulkVocabulary(bulkText, existingNormalizedSet),
    [bulkText, existingNormalizedSet]
  );

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vocabulary.filter((w) => {
      if (selectedBatchId !== 'ALL' && w.batchId !== selectedBatchId) return false;
      if (!q) return true;
      return (
        w.german.toLowerCase().includes(q) ||
        w.bengali.toLowerCase().includes(q) ||
        (w.exampleSentence || '').toLowerCase().includes(q) ||
        (w.exampleSentenceBn || '').toLowerCase().includes(q)
      );
    });
  }, [vocabulary, selectedBatchId, searchQuery]);

  const germanSpeech = useGermanSpeech();
  const [speechSpeed, setSpeechSpeed] = useState<'normal' | 'slow'>('normal');

  const activeCard = filteredWords[cardIndex] || filteredWords[0] || null;
  const activeExamplePair = useMemo(
    () => (activeCard ? getWordExamplePair(activeCard) : null),
    [activeCard]
  );

  const speakGerman = (text: string) => {
    speakGermanText(text, {
      rate: speechSpeed === 'slow' ? 0.68 : 0.92,
      preferredVoiceURI: germanSpeech.selectedVoiceURI,
    });
  };

  const openAddModal = () => {
    setEditingWord(null);
    setGermanInput('');
    setBengaliInput('');
    setBatchInputId(selectedBatchId !== 'ALL' ? selectedBatchId : batches[0]?.id || '');
    setPosInput('');
    setExampleInput('');
    setExampleBnInput('');
    setVariantsInput('');
    setFeedbackMsg(null);
    setShowWordModal(true);
  };

  const openEditModal = (word: VocabularyWord) => {
    setEditingWord(word);
    setGermanInput(word.german);
    setBengaliInput(word.bengali);
    setBatchInputId(word.batchId);
    setPosInput(word.partOfSpeech || '');
    setExampleInput(word.exampleSentence || '');
    setExampleBnInput(word.exampleSentenceBn || '');
    setVariantsInput((word.acceptedVariants || []).join(', '));
    setFeedbackMsg(null);
    setShowWordModal(true);
  };

  const handleSaveWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const targetBatch = batches.find((b) => b.id === batchInputId);
    if (!targetBatch) {
      setFeedbackMsg('Please select a weekly batch first.');
      return;
    }
    setSaving(true);
    try {
      const variants = variantsInput
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      await saveVocabularyWord({
        existing: editingWord || undefined,
        german: germanInput,
        bengali: bengaliInput,
        batch: targetBatch,
        partOfSpeech: posInput,
        exampleSentence: exampleInput,
        exampleSentenceBn: exampleBnInput,
        acceptedVariants: variants,
        adminUid: userProfile.uid,
      });
      setShowWordModal(false);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Failed to save word.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkPasteSubmit = async () => {
    if (!userProfile) return;
    const targetBatch = batches.find((b) => b.id === effectiveBulkBatchId);
    if (!targetBatch) {
      setBulkFeedback({ type: 'err', text: 'Create or select a weekly batch first.' });
      return;
    }
    if (parsedBulk.valid.length === 0) {
      setBulkFeedback({
        type: 'err',
        text: 'No new valid German = Bengali lines found to add.',
      });
      return;
    }
    setBulkSaving(true);
    setBulkFeedback(null);
    try {
      const count = await bulkUploadVocabulary({
        batch: targetBatch,
        lines: parsedBulk.valid,
        adminUid: userProfile.uid,
      });
      setBulkText('');
      setSelectedBatchId(targetBatch.id);
      setBulkFeedback({
        type: 'ok',
        text: `Added ${count} new words into Week ${String(targetBatch.weekNumber).padStart(2, '0')} (${targetBatch.title}).`,
        batchId: targetBatch.id,
      });
    } catch (err) {
      setBulkFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload words.',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleDeleteWord = async (word: VocabularyWord) => {
    const batch = batches.find((b) => b.id === word.batchId);
    await deleteVocabularyWord(word, batch);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-0 sm:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCardIndex(0);
                }}
                placeholder="Search German, Bengali, or example..."
                className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
              />
            </div>

            <select
              value={selectedBatchId}
              onChange={(e) => {
                setSelectedBatchId(e.target.value);
                setCardIndex(0);
                setFlipped(false);
              }}
              aria-label="Filter by weekly batch"
              className="w-full sm:w-auto min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
            >
              <option value="ALL">All Weeks ({vocabulary.length})</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  Week {String(b.weekNumber).padStart(2, '0')} — {b.title} ({b.wordCount})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-lg">
              <button
                type="button"
                onClick={() => setMode('list')}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'list'
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Word List
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('flashcards');
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className={`min-h-[38px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'flashcards'
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Flashcards
              </button>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPanel((s) => !s)}
                  className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    showBulkPanel
                      ? 'border-[#0d9488] dark:border-[#14b8a6] bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6]'
                      : 'border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Bulk Paste
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  disabled={batches.length === 0}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Word
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Selected Week Quick Exam Shortcut */}
        {selectedBatchId !== 'ALL' && (
          <div className="pt-3 border-t border-[#e2f4ee] dark:border-[#132738] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Showing{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {filteredWords.length} words
              </span>{' '}
              from this weekly batch.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && onAdminCreateExamFromBatch && (
                <button
                  type="button"
                  onClick={() => onAdminCreateExamFromBatch(selectedBatchId)}
                  className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Exam from this Week
                </button>
              )}
              {onGoToWeekExams && (
                <button
                  type="button"
                  onClick={() => onGoToWeekExams(selectedBatchId)}
                  className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  View Week Exams
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Admin Quick Bulk Paste (German = Bangla) */}
      {isAdmin && showBulkPanel && (
        <section className="bg-white dark:bg-[#0c1a27] border border-[#99f6e4] dark:border-[#14b8a6]/40 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Quick Bulk Add (German = বাংলা)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Select a weekly batch and paste as many lines as you want as{' '}
                <code className="font-mono">German = Bengali</code> (optional:{' '}
                <code className="font-mono">| German Sentence | Bengali Sentence</code>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBulkPanel(false)}
              aria-label="Close bulk paste"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select Weekly Batch (Target Week)
            </label>
            <select
              value={effectiveBulkBatchId}
              onChange={(e) => setBulkBatchId(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100"
            >
              {batches.length === 0 && (
                <option value="">No weekly batch yet — create one in Admin Console</option>
              )}
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  Week {String(b.weekNumber).padStart(2, '0')} — {b.title} ({b.wordCount} words)
                </option>
              ))}
            </select>
            {batches.length === 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5">
                Create a Weekly Batch in Admin Console → Weekly Batches first, then select it here to add words.
              </p>
            )}
          </div>

          <textarea
            rows={7}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={
              'Hallo = হ্যালো\nGuten Morgen = সুপ্রভাত\ndas Buch = বই | Ich lese das Buch. | আমি বইটি পড়ি।'
            }
            className="w-full px-4 py-3 text-sm font-mono rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
          />

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Ready to Add</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {parsedBulk.valid.length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <p className="text-[11px] text-amber-700 dark:text-amber-400">Duplicates</p>
              <p className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                {parsedBulk.duplicates.length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
              <p className="text-[11px] text-rose-700 dark:text-rose-400">Invalid</p>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 dark:text-rose-300">
                {parsedBulk.invalid.length}
              </p>
            </div>
          </div>

          {bulkFeedback && (
            <div
              className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                bulkFeedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span>{bulkFeedback.text}</span>
              {bulkFeedback.type === 'ok' && bulkFeedback.batchId && onAdminCreateExamFromBatch && (
                <button
                  type="button"
                  onClick={() => onAdminCreateExamFromBatch(bulkFeedback.batchId!)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer shrink-0"
                >
                  Create Exam from this Batch →
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Duplicates already in vocabulary are automatically skipped. Unlimited batch size supported.
            </p>
            <button
              type="button"
              disabled={bulkSaving || parsedBulk.valid.length === 0 || !effectiveBulkBatchId}
              onClick={handleBulkPasteSubmit}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Upload className="w-4 h-4" />
              {bulkSaving ? 'Adding Words...' : `Add ${parsedBulk.valid.length} Words`}
            </button>
          </div>
        </section>
      )}

      {/* Content */}
      {filteredWords.length === 0 ? (
        <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No vocabulary words match this filter
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {batches.length === 0
              ? 'An Admin can create weekly batches and paste German = Bengali words using Bulk Paste above.'
              : 'Try clearing your search query or selecting another weekly batch.'}
          </p>
        </div>
      ) : mode === 'flashcards' && activeCard && activeExamplePair ? (
        <section className="max-w-2xl mx-auto">
          <div className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5 sm:p-8">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-5 tabular-nums">
              <span>
                Week {String(activeCard.weekNumber).padStart(2, '0')}
                {activeCard.partOfSpeech ? ` · ${activeCard.partOfSpeech}` : ''}
              </span>
              <span>
                Card {cardIndex + 1} / {filteredWords.length}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFlipped((f) => !f);
                }
              }}
              className="w-full min-h-[250px] rounded-xl border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9] dark:bg-[#07111a] p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-colors hover:border-[#0d9488] dark:hover:border-[#14b8a6] cursor-pointer"
            >
              <span className="text-xs text-[#0f766e] dark:text-[#14b8a6] mb-3">
                {flipped
                  ? 'Bengali Meaning & Example · বাংলা অর্থ ও বাক্য'
                  : 'German Term · জার্মান শব্দ (tap to flip)'}
              </span>

              <p
                className={`text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 break-words ${
                  flipped ? 'font-bengali' : ''
                }`}
              >
                {flipped ? activeCard.bengali : activeCard.german}
              </p>

              {flipped && (
                <div className="mt-5 pt-4 border-t border-[#cfeae2] dark:border-[#183044] w-full max-w-lg space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-200 break-words">
                      “{activeExamplePair.germanSentence}”
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakGerman(activeExamplePair.germanSentence);
                      }}
                      title="Listen to German sentence"
                      aria-label="Listen to German sentence"
                      className="p-1.5 rounded-md text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-100/70 dark:hover:bg-[#14b8a6]/15 cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm font-bengali text-slate-600 dark:text-slate-400 break-words">
                    {activeExamplePair.bengaliSentence}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCardIndex((i) => (i - 1 + filteredWords.length) % filteredWords.length);
                  setFlipped(false);
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              <button
                type="button"
                onClick={() => {
                  setCardIndex((i) => (i + 1) % filteredWords.length);
                  setFlipped(false);
                }}
                className="sm:order-3 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => speakGerman(activeCard.german)}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#0f766e] dark:text-[#14b8a6]" />
                Pronounce Word
              </button>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                Flip
              </button>
            </div>

            {/* German Voice & Speed Controls */}
            <div className="mt-4 pt-4 border-t border-[#e2f4ee] dark:border-[#132738] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">Speed:</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-md">
                  <button
                    type="button"
                    onClick={() => setSpeechSpeed('normal')}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      speechSpeed === 'normal'
                        ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeechSpeed('slow')}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      speechSpeed === 'slow'
                        ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Slow (0.7x)
                  </button>
                </div>
              </div>

              {germanSpeech.germanVoices.length > 0 ? (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="german-voice-select"
                    className="text-slate-500 dark:text-slate-400 shrink-0"
                  >
                    Voice:
                  </label>
                  <select
                    id="german-voice-select"
                    value={germanSpeech.selectedVoiceURI}
                    onChange={(e) => germanSpeech.setSelectedVoiceURI(e.target.value)}
                    className="w-full sm:w-auto max-w-[240px] px-2.5 py-1.5 text-xs rounded-md border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-slate-700 dark:text-slate-200"
                  >
                    {germanSpeech.germanVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              ) : germanSpeech.voicesLoaded ? (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Using phonetic German fallback (install German de-DE TTS on your device for native voice).
                </p>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
          {/* Mobile Word Cards */}
          <div className="md:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
            {filteredWords.map((word) => {
              const pair = getWordExamplePair(word);
              return (
                <div key={word.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6]">
                        Week {String(word.weekNumber).padStart(2, '0')}
                        {word.partOfSpeech ? ` · ${word.partOfSpeech}` : ''}
                      </p>
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                        {word.german}
                      </p>
                      <p className="text-sm font-bengali text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                        {word.bengali}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakGerman(word.german)}
                        aria-label={`Pronounce ${word.german}`}
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[#cfeae2] dark:border-[#183044] text-[#0f766e] dark:text-[#14b8a6] hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(word)}
                            aria-label={`Edit ${word.german}`}
                            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWord(word)}
                            aria-label={`Delete ${word.german}`}
                            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5 break-words">
                    <p>“{pair.germanSentence}”</p>
                    <p className="font-bengali text-slate-500 dark:text-slate-400">
                      {pair.bengaliSentence}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-5">Week</th>
                  <th className="py-3.5 px-5">German (Deutsch)</th>
                  <th className="py-3.5 px-5">Bengali (বাংলা)</th>
                  <th className="py-3.5 px-5">Example Sentence</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                {filteredWords.map((word) => {
                  const pair = getWordExamplePair(word);
                  return (
                    <tr
                      key={word.id}
                      className="hover:bg-[#f0fdf9] dark:hover:bg-[#102233]/70 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-[#0f766e] dark:text-[#14b8a6] whitespace-nowrap">
                        W{String(word.weekNumber).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {word.german}
                        </p>
                        {word.partOfSpeech && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                            {word.partOfSpeech}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-5 font-bengali text-slate-800 dark:text-slate-200">
                        {word.bengali}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                        <p>{pair.germanSentence}</p>
                        <p className="font-bengali text-slate-400 dark:text-slate-500 mt-0.5">
                          {pair.bengaliSentence}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => speakGerman(word.german)}
                            title="Pronounce German"
                            className="p-2 rounded-lg text-slate-500 hover:text-[#0f766e] dark:hover:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(word)}
                                title="Edit word"
                                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWord(word)}
                                title="Delete word"
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Admin Add/Edit Word Modal */}
      {showWordModal && (
        <div className="fixed inset-0 z-50 bg-[#07111a]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="max-w-lg w-full max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-t-2xl sm:rounded-xl p-5 sm:p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
              {editingWord ? 'Edit Vocabulary Word' : 'Add Vocabulary Word'}
            </h3>
            <form onSubmit={handleSaveWord} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Weekly Batch
                </label>
                <select
                  required
                  value={batchInputId}
                  onChange={(e) => setBatchInputId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      Week {String(b.weekNumber).padStart(2, '0')} — {b.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    German Word / Phrase
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={germanInput}
                    onChange={(e) => setGermanInput(e.target.value)}
                    placeholder="e.g. Guten Morgen"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bengali Meaning (বাংলা)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    value={bengaliInput}
                    onChange={(e) => setBengaliInput(e.target.value)}
                    placeholder="e.g. সুপ্রভাত"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] font-bengali"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Part of Speech (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={posInput}
                    onChange={(e) => setPosInput(e.target.value)}
                    placeholder="Nomen, Verb, Adjektiv..."
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Accepted Variants (comma or / separated)
                  </label>
                  <input
                    type="text"
                    value={variantsInput}
                    onChange={(e) => setVariantsInput(e.target.value)}
                    placeholder="e.g. শুভ সকাল, Morgen"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  German Example Sentence (optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={exampleInput}
                  onChange={(e) => setExampleInput(e.target.value)}
                  placeholder="e.g. Guten Morgen, wie geht es Ihnen?"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bengali Sentence Meaning (বাক্যের বাংলা অর্থ — optional)
                </label>
                <input
                  type="text"
                  maxLength={360}
                  value={exampleBnInput}
                  onChange={(e) => setExampleBnInput(e.target.value)}
                  placeholder="e.g. সুপ্রভাত, আপনি কেমন আছেন?"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] font-bengali"
                />
              </div>

              {feedbackMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{feedbackMsg}</p>}

              <div className="grid grid-cols-2 sm:flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWordModal(false)}
                  className="min-h-[42px] px-4 py-2 text-xs font-medium rounded-lg border border-[#cfeae2] dark:border-[#183044] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Word'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
