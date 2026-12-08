import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Layers,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { useDirectSpeech } from '../hooks/useDirectSpeech';
import { AyahRangePickerModal } from './AyahRangePickerModal';
import {
  Ayah,
  fetchFullQuranForOffline,
  fetchSurah,
  isQuranWordMatch,
  stripTashkeel,
  SurahData,
  SurahMeta,
  tokenizeAyah,
} from '../lib/quranUtils';
import { getAyahAudioUrl } from '../data/reciters';
import { getCachedAyahBlob } from '../lib/reciterAudioCache';
import { cn } from '../lib/utils';
import type {
  ExamLengthOption,
  ExamQuestionStatus,
  ExamScope,
  Reciter,
} from '../types';

export interface QuranExamQuestion {
  id: string;
  surahNumber: number;
  surahName: string;
  surahEnglishName: string;
  juz: number;
  promptAyah: Ayah;
  continuationAyahs: Ayah[];
  status: ExamQuestionStatus;
}

interface QuranExamPanelProps {
  surahsList: SurahMeta[];
  initialSurahNumber: number;
  initialSurahData: SurahData | null;
  selectedReciter: Reciter;
  onOpenSurahInMushaf?: (surahNumber: number, ayahNumberInSurah: number) => void;
}

const QUESTION_COUNT_OPTIONS = [5, 10, 15, 20] as const;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuranExamPanel({
  surahsList,
  initialSurahNumber,
  initialSurahData,
  selectedReciter,
  onOpenSurahInMushaf,
}: QuranExamPanelProps) {
  const { language, t } = useSettings();
  const isRtl = language === 'ar';
  const uiDir = isRtl ? 'rtl' : 'ltr';

  // Setup State
  const [stage, setStage] = useState<'setup' | 'running' | 'results'>('setup');
  const [scope, setScope] = useState<ExamScope>('juz');
  const [selectedJuzs, setSelectedJuzs] = useState<number[]>([30]);
  const [rangeSurahNum, setRangeSurahNum] = useState<number>(initialSurahNumber || 1);
  const [rangeSurahData, setRangeSurahData] = useState<SurahData | null>(initialSurahData);
  const [rangeFromAyah, setRangeFromAyah] = useState<number>(1);
  const [rangeToAyah, setRangeToAyah] = useState<number>(
    initialSurahData ? Math.min(20, initialSurahData.ayahs.length) : 10
  );
  const [showRangePicker, setShowRangePicker] = useState(false);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [contLength, setContLength] = useState<ExamLengthOption>(1);
  const [loadingExam, setLoadingExam] = useState(false);
  const [setupError, setSetupError] = useState('');

  // Running Exam State
  const [questions, setQuestions] = useState<QuranExamQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [examSeconds, setExamSeconds] = useState(0);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [matchedWordCount, setMatchedWordCount] = useState(0);
  const [hintWordCount, setHintWordCount] = useState(0);
  const [micActive, setMicActive] = useState(false);
  const [audioPlayingMode, setAudioPlayingMode] = useState<null | 'prompt' | 'answer'>(null);

  const examAudioRef = useRef<HTMLAudioElement | null>(null);
  const examBlobUrlRef = useRef<string | null>(null);
  const answerPlayQueueRef = useRef<Ayah[]>([]);
  const recognitionRef = useRef<any>(null);
  const micActiveRef = useRef(false);
  const matchedWordCountRef = useRef(0);

  useEffect(() => {
    micActiveRef.current = micActive;
  }, [micActive]);

  useEffect(() => {
    matchedWordCountRef.current = matchedWordCount;
  }, [matchedWordCount]);

  // Load selected Surah metadata for Ayah Range mode
  useEffect(() => {
    if (scope !== 'ayah_range') return;
    let active = true;
    fetchSurah(rangeSurahNum)
      .then((data) => {
        if (!active) return;
        setRangeSurahData(data);
        setRangeFromAyah((prev) => Math.max(1, Math.min(prev, data.ayahs.length)));
        setRangeToAyah((prev) => {
          const maxA = data.ayahs.length;
          if (prev < 2 || prev > maxA) return maxA;
          return prev;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scope, rangeSurahNum]);

  // Exam timer while running
  useEffect(() => {
    if (stage !== 'running') return;
    const timer = window.setInterval(() => {
      setExamSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  // Cleanup audio & mic on unmount
  useEffect(() => {
    return () => {
      stopExamAudio();
      stopExamMic();
    };
  }, []);

  const currentQuestion = questions[currentIdx] ?? null;

  const expectedContinuationTokens = useMemo(() => {
    if (!currentQuestion) return [];
    const list: { raw: string; ayahIdx: number; ayahNumberInSurah: number }[] = [];
    currentQuestion.continuationAyahs.forEach((ay, aIdx) => {
      const toks = tokenizeAyah(ay.text).filter((tk) => !tk.isOrnament);
      for (const tk of toks) {
        list.push({
          raw: tk.raw,
          ayahIdx: aIdx,
          ayahNumberInSurah: ay.numberInSurah,
        });
      }
    });
    return list;
  }, [currentQuestion]);

  const stopExamAudio = () => {
    answerPlayQueueRef.current = [];
    if (examAudioRef.current) {
      examAudioRef.current.pause();
      examAudioRef.current.onended = null;
    }
    if (examBlobUrlRef.current) {
      URL.revokeObjectURL(examBlobUrlRef.current);
      examBlobUrlRef.current = null;
    }
    setAudioPlayingMode(null);
  };

  const resolveSingleAyahSrc = async (
    surahNum: number,
    ayahInSurah: number,
    globalAyahNum: number
  ): Promise<string> => {
    const cached = await getCachedAyahBlob(selectedReciter.id, surahNum, ayahInSurah);
    if (cached) {
      const url = URL.createObjectURL(cached);
      if (examBlobUrlRef.current) URL.revokeObjectURL(examBlobUrlRef.current);
      examBlobUrlRef.current = url;
      return url;
    }
    return getAyahAudioUrl(selectedReciter, surahNum, ayahInSurah, globalAyahNum);
  };

  const handleToggleAudio = async (target: 'prompt' | 'answer') => {
    if (!currentQuestion) return;
    if (audioPlayingMode === target) {
      stopExamAudio();
      return;
    }
    stopExamAudio();
    if (micActiveRef.current) stopExamMic();

    const audio = examAudioRef.current;
    if (!audio) return;

    if (target === 'prompt') {
      setAudioPlayingMode('prompt');
      const src = await resolveSingleAyahSrc(
        currentQuestion.surahNumber,
        currentQuestion.promptAyah.numberInSurah,
        currentQuestion.promptAyah.number
      );
      audio.src = src;
      audio.onended = () => setAudioPlayingMode(null);
      audio.play().catch(() => setAudioPlayingMode(null));
      return;
    }

    // Play continuation Ayahs sequentially
    const queue = [...currentQuestion.continuationAyahs];
    if (queue.length === 0) return;
    setAudioPlayingMode('answer');

    const playNextAnswerAyah = async () => {
      const next = queue.shift();
      if (!next) {
        setAudioPlayingMode(null);
        return;
      }
      const src = await resolveSingleAyahSrc(
        currentQuestion.surahNumber,
        next.numberInSurah,
        next.number
      );
      audio.src = src;
      audio.onended = () => {
        void playNextAnswerAyah();
      };
      audio.play().catch(() => setAudioPlayingMode(null));
    };

    void playNextAnswerAyah();
  };

  const applySpokenTranscript = (rawTranscript: string) => {
    if (!currentQuestion || expectedContinuationTokens.length === 0) return;
    const words = stripTashkeel(rawTranscript)
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length === 0) return;

    let cursor = matchedWordCountRef.current;
    for (const spokenWord of words) {
      if (cursor >= expectedContinuationTokens.length) break;
      const expectedTok = expectedContinuationTokens[cursor];
      if (isQuranWordMatch(spokenWord, expectedTok.raw, 'reading')) {
        cursor += 1;
      } else if (cursor + 1 < expectedContinuationTokens.length) {
        // Allow 1 skipped word recovery
        if (isQuranWordMatch(spokenWord, expectedContinuationTokens[cursor + 1].raw, 'reading')) {
          cursor += 2;
        }
      }
    }

    if (cursor > matchedWordCountRef.current) {
      matchedWordCountRef.current = cursor;
      setMatchedWordCount(cursor);
    }
  };

  const { startDirectMic, stopDirectMic } = useDirectSpeech({
    onTranscript: (transcript) => {
      applySpokenTranscript(transcript);
    },
    onError: () => {
      setMicActive(false);
      micActiveRef.current = false;
    },
  });

  const stopExamMic = () => {
    micActiveRef.current = false;
    setMicActive(false);
    stopDirectMic();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const startExamMic = () => {
    stopExamAudio();
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      setMicActive(true);
      micActiveRef.current = true;
      void startDirectMic().then((ok) => {
        if (!ok) {
          setMicActive(false);
          micActiveRef.current = false;
        }
      });
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev: any) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const txt = ev.results[i]?.[0]?.transcript || '';
          if (txt) applySpokenTranscript(txt);
        }
      };
      rec.onerror = () => {
        // fallback cleanly to DirectMic if browser speech blocked
        stopExamMic();
      };
      rec.onend = () => {
        if (micActiveRef.current) {
          try {
            rec.start();
          } catch {
            setMicActive(false);
            micActiveRef.current = false;
          }
        }
      };
      recognitionRef.current = rec;
      setMicActive(true);
      micActiveRef.current = true;
      rec.start();
    } catch {
      setMicActive(false);
      micActiveRef.current = false;
    }
  };

  const toggleJuz = (juzNum: number) => {
    setSetupError('');
    setSelectedJuzs((prev) =>
      prev.includes(juzNum)
        ? prev.filter((n) => n !== juzNum)
        : [...prev, juzNum].sort((a, b) => a - b)
    );
  };

  const handleStartExam = async () => {
    setSetupError('');
    if (scope === 'juz' && selectedJuzs.length === 0) {
      setSetupError(t.examNoJuzError);
      return;
    }

    setLoadingExam(true);
    try {
      let candidates: QuranExamQuestion[] = [];

      if (scope === 'ayah_range') {
        const sData =
          rangeSurahData && rangeSurahData.number === rangeSurahNum
            ? rangeSurahData
            : await fetchSurah(rangeSurahNum);
        const startAyah = Math.max(1, Math.min(rangeFromAyah, sData.ayahs.length));
        const endAyah = Math.max(startAyah, Math.min(rangeToAyah, sData.ayahs.length));
        const slice = sData.ayahs.filter(
          (a) => a.numberInSurah >= startAyah && a.numberInSurah <= endAyah
        );
        if (slice.length < 2) {
          setSetupError(t.examRangeTooShortError);
          setLoadingExam(false);
          return;
        }
        for (let i = 0; i < slice.length - 1; i++) {
          const prompt = slice[i];
          const cont = slice.slice(i + 1, Math.min(slice.length, i + 1 + contLength));
          if (cont.length === 0) continue;
          candidates.push({
            id: `${sData.number}:${prompt.numberInSurah}`,
            surahNumber: sData.number,
            surahName: sData.name,
            surahEnglishName: sData.englishName,
            juz: prompt.juz || 1,
            promptAyah: prompt,
            continuationAyahs: cont,
            status: 'pending',
          });
        }
      } else {
        const allSurahs = await fetchFullQuranForOffline();
        const juzSet = new Set(selectedJuzs);

        for (const s of allSurahs) {
          for (let i = 0; i < s.ayahs.length - 1; i++) {
            const prompt = s.ayahs[i];
            if (scope === 'juz' && !juzSet.has(prompt.juz || 1)) {
              continue;
            }
            const cont = s.ayahs.slice(i + 1, Math.min(s.ayahs.length, i + 1 + contLength));
            if (cont.length === 0) continue;
            candidates.push({
              id: `${s.number}:${prompt.numberInSurah}`,
              surahNumber: s.number,
              surahName: s.name,
              surahEnglishName: s.englishName,
              juz: prompt.juz || 1,
              promptAyah: prompt,
              continuationAyahs: cont,
              status: 'pending',
            });
          }
        }
      }

      if (candidates.length === 0) {
        setSetupError(t.examRangeTooShortError);
        setLoadingExam(false);
        return;
      }

      const chosen = shuffleArray(candidates).slice(
        0,
        Math.min(questionCount, candidates.length)
      );

      stopExamAudio();
      stopExamMic();
      setQuestions(chosen);
      setCurrentIdx(0);
      setExamSeconds(0);
      setAnswerRevealed(false);
      setMatchedWordCount(0);
      matchedWordCountRef.current = 0;
      setHintWordCount(0);
      setStage('running');
    } catch {
      setSetupError(t.examLoadError);
    } finally {
      setLoadingExam(false);
    }
  };

  const resetQuestionInteractions = () => {
    stopExamAudio();
    stopExamMic();
    setAnswerRevealed(false);
    setMatchedWordCount(0);
    matchedWordCountRef.current = 0;
    setHintWordCount(0);
  };

  const gradeCurrentQuestion = (status: ExamQuestionStatus) => {
    resetQuestionInteractions();
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === currentIdx ? { ...q, status } : q))
    );
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((idx) => idx + 1);
    } else {
      setStage('results');
    }
  };

  const handleFinishEarly = () => {
    resetQuestionInteractions();
    setQuestions((prev) =>
      prev.map((q) => (q.status === 'pending' ? { ...q, status: 'skipped' } : q))
    );
    setStage('results');
  };

  const handleRetestMissed = () => {
    const missed = questions
      .filter((q) => q.status !== 'correct')
      .map((q) => ({ ...q, status: 'pending' as const }));
    if (missed.length === 0) return;
    resetQuestionInteractions();
    setQuestions(shuffleArray(missed));
    setCurrentIdx(0);
    setExamSeconds(0);
    setStage('running');
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const correctCount = questions.filter((q) => q.status === 'correct').length;
  const reviewCount = questions.filter((q) => q.status === 'review').length;
  const skippedCount = questions.filter((q) => q.status === 'skipped').length;
  const scorePercent =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  const micCompletionPercent =
    expectedContinuationTokens.length > 0
      ? Math.min(
          100,
          Math.round((matchedWordCount / expectedContinuationTokens.length) * 100)
        )
      : 0;
  const micVerifiedSuccess =
    expectedContinuationTokens.length > 0 &&
    matchedWordCount >= Math.max(1, Math.ceil(expectedContinuationTokens.length * 0.8));

  const visibleFrontier = answerRevealed
    ? Number.MAX_SAFE_INTEGER
    : Math.max(matchedWordCount, hintWordCount);

  return (
    <div className="w-full flex flex-col gap-4 pb-12" dir={uiDir}>
      <audio ref={examAudioRef} className="hidden" />

      {/* SETUP STAGE */}
      {stage === 'setup' && (
        <section className="ui-panel rounded-3xl p-4 sm:p-6 lg:p-7 flex flex-col gap-5 shadow-lg">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <ClipboardCheck size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--color-on-surface)]">
                {t.examTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                {t.examSubtitle}
              </p>
            </div>
          </div>

          {/* Scope Selector */}
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
              {t.examScopeLabel}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSetupError('');
                  setScope('juz');
                }}
                className={cn(
                  'min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                  scope === 'juz'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]/60'
                )}
              >
                <Layers size={16} className="shrink-0" />
                <span>{t.examScopeJuz}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSetupError('');
                  setScope('full_quran');
                }}
                className={cn(
                  'min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                  scope === 'full_quran'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]/60'
                )}
              >
                <BookOpen size={16} className="shrink-0" />
                <span>{t.examScopeFullQuran}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSetupError('');
                  setScope('ayah_range');
                }}
                className={cn(
                  'min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                  scope === 'ayah_range'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]/60'
                )}
              >
                <SlidersHorizontal size={16} className="shrink-0" />
                <span>{t.examScopeAyahRange}</span>
              </button>
            </div>
          </div>

          {/* Scope Details */}
          {scope === 'juz' && (
            <div className="liquid-inner-card rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--color-on-surface)]">
                  {t.examJuzSelectHint}{' '}
                  <span className="text-[var(--color-primary)] tabular-nums">
                    ({t.examSelectedJuzCount.replace('{count}', String(selectedJuzs.length))})
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedJuzs([30])}
                    className="min-h-[36px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    {t.examSelectJuzAmmaBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedJuzs(Array.from({ length: 30 }, (_, i) => i + 1))
                    }
                    className="min-h-[36px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    {t.examSelectAllJuzBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedJuzs([])}
                    className="min-h-[36px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
                  >
                    {t.examClearJuzBtn}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-1.5 sm:gap-2">
                {Array.from({ length: 30 }, (_, idx) => idx + 1).map((jNum) => {
                  const active = selectedJuzs.includes(jNum);
                  return (
                    <button
                      key={jNum}
                      type="button"
                      onClick={() => toggleJuz(jNum)}
                      className={cn(
                        'min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)] shadow-sm'
                          : 'bg-[var(--color-surface)]/45 border-[var(--color-surface-variant)] text-[var(--color-on-surface)] hover:border-[var(--color-primary)]/50'
                      )}
                    >
                      {jNum}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {scope === 'full_quran' && (
            <div className="liquid-inner-card rounded-2xl p-4 flex items-center gap-3 border-[var(--color-primary)]/35">
              <Sparkles size={20} className="text-[var(--color-secondary)] shrink-0" />
              <p className="text-xs sm:text-sm text-[var(--color-on-surface)] leading-relaxed">
                {t.examFullQuranDesc}
              </p>
            </div>
          )}

          {scope === 'ayah_range' && (
            <div className="liquid-inner-card rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <label className="flex flex-col gap-1.5 sm:col-span-1">
                  <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                    {t.examRangeSurahLabel}
                  </span>
                  <select
                    value={rangeSurahNum}
                    onChange={(e) => setRangeSurahNum(Number(e.target.value))}
                    className="min-h-[44px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm font-bold text-[var(--color-on-surface)]"
                  >
                    {surahsList.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {isRtl ? s.name : s.englishName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                    {t.examRangeFromLabel}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={rangeSurahData?.ayahs.length ?? 286}
                    value={rangeFromAyah}
                    onChange={(e) =>
                      setRangeFromAyah(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="min-h-[44px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm font-bold text-[var(--color-on-surface)] tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                    {t.examRangeToLabel}
                  </span>
                  <input
                    type="number"
                    min={rangeFromAyah}
                    max={rangeSurahData?.ayahs.length ?? 286}
                    value={rangeToAyah}
                    onChange={(e) =>
                      setRangeToAyah(
                        Math.max(rangeFromAyah, Number(e.target.value) || rangeFromAyah)
                      )
                    }
                    className="min-h-[44px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm font-bold text-[var(--color-on-surface)] tabular-nums"
                  />
                </label>
              </div>

              {rangeSurahData && (
                <button
                  type="button"
                  onClick={() => setShowRangePicker(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--color-secondary)]/50 bg-[var(--color-secondary)]/12 text-[var(--color-secondary)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[var(--color-secondary)]/20 cursor-pointer"
                >
                  <ListChecks size={16} />
                  <span>{t.examPickRangeTouchBtn}</span>
                </button>
              )}
            </div>
          )}

          {/* Question Count & Continuation Length */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                {t.examQuestionCountLabel}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {QUESTION_COUNT_OPTIONS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={cn(
                      'min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer',
                      questionCount === cnt
                        ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                {t.examContLengthLabel}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as ExamLengthOption[]).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setContLength(len)}
                    className={cn(
                      'min-h-[44px] rounded-xl border text-xs font-bold transition-colors cursor-pointer',
                      contLength === len
                        ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] border-[var(--color-secondary)]'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    {len === 1 ? t.examCont1 : len === 2 ? t.examCont2 : t.examCont3}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {setupError && (
            <div className="rounded-2xl border border-[var(--color-error)] bg-[var(--color-error-dim)]/25 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[var(--color-error)]">
              {setupError}
            </div>
          )}

          <button
            type="button"
            disabled={loadingExam}
            onClick={() => void handleStartExam()}
            className="w-full min-h-[50px] px-5 ui-button bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {loadingExam ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>{t.examLoadingBtn}</span>
              </>
            ) : (
              <>
                <ClipboardCheck size={18} />
                <span>{t.examStartBtn}</span>
              </>
            )}
          </button>
        </section>
      )}

      {/* RUNNING EXAM STAGE */}
      {stage === 'running' && currentQuestion && (
        <section className="flex flex-col gap-3.5 sm:gap-4">
          {/* Top Progress & Timer Bar */}
          <div className="ui-panel rounded-3xl p-3.5 sm:p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold">
                <span className="text-[var(--color-primary)] tabular-nums">
                  {t.examQuestionProgress
                    .replace('{cur}', String(currentIdx + 1))
                    .replace('{total}', String(questions.length))}
                </span>
                <span className="opacity-35">·</span>
                <span className="font-quran text-sm sm:text-base text-[var(--color-on-surface)]">
                  {currentQuestion.surahName}
                </span>
                <span className="opacity-35">·</span>
                <span className="text-[var(--color-on-surface-variant)] tabular-nums">
                  {isRtl
                    ? `الجزء ${currentQuestion.juz}`
                    : `Juz ${currentQuestion.juz}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-on-surface-variant)] tabular-nums">
                  <Clock size={14} />
                  <span>{formatTimer(examSeconds)}</span>
                </span>
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  className="min-h-[38px] px-3 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-error)] hover:border-[var(--color-error)] cursor-pointer"
                >
                  {t.examEndBtn}
                </button>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-[var(--color-surface-variant)]/40 overflow-hidden">
              <div
                className="h-full bg-[var(--color-primary)] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIdx + 1) / questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Prompt Ayah Card */}
          <div className="ui-panel rounded-3xl p-4 sm:p-6 flex flex-col gap-3.5 border-[var(--color-primary)]/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)]">
                {t.examPromptInstruction}
              </span>
              <button
                type="button"
                onClick={() => void handleToggleAudio('prompt')}
                className={cn(
                  'min-h-[44px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors',
                  audioPlayingMode === 'prompt'
                    ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] border-[var(--color-secondary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]'
                )}
              >
                {audioPlayingMode === 'prompt' ? (
                  <>
                    <Square size={14} fill="currentColor" />
                    <span>{t.examStopAudioBtn}</span>
                  </>
                ) : (
                  <>
                    <Volume2 size={15} />
                    <span>{t.examPlayPromptBtn}</span>
                  </>
                )}
              </button>
            </div>

            <div
              dir="rtl"
              lang="ar"
              className="rounded-2xl liquid-inner-card p-4 sm:p-6 text-right font-quran text-[clamp(21px,5.8vw,30px)] leading-[2.25] text-[var(--color-on-surface)]"
            >
              {currentQuestion.promptAyah.text}{' '}
              <span className="inline-flex items-center justify-center w-8 h-8 mx-1 rounded-full border border-[var(--color-secondary)]/60 font-ui text-xs tabular-nums align-middle">
                {currentQuestion.promptAyah.numberInSurah}
              </span>
            </div>
          </div>

          {/* Expected Continuation Area */}
          <div className="ui-panel rounded-3xl p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-[var(--color-on-surface-variant)]">
                {t.examAnswerSectionTitle.replace(
                  '{count}',
                  String(currentQuestion.continuationAyahs.length)
                )}
              </span>

              {micVerifiedSuccess && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)]">
                  <CheckCircle2 size={15} />
                  <span>{t.examMicMatchedBadge}</span>
                </span>
              )}
            </div>

            {/* Continuation Verses (Masked until recited via Mic, hinted, or revealed) */}
            <div
              dir="rtl"
              lang="ar"
              className="rounded-2xl liquid-inner-card p-4 sm:p-6 text-right font-quran text-[clamp(20px,5.4vw,28px)] leading-[2.3] text-[var(--color-on-surface)]"
            >
              {(() => {
                let globalWordCursor = 0;
                return currentQuestion.continuationAyahs.map((ay) => {
                  const tokens = tokenizeAyah(ay.text);
                  return (
                    <span key={ay.number} className="inline">
                      {tokens.map((tok, tIdx) => {
                        if (tok.isOrnament) {
                          return (
                            <span key={tIdx} className="mx-1 opacity-75">
                              {tok.raw}{' '}
                            </span>
                          );
                        }
                        const wordPos = globalWordCursor++;
                        const isMatched = wordPos < matchedWordCount;
                        const isVisible = answerRevealed || wordPos < visibleFrontier;

                        return (
                          <span
                            key={tIdx}
                            className={cn(
                              'inline rounded px-0.5 transition-colors',
                              isMatched && 'text-[var(--color-primary)] font-semibold',
                              !isVisible && 'text-transparent bg-current/15 select-none'
                            )}
                          >
                            {tok.raw}{' '}
                          </span>
                        );
                      })}
                      <span className="inline-flex items-center justify-center w-7 h-7 mx-1 rounded-full border border-[var(--color-secondary)]/50 font-ui text-[11px] tabular-nums align-middle opacity-80">
                        {ay.numberInSurah}
                      </span>{' '}
                    </span>
                  );
                });
              })()}
            </div>

            {!answerRevealed && matchedWordCount === 0 && hintWordCount === 0 && (
              <p className="text-xs text-[var(--color-on-surface-variant)]">
                {t.examHiddenMaskHint}
              </p>
            )}

            {/* Mic Progress Indicator when active or partially matched */}
            {(micActive || matchedWordCount > 0) && (
              <div className="flex items-center gap-2.5">
                <div className="flex-1 h-1.5 rounded-full bg-[var(--color-surface-variant)]/40 overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all"
                    style={{ width: `${micCompletionPercent}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-[var(--color-primary)] tabular-nums">
                  {micCompletionPercent}%
                </span>
              </div>
            )}

            {/* Interactive Controls Row */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => (micActive ? stopExamMic() : startExamMic())}
                className={cn(
                  'min-h-[44px] px-4 rounded-full border text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors',
                  micActive
                    ? 'bg-[var(--color-error-dim)] border-[var(--color-error)] text-[var(--color-error)]'
                    : 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                )}
              >
                {micActive ? <MicOff size={16} /> : <Mic size={16} />}
                <span>{micActive ? t.examMicStopBtn : t.examMicStartBtn}</span>
              </button>

              {!answerRevealed && (
                <button
                  type="button"
                  onClick={() =>
                    setHintWordCount((prev) =>
                      Math.min(
                        expectedContinuationTokens.length,
                        Math.max(prev, matchedWordCount) + 1
                      )
                    )
                  }
                  className="min-h-[44px] px-3.5 rounded-full liquid-inner-card text-xs sm:text-sm font-bold text-[var(--color-secondary)] hover:border-[var(--color-secondary)] cursor-pointer"
                >
                  {t.examHintWordBtn}
                </button>
              )}

              <button
                type="button"
                onClick={() => setAnswerRevealed((v) => !v)}
                className="min-h-[44px] px-3.5 rounded-full liquid-inner-card text-xs sm:text-sm font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                {answerRevealed ? <EyeOff size={15} /> : <Eye size={15} />}
                <span>{answerRevealed ? t.examHideAllBtn : t.examRevealAllBtn}</span>
              </button>

              {answerRevealed && (
                <button
                  type="button"
                  onClick={() => void handleToggleAudio('answer')}
                  className={cn(
                    'min-h-[44px] px-3.5 rounded-full border text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer',
                    audioPlayingMode === 'answer'
                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] border-[var(--color-secondary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface)]'
                  )}
                >
                  {audioPlayingMode === 'answer' ? (
                    <>
                      <Square size={13} fill="currentColor" />
                      <span>{t.examStopAudioBtn}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 size={15} />
                      <span>{t.examPlayAnswerBtn}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Grade & Advance Buttons */}
            <div className="pt-2 border-t border-[var(--color-surface-variant)]/40 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => gradeCurrentQuestion('correct')}
                className="min-h-[46px] px-2.5 rounded-2xl bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
              >
                <Check size={16} />
                <span>{t.examMarkCorrectBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => gradeCurrentQuestion('review')}
                className="min-h-[46px] px-2.5 rounded-2xl border border-[var(--color-error)]/55 bg-[var(--color-error-dim)]/25 text-[var(--color-error)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <XCircle size={16} />
                <span>{t.examMarkReviewBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => gradeCurrentQuestion('skipped')}
                className="min-h-[46px] px-2.5 rounded-2xl liquid-inner-card text-[var(--color-on-surface-variant)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:text-[var(--color-on-surface)]"
              >
                <SkipForward size={15} />
                <span>{t.examSkipBtn}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* RESULTS STAGE */}
      {stage === 'results' && (
        <section className="ui-panel rounded-3xl p-4 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] flex items-center justify-center shrink-0">
                <Award size={24} />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[var(--color-on-surface)]">
                  {t.examResultsTitle}
                </h2>
                <p className="text-xs text-[var(--color-on-surface-variant)] tabular-nums">
                  {t.examDurationLabel}: {formatTimer(examSeconds)}
                </p>
              </div>
            </div>

            <div className="text-end">
              <div className="text-3xl font-extrabold text-[var(--color-primary)] tabular-nums">
                {scorePercent}%
              </div>
              <div className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                {t.examScoreLabel}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="liquid-inner-card rounded-2xl p-3 text-center">
              <div className="text-xl font-bold text-[var(--color-primary)] tabular-nums">
                {correctCount}
              </div>
              <div className="text-[11px] font-semibold text-[var(--color-on-surface-variant)]">
                {t.examCorrectCountLabel}
              </div>
            </div>
            <div className="liquid-inner-card rounded-2xl p-3 text-center">
              <div className="text-xl font-bold text-[var(--color-error)] tabular-nums">
                {reviewCount}
              </div>
              <div className="text-[11px] font-semibold text-[var(--color-on-surface-variant)]">
                {t.examReviewCountLabel}
              </div>
            </div>
            <div className="liquid-inner-card rounded-2xl p-3 text-center">
              <div className="text-xl font-bold text-[var(--color-on-surface-variant)] tabular-nums">
                {skippedCount}
              </div>
              <div className="text-[11px] font-semibold text-[var(--color-on-surface-variant)]">
                {t.examSkippedCountLabel}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {reviewCount + skippedCount > 0 && (
              <button
                type="button"
                onClick={handleRetestMissed}
                className="flex-1 min-w-[200px] min-h-[46px] px-4 rounded-2xl bg-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw size={16} />
                <span>{t.examRetestMissedBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                resetQuestionInteractions();
                setStage('setup');
              }}
              className="flex-1 min-w-[180px] min-h-[46px] px-4 rounded-2xl bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardCheck size={16} />
              <span>{t.examNewBtn}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--color-surface-variant)]/40">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface-variant)]">
              {t.examReviewListTitle}
            </h3>
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="liquid-inner-card rounded-2xl p-3.5 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="tabular-nums text-[var(--color-on-surface-variant)]">
                      #{idx + 1}
                    </span>
                    <span className="font-quran text-sm text-[var(--color-on-surface)]">
                      {q.surahName}
                    </span>
                    <span className="text-[var(--color-on-surface-variant)] tabular-nums">
                      ({q.promptAyah.numberInSurah} →{' '}
                      {q.continuationAyahs[q.continuationAyahs.length - 1]?.numberInSurah})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'font-bold text-xs',
                        q.status === 'correct'
                          ? 'text-[var(--color-primary)]'
                          : q.status === 'review'
                          ? 'text-[var(--color-error)]'
                          : 'text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {q.status === 'correct'
                        ? t.examStatusCorrect
                        : q.status === 'review'
                        ? t.examStatusReview
                        : t.examStatusSkipped}
                    </span>
                    {onOpenSurahInMushaf && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSurahInMushaf(q.surahNumber, q.promptAyah.numberInSurah)
                        }
                        className="min-h-[36px] px-2.5 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        {t.navMushaf}
                      </button>
                    )}
                  </div>
                </div>

                <p
                  dir="rtl"
                  lang="ar"
                  className="font-quran text-base sm:text-lg leading-loose text-[var(--color-on-surface)]"
                >
                  {q.promptAyah.text} ﴿{q.promptAyah.numberInSurah}﴾
                </p>
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-quran text-sm sm:text-base leading-loose text-[var(--color-primary)]"
                >
                  {q.continuationAyahs.map((a) => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ')}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Touch Ayah Range Picker Modal for Ayah Range Scope */}
      {showRangePicker && rangeSurahData && (
        <AyahRangePickerModal
          isOpen={true}
          title={t.examPickRangeTouchBtn}
          surahName={rangeSurahData.name}
          ayahs={rangeSurahData.ayahs.map((a) => ({
            numberInSurah: a.numberInSurah,
            text: a.text,
          }))}
          initialStart={rangeFromAyah}
          initialEnd={rangeToAyah}
          onClose={() => setShowRangePicker(false)}
          onConfirm={(startAyah, endAyah) => {
            setRangeFromAyah(startAyah);
            setRangeToAyah(endAyah);
          }}
        />
      )}
    </div>
  );
}
