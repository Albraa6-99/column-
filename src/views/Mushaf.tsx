import { useState, useEffect, useRef, useMemo, type TouchEvent } from 'react';
import {
  fetchSurah,
  fetchSurahsList,
  stripTashkeel,
  searchQuran,
  preloadQuranSearchIndex,
  tokenizeAyah,
  isQuranWordMatch,
  findAyahInCurrentSurah,
  matchMuqattaatPhrase,
  matchSurahOpeningWords,
  JUZ_START_POSITIONS,
  TOTAL_MUSHAF_PAGES,
  getDisplayPageNumber,
  getDisplayJuzNumber,
  getOrderedJuzList,
  isVoiceCloseSadaqallahCommand,
  isVoiceOpenBasmalaCommand,
  SurahData,
  SurahMeta,
  saveSession,
  Ayah,
} from '../lib/quranUtils';
import {
  getAllReciters,
  getReciterById,
  getCompleteFallbackReciter,
  isReciterSurahAvailable,
  getAyahAudioUrl,
  getSurahAudioUrl,
  fetchGlobalReciterMatches,
  saveCustomReciters,
  removeCustomReciter,
  fetchAyahTimingsForSurah,
  estimateAyahTimeRange,
  preloadGlobalReciterCatalog,
  scoreReciterMatch,
} from '../data/reciters';
import {
  getAllTafsirs,
  saveCustomTafsir,
  removeCustomTafsir,
  getTafsirById,
  fetchGlobalTafsirMatches,
  preloadGlobalTafsirCatalog,
  scoreTafsirMatch,
  fetchAyahTafsir,
  type AyahTafsirResult,
} from '../data/tafsirs';
import {
  getDownloadedSurahsMapForReciter,
  getCachedSurahBlob,
  getCachedAyahBlob,
  downloadReciterSurahForOffline,
  exportReciterSurahMp3ToDevice,
  exportSingleAyahMp3ToDevice,
  downloadFullQuranAudioOfflineForReciter,
  exportFullQuranReciterZipToDevice,
  deleteCachedReciterSurah,
  getFastMemoryAyahUrl,
  prefetchAyahAudioToMemory,
  type AudioDownloadProgress,
} from '../lib/reciterAudioCache';
import {
  fetchAuthenticTranslationForAyahs,
  synthesizeGeminiTtsUrl,
  exportSurahImagesZip,
  exportSurahPdf,
  exportFullQuranImagesZip,
  exportFullQuranPdf,
  type TranslatedAyahEntry,
} from '../lib/quranExportBundles';
import { SecretAdStudioModal } from '../components/SecretAdStudioModal';
import { AboutAppModal } from '../components/AboutAppModal';
import { LiteOfflineCustomizerModal } from '../components/LiteOfflineCustomizerModal';
import { RecitationRecordingModal } from '../components/RecitationRecordingModal';
import { AyahRangePickerModal } from '../components/AyahRangePickerModal';
import { QuranExamPanel } from '../components/QuranExamPanel';
import { HelpTrigger } from '../components/SpotlightGuide';
import { type ImitationSegment, splitAyahIntoImitationSegments } from '../lib/imitationAnalysis';
import { type MergedStudioRecording } from '../lib/audioMerge';
import {
  buildClipKey,
  fetchSurahEnglishStudyData,
  saveRecordedClipBlob,
  saveRecordedSessionMetadata,
  type SurahEnglishAyahData,
} from '../lib/recitationArchive';
import { USER_SELF_RECITER_ID } from '../lib/reciterAudioCache';
import { downloadOfflineHtmlApp } from '../lib/offlineExport';
import {
  AutoCorrectLevel,
  AyahTiming,
  ListenConfig,
  LiteOfflineConfig,
  Mistake,
  Level,
  Mode,
  OfflineEdition,
  Reciter,
  RecordedAyahEntry,
  RecordedRecitationSession,
  RecitationStudioMode,
  TafsirBook,
  ToleranceMode,
} from '../types';
import {
  Play,
  Pause,
  Mic,
  MicOff,
  Settings,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Book,
  Headphones,
  X,
  Star,
  Sun,
  Moon,
  Languages,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Repeat,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  VolumeX,
  Volume2,
  Square,
  PanelTopClose,
  PanelTopOpen,
  BookMarked,
  Image,
  Trash2,
  Download,
  HardDriveDownload,
  FileAudio,
  FileText,
  Archive,
  Globe,
  Type as TypeIcon,
  KeyRound,
  SlidersHorizontal,
  AudioWaveform,
  Plus,
  Minus,
  Minimize2,
  Info,
  HelpCircle,
  PlaySquare,
  Radio,
  ClipboardCheck,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useRecitationStudioRecorder } from '../hooks/useRecitationStudioRecorder';
import { useDirectSpeech } from '../hooks/useDirectSpeech';
import { useSettings } from '../SettingsContext';
import { safeStorage } from '../lib/safeStorage';

type MicEngine = 'direct' | 'browser';

export interface MushafBackgroundPlaybackInfo {
  playing: boolean;
  surahNumber: number;
  surahName: string;
  ayahNumberInSurah: number;
  reciterName: string;
}

interface MushafProps {
  initialSurah: number;
  initialPageOffset?: number;
  initialAyahNumberInSurah?: number;
  navNonce?: number;
  isViewActive?: boolean;
  externalPauseSignal?: number;
  onSessionHideUiChange?: (hidden: boolean) => void;
  onAudioPlaybackChange?: (info: MushafBackgroundPlaybackInfo | null) => void;
  onOpenGuideCenter?: () => void;
}

interface JumpCandidate {
  surahNumber: number;
  surahName: string;
  ayahIndexInSurah: number;
  ayahNumberInSurah: number;
  nextWordIndex?: number;
  page: number;
  text: string;
}

const isMobileSpeechDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))
  );
};

export function Mushaf({
  initialSurah,
  initialPageOffset = 0,
  initialAyahNumberInSurah,
  navNonce = 0,
  isViewActive = true,
  externalPauseSignal = 0,
  onSessionHideUiChange,
  onAudioPlaybackChange,
  onOpenGuideCenter,
}: MushafProps) {
  const {
    language,
    languageMode,
    theme,
    themeMode,
    mushafStyle,
    mushafLayout,
    micStyle,
    crossSurahMode,
    dailyWird,
    totalHasanat,
    selectedTafsirId,
    autoCloseOnSadaqallah,
    autoOpenOnBasmala,
    autoHideBarOnListen,
    quranFontSize,
    quranTranslationLang,
    showQuranTransliteration,
    aiVoiceGender,
    autoCorrectLevel,
    listenConfig,
    recitationStudio,
    imitateConfig,
    showHelpTriggers,
    dismissedGuideIds,
    guideVoiceEnabled,
    showIslamicTubeTab,
    showRadioTab,
    mushafOrderMode,
    t,
    updateSettings,
    restoreAllGuides,
    updateListenConfig,
    updateRecitationStudio,
    updateImitateConfig,
    recordWirdProgress,
    markWirdAyahRead,
    touchLastQuranRead,
    addHasanat,
    addReadingMinutes,
  } = useSettings();

  const [surah, setSurah] = useState<SurahData | null>(null);
  const surahRef = useRef<SurahData | null>(null);
  surahRef.current = surah;
  const nextSurahCacheRef = useRef<SurahData | null>(null);
  const surahCompletedAwaitingNextRef = useRef<boolean>(false);
  const surahTransitioningToRef = useRef<number | null>(null);
  const pendingTailWordsForNextSurahRef = useRef<{ words: string[]; isFinal: boolean } | null>(null);
  const recentSpokenBufferRef = useRef<{ word: string; ts: number }[]>([]);
  const [surahsList, setSurahsList] = useState<SurahMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);
  const [surahMenuTab, setSurahMenuTab] = useState<'surahs' | 'juz'>('surahs');
  const ayahRepeatCounterRef = useRef<number>(0);
  const surahRepeatCounterRef = useRef<number>(0);
  const [loopStatusBadge, setLoopStatusBadge] = useState<{ ayahRun: number; surahRun: number } | null>(
    null
  );
  const countedHasanatAyahsRef = useRef<Set<number>>(new Set());
  const pendingAutoStartListenRef = useRef<boolean>(false);
  const lastProgrammaticSeekAtRef = useRef<number>(0);

  // Global Tafsir Library & Full/Concise Viewer State
  const [tafsirsPool, setTafsirsPool] = useState<TafsirBook[]>(() => getAllTafsirs());
  const [tafsirSearch, setTafsirSearch] = useState('');
  const [globalTafsirResults, setGlobalTafsirResults] = useState<TafsirBook[]>([]);
  const [searchingGlobalTafsirs, setSearchingGlobalTafsirs] = useState(false);
  const [showTafsirModal, setShowTafsirModal] = useState(false);
  const [showTafsirBookPicker, setShowTafsirBookPicker] = useState(false);
  const [tafsirViewTab, setTafsirViewTab] = useState<'full' | 'concise'>('full');
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [tafsirResult, setTafsirResult] = useState<AyahTafsirResult | null>(null);
  const [tafsirAyahMeta, setTafsirAyahMeta] = useState<{
    surahNumber: number;
    surahName: string;
    ayahIndex: number;
    ayahNum: number;
    ayahText: string;
  } | null>(null);

  const activeTafsirBook = useMemo(
    () => getTafsirById(selectedTafsirId, tafsirsPool),
    [selectedTafsirId, tafsirsPool]
  );

  // Ayah Right-Click & Long-Press Context Menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    ayahIndex: number;
    ayah: Ayah;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef<boolean>(false);

  // Authentic Scholarly Quran Translation Modal State (Single Ayah + Full Surah, AR/EN Only)
  const [showTranslationModal, setShowTranslationModal] = useState(false);
  const [translationModeTab, setTranslationModeTab] = useState<'ayah' | 'surah'>('ayah');
  const [translationTargetLang, setTranslationTargetLang] = useState<'ar' | 'en'>(() =>
    language === 'en' ? 'en' : 'ar'
  );
  const [translationAyahIdx, setTranslationAyahIdx] = useState<number>(0);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationProgress, setTranslationProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [translationEntries, setTranslationEntries] = useState<TranslatedAyahEntry[]>([]);
  const [translationErrorMsg, setTranslationErrorMsg] = useState('');
  const translationAbortRef = useRef<AbortController | null>(null);

  // Gemini AI Voice Reader State (Male / Female) for Tafsir & Translations
  const [aiVoiceLoading, setAiVoiceLoading] = useState(false);
  const [aiVoicePlayingKey, setAiVoicePlayingKey] = useState<string | null>(null);
  const aiVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const aiVoiceObjectUrlRef = useRef<string | null>(null);
  const aiVoiceAbortRef = useRef<AbortController | null>(null);

  // Expanded Downloads Center (PDF, ZIP images, Full Quran Audio ZIP/Offline)
  const [showDownloadsModal, setShowDownloadsModal] = useState(false);
  const [bundleExportLabel, setBundleExportLabel] = useState<string | null>(null);
  const [bundleExportProgress, setBundleExportProgress] = useState<AudioDownloadProgress | null>(null);
  const bundleAbortRef = useRef<AbortController | null>(null);

  // Discreet Code Input & Hidden Creator Studio Modal
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [showSecretStudio, setShowSecretStudio] = useState(false);

  // Reciter Offline Audio Cache & Export State
  const [downloadedSurahsSet, setDownloadedSurahsSet] = useState<Set<number>>(new Set());
  const [reciterSurahCachedMap, setReciterSurahCachedMap] = useState<Record<string, boolean>>({});
  const [downloadingReciterId, setDownloadingReciterId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<AudioDownloadProgress | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const [selectedSurah, setSelectedSurah] = useState<number>(initialSurah);
  const [targetInitialAyah, setTargetInitialAyah] = useState<number>(0);
  const [pendingPageOffset, setPendingPageOffset] = useState<number>(initialPageOffset);
  const [pendingAyahNumberInSurah, setPendingAyahNumberInSurah] = useState<number | undefined>(
    initialAyahNumberInSurah
  );

  const [recitersPool, setRecitersPool] = useState<Reciter[]>(() => getAllReciters());
  const [selectedReciterId, setSelectedReciterId] = useState<string>(
    () => safeStorage.getItem('rattil_reciter_id') || recitersPool[0].id
  );
  const [reciterSearch, setReciterSearch] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState<Reciter[]>([]);
  const [searchingGlobalReciters, setSearchingGlobalReciters] = useState(false);
  const [reciterSearchAttempted, setReciterSearchAttempted] = useState(false);
  const [showReciterModal, setShowReciterModal] = useState(false);
  const [reciterVoiceListening, setReciterVoiceListening] = useState(false);
  const reciterVoiceRef = useRef<any>(null);

  const [mode, setMode] = useState<Mode>('read');
  const [level, setLevel] = useState<Level>(
    () => (safeStorage.getItem('rattil_level') as Level) || 'reading'
  );
  const [toleranceMode, setToleranceMode] = useState<ToleranceMode>(
    () => (safeStorage.getItem('toleranceMode') as ToleranceMode) || 'flexible'
  );
  const [autoCorrect, setAutoCorrect] = useState(
    () => safeStorage.getItem('autoCorrect') === 'true'
  );
  const [recordMistakes, setRecordMistakes] = useState(
    () => safeStorage.getItem('recordMistakes') !== 'false'
  );

  useEffect(() => {
    setSelectedSurah(initialSurah);
    setTargetInitialAyah(0);
    setPendingPageOffset(initialPageOffset);
    setPendingAyahNumberInSurah(initialAyahNumberInSurah);
  }, [initialSurah, initialPageOffset, initialAyahNumberInSurah, navNonce]);

  useEffect(() => {
    safeStorage.setItem('rattil_reciter_id', selectedReciterId);
  }, [selectedReciterId]);

  useEffect(() => {
    safeStorage.setItem('rattil_level', level);
  }, [level]);

  useEffect(() => {
    safeStorage.setItem('toleranceMode', toleranceMode);
  }, [toleranceMode]);

  useEffect(() => {
    safeStorage.setItem('autoCorrect', String(autoCorrect));
  }, [autoCorrect]);

  useEffect(() => {
    safeStorage.setItem('recordMistakes', String(recordMistakes));
  }, [recordMistakes]);

  const [showSettings, setShowSettings] = useState(false);
  const [openSettingsGroup, setOpenSettingsGroup] = useState<
    'display' | 'recitation' | 'audio' | 'downloads' | null
  >(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showLiteCustomizer, setShowLiteCustomizer] = useState(false);
  const [exportingOfflineEdition, setExportingOfflineEdition] = useState<OfflineEdition | null>(
    null
  );
  const [showSurahMenu, setShowSurahMenu] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState<boolean>(
    () => safeStorage.getItem('rattil_mushaf_header_hidden') === 'true'
  );
  const isHeaderHiddenRef = useRef<boolean>(isHeaderHidden);
  useEffect(() => {
    isHeaderHiddenRef.current = isHeaderHidden;
    safeStorage.setItem('rattil_mushaf_header_hidden', String(isHeaderHidden));
  }, [isHeaderHidden]);

  const [sessionUiHidden, setSessionUiHidden] = useState(false);
  const [userForceShowUi, setUserForceShowUi] = useState(false);
  const [englishStudyMap, setEnglishStudyMap] = useState<Record<number, SurahEnglishAyahData>>({});
  const [loadingEnglishStudy, setLoadingEnglishStudy] = useState(false);
  const [ayahRangePickerTarget, setAyahRangePickerTarget] = useState<null | 'studio' | 'imitate'>(
    null
  );
  const [imitateSessionActive, setImitateSessionActive] = useState(false);
  const imitateSessionActiveRef = useRef(false);
  const [imitatePhase, setImitatePhase] = useState<'idle' | 'reciter_turn' | 'user_turn'>('idle');
  const imitatePhaseRef = useRef<'idle' | 'reciter_turn' | 'user_turn'>('idle');
  const imitateUserSilenceTimerRef = useRef<number | null>(null);
  const imitateSegmentsQueueRef = useRef<ImitationSegment[]>([]);
  const imitateCurrentSegmentPosRef = useRef<number>(0);
  const imitateSpeechHeardInTurnRef = useRef<boolean>(false);
  const imitateSpeed = imitateConfig.speed;
  const imitateStopTimerRef = useRef<number | null>(null);
  const pendingImitateSegmentRef = useRef<{
    ayahIndex: number;
    segment: ImitationSegment | null;
  } | null>(null);
  const autoHiddenByListenRef = useRef<boolean>(false);
  const wasListenActivelyPlayingRef = useRef<boolean>(false);
  const sessionRestoreTimerRef = useRef<number | null>(null);
  const autoCorrectFailsafeTimerRef = useRef<number | null>(null);
  const autoCorrectQueueRef = useRef<number[]>([]);
  const autoCorrectResumePointRef = useRef<{ ayahIndex: number; wordIndex: number } | null>(null);
  const autoCorrectStopSecRef = useRef<number | null>(null);
  const autoCorrectTimerRef = useRef<number | null>(null);
  const pendingAutoCorrectWindowRef = useRef<{
    surah: SurahData;
    startIdx: number;
    endIdx: number;
    mistakeWordIdx: number;
    totalWords: number;
    level: AutoCorrectLevel;
    timings: AyahTiming[] | null;
  } | null>(null);
  const pendingAutoCorrectAyahSpotRef = useRef<{
    wordIdx: number;
    totalWords: number;
  } | null>(null);

  // Audio Playback State
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [isSurahPlaying, setIsSurahPlaying] = useState(false);
  const isSurahPlayingRef = useRef<boolean>(false);
  useEffect(() => {
    isSurahPlayingRef.current = isSurahPlaying;
  }, [isSurahPlaying]);
  const [surahAudioTime, setSurahAudioTime] = useState(0);
  const [surahAudioDuration, setSurahAudioDuration] = useState(0);
  const [surahTimings, setSurahTimings] = useState<AyahTiming[] | null>(null);
  const [toastMsg, setToastMsg] = useState<{
    text: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekAyahIndexRef = useRef<number | null>(null);

  // Voice & Recitation State
  const [isListening, setIsListening] = useState(false);
  const [activeAyahIndex, setActiveAyahIndex] = useState<number>(0);
  const [activeWordIndex, setActiveWordIndex] = useState<number>(0);
  const [errorWordIndex, setErrorWordIndex] = useState<number | null>(null);
  const [errorCount, setErrorCount] = useState(0);
  const [mistakeRenderTick, setMistakeRenderTick] = useState(0);

  // Cross-surah / Cross-page Jump UI (strictly waits for user click unless mode === 'auto')
  const [pendingJump, setPendingJump] = useState<{
    type: 'page' | 'surah';
    items: JumpCandidate[];
  } | null>(null);
  const [showJumpModal, setShowJumpModal] = useState(false);
  const [showFloatingJump, setShowFloatingJump] = useState(false);

  // Repetitions, Stars & Memorize Progressive Word-by-Word Reveal
  const [repetitions, setRepetitions] = useState<{ start: number; end: number; count: number }[]>(
    []
  );
  const [repStart, setRepStart] = useState<number>(0);
  const [highestAyah, setHighestAyah] = useState<number>(0);
  const [targetStars, setTargetStars] = useState<number[]>([]);
  const [revealedAyahs, setRevealedAyahs] = useState<Set<number>>(new Set());
  const [hintRevealedMap, setHintRevealedMap] = useState<Record<number, number>>({});

  // Book Page Flip State
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev' | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const recognitionRef = useRef<any>(null);
  const sessionMistakesRef = useRef<Mistake[]>([]);
  const activeAyahRef = useRef<HTMLSpanElement | null>(null);
  const mushafCanvasTopRef = useRef<HTMLDivElement | null>(null);
  const prevPageTrackedRef = useRef<{ surah: number; pageIdx: number } | null>(null);
  const audioErrorFallbackSurahsRef = useRef<Set<string>>(new Set());
  const audioFallbackNotifiedRef = useRef<Set<string>>(new Set());
  const lastCrossSearchKeyRef = useRef<string>('');
  const lastCrossSearchAtRef = useRef<number>(0);
  const lastMatchedSignatureRef = useRef<string>('');
  const lastMatchedRawWordRef = useRef<string>('');
  const pendingAutoCorrectResumeRef = useRef<boolean>(false);
  const countedWirdAyahsRef = useRef<Set<number>>(new Set());
  const countedWirdPagesRef = useRef<Set<number>>(new Set());

  const [micEngine, setMicEngine] = useState<MicEngine>(() => {
    const saved = safeStorage.getItem('rattil_mic_engine_v2');
    if (saved === 'direct' || saved === 'browser') return saved;
    return 'browser';
  });
  const micEngineRef = useRef<MicEngine>(micEngine);
  useEffect(() => {
    micEngineRef.current = micEngine;
    safeStorage.setItem('rattil_mic_engine_v2', micEngine);
  }, [micEngine]);

  const { startSessionRecorder, captureMistakeClip, resetSegment, stopSessionRecorder } =
    useAudioRecorder();

  const {
    studioRecordingActive,
    committedAyahNumbers: studioCommittedAyahs,
    retakesSkipped: studioRetakesSkipped,
    isMergingRecording: studioMerging,
    startStudioSession,
    pushRawPcmFrame: pushStudioPcmFrame,
    restartAyahTake: restartStudioAyahTake,
    commitAyahAndContinue: commitStudioAyahAndContinue,
    markTakeDirty: markStudioTakeDirty,
    pauseAndDiscardCurrentTake: pauseStudioAndDiscardTake,
    resumeAyahTake: resumeStudioAyahTake,
    stopAndMergeSession: stopAndMergeStudioSession,
    cancelStudioSession,
  } = useRecitationStudioRecorder();

  const studioSessionWasActiveRef = useRef(false);
  const studioResumeAfterAutoCorrectRef = useRef(false);
  const studioForceSingleAyahOverrideRef = useRef(false);
  const studioLockedBoundsRef = useRef<{ minIdx: number; maxIdx: number } | null>(null);
  const studioCompletedRangeRef = useRef<boolean>(false);
  const studioActiveModeRef = useRef<RecitationStudioMode>(recitationStudio.mode);
  const studioSourceModeRef = useRef<'read' | 'memorize' | 'imitate'>('read');
  const sessionAyahMistakesMapRef = useRef<Map<number, Map<number, string>>>(new Map());
  const [studioReadyRecording, setStudioReadyRecording] = useState<MergedStudioRecording | null>(
    null
  );
  const [showStudioRecordingModal, setShowStudioRecordingModal] = useState(false);
  const [wrongSurahWarning, setWrongSurahWarning] = useState<string | null>(null);

  const pickerAyahItems = useMemo(
    () =>
      surah
        ? surah.ayahs.map((a) => ({
            numberInSurah: a.numberInSurah,
            text: a.text,
          }))
        : [],
    [surah]
  );

  useEffect(() => {
    return () => {
      if (studioReadyRecording?.url) {
        URL.revokeObjectURL(studioReadyRecording.url);
      }
    };
  }, [studioReadyRecording]);

  const selectedReciter = useMemo(
    () => getReciterById(selectedReciterId, recitersPool),
    [selectedReciterId, recitersPool]
  );

  const pages = useMemo(() => {
    if (!surah) return [];
    return Array.from(new Set(surah.ayahs.map((a) => a.page)));
  }, [surah]);

  const showToast = (
    text: string,
    actionLabel?: string,
    onAction?: () => void,
    durationMs = 5000
  ) => {
    setToastMsg({ text, actionLabel, onAction });
    setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, durationMs);
  };

  useEffect(() => {
    fetchSurahsList().then(setSurahsList).catch(() => {});
    preloadGlobalReciterCatalog().catch(() => {});
    preloadGlobalTafsirCatalog().catch(() => {});
    preloadQuranSearchIndex();
    const syncPool = () => setRecitersPool(getAllReciters());
    window.addEventListener('focus', syncPool);
    return () => window.removeEventListener('focus', syncPool);
  }, []);

  useEffect(() => {
    if (showSettings || showReciterModal) {
      setRecitersPool(getAllReciters());
    }
  }, [showSettings, showReciterModal]);

  useEffect(() => {
    if (quranTranslationLang !== 'en' || !surah) {
      setLoadingEnglishStudy(false);
      return;
    }
    let active = true;
    setLoadingEnglishStudy(true);
    void fetchSurahEnglishStudyData(surah.number).then((map) => {
      if (active) {
        setEnglishStudyMap(map);
        setLoadingEnglishStudy(false);
      }
    });
    return () => {
      active = false;
    };
  }, [quranTranslationLang, surah?.number]);

  useEffect(() => {
    if (mode !== 'read' || crossSurahMode === 'off') {
      setShowFloatingJump(false);
      setShowJumpModal(false);
      setPendingJump(null);
    }
  }, [mode, crossSurahMode]);

  const sessionTicksRef = useRef<number>(0);
  useEffect(() => {
    const interval = window.setInterval(() => {
      sessionTicksRef.current += 1;
      setSessionSeconds(sessionTicksRef.current);
      if (sessionTicksRef.current % 60 === 0) {
        addReadingMinutes(1);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [addReadingMinutes]);

  // Refresh offline cache map for selected reciter and visible reciter modal list
  const refreshDownloadedStatus = async () => {
    const setForSelected = await getDownloadedSurahsMapForReciter(selectedReciter.id);
    setDownloadedSurahsSet(setForSelected);
    if (surah) {
      const nextMap: Record<string, boolean> = {};
      await Promise.all(
        recitersPool.slice(0, 20).map(async (r) => {
          const sSet = await getDownloadedSurahsMapForReciter(r.id);
          nextMap[r.id] = sSet.has(surah.number);
        })
      );
      setReciterSurahCachedMap(nextMap);
    }
  };

  useEffect(() => {
    void refreshDownloadedStatus();
  }, [selectedReciter.id, surah?.number, showReciterModal, recitersPool.length]);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, []);

  const handleDownloadReciterOffline = async (rec: Reciter, surahNumToDownload?: number) => {
    const sNum = surahNumToDownload ?? surah?.number ?? selectedSurah;
    if (downloadingReciterId) return;
    setDownloadingReciterId(rec.id);
    setDownloadProgress({ percent: 0, completedUnits: 0, totalUnits: 1 });
    try {
      await downloadReciterSurahForOffline(rec, sNum, (p) => setDownloadProgress(p));
      await refreshDownloadedStatus();
      showToast(t.reciterDownloadSuccess);
    } catch {
      showToast(t.reciterDownloadFailed);
    } finally {
      setDownloadingReciterId(null);
      setDownloadProgress(null);
    }
  };

  const handleExportReciterMp3 = async (rec: Reciter, surahNumToExport?: number) => {
    const sNum = surahNumToExport ?? surah?.number ?? selectedSurah;
    if (downloadingReciterId) return;
    setDownloadingReciterId(rec.id);
    setDownloadProgress({ percent: 0, completedUnits: 0, totalUnits: 1 });
    try {
      await exportReciterSurahMp3ToDevice(rec, sNum, (p) => setDownloadProgress(p));
      await refreshDownloadedStatus();
      showToast(t.reciterExportSuccess);
    } catch {
      showToast(t.reciterDownloadFailed);
    } finally {
      setDownloadingReciterId(null);
      setDownloadProgress(null);
    }
  };

  const handleDeleteReciterCache = async (rec: Reciter, surahNumToDel?: number) => {
    const sNum = surahNumToDel ?? surah?.number ?? selectedSurah;
    await deleteCachedReciterSurah(rec, sNum);
    await refreshDownloadedStatus();
  };

  const runGlobalReciterLookup = async (rawQuery: string, _notify = false) => {
    const q = rawQuery.trim();
    if (q.length < 2) {
      setGlobalSearchResults([]);
      setSearchingGlobalReciters(false);
      setReciterSearchAttempted(false);
      return;
    }

    setSearchingGlobalReciters(true);
    setReciterSearchAttempted(false);
    const matches = await fetchGlobalReciterMatches(q);
    const existingIds = new Set(getAllReciters().map((r) => r.id));
    setGlobalSearchResults(matches.filter((m) => !existingIds.has(m.id)));
    setSearchingGlobalReciters(false);
    setReciterSearchAttempted(true);
  };

  const selectReciterItem = (r: Reciter, isFromGlobalSearch: boolean, closeModal = false) => {
    if (isFromGlobalSearch) {
      const updated = saveCustomReciters([r]);
      setRecitersPool(updated);
      showToast(
        `${t.reciterAddedNotice}: ${language === 'ar' ? r.nameAr : r.nameEn}`
      );
      setReciterSearch('');
      setGlobalSearchResults([]);
      setReciterSearchAttempted(false);
    }
    setSelectedReciterId(r.id);
    if (isSurahPlaying || playingAyah) {
      audioRef.current?.pause();
      setIsSurahPlaying(false);
      setPlayingAyah(null);
    }
    if (closeModal) {
      setShowReciterModal(false);
    }
  };

  const handleDeleteCustomReciter = (id: string) => {
    const updated = removeCustomReciter(id);
    setRecitersPool(updated);
    if (selectedReciterId === id && updated.length > 0) {
      setSelectedReciterId(updated[0].id);
    }
  };

  // Global Tafsir Search Effect
  useEffect(() => {
    const q = tafsirSearch.trim();
    if (q.length < 2) {
      setGlobalTafsirResults([]);
      setSearchingGlobalTafsirs(false);
      return;
    }
    let cancelled = false;
    setSearchingGlobalTafsirs(true);
    const timer = setTimeout(async () => {
      const matches = await fetchGlobalTafsirMatches(q);
      if (cancelled) return;
      const existingIds = new Set(getAllTafsirs().map((tb) => tb.id));
      setGlobalTafsirResults(matches.filter((m) => !existingIds.has(m.id)));
      setSearchingGlobalTafsirs(false);
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tafsirSearch]);

  const filteredTafsirs = useMemo(() => {
    const q = tafsirSearch.trim();
    if (!q) return tafsirsPool;
    return tafsirsPool
      .map((bk) => ({ bk, score: scoreTafsirMatch(bk, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.bk);
  }, [tafsirSearch, tafsirsPool]);

  const selectTafsirBookItem = (book: TafsirBook, isGlobal: boolean) => {
    if (isGlobal) {
      const updated = saveCustomTafsir(book);
      setTafsirsPool(updated);
      setTafsirSearch('');
      setGlobalTafsirResults([]);
    }
    updateSettings({ selectedTafsirId: book.id });
    setShowTafsirBookPicker(false);
    showToast(`${t.tafsirAddedNotice} ${language === 'ar' ? book.nameAr : book.nameEn}`);
  };

  const handleDeleteCustomTafsir = (id: string) => {
    const updated = removeCustomTafsir(id);
    setTafsirsPool(updated);
    if (selectedTafsirId === id && updated.length > 0) {
      updateSettings({ selectedTafsirId: updated[0].id });
    }
  };

  const openAyahTafsir = async (ayahIndexOverride?: number, bookOverride?: TafsirBook) => {
    if (!surah) return;
    const targetIdx =
      typeof ayahIndexOverride === 'number'
        ? Math.max(0, Math.min(ayahIndexOverride, surah.ayahs.length - 1))
        : activeAyahIndex;
    const ayah = surah.ayahs[targetIdx] || surah.ayahs[0];
    if (!ayah) return;

    const book = bookOverride || activeTafsirBook;
    setActiveAyahIndex(targetIdx);
    setTafsirAyahMeta({
      surahNumber: surah.number,
      surahName: surah.name,
      ayahIndex: targetIdx,
      ayahNum: ayah.numberInSurah,
      ayahText: ayah.text,
    });
    setShowTafsirModal(true);
    setTafsirLoading(true);

    const result = await fetchAyahTafsir(book, surah.number, ayah.numberInSurah);
    setTafsirResult(result);
    setTafsirLoading(false);
  };

  // Re-fetch Tafsir automatically when active Tafsir book changes while Tafsir modal is open
  useEffect(() => {
    if (showTafsirModal && tafsirAyahMeta) {
      void openAyahTafsir(tafsirAyahMeta.ayahIndex, activeTafsirBook);
    }
  }, [selectedTafsirId]);

  const restoreHiddenUiAll = () => {
    if (sessionRestoreTimerRef.current !== null) {
      window.clearTimeout(sessionRestoreTimerRef.current);
      sessionRestoreTimerRef.current = null;
    }
    if (autoCorrectFailsafeTimerRef.current !== null) {
      window.clearTimeout(autoCorrectFailsafeTimerRef.current);
      autoCorrectFailsafeTimerRef.current = null;
    }
    wasListenActivelyPlayingRef.current = false;
    autoHiddenByListenRef.current = false;
    setSessionUiHidden(false);
    setIsHeaderHidden(false);
    onSessionHideUiChange?.(false);
  };

  // Auto-hide top bar, Tafsir/Translation buttons & BottomNav during active Read/Listen/Memorize/Imitate sessions, and reliably restore when ended
  useEffect(() => {
    if (!isViewActive) {
      onSessionHideUiChange?.(false);
      return;
    }

    const isSessionActiveNow =
      isListening || playingAyah !== null || isSurahPlaying || imitateSessionActive;

    if (!autoHideBarOnListen) {
      setUserForceShowUi(false);
      if (wasListenActivelyPlayingRef.current || autoHiddenByListenRef.current || sessionUiHidden) {
        restoreHiddenUiAll();
      }
      return;
    }

    if (isSessionActiveNow) {
      if (userForceShowUi) {
        return;
      }
      if (sessionRestoreTimerRef.current !== null) {
        window.clearTimeout(sessionRestoreTimerRef.current);
        sessionRestoreTimerRef.current = null;
      }
      if (autoCorrectFailsafeTimerRef.current !== null) {
        window.clearTimeout(autoCorrectFailsafeTimerRef.current);
        autoCorrectFailsafeTimerRef.current = null;
      }
      if (!wasListenActivelyPlayingRef.current || !isHeaderHiddenRef.current || !sessionUiHidden) {
        wasListenActivelyPlayingRef.current = true;
        setSessionUiHidden(true);
        onSessionHideUiChange?.(true);
        setShowSettings(false);
        setShowSurahMenu(false);
        setShowReciterModal(false);
        setShowTafsirModal(false);
        setShowDownloadsModal(false);
        setShowTranslationModal(false);
        if (!isHeaderHiddenRef.current) {
          autoHiddenByListenRef.current = true;
          setIsHeaderHidden(true);
        }
      }
    } else {
      if (userForceShowUi) {
        setUserForceShowUi(false);
      }
      if (wasListenActivelyPlayingRef.current || sessionUiHidden || autoHiddenByListenRef.current) {
        if (sessionRestoreTimerRef.current !== null) {
          window.clearTimeout(sessionRestoreTimerRef.current);
        }
        sessionRestoreTimerRef.current = window.setTimeout(() => {
          sessionRestoreTimerRef.current = null;
          if (pendingAutoCorrectResumeRef.current) {
            if (autoCorrectFailsafeTimerRef.current !== null) {
              window.clearTimeout(autoCorrectFailsafeTimerRef.current);
            }
            autoCorrectFailsafeTimerRef.current = window.setTimeout(() => {
              autoCorrectFailsafeTimerRef.current = null;
              if (
                pendingAutoCorrectResumeRef.current &&
                !isListeningRef.current &&
                playAyahRef.current === null &&
                !isSurahPlayingRef.current
              ) {
                pendingAutoCorrectResumeRef.current = false;
                restoreHiddenUiAll();
              }
            }, 900);
            return;
          }
          restoreHiddenUiAll();
        }, 120);
      }
    }
  }, [
    isViewActive,
    isListening,
    playingAyah,
    isSurahPlaying,
    imitateSessionActive,
    autoHideBarOnListen,
    userForceShowUi,
    sessionUiHidden,
    onSessionHideUiChange,
  ]);

  useEffect(() => {
    return () => {
      if (sessionRestoreTimerRef.current !== null) {
        window.clearTimeout(sessionRestoreTimerRef.current);
      }
      if (autoCorrectFailsafeTimerRef.current !== null) {
        window.clearTimeout(autoCorrectFailsafeTimerRef.current);
      }
      if (imitateStopTimerRef.current !== null) {
        window.clearTimeout(imitateStopTimerRef.current);
      }
      onSessionHideUiChange?.(false);
    };
  }, [onSessionHideUiChange]);

  // Dismiss Ayah context menu cleanly on outside click / Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    const onPointerDown = () => setContextMenu(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [contextMenu]);

  // Cleanup AI voice & exports on unmount
  useEffect(() => {
    return () => {
      aiVoiceAbortRef.current?.abort();
      aiVoiceAudioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (aiVoiceObjectUrlRef.current) {
        URL.revokeObjectURL(aiVoiceObjectUrlRef.current);
      }
      translationAbortRef.current?.abort();
      bundleAbortRef.current?.abort();
    };
  }, []);

  const stopAiVoicePlayback = () => {
    aiVoiceAbortRef.current?.abort();
    aiVoiceAbortRef.current = null;
    if (aiVoiceAudioRef.current) {
      aiVoiceAudioRef.current.pause();
      aiVoiceAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (aiVoiceObjectUrlRef.current) {
      URL.revokeObjectURL(aiVoiceObjectUrlRef.current);
      aiVoiceObjectUrlRef.current = null;
    }
    setAiVoiceLoading(false);
    setAiVoicePlayingKey(null);
  };

  const speakWithBrowserSynthesis = (
    text: string,
    lang: 'ar' | 'en',
    signal: AbortSignal
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        reject(new Error('Speech synthesis unsupported'));
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();

      const voices = synth.getVoices();
      const langPrefix = lang === 'en' ? 'en' : 'ar';
      const matchingVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(langPrefix)
      );
      const maleHints = /male|tarik|maged|majed|david|mark|daniel|alex|omar|naayf/i;
      const femaleHints = /female|laila|salma|hoda|rana|samantha|zira|karen|sara|fatima/i;
      const pickedVoice =
        matchingVoices.find((v) =>
          aiVoiceGender === 'female' ? femaleHints.test(v.name) : maleHints.test(v.name)
        ) ||
        matchingVoices[0] ||
        null;

      // Split into natural sentence chunks to avoid browser long-utterance cutoff
      const rawChunks = text
        .split(/(?<=[.!?؟،\n])\s+/)
        .map((c) => c.trim())
        .filter(Boolean);
      const chunks = rawChunks.length > 0 ? rawChunks : [text];

      let idx = 0;
      const onAbort = () => {
        synth.cancel();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      const speakNext = () => {
        if (signal.aborted) return;
        if (idx >= chunks.length) {
          signal.removeEventListener('abort', onAbort);
          resolve();
          return;
        }
        const u = new SpeechSynthesisUtterance(chunks[idx++]);
        u.lang = lang === 'en' ? 'en-US' : 'ar-SA';
        if (pickedVoice) u.voice = pickedVoice;
        u.rate = 0.96;
        u.pitch = aiVoiceGender === 'female' ? 1.12 : 0.94;
        u.onend = () => speakNext();
        u.onerror = (ev) => {
          signal.removeEventListener('abort', onAbort);
          if (ev.error === 'canceled' || ev.error === 'interrupted') {
            resolve();
          } else {
            reject(new Error(ev.error || 'Speech error'));
          }
        };
        synth.speak(u);
      };

      speakNext();
    });
  };

  const toggleAiVoicePlayback = async (playKey: string, textToRead: string, lang: 'ar' | 'en') => {
    const clean = textToRead.trim();
    if (!clean) return;

    if (aiVoicePlayingKey === playKey) {
      stopAiVoicePlayback();
      return;
    }

    stopAiVoicePlayback();
    // Pause Quran reciter audio if active so voices do not overlap
    if (audioRef.current && (playingAyah || isSurahPlaying)) {
      audioRef.current.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
    }

    const ctrl = new AbortController();
    aiVoiceAbortRef.current = ctrl;
    setAiVoiceLoading(true);
    setAiVoicePlayingKey(playKey);

    try {
      const url = await synthesizeGeminiTtsUrl(clean, lang, aiVoiceGender, ctrl.signal);
      if (ctrl.signal.aborted) {
        URL.revokeObjectURL(url);
        return;
      }
      aiVoiceObjectUrlRef.current = url;
      const audio = new Audio(url);
      aiVoiceAudioRef.current = audio;
      audio.onended = () => {
        setAiVoicePlayingKey(null);
      };
      audio.onerror = () => {
        setAiVoicePlayingKey(null);
        showToast(t.aiVoiceError);
      };
      setAiVoiceLoading(false);
      await audio.play();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        stopAiVoicePlayback();
        return;
      }
      // Seamless Web Speech Synthesis fallback if server TTS key is unconfigured
      setAiVoiceLoading(false);
      try {
        await speakWithBrowserSynthesis(clean, lang, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setAiVoicePlayingKey(null);
        }
      } catch (synthErr: any) {
        if (synthErr?.name !== 'AbortError') {
          showToast(t.aiVoiceError);
        }
        stopAiVoicePlayback();
      }
    }
  };

  const loadTranslationEntries = async (
    targetMode: 'ayah' | 'surah',
    ayahIdx: number,
    targetLang: 'ar' | 'en'
  ) => {
    if (!surah) return;
    translationAbortRef.current?.abort();
    const ctrl = new AbortController();
    translationAbortRef.current = ctrl;

    setTranslationLoading(true);
    setTranslationErrorMsg('');
    setTranslationProgress(null);

    const safeIdx = Math.max(0, Math.min(ayahIdx, surah.ayahs.length - 1));
    const listToTranslate =
      targetMode === 'surah'
        ? surah.ayahs.map((a) => ({ numberInSurah: a.numberInSurah, text: a.text }))
        : [
            {
              numberInSurah: surah.ayahs[safeIdx].numberInSurah,
              text: surah.ayahs[safeIdx].text,
            },
          ];

    try {
      const entries = await fetchAuthenticTranslationForAyahs(
        surah.number,
        surah.name,
        listToTranslate,
        targetLang,
        (done, total) => setTranslationProgress({ done, total }),
        ctrl.signal
      );
      if (!ctrl.signal.aborted) {
        setTranslationEntries(entries);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setTranslationErrorMsg(t.translationError);
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setTranslationLoading(false);
      }
    }
  };

  const openTranslationModal = (targetMode: 'ayah' | 'surah', ayahIndexOverride?: number) => {
    if (!surah) return;
    const safeIdx =
      typeof ayahIndexOverride === 'number'
        ? Math.max(0, Math.min(ayahIndexOverride, surah.ayahs.length - 1))
        : activeAyahIndex;
    const initLang: 'ar' | 'en' = language === 'en' ? 'en' : 'ar';
    setActiveAyahIndex(safeIdx);
    setTranslationAyahIdx(safeIdx);
    setTranslationModeTab(targetMode);
    setTranslationTargetLang(initLang);
    setTranslationEntries([]);
    setShowTranslationModal(true);
    void loadTranslationEntries(targetMode, safeIdx, initLang);
  };

  const openAyahContextMenu = (clientX: number, clientY: number, ayahIndex: number, ayah: Ayah) => {
    const menuW = 246;
    const menuH = 310;
    const clampedX = Math.max(12, Math.min(clientX, window.innerWidth - menuW - 12));
    const clampedY = Math.max(12, Math.min(clientY, window.innerHeight - menuH - 12));
    setContextMenu({ x: clampedX, y: clampedY, ayahIndex, ayah });
  };

  const startAyahLongPress = (e: TouchEvent<HTMLSpanElement>, ayahIndex: number, ayah: Ayah) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    longPressFiredRef.current = false;
    longPressStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      openAyahContextMenu(touch.clientX, touch.clientY, ayahIndex, ayah);
    }, 480);
  };

  const cancelAyahLongPressIfMoved = (e: TouchEvent<HTMLSpanElement>) => {
    if (!longPressStartPosRef.current || e.touches.length === 0) return;
    const dx = Math.abs(e.touches[0].clientX - longPressStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - longPressStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }
  };

  const clearAyahLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartPosRef.current = null;
  };

  const handleExportSingleAyahMp3 = async (ayahIdxOverride?: number) => {
    if (!surah || bundleExportLabel) return;
    const idx = typeof ayahIdxOverride === 'number' ? ayahIdxOverride : activeAyahIndex;
    const ctrl = new AbortController();
    bundleAbortRef.current = ctrl;
    setBundleExportLabel(t.ctxDownloadAyahMp3);
    setBundleExportProgress({ percent: 40, completedUnits: 0, totalUnits: 1 });
    try {
      await exportSingleAyahMp3ToDevice(
        selectedReciter,
        surah,
        idx,
        surahTimings,
        surahAudioDuration || undefined,
        ctrl.signal
      );
      showToast(t.downloadAyahMp3Success);
    } catch (err: any) {
      if (err?.name === 'AbortError') showToast(t.downloadCancelled);
      else showToast(t.downloadBundleFailed);
    } finally {
      bundleAbortRef.current = null;
      setBundleExportLabel(null);
      setBundleExportProgress(null);
    }
  };

  const handleExportOfflineHtml = async (
    edition: OfflineEdition,
    customLiteConfig?: LiteOfflineConfig
  ) => {
    if (exportingOfflineEdition) return;
    setExportingOfflineEdition(edition);
    try {
      await downloadOfflineHtmlApp(edition, customLiteConfig);
      showToast(t.offlineDownloadSuccess);
      if (edition === 'lite') {
        setShowLiteCustomizer(false);
      }
    } catch {
      showToast(t.offlineDownloadFailed);
    } finally {
      setExportingOfflineEdition(null);
    }
  };

  const runBundleExportTask = async (
    label: string,
    task: (
      onProgress: (p: AudioDownloadProgress) => void,
      signal: AbortSignal
    ) => Promise<void>
  ) => {
    if (bundleExportLabel) return;
    const ctrl = new AbortController();
    bundleAbortRef.current = ctrl;
    setBundleExportLabel(label);
    setBundleExportProgress({ percent: 0, completedUnits: 0, totalUnits: 1 });
    try {
      await task((p) => setBundleExportProgress(p), ctrl.signal);
      await refreshDownloadedStatus();
      showToast(t.downloadBundleSuccess);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        showToast(t.downloadCancelled);
      } else {
        showToast(t.downloadBundleFailed);
      }
    } finally {
      bundleAbortRef.current = null;
      setBundleExportLabel(null);
      setBundleExportProgress(null);
    }
  };

  const handleApplyAccessCode = () => {
    const code = accessCodeInput.trim().toLowerCase();
    if (code === 'rattil-studio' || code === 'rattil-77' || code === 'rattil77') {
      setAccessCodeInput('');
      setShowSettings(false);
      setShowSecretStudio(true);
    } else {
      setAccessCodeInput('');
    }
  };

  const downloadAyahShareCard = (ayahIdxOverride?: number) => {
    if (!surah) return;
    const targetIdx = typeof ayahIdxOverride === 'number' ? ayahIdxOverride : activeAyahIndex;
    const ayah = surah.ayahs[targetIdx] || surah.ayahs[0];
    if (!ayah) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDarkTheme = theme === 'dark';
    const grad = ctx.createLinearGradient(0, 0, 1200, 900);
    if (isDarkTheme) {
      grad.addColorStop(0, '#091812');
      grad.addColorStop(1, '#0e281d');
    } else {
      grad.addColorStop(0, '#fcf8ec');
      grad.addColorStop(1, '#f3ebd4');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 900);

    // Ornamental Double Frame
    ctx.strokeStyle = isDarkTheme ? '#d4af37' : '#8a6500';
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, 1112, 812);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, 60, 1080, 780);

    // Header Surah Pill
    ctx.fillStyle = isDarkTheme ? '#d4af37' : '#8a6500';
    ctx.font = 'bold 34px "Amiri", "Scheherazade New", serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${surah.name}  ·  آية ${ayah.numberInSurah}`, 600, 130);

    // Wrapped Ayah Text
    ctx.fillStyle = isDarkTheme ? '#f5efe2' : '#1b241d';
    ctx.font = '46px "Amiri", "Scheherazade New", serif';
    const words = ayah.text.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const testLine = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(testLine).width > 940 && currentLine) {
        lines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);

    const visibleLines = lines.slice(0, 7);
    const lineHeight = 78;
    const startY = Math.max(260, 470 - ((visibleLines.length - 1) * lineHeight) / 2);
    visibleLines.forEach((line, idx) => {
      ctx.fillText(line, 600, startY + idx * lineHeight);
    });

    // Footer Brand
    ctx.fillStyle = isDarkTheme ? '#6effc0' : '#006c4a';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('رتِّل · Rattil', 600, 800);

    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `rattil-${surah.number}-${ayah.numberInSurah}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(t.shareCardSavedToast);
  };

  // Automatic search preview as user types (does NOT persist until user taps a reciter)
  useEffect(() => {
    const q = reciterSearch.trim();
    if (q.length < 2) {
      setGlobalSearchResults([]);
      setSearchingGlobalReciters(false);
      setReciterSearchAttempted(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      await runGlobalReciterLookup(q, false);
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reciterSearch]);

  const toggleReciterVoiceSearch = () => {
    if (reciterVoiceListening) {
      try {
        reciterVoiceRef.current?.stop();
      } catch {
        // ignore
      }
      setReciterVoiceListening(false);
      return;
    }
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      showToast(t.speechUnsupported);
      return;
    }
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = language === 'ar' ? 'ar-SA' : 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (ev: any) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
      setReciterVoiceListening(false);
      if (spoken) {
        setReciterSearch(spoken);
        runGlobalReciterLookup(spoken, true);
      }
    };
    recognition.onerror = () => setReciterVoiceListening(false);
    recognition.onend = () => setReciterVoiceListening(false);
    reciterVoiceRef.current = recognition;
    try {
      recognition.start();
      setReciterVoiceListening(true);
    } catch {
      setReciterVoiceListening(false);
    }
  };

  // Load exact ayah timings if selected MP3Quran reciter supports them
  useEffect(() => {
    let active = true;
    setSurahTimings(null);
    if (selectedReciter.audioType === 'surah' && selectedReciter.mp3ReadId) {
      fetchAyahTimingsForSurah(selectedReciter.mp3ReadId, selectedSurah).then((timings) => {
        if (active && timings) setSurahTimings(timings);
      });
    }
    return () => {
      active = false;
    };
  }, [selectedReciter, selectedSurah]);

  const applyLoadedSurahData = (data: SurahData, pageOff = 0, ayahNumOverride?: number) => {
    surahRef.current = data;
    setSurah(data);
    const uniquePages = Array.from(new Set(data.ayahs.map((a) => a.page)));
    let startIdx = Math.min(targetInitialAyah, Math.max(0, data.ayahs.length - 1));
    let pIdx = 0;

    if (ayahNumOverride && ayahNumOverride > 0) {
      const idxByNum = data.ayahs.findIndex((a) => a.numberInSurah === ayahNumOverride);
      if (idxByNum >= 0) {
        startIdx = idxByNum;
        const foundIdx = uniquePages.indexOf(data.ayahs[idxByNum].page);
        pIdx = foundIdx >= 0 ? foundIdx : 0;
      }
    } else if (pageOff > 0 && uniquePages.length > 0) {
      pIdx = Math.min(pageOff, uniquePages.length - 1);
      const targetPage = uniquePages[pIdx];
      const firstOnPage = data.ayahs.findIndex((a) => a.page === targetPage);
      if (firstOnPage >= 0) startIdx = firstOnPage;
    } else {
      const initPage = data.ayahs[startIdx]?.page;
      const foundIdx = uniquePages.indexOf(initPage);
      pIdx = foundIdx >= 0 ? foundIdx : 0;
    }

    activeAyahIndexRef.current = startIdx;
    activeWordIndexRef.current = 0;
    errorWordIndexRef.current = null;
    errorCountRef.current = 0;
    surahCompletedAwaitingNextRef.current = false;
    surahTransitioningToRef.current = null;
    recentSpokenBufferRef.current = [];
    lastMatchedRawWordRef.current = '';

    setActiveAyahIndex(startIdx);
    setActiveWordIndex(0);
    setErrorWordIndex(null);
    setErrorCount(0);
    setRepetitions([]);
    setRepStart(startIdx);
    setHighestAyah(startIdx);
    setTargetStars([]);
    setRevealedAyahs(new Set());
    setHintRevealedMap({});
    setCurrentPageIdx(pIdx);
    setShowFloatingJump(false);
    setShowJumpModal(false);
    setPendingJump(null);
    sessionMistakesRef.current = [];
    setLoading(false);
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
    }

    // Eagerly prefetch opening Ayahs on this page into memory so tapping Play responds instantly
    const { reciter: warmReciter } = getEffectiveReciterForSurah(selectedReciter, data.number);
    if (warmReciter.audioType === 'ayah' && !warmReciter.isUserVoice && warmReciter.id !== USER_SELF_RECITER_ID) {
      [startIdx, startIdx + 1, startIdx + 2].forEach((idx) => {
        const ay = data.ayahs[idx];
        if (ay) {
          void prefetchAyahAudioToMemory(warmReciter, data.number, ay.numberInSurah, ay.number);
        }
      });
    }

    if (pendingAutoStartListenRef.current) {
      pendingAutoStartListenRef.current = false;
      const bounds = computeListenBounds(data, listenConfig, pIdx, uniquePages);
      setTimeout(() => {
        ayahRepeatCounterRef.current = 0;
        surahRepeatCounterRef.current = 0;
        void playAyahWithSurah(data, data.ayahs[bounds.startIdx].number, bounds.startIdx);
      }, 80);
    }

    const tailPending = pendingTailWordsForNextSurahRef.current;
    if (tailPending && tailPending.words.length > 0 && isListeningRef.current) {
      pendingTailWordsForNextSurahRef.current = null;
      window.setTimeout(() => {
        if (isListeningRef.current && handleSpokenTextRef.current) {
          void handleSpokenTextRef.current(
            tailPending.words.join(' '),
            tailPending.isFinal,
            `nextsurah_tail_${data.number}_${Date.now()}`,
            []
          );
        }
      }, 10);
    } else {
      pendingTailWordsForNextSurahRef.current = null;
    }
  };

  const loadSelectedSurah = (surahNum: number, pageOff = 0, ayahNumOverride?: number) => {
    if (nextSurahCacheRef.current && nextSurahCacheRef.current.number === surahNum) {
      setLoadError(false);
      applyLoadedSurahData(nextSurahCacheRef.current, pageOff, ayahNumOverride);
      return;
    }
    setLoading(true);
    setLoadError(false);
    fetchSurah(surahNum)
      .then((data) => {
        applyLoadedSurahData(data, pageOff, ayahNumOverride);
      })
      .catch(() => {
        pendingAutoStartListenRef.current = false;
        pendingTailWordsForNextSurahRef.current = null;
        surahTransitioningToRef.current = null;
        setLoadError(true);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadSelectedSurah(selectedSurah, pendingPageOffset, pendingAyahNumberInSurah);
  }, [selectedSurah, pendingPageOffset, pendingAyahNumberInSurah, navNonce]);

  // Preload immediate next Surah silently when near end of current Surah for instant continuation
  useEffect(() => {
    if (!surah || surah.number >= 114) return;
    const nearEnd = surah.ayahs.length <= 12 || activeAyahIndex >= Math.max(0, surah.ayahs.length - 3);
    if (!nearEnd) return;
    const nextNum = surah.number + 1;
    if (nextSurahCacheRef.current?.number === nextNum) return;
    let active = true;
    fetchSurah(nextNum)
      .then((nextData) => {
        if (active) nextSurahCacheRef.current = nextData;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [surah, activeAyahIndex]);

  // Keep book page synced cleanly to active Ayah (e.g. finishing last Ayah of page advances to next page)
  useEffect(() => {
    if (!surah || pages.length === 0) return;
    const currentAyah = surah.ayahs[activeAyahIndex];
    if (!currentAyah) return;
    const pIdx = pages.indexOf(currentAyah.page);
    if (pIdx !== -1 && pIdx !== currentPageIdx) {
      setFlipDirection(pIdx > currentPageIdx ? 'next' : 'prev');
      setCurrentPageIdx(pIdx);
    }
  }, [activeAyahIndex, surah, pages]);

  // Auto-scroll active Ayah back into view whenever reciting, recording, listening, or flipping pages
  const ensureActiveAyahVisible = (forceScrollToAyah = false) => {
    if (!isViewActive) return;
    const performScroll = () => {
      const el = activeAyahRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (forceScrollToAyah || rect.top < 95 || rect.bottom > window.innerHeight - 150) {
          const absTop = rect.top + window.scrollY;
          window.scrollTo({
            top: Math.max(0, absTop - 108),
            behavior: 'smooth',
          });
        }
        return;
      }
      if (forceScrollToAyah && mushafCanvasTopRef.current) {
        const top = mushafCanvasTopRef.current.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({
          top: Math.max(0, top - 82),
          behavior: 'smooth',
        });
      }
    };

    requestAnimationFrame(() => {
      window.setTimeout(performScroll, 95);
    });
  };

  useEffect(() => {
    if (!isViewActive) return;
    const prev = prevPageTrackedRef.current;
    const pageOrSurahChanged =
      prev !== null && (prev.pageIdx !== currentPageIdx || prev.surah !== selectedSurah);
    prevPageTrackedRef.current = { surah: selectedSurah, pageIdx: currentPageIdx };

    if (
      isListening ||
      studioRecordingActive ||
      playingAyah !== null ||
      isSurahPlaying ||
      imitateSessionActive ||
      imitatePhase !== 'idle' ||
      pageOrSurahChanged
    ) {
      ensureActiveAyahVisible(pageOrSurahChanged);
    }
  }, [
    isViewActive,
    selectedSurah,
    currentPageIdx,
    activeAyahIndex,
    activeWordIndex,
    isListening,
    studioRecordingActive,
    playingAyah,
    isSurahPlaying,
    imitateSessionActive,
    imitatePhase,
  ]);

  const handleBackwardJump = (newIndex: number) => {
    if (newIndex < highestAyah) {
      setRepetitions((prev) => {
        const existing = prev.find((r) => r.start === repStart && r.end === highestAyah);
        if (existing) {
          return prev.map((r) => (r === existing ? { ...r, count: r.count + 1 } : r));
        }
        return [...prev, { start: repStart, end: highestAyah, count: 2 }];
      });
      setRepStart(newIndex);
      setHighestAyah(newIndex);
    } else if (newIndex > highestAyah) {
      setHighestAyah(newIndex);
    }
  };

  const handleAyahDoubleClick = (index: number) => {
    setTargetStars((prev) => {
      if (prev.length === 2) return [index];
      if (prev.includes(index)) return prev.filter((i) => i !== index);
      return [...prev, index].sort((a, b) => a - b);
    });
  };

  const computeListenBounds = (
    s: SurahData,
    cfg: ListenConfig,
    pageIdx: number,
    pagesArr: number[]
  ): { startIdx: number; endIdx: number } => {
    const maxIdx = Math.max(0, s.ayahs.length - 1);
    if (cfg.fromAyah !== null || cfg.toAyah !== null) {
      const fromNum = Math.max(1, Math.min(cfg.fromAyah ?? 1, s.ayahs.length));
      const toNum = Math.max(fromNum, Math.min(cfg.toAyah ?? s.ayahs.length, s.ayahs.length));
      return { startIdx: fromNum - 1, endIdx: toNum - 1 };
    }
    if (cfg.autoScope === 'page' && pagesArr.length > 0) {
      const curPageNum = pagesArr[Math.min(pageIdx, pagesArr.length - 1)];
      const firstOnPage = s.ayahs.findIndex((a) => a.page === curPageNum);
      return { startIdx: Math.max(0, firstOnPage), endIdx: maxIdx };
    }
    return { startIdx: 0, endIdx: maxIdx };
  };

  const seekSurahAudioToAyah = (indexInSurah: number, targetSurah?: SurahData) => {
    const s = targetSurah || surah;
    if (!s || !audioRef.current) return;
    const ayah = s.ayahs[indexInSurah];
    if (!ayah) return;

    const audio = audioRef.current;
    lastProgrammaticSeekAtRef.current = Date.now();
    if (surahTimings && surahTimings.length > 0 && s.number === selectedSurah) {
      const exact = surahTimings.find((tm) => tm.ayah === ayah.numberInSurah);
      if (exact) {
        audio.currentTime = Math.max(0, exact.start_time / 1000);
        setPlayingAyah(ayah.number);
        setActiveAyahIndex(indexInSurah);
        return;
      }
    }

    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const { startSec } = estimateAyahTimeRange(
        s.ayahs.map((a) => a.text),
        indexInSurah,
        audio.duration,
        s.number
      );
      audio.currentTime = startSec;
      setPlayingAyah(ayah.number);
      setActiveAyahIndex(indexInSurah);
    } else {
      pendingSeekAyahIndexRef.current = indexInSurah;
    }
  };

  const prefetchAdjacentAyahs = (
    s: SurahData,
    reciter: Reciter,
    startIndexInSurah: number
  ) => {
    if (reciter.audioType !== 'ayah' || reciter.isUserVoice || reciter.id === USER_SELF_RECITER_ID) {
      return;
    }
    for (let offset = 0; offset <= 2; offset += 1) {
      const target = s.ayahs[startIndexInSurah + offset];
      if (!target) continue;
      void prefetchAyahAudioToMemory(reciter, s.number, target.numberInSurah, target.number);
    }
  };

  const resolveAudioSource = async (
    reciter: Reciter,
    surahNum: number,
    ayahInSurah: number,
    globalAyahNum: number,
    type: 'surah' | 'ayah'
  ): Promise<string | null> => {
    if (type === 'surah') {
      const cached = await getCachedSurahBlob(reciter.id, surahNum);
      if (cached) {
        const blobUrl = URL.createObjectURL(cached);
        if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = blobUrl;
        return blobUrl;
      }
      return getSurahAudioUrl(reciter, surahNum);
    }

    const memHit = getFastMemoryAyahUrl(reciter.id, surahNum, ayahInSurah);
    if (memHit) return memHit;

    const cachedAyah = await getCachedAyahBlob(reciter.id, surahNum, ayahInSurah);
    if (cachedAyah) {
      const blobUrl = URL.createObjectURL(cachedAyah);
      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = blobUrl;
      return blobUrl;
    }
    if (reciter.isUserVoice || reciter.id === USER_SELF_RECITER_ID) {
      return null;
    }
    return getAyahAudioUrl(reciter, surahNum, ayahInSurah, globalAyahNum);
  };

  const playStrictRetryAlertTone = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [520, 390].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.14, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.15);
      });
      window.setTimeout(() => void ctx.close().catch(() => {}), 450);
    } catch {
      // ignore alert tone failure
    }
  };

  const saveArchiveFromStudioResult = async (
    res: { merged: MergedStudioRecording; ayahClips: { ayahNumberInSurah: number; blob: Blob; durationSec: number; isCleanTake: boolean }[] },
    surahObj: SurahData,
    sourceMode: 'read' | 'memorize' | 'imitate',
    studioMode: RecitationStudioMode
  ) => {
    if (!res || res.ayahClips.length === 0) return;
    const sessionId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const entries: RecordedAyahEntry[] = [];
    let totalWordsAll = 0;
    let correctWordsAll = 0;

    for (const clip of res.ayahClips) {
      const audioKey = buildClipKey(sessionId, clip.ayahNumberInSurah);
      await saveRecordedClipBlob(audioKey, clip.blob);
      const ayObj = surahObj.ayahs.find((a) => a.numberInSurah === clip.ayahNumberInSurah);
      const tokens = ayObj ? tokenizeAyah(ayObj.text).filter((tk) => !tk.isOrnament) : [];
      const errMap = sessionAyahMistakesMapRef.current.get(clip.ayahNumberInSurah);

      const wordsEval = tokens.map((tok, idx) => {
        const mistakenSpoken = errMap?.get(idx);
        const isOk = mistakenSpoken === undefined;
        return {
          raw: tok.raw,
          isCorrect: isOk,
          ...(mistakenSpoken ? { spokenWord: mistakenSpoken } : {}),
        };
      });
      const cleanWordCount = wordsEval.filter((w) => w.isCorrect).length;
      const ayahAccuracy =
        wordsEval.length > 0 ? Math.round((cleanWordCount / wordsEval.length) * 100) : 100;
      totalWordsAll += wordsEval.length;
      correctWordsAll += cleanWordCount;

      const isClean = clip.isCleanTake && (!errMap || errMap.size === 0);
      entries.push({
        ayahNumber: ayObj?.number ?? clip.ayahNumberInSurah,
        ayahNumberInSurah: clip.ayahNumberInSurah,
        text: ayObj?.text || '',
        audioKey,
        durationSec: clip.durationSec,
        isCorrect: isClean,
        accuracyPercent: ayahAccuracy,
        wordsEval,
      });
    }

    const accuracyPercent =
      totalWordsAll > 0 ? Math.round((correctWordsAll / totalWordsAll) * 100) : 100;

    const archivedSession: RecordedRecitationSession = {
      id: sessionId,
      createdAt: res.merged.createdAt,
      surahNumber: surahObj.number,
      surahName: surahObj.name,
      surahEnglishName: surahObj.englishName,
      sourceMode,
      studioMode,
      startAyah: entries[0]?.ayahNumberInSurah ?? res.merged.startAyah,
      endAyah: entries[entries.length - 1]?.ayahNumberInSurah ?? res.merged.endAyah,
      durationSec: res.merged.durationSec,
      cleanAyahsCount: entries.filter((e) => e.isCorrect).length,
      mistakeAyahsCount: entries.filter((e) => !e.isCorrect).length,
      accuracyPercent,
      ayahs: entries,
    };

    saveRecordedSessionMetadata(archivedSession);
  };

  const clearAutoCorrectTimersAndQueue = () => {
    if (autoCorrectTimerRef.current !== null) {
      window.clearTimeout(autoCorrectTimerRef.current);
      autoCorrectTimerRef.current = null;
    }
    autoCorrectStopSecRef.current = null;
    autoCorrectQueueRef.current = [];
    pendingAutoCorrectWindowRef.current = null;
    pendingAutoCorrectAyahSpotRef.current = null;
  };

  const finishAutoCorrectAndResumeMic = () => {
    const shouldResume = pendingAutoCorrectResumeRef.current;
    const resumePt = autoCorrectResumePointRef.current;
    pendingAutoCorrectResumeRef.current = false;
    autoCorrectResumePointRef.current = null;
    studioForceSingleAyahOverrideRef.current = false;
    clearAutoCorrectTimersAndQueue();

    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingAyah(null);
    setIsSurahPlaying(false);
    setLoopStatusBadge(null);

    if (resumePt) {
      activeAyahIndexRef.current = resumePt.ayahIndex;
      activeWordIndexRef.current = resumePt.wordIndex;
      setActiveAyahIndex(resumePt.ayahIndex);
      setActiveWordIndex(resumePt.wordIndex);
    }
    errorWordIndexRef.current = null;
    setErrorWordIndex(null);

    if (shouldResume) {
      startListening();
    }
  };

  const applyAutoCorrectWindow = (audioEl: HTMLAudioElement) => {
    const win = pendingAutoCorrectWindowRef.current;
    if (win) {
      pendingAutoCorrectWindowRef.current = null;
      const startAyahObj = win.surah.ayahs[win.startIdx];
      const endAyahObj = win.surah.ayahs[win.endIdx];
      if (!startAyahObj || !endAyahObj) {
        finishAutoCorrectAndResumeMic();
        return;
      }

      const activeTimings =
        win.timings && win.timings.length > 0
          ? win.timings
          : surahTimings && surahTimings.length > 0 && win.surah.number === selectedSurah
          ? surahTimings
          : null;

      let startSec = 0;
      let stopSec = 0;

      if (activeTimings) {
        const tmStart = activeTimings.find((item) => item.ayah === startAyahObj.numberInSurah);
        const tmEnd = activeTimings.find((item) => item.ayah === endAyahObj.numberInSurah);
        if (tmStart && tmEnd) {
          startSec = Math.max(0, tmStart.start_time / 1000);
          stopSec = Math.max(startSec + 1.4, tmEnd.end_time / 1000);
        }
      }

      if (stopSec <= startSec) {
        const totalDur =
          Number.isFinite(audioEl.duration) && audioEl.duration > 0
            ? audioEl.duration
            : Math.max(12, win.surah.ayahs.length * 6);
        const texts = win.surah.ayahs.map((a) => a.text);
        const rStart = estimateAyahTimeRange(texts, win.startIdx, totalDur, win.surah.number);
        const rEnd = estimateAyahTimeRange(texts, win.endIdx, totalDur, win.surah.number);
        startSec = Math.max(0, rStart.startSec);
        stopSec = Math.max(startSec + 1.5, rEnd.endSec);
      }

      if (win.level === 'mistake_spot' && win.startIdx === win.endIdx) {
        const ayahDur = Math.max(1.8, stopSec - startSec);
        const totalW = Math.max(1, win.totalWords);
        const spotStartFrac = Math.max(0, (win.mistakeWordIdx - 1) / totalW);
        const spotEndFrac = Math.min(1, (win.mistakeWordIdx + 2) / totalW);
        const slicedStart = startSec + spotStartFrac * ayahDur;
        const slicedEnd = Math.max(slicedStart + 1.5, startSec + spotEndFrac * ayahDur);
        startSec = slicedStart;
        stopSec = slicedEnd;
      }

      if (autoCorrectTimerRef.current !== null) {
        window.clearTimeout(autoCorrectTimerRef.current);
        autoCorrectTimerRef.current = null;
      }
      lastProgrammaticSeekAtRef.current = Date.now();
      autoCorrectStopSecRef.current = stopSec;
      if (startSec > 0.05) {
        try {
          audioEl.currentTime = startSec;
        } catch {
          // ignore pre-seek error
        }
      }

      const fallbackDelayMs = Math.max(2200, Math.round((stopSec - startSec) * 1000 + 3500));
      autoCorrectTimerRef.current = window.setTimeout(() => {
        autoCorrectTimerRef.current = null;
        if (pendingAutoCorrectResumeRef.current) {
          finishAutoCorrectAndResumeMic();
        }
      }, fallbackDelayMs);
      return;
    }

    const spot = pendingAutoCorrectAyahSpotRef.current;
    if (spot) {
      pendingAutoCorrectAyahSpotRef.current = null;
      const dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 4.2;
      const totalW = Math.max(1, spot.totalWords);
      const startFrac = Math.max(0, (spot.wordIdx - 1) / totalW);
      const endFrac = Math.min(1, (spot.wordIdx + 2) / totalW);
      const startSec = startFrac * dur;
      const stopSec = Math.min(dur, Math.max(startSec + 1.5, endFrac * dur));

      if (autoCorrectTimerRef.current !== null) {
        window.clearTimeout(autoCorrectTimerRef.current);
        autoCorrectTimerRef.current = null;
      }
      lastProgrammaticSeekAtRef.current = Date.now();
      autoCorrectStopSecRef.current = stopSec;
      if (startSec > 0.05) {
        try {
          audioEl.currentTime = startSec;
        } catch {
          // ignore
        }
      }
      const fallbackDelayMs = Math.max(1800, Math.round((stopSec - startSec) * 1000 + 2500));
      autoCorrectTimerRef.current = window.setTimeout(() => {
        autoCorrectTimerRef.current = null;
        if (pendingAutoCorrectResumeRef.current) {
          finishAutoCorrectAndResumeMic();
        }
      }, fallbackDelayMs);
    }
  };

  const getEffectiveReciterForSurah = (
    reciter: Reciter,
    surahNum: number
  ): { reciter: Reciter; usedFallback: boolean } => {
    if (reciter.isUserVoice || reciter.id === USER_SELF_RECITER_ID) {
      return { reciter, usedFallback: false };
    }
    const errKey = `${reciter.id}:${surahNum}`;
    if (!isReciterSurahAvailable(reciter, surahNum) || audioErrorFallbackSurahsRef.current.has(errKey)) {
      return { reciter: getCompleteFallbackReciter(), usedFallback: true };
    }
    return { reciter, usedFallback: false };
  };

  const notifyFallbackOnce = (reciter: Reciter, surahNum: number) => {
    const key = `${reciter.id}:${surahNum}`;
    if (!audioFallbackNotifiedRef.current.has(key)) {
      audioFallbackNotifiedRef.current.add(key);
      showToast(t.reciterSurahFallbackNotice);
    }
  };

  const playAyahWithSurah = async (
    s: SurahData,
    globalAyahNumber: number,
    indexInSurah: number,
    isAutoCorrectPlay = false,
    isRepeatPlay = false
  ) => {
    const ayah = s.ayahs[indexInSurah];
    if (!ayah) return;

    if (!isAutoCorrectPlay && !isRepeatPlay) {
      ayahRepeatCounterRef.current = 0;
    }

    if (isListening && !isAutoCorrectPlay) {
      stopListening(true);
    }

    const { reciter: effectiveReciter, usedFallback } = getEffectiveReciterForSurah(
      selectedReciter,
      s.number
    );
    if (usedFallback) {
      notifyFallbackOnce(selectedReciter, s.number);
    }

    // Surah-level reciters (MP3Quran, including Islam Sobhi, Khalid Al-Jalil, etc.)
    if (effectiveReciter.audioType === 'surah' && !isAutoCorrectPlay) {
      const surahUrl = await resolveAudioSource(
        effectiveReciter,
        s.number,
        ayah.numberInSurah,
        ayah.number,
        'surah'
      );
      if (!surahUrl) {
        audioErrorFallbackSurahsRef.current.add(`${selectedReciter.id}:${s.number}`);
        const completeReciter = getCompleteFallbackReciter();
        const fallbackAyahUrl = await resolveAudioSource(
          completeReciter,
          s.number,
          ayah.numberInSurah,
          ayah.number,
          'ayah'
        );
        if (!fallbackAyahUrl || !audioRef.current) {
          showToast(t.audioLoadError);
          return;
        }
        notifyFallbackOnce(selectedReciter, s.number);
        const audio = audioRef.current;
        audio.dataset.surahReciterKey = '';
        audio.src = fallbackAyahUrl;
        audio
          .play()
          .then(() => {
            setPlayingAyah(globalAyahNumber);
            setIsSurahPlaying(false);
            activeAyahIndexRef.current = indexInSurah;
            setActiveAyahIndex(indexInSurah);
            touchLastQuranRead();
          })
          .catch(() => showToast(t.audioLoadError));
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;

      // Tapping the currently playing Ayah pauses; tapping any other Ayah jumps straight to it!
      if (isSurahPlaying && playingAyah === globalAyahNumber && !isRepeatPlay) {
        audio.pause();
        setIsSurahPlaying(false);
        setPlayingAyah(null);
        setLoopStatusBadge(null);
        return;
      }

      const needNewSrc =
        audio.dataset.surahReciterKey !== `${effectiveReciter.id}:${s.number}` || !audio.src;
      if (needNewSrc) {
        audio.dataset.surahReciterKey = `${effectiveReciter.id}:${s.number}`;
        audio.src = surahUrl;
        pendingSeekAyahIndexRef.current = indexInSurah;
      } else {
        seekSurahAudioToAyah(indexInSurah, s);
      }

      audio
        .play()
        .then(() => {
          activeAyahIndexRef.current = indexInSurah;
          setIsSurahPlaying(true);
          setPlayingAyah(globalAyahNumber);
          setActiveAyahIndex(indexInSurah);
          setLoopStatusBadge({
            ayahRun: ayahRepeatCounterRef.current + 1,
            surahRun: surahRepeatCounterRef.current + 1,
          });
          touchLastQuranRead();
        })
        .catch(() => showToast(t.audioLoadError));
      return;
    }

    // Ayah-by-Ayah playback (check synchronous 0ms memory cache FIRST before awaiting IDB)
    if (playingAyah === globalAyahNumber && !isAutoCorrectPlay && !isRepeatPlay) {
      audioRef.current?.pause();
      setPlayingAyah(null);
      setLoopStatusBadge(null);
      return;
    }

    const fastUrl = getFastMemoryAyahUrl(effectiveReciter.id, s.number, ayah.numberInSurah);
    const url =
      fastUrl ||
      (await resolveAudioSource(
        effectiveReciter,
        s.number,
        ayah.numberInSurah,
        ayah.number,
        'ayah'
      ));
    if (!url) {
      if (effectiveReciter.isUserVoice || effectiveReciter.id === USER_SELF_RECITER_ID) {
        showToast(t.userVoiceAyahNotRecorded);
      } else {
        showToast(t.audioLoadError);
      }
      if (pendingAutoCorrectResumeRef.current) {
        finishAutoCorrectAndResumeMic();
      }
      return;
    }

    // Always prefetch the next 2 Ayahs quietly in ALL modes so playback transitions instantaneously
    prefetchAdjacentAyahs(s, effectiveReciter, indexInSurah + 1);
    if (!fastUrl && !effectiveReciter.isUserVoice && effectiveReciter.id !== USER_SELF_RECITER_ID) {
      void prefetchAyahAudioToMemory(
        effectiveReciter,
        s.number,
        ayah.numberInSurah,
        ayah.number
      );
    }

    if (audioRef.current) {
      const audio = audioRef.current;
      audio.dataset.surahReciterKey = '';
      audio.src = url;
      audio
        .play()
        .then(() => {
          setPlayingAyah(globalAyahNumber);
          setIsSurahPlaying(false);
          if (!isAutoCorrectPlay) {
            activeAyahIndexRef.current = indexInSurah;
            setActiveAyahIndex(indexInSurah);
          }
          if (isAutoCorrectPlay && audio.readyState >= 1 && pendingAutoCorrectAyahSpotRef.current) {
            applyAutoCorrectWindow(audio);
          }
          if (mode === 'listen' || isRepeatPlay) {
            setLoopStatusBadge({
              ayahRun: ayahRepeatCounterRef.current + 1,
              surahRun: surahRepeatCounterRef.current + 1,
            });
          }
          const nextAy = s.ayahs[indexInSurah + 1];
          if (nextAy && !effectiveReciter.isUserVoice && effectiveReciter.id !== USER_SELF_RECITER_ID) {
            const nextUrl =
              getFastMemoryAyahUrl(effectiveReciter.id, s.number, nextAy.numberInSurah) ||
              getAyahAudioUrl(effectiveReciter, s.number, nextAy.numberInSurah, nextAy.number);
            if (nextUrl) {
              const pre = nextAyahPreloadRef.current || new Audio();
              nextAyahPreloadRef.current = pre;
              pre.preload = 'auto';
              pre.src = nextUrl;
            }
          }
          touchLastQuranRead();
        })
        .catch(() => {
          showToast(t.audioLoadError);
          if (pendingAutoCorrectResumeRef.current) {
            finishAutoCorrectAndResumeMic();
          }
        });
    } else if (pendingAutoCorrectResumeRef.current) {
      showToast(t.audioLoadError);
      finishAutoCorrectAndResumeMic();
    }
  };

  // Wrapper using active `surah` state
  const playAyah = (
    globalAyahNumber: number,
    indexInSurah: number,
    isAutoCorrectPlay = false,
    isRepeatPlay = false
  ) => {
    if (!surah) return;
    if (!isAutoCorrectPlay && !isRepeatPlay) {
      setUserForceShowUi(false);
    }
    void playAyahWithSurah(surah, globalAyahNumber, indexInSurah, isAutoCorrectPlay, isRepeatPlay);
  };

  const startAutoCorrectPlayback = async (
    s: SurahData,
    targetAyahIdx: number,
    mistakeWordIdx: number,
    totalWords: number,
    forceSingleAyah = false
  ) => {
    const targetAyah = s.ayahs[targetAyahIdx];
    if (!targetAyah) {
      finishAutoCorrectAndResumeMic();
      return;
    }

    clearAutoCorrectTimersAndQueue();
    studioForceSingleAyahOverrideRef.current = forceSingleAyah;
    const resetToStartOfAyah =
      forceSingleAyah ||
      (recitationStudio.enabled &&
        (recitationStudio.mode === 'clean_correct' ||
          recitationStudio.mode === 'reciter_correct_retry'));

    autoCorrectResumePointRef.current = {
      ayahIndex: targetAyahIdx,
      wordIndex: resetToStartOfAyah ? 0 : mistakeWordIdx,
    };

    const effectiveLevel: AutoCorrectLevel = forceSingleAyah ? 'ayah_full' : autoCorrectLevel;
    const firstOnPage = s.ayahs.findIndex((a) => a.page === targetAyah.page);
    const pageStartIdx = firstOnPage >= 0 ? firstOnPage : targetAyahIdx;
    const chosenStartIdx =
      effectiveLevel === 'from_page_start' ? pageStartIdx : targetAyahIdx;

    const { reciter: effectiveReciter, usedFallback } = getEffectiveReciterForSurah(
      selectedReciter,
      s.number
    );
    if (usedFallback) {
      notifyFallbackOnce(selectedReciter, s.number);
    }

    if (effectiveReciter.audioType === 'surah') {
      const surahUrl = await resolveAudioSource(
        effectiveReciter,
        s.number,
        targetAyah.numberInSurah,
        targetAyah.number,
        'surah'
      );
      if (!surahUrl) {
        audioErrorFallbackSurahsRef.current.add(`${selectedReciter.id}:${s.number}`);
        await playAyahWithSurah(s, targetAyah.number, targetAyahIdx, true);
        return;
      }

      let resolvedTimings =
        surahTimings && surahTimings.length > 0 && s.number === selectedSurah
          ? surahTimings
          : null;
      if (!resolvedTimings && effectiveReciter.mp3ReadId) {
        resolvedTimings = await fetchAyahTimingsForSurah(effectiveReciter.mp3ReadId, s.number);
        if (resolvedTimings && s.number === selectedSurah) {
          setSurahTimings(resolvedTimings);
        }
      }

      const audio = audioRef.current;
      if (!audio) {
        finishAutoCorrectAndResumeMic();
        return;
      }

      pendingAutoCorrectWindowRef.current = {
        surah: s,
        startIdx: chosenStartIdx,
        endIdx: targetAyahIdx,
        mistakeWordIdx,
        totalWords,
        level: effectiveLevel,
        timings: resolvedTimings,
      };

      const needNewSrc =
        audio.dataset.surahReciterKey !== `${effectiveReciter.id}:${s.number}` || !audio.src;
      if (needNewSrc) {
        audio.dataset.surahReciterKey = `${effectiveReciter.id}:${s.number}`;
        audio.src = surahUrl;
      }

      audio.playbackRate = 1;
      audio
        .play()
        .then(() => {
          setIsSurahPlaying(true);
          setPlayingAyah(s.ayahs[chosenStartIdx].number);
          if (audio.readyState >= 1 && pendingAutoCorrectWindowRef.current) {
            applyAutoCorrectWindow(audio);
          }
        })
        .catch(() => {
          showToast(t.audioLoadError);
          finishAutoCorrectAndResumeMic();
        });
      return;
    }

    if (effectiveLevel === 'from_page_start' && chosenStartIdx < targetAyahIdx) {
      const q: number[] = [];
      for (let idx = chosenStartIdx + 1; idx <= targetAyahIdx; idx++) {
        q.push(idx);
      }
      autoCorrectQueueRef.current = q;
      const firstAy = s.ayahs[chosenStartIdx];
      await playAyahWithSurah(s, firstAy.number, chosenStartIdx, true);
      return;
    }

    if (effectiveLevel === 'mistake_spot') {
      pendingAutoCorrectAyahSpotRef.current = {
        wordIdx: mistakeWordIdx,
        totalWords,
      };
    }

    await playAyahWithSurah(s, targetAyah.number, targetAyahIdx, true);
  };

  // --- Reciter-First Automated Imitation Session Engine ---
  const clearImitationUserSilenceTimer = () => {
    if (imitateUserSilenceTimerRef.current !== null) {
      window.clearTimeout(imitateUserSilenceTimerRef.current);
      imitateUserSilenceTimerRef.current = null;
    }
  };

  const stopImitationReciterPlayback = () => {
    if (imitateStopTimerRef.current !== null) {
      window.clearTimeout(imitateStopTimerRef.current);
      imitateStopTimerRef.current = null;
    }
    pendingImitateSegmentRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.playbackRate = 1;
    }
    setPlayingAyah(null);
    setIsSurahPlaying(false);
    setLoopStatusBadge(null);
  };

  const pauseImitationUserMicOnly = () => {
    clearImitationUserSilenceTimer();
    setIsListening(false);
    isListeningRef.current = false;
    recognitionSessionIdRef.current += 1;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    stopDirectMic();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const getImitateBounds = (s: SurahData): { startIdx: number; endIdx: number } => {
    const maxIdx = Math.max(0, s.ayahs.length - 1);
    if (imitateConfig.useRange && imitateConfig.fromAyah !== null) {
      const startIdx = Math.max(0, Math.min(imitateConfig.fromAyah - 1, maxIdx));
      const endIdx =
        imitateConfig.toAyah !== null
          ? Math.max(startIdx, Math.min(imitateConfig.toAyah - 1, maxIdx))
          : maxIdx;
      return { startIdx, endIdx };
    }
    const startIdx = Math.max(0, Math.min(activeAyahIndexRef.current, maxIdx));
    return { startIdx, endIdx: maxIdx };
  };

  const enterImitationUserTurnRef = useRef<(() => void) | null>(null);

  const scheduleImitationSegmentWindow = (
    s: SurahData,
    ayahIdx: number,
    seg: ImitationSegment | null,
    audioEl: HTMLAudioElement
  ) => {
    if (imitateStopTimerRef.current !== null) {
      window.clearTimeout(imitateStopTimerRef.current);
      imitateStopTimerRef.current = null;
    }

    const ayah = s.ayahs[ayahIdx];
    if (!ayah) return;

    let ayahStartSec = 0;
    let ayahDurSec = 0;

    if (selectedReciter.audioType === 'surah') {
      if (surahTimings && surahTimings.length > 0 && s.number === selectedSurah) {
        const tm = surahTimings.find((tItem) => tItem.ayah === ayah.numberInSurah);
        if (tm) {
          ayahStartSec = Math.max(0, tm.start_time / 1000);
          ayahDurSec = Math.max(1.2, (tm.end_time - tm.start_time) / 1000);
        }
      }
      if (ayahDurSec <= 0 && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        const range = estimateAyahTimeRange(
          s.ayahs.map((a) => a.text),
          ayahIdx,
          audioEl.duration,
          s.number
        );
        ayahStartSec = range.startSec;
        ayahDurSec = Math.max(1.2, range.endSec - range.startSec);
      }
    } else if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      ayahStartSec = 0;
      ayahDurSec = audioEl.duration;
    }

    if (ayahDurSec <= 0) {
      const wordsCount = ayah.text.trim().split(/\s+/).length;
      ayahDurSec = Math.max(2.2, wordsCount * 0.68);
    }

    const rate = Math.max(0.65, Math.min(1.2, imitateSpeed));
    audioEl.playbackRate = rate;

    const startFrac = seg ? seg.startFraction : 0;
    const endFrac = seg ? seg.endFraction : 1;
    const segStart = ayahStartSec + startFrac * ayahDurSec;
    const segDur = Math.max(0.9, (endFrac - startFrac) * ayahDurSec);

    lastProgrammaticSeekAtRef.current = Date.now();
    if (segStart > 0.05) {
      try {
        audioEl.currentTime = segStart;
      } catch {
        // ignore seek before ready
      }
    }

    if (seg || selectedReciter.audioType === 'surah') {
      const stopDelayMs = Math.round((segDur / rate) * 1000 + 220);
      imitateStopTimerRef.current = window.setTimeout(() => {
        imitateStopTimerRef.current = null;
        if (audioRef.current) {
          audioRef.current.pause();
        }
        setPlayingAyah(null);
        setIsSurahPlaying(false);
        enterImitationUserTurnRef.current?.();
      }, stopDelayMs);
    }
  };

  const playImitationReciterForAyah = async (ayahIdx: number, segPos = 0) => {
    if (!surah || !imitateSessionActiveRef.current) return;
    const ayah = surah.ayahs[ayahIdx];
    if (!ayah) return;

    pauseImitationUserMicOnly();
    stopImitationReciterPlayback();

    activeAyahIndexRef.current = ayahIdx;
    activeWordIndexRef.current = 0;
    errorWordIndexRef.current = null;
    errorCountRef.current = 0;
    setActiveAyahIndex(ayahIdx);
    setActiveWordIndex(0);
    setErrorWordIndex(null);
    setErrorCount(0);

    if (pages.length > 0) {
      const pIdx = pages.indexOf(ayah.page);
      if (pIdx >= 0 && pIdx !== currentPageIdx) {
        setFlipDirection(pIdx > currentPageIdx ? 'next' : 'prev');
        setCurrentPageIdx(pIdx);
      }
    }

    imitatePhaseRef.current = 'reciter_turn';
    setImitatePhase('reciter_turn');

    window.setTimeout(() => ensureActiveAyahVisible(), 80);

    let seg: ImitationSegment | null = null;
    if (imitateConfig.segmentByPhrase) {
      const segs = splitAyahIntoImitationSegments(ayah.text);
      if (segs.length > 1) {
        imitateSegmentsQueueRef.current = segs;
        const safeSegPos = Math.max(0, Math.min(segPos, segs.length - 1));
        imitateCurrentSegmentPosRef.current = safeSegPos;
        seg = segs[safeSegPos];
      } else {
        imitateSegmentsQueueRef.current = [];
        imitateCurrentSegmentPosRef.current = 0;
      }
    } else {
      imitateSegmentsQueueRef.current = [];
      imitateCurrentSegmentPosRef.current = 0;
    }

    const audio = audioRef.current;
    if (!audio) {
      enterImitationUserTurnRef.current?.();
      return;
    }

    const { reciter: effectiveImitateReciter, usedFallback } = getEffectiveReciterForSurah(
      selectedReciter,
      surah.number
    );
    if (usedFallback) {
      notifyFallbackOnce(selectedReciter, surah.number);
    }

    const isSurahAudio = effectiveImitateReciter.audioType === 'surah';
    const url = await resolveAudioSource(
      effectiveImitateReciter,
      surah.number,
      ayah.numberInSurah,
      ayah.number,
      isSurahAudio ? 'surah' : 'ayah'
    );
    if (!url) {
      showToast(
        effectiveImitateReciter.isUserVoice ? t.userVoiceAyahNotRecorded : t.surahAudioNotAvailable
      );
      enterImitationUserTurnRef.current?.();
      return;
    }

    pendingImitateSegmentRef.current = { ayahIndex: ayahIdx, segment: seg };

    const needSrc = isSurahAudio
      ? audio.dataset.surahReciterKey !== `${effectiveImitateReciter.id}:${surah.number}` || !audio.src
      : true;

    if (needSrc) {
      audio.dataset.surahReciterKey = isSurahAudio
        ? `${effectiveImitateReciter.id}:${surah.number}`
        : '';
      audio.src = url;
    }

    audio.playbackRate = imitateSpeed;
    audio
      .play()
      .then(() => {
        setPlayingAyah(ayah.number);
        setIsSurahPlaying(isSurahAudio);
        if (audio.readyState >= 1 && pendingImitateSegmentRef.current) {
          const pend = pendingImitateSegmentRef.current;
          pendingImitateSegmentRef.current = null;
          scheduleImitationSegmentWindow(surah, pend.ayahIndex, pend.segment, audio);
        }
      })
      .catch(() => {
        pendingImitateSegmentRef.current = null;
        showToast(t.audioLoadError);
        enterImitationUserTurnRef.current?.();
      });
  };

  const stopImitationSession = async (saveToArchive = true) => {
    imitateSessionActiveRef.current = false;
    setImitateSessionActive(false);
    imitatePhaseRef.current = 'idle';
    setImitatePhase('idle');
    imitateSegmentsQueueRef.current = [];
    imitateCurrentSegmentPosRef.current = 0;
    imitateSpeechHeardInTurnRef.current = false;

    clearImitationUserSilenceTimer();
    stopImitationReciterPlayback();
    pauseImitationUserMicOnly();

    if (studioSessionWasActiveRef.current && surah) {
      studioSessionWasActiveRef.current = false;
      const res = await stopAndMergeStudioSession({
        surahNumber: surah.number,
        surahName: surah.name,
        mode: 'full',
        includeTrailingActiveTake: saveToArchive,
      });
      if (res && saveToArchive) {
        await saveArchiveFromStudioResult(res, surah, 'imitate', 'full');
        setStudioReadyRecording(res.merged);
        setShowStudioRecordingModal(true);
      }
    } else if (studioSessionWasActiveRef.current) {
      studioSessionWasActiveRef.current = false;
      cancelStudioSession();
    }

    if (saveToArchive) {
      flushSession();
    }
    restoreHiddenUiAll();
  };

  const advanceImitationAfterUserTurn = async () => {
    if (!surah || !imitateSessionActiveRef.current) return;
    clearImitationUserSilenceTimer();
    pauseImitationUserMicOnly();

    const curIdx = activeAyahIndexRef.current;
    const curAyah = surah.ayahs[curIdx];
    const segQueue = imitateSegmentsQueueRef.current;
    const segPos = imitateCurrentSegmentPosRef.current;

    // If splitting long Ayahs at Waqf marks, finish remaining segments of this Ayah first
    if (segQueue.length > 1 && segPos + 1 < segQueue.length) {
      window.setTimeout(() => {
        if (imitateSessionActiveRef.current) {
          void playImitationReciterForAyah(curIdx, segPos + 1);
        }
      }, 280);
      return;
    }

    if (curAyah && studioSessionWasActiveRef.current) {
      trackWirdAyahCompleted(curAyah);
      await commitStudioAyahAndContinue(curAyah.numberInSurah, null, 'full');
    }

    const bounds = getImitateBounds(surah);
    const nextIdx = curIdx + 1;
    if (nextIdx > bounds.endIdx || nextIdx >= surah.ayahs.length) {
      await stopImitationSession(true);
      showToast(t.imitateRangeDoneToast);
      return;
    }

    setHighestAyah((prev) => Math.max(prev, nextIdx));
    activeAyahIndexRef.current = nextIdx;
    activeWordIndexRef.current = 0;
    setActiveAyahIndex(nextIdx);
    setActiveWordIndex(0);

    window.setTimeout(() => {
      if (imitateSessionActiveRef.current) {
        void playImitationReciterForAyah(nextIdx, 0);
      }
    }, 320);
  };

  const enterImitationUserTurn = () => {
    if (!surah || !imitateSessionActiveRef.current) return;
    stopImitationReciterPlayback();

    const curIdx = activeAyahIndexRef.current;
    const curAyah = surah.ayahs[curIdx];
    if (!curAyah) return;

    imitatePhaseRef.current = 'user_turn';
    setImitatePhase('user_turn');
    imitateSpeechHeardInTurnRef.current = false;

    const segQueue = imitateSegmentsQueueRef.current;
    const segPos = imitateCurrentSegmentPosRef.current;
    if (segQueue.length > 1 && segQueue[segPos]) {
      const startW = segQueue[segPos].startWordIndex;
      activeWordIndexRef.current = startW;
      setActiveWordIndex(startW);
    } else {
      activeWordIndexRef.current = 0;
      setActiveWordIndex(0);
    }
    ensureActiveAyahVisible();

    utteranceConsumedRef.current.clear();
    lastMatchedSignatureRef.current = '';
    lastMatchedRawWordRef.current = '';

    setIsListening(true);
    isListeningRef.current = true;
    touchLastQuranRead();

    if (studioSessionWasActiveRef.current && (segQueue.length <= 1 || segPos === 0)) {
      void resumeStudioAyahTake(curAyah.numberInSurah);
    }

    if (micEngineRef.current === 'direct') {
      void startDirectMic().then((ok) => {
        if (!ok && imitateSessionActiveRef.current) {
          void stopImitationSession(false);
        }
      });
    } else {
      launchRecognitionInstance();
    }
  };

  enterImitationUserTurnRef.current = enterImitationUserTurn;

  const startImitationSession = async () => {
    if (!surah) return;
    const activeEngine = micEngineRef.current;
    if (
      activeEngine === 'browser' &&
      !('webkitSpeechRecognition' in window) &&
      !('SpeechRecognition' in window)
    ) {
      showToast(t.speechUnsupported);
      return;
    }

    if (playingAyah || isSurahPlaying) {
      stopImitationReciterPlayback();
    }

    sessionAyahMistakesMapRef.current.clear();
    sessionMistakesRef.current = [];
    utteranceConsumedRef.current.clear();
    studioSourceModeRef.current = 'imitate';
    studioActiveModeRef.current = 'full';

    const bounds = getImitateBounds(surah);
    const startIdx =
      imitateConfig.useRange && imitateConfig.fromAyah
        ? bounds.startIdx
        : Math.max(0, Math.min(activeAyahIndexRef.current, surah.ayahs.length - 1));
    const startAyah = surah.ayahs[startIdx];
    if (!startAyah) return;

    imitateSessionActiveRef.current = true;
    setImitateSessionActive(true);
    activeAyahIndexRef.current = startIdx;
    activeWordIndexRef.current = 0;
    setActiveAyahIndex(startIdx);
    setActiveWordIndex(0);

    // Initialize recorder studio inside user click gesture, then pause capture cleanly until Reciter finishes
    studioSessionWasActiveRef.current = true;
    const recOk = await startStudioSession(startAyah.numberInSurah, activeEngine === 'direct');
    if (recOk) {
      await commitStudioAyahAndContinue(-999, null, 'full');
    } else {
      studioSessionWasActiveRef.current = false;
    }

    if (!imitateSessionActiveRef.current) return;
    void playImitationReciterForAyah(startIdx, 0);
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = mode === 'imitate' ? imitateSpeed : 1;
    }
  }, [imitateSpeed, mode]);

  const handleStartListenConfigured = () => {
    setShowSettings(false);
    setMode('listen');
    stopListening(true);

    if (listenConfig.targetSurah && listenConfig.targetSurah !== selectedSurah) {
      pendingAutoStartListenRef.current = true;
      setTargetInitialAyah(Math.max(0, (listenConfig.fromAyah ?? 1) - 1));
      setPendingAyahNumberInSurah(listenConfig.fromAyah ?? 1);
      setPendingPageOffset(0);
      setSelectedSurah(listenConfig.targetSurah);
      return;
    }

    if (!surah) return;
    const bounds = computeListenBounds(surah, listenConfig, currentPageIdx, pages);
    ayahRepeatCounterRef.current = 0;
    surahRepeatCounterRef.current = 0;
    const startAyah = surah.ayahs[bounds.startIdx];
    if (startAyah) {
      playAyah(startAyah.number, bounds.startIdx);
    }
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const ct = audio.currentTime;
    const dur = audio.duration || 0;
    setSurahAudioTime(ct);
    setSurahAudioDuration(dur);

    if (pendingAutoCorrectResumeRef.current) {
      if (
        autoCorrectStopSecRef.current !== null &&
        ct >= autoCorrectStopSecRef.current &&
        Date.now() - lastProgrammaticSeekAtRef.current >= 220
      ) {
        finishAutoCorrectAndResumeMic();
        return;
      }
      if (isSurahPlaying && surah && dur > 0) {
        if (surahTimings && surahTimings.length > 0) {
          const ctMs = ct * 1000;
          const matched = surahTimings.find((tm) => ctMs >= tm.start_time && ctMs < tm.end_time);
          if (matched) {
            const matchedAyah = surah.ayahs.find((a) => a.numberInSurah === matched.ayah);
            if (matchedAyah && matchedAyah.number !== playingAyah) {
              setPlayingAyah(matchedAyah.number);
            }
          }
        }
      }
      return;
    }

    if (!isSurahPlaying || !surah || dur <= 0 || pendingSeekAyahIndexRef.current !== null) return;
    if (Date.now() - lastProgrammaticSeekAtRef.current < 350) return;

    if (mode === 'imitate' && imitateSessionActiveRef.current && imitatePhaseRef.current === 'reciter_turn') {
      if (surahTimings && surahTimings.length > 0) {
        const ctMs = ct * 1000;
        const matched = surahTimings.find((tm) => ctMs >= tm.start_time && ctMs < tm.end_time);
        if (matched) {
          const idx = surah.ayahs.findIndex((a) => a.numberInSurah === matched.ayah);
          if (idx >= 0 && idx !== activeAyahIndex) {
            enterImitationUserTurnRef.current?.();
          }
        }
      }
      return;
    }

    const bounds = computeListenBounds(surah, listenConfig, currentPageIdx, pages);
    const ayahRep = Math.max(1, listenConfig.ayahRepeat);
    const surahRep = Math.max(1, listenConfig.surahRepeat);

    const handleAdvanceOrLoop = (nextIdx: number) => {
      if (nextIdx > activeAyahIndex) {
        if (mode === 'listen' && ayahRep > 1 && ayahRepeatCounterRef.current + 1 < ayahRep) {
          ayahRepeatCounterRef.current += 1;
          setLoopStatusBadge({
            ayahRun: ayahRepeatCounterRef.current + 1,
            surahRun: surahRepeatCounterRef.current + 1,
          });
          seekSurahAudioToAyah(activeAyahIndex);
          return;
        }
        ayahRepeatCounterRef.current = 0;
        if (surah.ayahs[activeAyahIndex]) {
          trackWirdAyahCompleted(surah.ayahs[activeAyahIndex]);
        }
      }

      if (mode === 'listen' && nextIdx > bounds.endIdx) {
        if (surahRep > 1 && surahRepeatCounterRef.current + 1 < surahRep) {
          surahRepeatCounterRef.current += 1;
          ayahRepeatCounterRef.current = 0;
          setLoopStatusBadge({
            ayahRun: 1,
            surahRun: surahRepeatCounterRef.current + 1,
          });
          seekSurahAudioToAyah(bounds.startIdx);
          return;
        }
        audio.pause();
        setIsSurahPlaying(false);
        setPlayingAyah(null);
        setLoopStatusBadge(null);
        ayahRepeatCounterRef.current = 0;
        surahRepeatCounterRef.current = 0;
        return;
      }

      setLoopStatusBadge({
        ayahRun: ayahRepeatCounterRef.current + 1,
        surahRun: surahRepeatCounterRef.current + 1,
      });
      activeAyahIndexRef.current = nextIdx;
      setPlayingAyah(surah.ayahs[nextIdx].number);
      setActiveAyahIndex(nextIdx);
    };

    // Highlight active Ayah while Surah audio plays & enforce repeat/range cleanly
    if (surahTimings && surahTimings.length > 0) {
      const ctMs = ct * 1000;
      const matched = surahTimings.find((tm) => ctMs >= tm.start_time && ctMs < tm.end_time);
      if (matched) {
        const idx = surah.ayahs.findIndex((a) => a.numberInSurah === matched.ayah);
        if (idx >= 0 && surah.ayahs[idx].number !== playingAyah) {
          handleAdvanceOrLoop(idx);
        }
      } else if (mode === 'listen') {
        const endAyahNum = surah.ayahs[bounds.endIdx]?.numberInSurah;
        const endTiming = surahTimings.find((tm) => tm.ayah === endAyahNum);
        if (endTiming && ctMs >= endTiming.end_time) {
          handleAdvanceOrLoop(bounds.endIdx + 1);
        }
      }
    } else {
      const texts = surah.ayahs.map((a) => a.text);
      for (let i = 0; i < surah.ayahs.length; i++) {
        const { startSec, endSec } = estimateAyahTimeRange(texts, i, dur, surah.number);
        if (ct >= startSec && ct < endSec) {
          if (surah.ayahs[i].number !== playingAyah) {
            handleAdvanceOrLoop(i);
          }
          break;
        }
      }
      if (mode === 'listen' && bounds.endIdx < surah.ayahs.length - 1) {
        const { endSec } = estimateAyahTimeRange(texts, bounds.endIdx, dur, surah.number);
        if (ct >= endSec) {
          handleAdvanceOrLoop(bounds.endIdx + 1);
        }
      }
    }
  };

  const handleAudioEnd = () => {
    const activeSurah = surahRef.current || surah;
    const curAyahIdx = activeAyahIndexRef.current;

    if (pendingAutoCorrectResumeRef.current) {
      if (autoCorrectQueueRef.current.length > 0 && activeSurah) {
        const nextIdx = autoCorrectQueueRef.current.shift()!;
        const nextAy = activeSurah.ayahs[nextIdx];
        if (nextAy) {
          void playAyahWithSurah(activeSurah, nextAy.number, nextIdx, true);
          return;
        }
      }
      finishAutoCorrectAndResumeMic();
      return;
    }

    if (mode === 'imitate' && imitateSessionActiveRef.current) {
      if (imitateStopTimerRef.current !== null) {
        window.clearTimeout(imitateStopTimerRef.current);
        imitateStopTimerRef.current = null;
      }
      setIsSurahPlaying(false);
      setPlayingAyah(null);
      setLoopStatusBadge(null);
      enterImitationUserTurnRef.current?.();
      return;
    }

    if (isSurahPlaying && activeSurah) {
      const bounds = computeListenBounds(activeSurah, listenConfig, currentPageIdx, pages);
      const ayahRep = Math.max(1, listenConfig.ayahRepeat);
      const surahRep = Math.max(1, listenConfig.surahRepeat);

      if (mode === 'listen' && ayahRep > 1 && ayahRepeatCounterRef.current + 1 < ayahRep) {
        ayahRepeatCounterRef.current += 1;
        setLoopStatusBadge({
          ayahRun: ayahRepeatCounterRef.current + 1,
          surahRun: surahRepeatCounterRef.current + 1,
        });
        seekSurahAudioToAyah(curAyahIdx, activeSurah);
        void audioRef.current?.play().catch(() => {});
        return;
      }

      ayahRepeatCounterRef.current = 0;
      if (mode === 'listen' && surahRep > 1 && surahRepeatCounterRef.current + 1 < surahRep) {
        surahRepeatCounterRef.current += 1;
        setLoopStatusBadge({
          ayahRun: 1,
          surahRun: surahRepeatCounterRef.current + 1,
        });
        seekSurahAudioToAyah(bounds.startIdx, activeSurah);
        void audioRef.current?.play().catch(() => {});
        return;
      }

      setIsSurahPlaying(false);
      setPlayingAyah(null);
      setLoopStatusBadge(null);
      ayahRepeatCounterRef.current = 0;
      surahRepeatCounterRef.current = 0;
      return;
    }

    if (mode === 'listen' && activeSurah) {
      const bounds = computeListenBounds(activeSurah, listenConfig, currentPageIdx, pages);
      const ayahRep = Math.max(1, listenConfig.ayahRepeat);
      const surahRep = Math.max(1, listenConfig.surahRepeat);
      const finishedAyah = activeSurah.ayahs[curAyahIdx];

      if (ayahRep > 1 && ayahRepeatCounterRef.current + 1 < ayahRep && finishedAyah) {
        ayahRepeatCounterRef.current += 1;
        void playAyahWithSurah(activeSurah, finishedAyah.number, curAyahIdx, false, true);
        return;
      }

      ayahRepeatCounterRef.current = 0;
      if (finishedAyah) trackWirdAyahCompleted(finishedAyah);

      if (curAyahIdx + 1 <= bounds.endIdx) {
        const nextAyah = activeSurah.ayahs[curAyahIdx + 1];
        if (nextAyah) {
          void playAyahWithSurah(activeSurah, nextAyah.number, curAyahIdx + 1, false, true);
        }
      } else if (surahRep > 1 && surahRepeatCounterRef.current + 1 < surahRep) {
        surahRepeatCounterRef.current += 1;
        const loopStart = activeSurah.ayahs[bounds.startIdx];
        if (loopStart) {
          void playAyahWithSurah(activeSurah, loopStart.number, bounds.startIdx, false, true);
        }
      } else {
        surahRepeatCounterRef.current = 0;
        setPlayingAyah(null);
        setLoopStatusBadge(null);
      }
    } else {
      setPlayingAyah(null);
      setLoopStatusBadge(null);
    }
  };

  // Preload helper reference + MediaSession & Background Audio Persistence
  const nextAyahPreloadRef = useRef<HTMLAudioElement | null>(null);
  const lastExternalPauseRef = useRef(externalPauseSignal);

  useEffect(() => {
    if (externalPauseSignal !== lastExternalPauseRef.current) {
      lastExternalPauseRef.current = externalPauseSignal;
      pendingAutoCorrectResumeRef.current = false;
      audioRef.current?.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
      setLoopStatusBadge(null);
    }
  }, [externalPauseSignal]);

  const mediaActionsRef = useRef({
    play: () => {},
    pause: () => {},
    stop: () => {},
    next: () => {},
    prev: () => {},
  });

  mediaActionsRef.current = {
    play: () => {
      const s = surahRef.current;
      if (audioRef.current && audioRef.current.src && audioRef.current.paused) {
        audioRef.current
          .play()
          .then(() => {
            const idx = activeAyahIndexRef.current;
            const ay = s?.ayahs[idx];
            if (ay) setPlayingAyah(ay.number);
          })
          .catch(() => {});
      } else if (s) {
        const idx = activeAyahIndexRef.current;
        const ay = s.ayahs[idx] || s.ayahs[0];
        if (ay) void playAyahWithSurah(s, ay.number, idx);
      }
    },
    pause: () => {
      pendingAutoCorrectResumeRef.current = false;
      audioRef.current?.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
    },
    stop: () => {
      pendingAutoCorrectResumeRef.current = false;
      audioRef.current?.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
      setLoopStatusBadge(null);
    },
    next: () => {
      const s = surahRef.current;
      if (!s) return;
      const nextIdx = Math.min(s.ayahs.length - 1, activeAyahIndexRef.current + 1);
      const nextAy = s.ayahs[nextIdx];
      if (nextAy) {
        void playAyahWithSurah(s, nextAy.number, nextIdx, false, true);
      }
    },
    prev: () => {
      const s = surahRef.current;
      if (!s) return;
      const prevIdx = Math.max(0, activeAyahIndexRef.current - 1);
      const prevAy = s.ayahs[prevIdx];
      if (prevAy) {
        void playAyahWithSurah(s, prevAy.number, prevIdx, false, true);
      }
    },
  };

  useEffect(() => {
    const isPlayingNow = playingAyah !== null || isSurahPlaying;
    const activeSurah = surahRef.current || surah;
    const reciterDisplay =
      language === 'ar' ? selectedReciter.nameAr : selectedReciter.nameEn;

    if (isPlayingNow && activeSurah) {
      const activeAy =
        activeSurah.ayahs.find((a) => a.number === playingAyah) ||
        activeSurah.ayahs[activeAyahIndex] ||
        activeSurah.ayahs[0];
      const ayNum = activeAy?.numberInSurah ?? 1;
      onAudioPlaybackChange?.({
        playing: true,
        surahNumber: activeSurah.number,
        surahName: activeSurah.name,
        ayahNumberInSurah: ayNum,
        reciterName: reciterDisplay,
      });

      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          if (typeof MediaMetadata !== 'undefined') {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: `${activeSurah.name} · ${t.ayahWord} ${ayNum}`,
              artist: reciterDisplay,
              album: language === 'ar' ? 'رتِّل · القرآن الكريم' : 'Rattil · Holy Quran',
            });
          }
          navigator.mediaSession.playbackState = 'playing';
          navigator.mediaSession.setActionHandler('play', () => mediaActionsRef.current.play());
          navigator.mediaSession.setActionHandler('pause', () => mediaActionsRef.current.pause());
          navigator.mediaSession.setActionHandler('stop', () => mediaActionsRef.current.stop());
          navigator.mediaSession.setActionHandler('nexttrack', () => mediaActionsRef.current.next());
          navigator.mediaSession.setActionHandler('previoustrack', () =>
            mediaActionsRef.current.prev()
          );
        } catch {
          // ignore MediaSession errors on restricted platforms
        }
      }
    } else {
      onAudioPlaybackChange?.(null);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // ignore
        }
      }
    }
  }, [
    playingAyah,
    isSurahPlaying,
    surah,
    activeAyahIndex,
    selectedReciter,
    language,
    t.ayahWord,
    onAudioPlaybackChange,
  ]);

  // Speech Recognition & Mistake Recording
  const isListeningRef = useRef(isListening);
  const playAyahRef = useRef(playingAyah);
  const showJumpModalRef = useRef(showJumpModal);
  const activeAyahIndexRef = useRef(activeAyahIndex);
  const activeWordIndexRef = useRef(activeWordIndex);
  const errorWordIndexRef = useRef(errorWordIndex);
  const errorCountRef = useRef(errorCount);
  const recognitionSessionIdRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const recorderStartTimerRef = useRef<number | null>(null);
  const speechLangRef = useRef<string>('ar-SA');
  const processedFinalIndicesRef = useRef<Set<number>>(new Set());
  const utteranceConsumedRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    isListeningRef.current = isListening;
    playAyahRef.current = playingAyah;
    showJumpModalRef.current = showJumpModal;
  }, [isListening, playingAyah, showJumpModal]);

  useEffect(() => {
    activeAyahIndexRef.current = activeAyahIndex;
    activeWordIndexRef.current = activeWordIndex;
    errorWordIndexRef.current = errorWordIndex;
    errorCountRef.current = errorCount;
  }, [activeAyahIndex, activeWordIndex, errorWordIndex, errorCount]);

  const flushSession = () => {
    const activeSurah = surahRef.current || surah;
    if (activeSurah && sessionMistakesRef.current.length > 0) {
      saveSession({
        id: Date.now().toString(),
        date: new Date().toISOString(),
        surahNumber: activeSurah.number,
        surahName: activeSurah.name,
        surahEnglishName: activeSurah.englishName,
        mistakes: [...sessionMistakesRef.current],
        level,
        type: mode === 'memorize' ? 'memorize' : 'mushaf',
      });
      sessionMistakesRef.current = [];
    }
  };

  const speechReceivedResultRef = useRef<boolean>(false);
  const speechAttemptStartedAtRef = useRef<number>(0);
  const rapidAbortCountRef = useRef<number>(0);

  const launchRecognitionInstance = () => {
    if (!isListeningRef.current) return;
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors on stale instance
      }
      recognitionRef.current = null;
    }

    const isMobile = isMobileSpeechDevice();
    const sessionId = ++recognitionSessionIdRef.current;
    processedFinalIndicesRef.current.clear();
    speechReceivedResultRef.current = false;
    speechAttemptStartedAtRef.current = Date.now();

    const recognition = new SpeechRecognition();
    // Keep continuous=true across desktop & mobile so Google Speech Recognition stays open
    // across verses/pauses instead of stopping and re-chiming after every single Ayah.
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.lang = speechLangRef.current;

    recognition.onresult = (event: any) => {
      if (!isListeningRef.current || sessionId !== recognitionSessionIdRef.current) return;

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const res = event.results[i];
        if (!res || !res[0]) continue;
        const isFinal = Boolean(res.isFinal);
        if (isFinal && processedFinalIndicesRef.current.has(i)) continue;

        const alternatives: string[] = [];
        for (let a = 0; a < res.length; a++) {
          const altTxt = res[a]?.transcript?.trim();
          if (altTxt && !alternatives.includes(altTxt)) {
            alternatives.push(altTxt);
          }
        }
        let primaryText = alternatives[0] || '';
        if (!primaryText) continue;

        let trimmedAlternatives = alternatives;

        // Guard against Android Chrome continuous=true prefix-compounding across result indices
        if (isMobile && i > 0) {
          const prevRaw = event.results[i - 1]?.[0]?.transcript?.trim() || '';
          const prevNorm = stripTashkeel(prevRaw).replace(/\s+/g, ' ').trim();
          const curNorm = stripTashkeel(primaryText).replace(/\s+/g, ' ').trim();

          if (prevNorm && curNorm === prevNorm) {
            if (isFinal) processedFinalIndicesRef.current.add(i);
            continue;
          }
          if (prevNorm.length >= 4 && curNorm.startsWith(prevNorm + ' ')) {
            const prevWordCount = prevNorm.split(/\s+/).length;
            const curWords = primaryText.trim().split(/\s+/);
            const curPrefixNorm = stripTashkeel(curWords.slice(0, prevWordCount).join(' '))
              .replace(/\s+/g, ' ')
              .trim();
            if (curPrefixNorm === prevNorm) {
              primaryText = curWords.slice(prevWordCount).join(' ').trim();
              trimmedAlternatives = alternatives
                .map((alt) => alt.trim().split(/\s+/).slice(prevWordCount).join(' ').trim())
                .filter(Boolean);
              if (!primaryText) continue;
            }
          }
        }

        speechReceivedResultRef.current = true;
        rapidAbortCountRef.current = 0;

        if (isFinal) {
          processedFinalIndicesRef.current.add(i);
        }

        if (handleSpokenTextRef.current) {
          void handleSpokenTextRef.current(
            primaryText,
            isFinal,
            `${sessionId}:${i}`,
            trimmedAlternatives
          );
        }
      }
    };

    recognition.onerror = (e: any) => {
      if (sessionId !== recognitionSessionIdRef.current) return;
      const errCode = String(e?.error || '');

      if (errCode === 'language-not-supported' && speechLangRef.current === 'ar-SA') {
        speechLangRef.current = 'ar';
        if (isListeningRef.current) {
          restartTimerRef.current = window.setTimeout(() => launchRecognitionInstance(), 120);
        }
        return;
      }

      if (
        errCode === 'not-allowed' ||
        errCode === 'service-not-allowed' ||
        errCode === 'audio-capture'
      ) {
        showToast(t.micDenied);
        stopListening(false);
        return;
      }

      if (errCode === 'network') {
        showToast(t.speechNetworkError);
        stopListening(false);
      }
    };

    recognition.onend = () => {
      if (sessionId !== recognitionSessionIdRef.current) return;
      const activeGuardsOk =
        isListeningRef.current &&
        !showJumpModalRef.current &&
        !playAyahRef.current &&
        !pendingAutoCorrectResumeRef.current;

      if (!activeGuardsOk) return;

      if (isMobile) {
        const elapsedMs = Date.now() - speechAttemptStartedAtRef.current;
        if (!speechReceivedResultRef.current && elapsedMs < 450) {
          rapidAbortCountRef.current += 1;
          if (rapidAbortCountRef.current >= 3) {
            stopListening(true);
            return;
          }
        } else {
          rapidAbortCountRef.current = 0;
        }

        const restartDelay = speechReceivedResultRef.current ? 240 : 450;
        restartTimerRef.current = window.setTimeout(() => {
          if (
            isListeningRef.current &&
            !showJumpModalRef.current &&
            !playAyahRef.current &&
            !pendingAutoCorrectResumeRef.current
          ) {
            launchRecognitionInstance();
          }
        }, restartDelay);
        return;
      }

      restartTimerRef.current = window.setTimeout(() => {
        if (
          isListeningRef.current &&
          !showJumpModalRef.current &&
          !playAyahRef.current &&
          !pendingAutoCorrectResumeRef.current
        ) {
          launchRecognitionInstance();
        }
      }, 180);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      if (isListeningRef.current) {
        rapidAbortCountRef.current += 1;
        if (!isMobile || rapidAbortCountRef.current < 3) {
          restartTimerRef.current = window.setTimeout(() => {
            if (isListeningRef.current) {
              launchRecognitionInstance();
            }
          }, 280);
        } else {
          stopListening(true);
        }
      }
    }
  };

  const {
    modelState: directModelState,
    loadProgress: directLoadProgress,
    audioLevel: directAudioLevel,
    isProcessingChunk: directIsProcessing,
    preloadDirectModel,
    startDirectMic,
    stopDirectMic,
    captureDirectClip,
    resetDirectClipSegment,
  } = useDirectSpeech({
    onTranscript: (text, chunkId) => {
      if (!isListeningRef.current || micEngineRef.current !== 'direct') return;
      if (handleSpokenTextRef.current) {
        void handleSpokenTextRef.current(text, true, chunkId, []);
      }
    },
    onPcmFrame: (pcm16k) => {
      if (recitationStudio.enabled && studioSessionWasActiveRef.current) {
        pushStudioPcmFrame(pcm16k);
      }
    },
    onError: (errCode) => {
      if (errCode === 'mic-denied') {
        showToast(t.micDenied);
        stopListening(false);
      } else if (errCode === 'unsupported') {
        showToast(t.speechUnsupported);
        stopListening(false);
      } else if (errCode === 'model-error') {
        showToast(t.directMicError, t.directMicSwitchToBrowser, () => {
          switchMicEngine('browser');
        });
        stopListening(false);
      }
    },
  });

  const switchMicEngine = (nextEngine: MicEngine) => {
    if (isListeningRef.current) {
      stopListening(true);
    }
    setMicEngine(nextEngine);
    micEngineRef.current = nextEngine;
  };

  const startListening = () => {
    const activeEngine = micEngineRef.current;

    if (
      activeEngine === 'browser' &&
      !('webkitSpeechRecognition' in window) &&
      !('SpeechRecognition' in window)
    ) {
      showToast(t.speechUnsupported);
      return;
    }

    if (mode === 'listen') {
      setMode('read');
    }
    if (playingAyah || isSurahPlaying) {
      audioRef.current?.pause();
      setPlayingAyah(null);
      setIsSurahPlaying(false);
    }

    const isResumingStudioAfterAutoCorrect = studioResumeAfterAutoCorrectRef.current;
    studioResumeAfterAutoCorrectRef.current = false;

    if (!isResumingStudioAfterAutoCorrect) {
      sessionAyahMistakesMapRef.current.clear();
      studioSourceModeRef.current = mode === 'memorize' ? 'memorize' : 'read';
      studioActiveModeRef.current = recitationStudio.mode;
      setWrongSurahWarning(null);
    }

    if (recitationStudio.enabled && surah) {
      if (recitationStudio.stopAfterEachAyah) {
        if (!isResumingStudioAfterAutoCorrect) {
          const singleIdx = Math.max(0, Math.min(activeAyahIndexRef.current, surah.ayahs.length - 1));
          studioLockedBoundsRef.current = { minIdx: singleIdx, maxIdx: singleIdx };
          activeAyahIndexRef.current = singleIdx;
          activeWordIndexRef.current = 0;
          setActiveAyahIndex(singleIdx);
          setActiveWordIndex(0);
          studioCompletedRangeRef.current = false;
        }
      } else if (recitationStudio.useRange && (recitationStudio.fromAyah || recitationStudio.toAyah)) {
        const startNum = Math.max(
          1,
          Math.min(recitationStudio.fromAyah ?? recitationStudio.toAyah ?? 1, surah.ayahs.length)
        );
        const endNum = recitationStudio.toAyah
          ? Math.max(startNum, Math.min(recitationStudio.toAyah, surah.ayahs.length))
          : surah.ayahs.length;
        const minIdx = startNum - 1;
        const maxIdx = endNum - 1;
        studioLockedBoundsRef.current = { minIdx, maxIdx };

        if (!isResumingStudioAfterAutoCorrect) {
          const curIdx = activeAyahIndexRef.current;
          if (curIdx < minIdx || curIdx > maxIdx || studioCompletedRangeRef.current) {
            activeAyahIndexRef.current = minIdx;
            activeWordIndexRef.current = 0;
            setActiveAyahIndex(minIdx);
            setActiveWordIndex(0);
            const targetAy = surah.ayahs[minIdx];
            if (targetAy && pages.length > 0) {
              const pIdx = pages.indexOf(targetAy.page);
              if (pIdx >= 0) setCurrentPageIdx(pIdx);
            }
          }
          studioCompletedRangeRef.current = false;
        }
      } else {
        studioLockedBoundsRef.current = null;
      }
    } else {
      studioLockedBoundsRef.current = null;
    }

    lastMatchedSignatureRef.current = '';
    lastMatchedRawWordRef.current = '';
    recentSpokenBufferRef.current = [];
    pendingTailWordsForNextSurahRef.current = null;
    surahTransitioningToRef.current = null;
    surahCompletedAwaitingNextRef.current = false;
    utteranceConsumedRef.current.clear();
    rapidAbortCountRef.current = 0;
    setIsListening(true);
    isListeningRef.current = true;
    touchLastQuranRead();

    const activeStartAyahNum = surah?.ayahs[activeAyahIndexRef.current]?.numberInSurah ?? 1;

    if (activeEngine === 'direct') {
      if (recitationStudio.enabled) {
        studioSessionWasActiveRef.current = true;
        if (isResumingStudioAfterAutoCorrect) {
          void resumeStudioAyahTake(activeStartAyahNum);
        } else {
          void startStudioSession(activeStartAyahNum, true);
        }
      }
      void startDirectMic().then((ok) => {
        if (!ok && isListeningRef.current) {
          setIsListening(false);
          isListeningRef.current = false;
          if (studioSessionWasActiveRef.current) {
            studioSessionWasActiveRef.current = false;
            cancelStudioSession();
          }
        }
      });
      return;
    }

    // Browser speech engine: start synchronously inside click gesture
    launchRecognitionInstance();

    if (recorderStartTimerRef.current !== null) {
      window.clearTimeout(recorderStartTimerRef.current);
      recorderStartTimerRef.current = null;
    }
    if (recitationStudio.enabled) {
      studioSessionWasActiveRef.current = true;
      recorderStartTimerRef.current = window.setTimeout(() => {
        if (isListeningRef.current) {
          if (isResumingStudioAfterAutoCorrect) {
            void resumeStudioAyahTake(activeStartAyahNum);
          } else {
            void startStudioSession(activeStartAyahNum, false);
          }
        }
      }, 170);
    } else if (recordMistakes && !isMobileSpeechDevice()) {
      recorderStartTimerRef.current = window.setTimeout(() => {
        if (isListeningRef.current) {
          void startSessionRecorder();
        }
      }, 180);
    }
  };

  const stopListening = (save = true, studioCompletedCleanly = false) => {
    pendingAutoCorrectResumeRef.current = false;
    autoCorrectResumePointRef.current = null;
    studioResumeAfterAutoCorrectRef.current = false;
    studioForceSingleAyahOverrideRef.current = false;
    surahCompletedAwaitingNextRef.current = false;
    surahTransitioningToRef.current = null;
    pendingTailWordsForNextSurahRef.current = null;
    recentSpokenBufferRef.current = [];
    clearAutoCorrectTimersAndQueue();
    setIsListening(false);
    isListeningRef.current = false;
    recognitionSessionIdRef.current += 1;

    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recorderStartTimerRef.current !== null) {
      window.clearTimeout(recorderStartTimerRef.current);
      recorderStartTimerRef.current = null;
    }

    stopDirectMic();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    stopSessionRecorder();

    if (!studioCompletedCleanly) {
      studioLockedBoundsRef.current = null;
    }
    if (studioSessionWasActiveRef.current && surah && save) {
      studioSessionWasActiveRef.current = false;
      studioLockedBoundsRef.current = null;
      const capturedSurah = surah;
      const capturedSourceMode = studioSourceModeRef.current;
      const capturedStudioMode = studioActiveModeRef.current;
      const includeTrailing =
        !studioCompletedCleanly &&
        (capturedStudioMode === 'full' || studioCommittedAyahs.length === 0);
      void stopAndMergeStudioSession({
        surahNumber: capturedSurah.number,
        surahName: capturedSurah.name,
        mode: capturedStudioMode,
        includeTrailingActiveTake: includeTrailing,
      }).then(async (res) => {
        if (res) {
          await saveArchiveFromStudioResult(
            res,
            capturedSurah,
            capturedSourceMode,
            capturedStudioMode
          );
          setStudioReadyRecording(res.merged);
          setShowStudioRecordingModal(true);
        }
      });
    } else if (studioSessionWasActiveRef.current) {
      studioSessionWasActiveRef.current = false;
      studioLockedBoundsRef.current = null;
      cancelStudioSession();
    } else {
      studioLockedBoundsRef.current = null;
    }

    if (save) {
      flushSession();
    }
    if (playAyahRef.current === null && !isSurahPlayingRef.current) {
      restoreHiddenUiAll();
    }
  };

  const abortRecordingForWrongSurah = (detectedSurahName: string) => {
    const activeSurah = surahRef.current || surah;
    const currentName = activeSurah?.name || '';
    const msg = t.recStudioWrongSurahWarning
      .replace('{detectedSurah}', detectedSurahName || (language === 'ar' ? 'سورة أخرى' : 'another Surah'))
      .replace('{currentSurah}', currentName);
    studioSessionWasActiveRef.current = false;
    studioLockedBoundsRef.current = null;
    studioCompletedRangeRef.current = false;
    cancelStudioSession();
    setShowStudioRecordingModal(false);
    setStudioReadyRecording(null);
    stopListening(false, false);
    setWrongSurahWarning(msg);
    showToast(msg, undefined, undefined, 8000);
  };

  const toggleListening = () => {
    if (mode === 'imitate') {
      if (imitateSessionActiveRef.current) {
        void stopImitationSession(true);
      } else {
        setUserForceShowUi(false);
        void startImitationSession();
      }
      return;
    }
    if (isListening) {
      stopListening(true);
    } else {
      setUserForceShowUi(false);
      startListening();
    }
  };

  useEffect(() => {
    return () => {
      recognitionSessionIdRef.current += 1;
      isListeningRef.current = false;
      imitateSessionActiveRef.current = false;
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
      }
      if (recorderStartTimerRef.current !== null) {
        window.clearTimeout(recorderStartTimerRef.current);
      }
      if (imitateUserSilenceTimerRef.current !== null) {
        window.clearTimeout(imitateUserSilenceTimerRef.current);
      }
      if (imitateStopTimerRef.current !== null) {
        window.clearTimeout(imitateStopTimerRef.current);
      }
      stopDirectMic();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopSessionRecorder();
    };
  }, [stopDirectMic, stopSessionRecorder]);

  const handleSpokenTextRef = useRef<
    ((text: string, isFinal: boolean, resultKey?: string, alternatives?: string[]) => Promise<void> | void) | null
  >(null);

  const wakeRecognitionRef = useRef<any>(null);
  const [wakeStandbyActive, setWakeStandbyActive] = useState(false);

  // Standby Wake Listener for "بسم الله الرحمن الرحيم" when autoOpenOnBasmala is enabled
  useEffect(() => {
    const shouldStandby =
      autoOpenOnBasmala &&
      !isListening &&
      mode !== 'listen' &&
      !playingAyah &&
      !isSurahPlaying &&
      !showReciterModal &&
      !showTafsirModal &&
      !showSurahMenu &&
      !showSettings &&
      !showJumpModal;

    const SpeechRecognition =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!shouldStandby || !SpeechRecognition) {
      setWakeStandbyActive(false);
      if (wakeRecognitionRef.current) {
        try {
          wakeRecognitionRef.current.onresult = null;
          wakeRecognitionRef.current.onerror = null;
          wakeRecognitionRef.current.onend = null;
          wakeRecognitionRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecognitionRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let restartTimer: number | null = null;
    let wakeInstance: any = null;

    const startWakeListener = () => {
      if (cancelled || isListeningRef.current) return;
      try {
        wakeInstance = new SpeechRecognition();
        wakeInstance.lang = speechLangRef.current;
        wakeInstance.continuous = !isMobileSpeechDevice();
        wakeInstance.interimResults = true;
        wakeInstance.maxAlternatives = 2;

        wakeInstance.onresult = (event: any) => {
          if (cancelled || isListeningRef.current) return;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i]?.[0]?.transcript || '';
            if (transcript && isVoiceOpenBasmalaCommand(transcript)) {
              cancelled = true;
              setWakeStandbyActive(false);
              try {
                wakeInstance.onresult = null;
                wakeInstance.onerror = null;
                wakeInstance.onend = null;
                wakeInstance.stop();
              } catch {
                // ignore
              }
              wakeRecognitionRef.current = null;
              setTimeout(() => {
                startListening();
                showToast(t.voiceOpenedToast);
              }, 140);
              return;
            }
          }
        };

        wakeInstance.onerror = (ev: any) => {
          const code = String(ev?.error || '');
          if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
            cancelled = true;
            setWakeStandbyActive(false);
            updateSettings({ autoOpenOnBasmala: false });
            showToast(t.micDenied);
          }
        };

        wakeInstance.onend = () => {
          if (!cancelled && !isListeningRef.current) {
            restartTimer = window.setTimeout(() => {
              startWakeListener();
            }, isMobileSpeechDevice() ? 550 : 250);
          } else {
            setWakeStandbyActive(false);
          }
        };

        wakeRecognitionRef.current = wakeInstance;
        wakeInstance.start();
        setWakeStandbyActive(true);
      } catch {
        setWakeStandbyActive(false);
      }
    };

    const initTimer = window.setTimeout(startWakeListener, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      setWakeStandbyActive(false);
      if (wakeRecognitionRef.current) {
        try {
          wakeRecognitionRef.current.onresult = null;
          wakeRecognitionRef.current.onerror = null;
          wakeRecognitionRef.current.onend = null;
          wakeRecognitionRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecognitionRef.current = null;
      }
    };
  }, [
    autoOpenOnBasmala,
    isListening,
    mode,
    playingAyah,
    isSurahPlaying,
    showReciterModal,
    showTafsirModal,
    showSurahMenu,
    showSettings,
    showJumpModal,
  ]);

  const trackWirdAyahCompleted = (ayah: Ayah) => {
    const activeSurah = surahRef.current || surah;
    if (!activeSurah) return;
    markWirdAyahRead(activeSurah.number, ayah.numberInSurah);
    if (!countedHasanatAyahsRef.current.has(ayah.number)) {
      countedHasanatAyahsRef.current.add(ayah.number);
      const arabicLettersCount = stripTashkeel(ayah.text).replace(/[^ء-ي]/g, '').length;
      if (arabicLettersCount > 0) {
        addHasanat(arabicLettersCount);
      }
    }
    let pagesAdded = 0;
    let ayahsAdded = 0;
    if (!countedWirdAyahsRef.current.has(ayah.number)) {
      countedWirdAyahsRef.current.add(ayah.number);
      ayahsAdded = 1;
    }
    const curPages = Array.from(new Set(activeSurah.ayahs.map((a) => a.page)));
    const ayahsOnSamePage = activeSurah.ayahs.filter((a) => a.page === ayah.page);
    const isLastAyahOfPage =
      ayahsOnSamePage.length > 0 && ayahsOnSamePage[ayahsOnSamePage.length - 1].number === ayah.number;
    if (isLastAyahOfPage && !countedWirdPagesRef.current.has(ayah.page)) {
      countedWirdPagesRef.current.add(ayah.page);
      pagesAdded = 1;
    }
    if (pagesAdded > 0 || ayahsAdded > 0) {
      const pOff = Math.max(0, curPages.indexOf(ayah.page));
      recordWirdProgress(pagesAdded, ayahsAdded, activeSurah.number, pOff);
    }
  };

  const transitionToNextSurahAuto = (
    nextSurahNum: number,
    tailWords: string[],
    tailIsFinal: boolean
  ) => {
    if (nextSurahNum < 1 || nextSurahNum > 114) return;
    if (surahTransitioningToRef.current === nextSurahNum) return;
    surahTransitioningToRef.current = nextSurahNum;

    const prevSurah = surahRef.current || surah;
    flushSession();

    if (recitationStudio.enabled && studioSessionWasActiveRef.current && prevSurah) {
      const capturedSurah = prevSurah;
      const capturedSourceMode = studioSourceModeRef.current;
      const capturedStudioMode = studioActiveModeRef.current;
      void stopAndMergeStudioSession({
        surahNumber: capturedSurah.number,
        surahName: capturedSurah.name,
        mode: capturedStudioMode,
        includeTrailingActiveTake: false,
      }).then(async (res) => {
        if (res) {
          await saveArchiveFromStudioResult(
            res,
            capturedSurah,
            capturedSourceMode,
            capturedStudioMode
          );
        }
        if (isListeningRef.current && recitationStudio.enabled) {
          studioSessionWasActiveRef.current = true;
          void startStudioSession(1, micEngineRef.current === 'direct');
        }
      });
    }

    sessionAyahMistakesMapRef.current.clear();
    surahCompletedAwaitingNextRef.current = false;
    recentSpokenBufferRef.current = [];
    lastMatchedRawWordRef.current = '';
    pendingTailWordsForNextSurahRef.current =
      tailWords.length > 0 ? { words: tailWords, isFinal: tailIsFinal } : null;

    setShowFloatingJump(false);
    setShowJumpModal(false);
    setPendingJump(null);
    setFlipDirection('next');
    setTargetInitialAyah(0);
    setPendingAyahNumberInSurah(undefined);
    setPendingPageOffset(0);
    setSelectedSurah(nextSurahNum);

    const nextMeta =
      nextSurahCacheRef.current?.number === nextSurahNum
        ? nextSurahCacheRef.current
        : surahsList.find((s) => s.number === nextSurahNum);
    if (nextMeta) {
      showToast(t.autoAdvancedSurahToast.replace('{surah}', nextMeta.name));
    }
  };

  const advancePositionFrom = (curAyahIdx: number, nextWordIdx: number, totalWords: number): boolean => {
    const activeSurah = surahRef.current || surah;
    if (!activeSurah) return false;

    const segQueue = imitateSegmentsQueueRef.current;
    const segPos = imitateCurrentSegmentPosRef.current;
    const isSegmentedImitateTurn =
      mode === 'imitate' &&
      imitateSessionActiveRef.current &&
      segQueue.length > 1 &&
      Boolean(segQueue[segPos]);

    const segmentEndBoundary = isSegmentedImitateTurn
      ? segQueue[segPos].endWordIndex + 1
      : totalWords;

    if (nextWordIdx < segmentEndBoundary) {
      surahCompletedAwaitingNextRef.current = false;
      activeWordIndexRef.current = nextWordIdx;
      setActiveWordIndex(nextWordIdx);
      return true;
    }

    const completedAyah = activeSurah.ayahs[curAyahIdx];
    if (completedAyah) trackWirdAyahCompleted(completedAyah);

    if (mode === 'imitate' && imitateSessionActiveRef.current) {
      void advanceImitationAfterUserTurn();
      return false;
    }

    const hasNextAyah = curAyahIdx + 1 < activeSurah.ayahs.length;
    const nextAyahObj = hasNextAyah ? activeSurah.ayahs[curAyahIdx + 1] : null;
    const lockedBounds =
      recitationStudio.enabled && studioSessionWasActiveRef.current
        ? studioLockedBoundsRef.current
        : null;
    const studioTargetEnd =
      recitationStudio.useRange && recitationStudio.toAyah
        ? Math.min(recitationStudio.toAyah, activeSurah.ayahs.length)
        : null;
    const studioShouldStopNow =
      recitationStudio.enabled &&
      studioSessionWasActiveRef.current &&
      completedAyah &&
      (recitationStudio.stopAfterEachAyah ||
        (studioTargetEnd !== null && completedAyah.numberInSurah >= studioTargetEnd) ||
        (lockedBounds !== null && curAyahIdx >= lockedBounds.maxIdx));

    if (recitationStudio.enabled && studioSessionWasActiveRef.current && completedAyah) {
      void commitStudioAyahAndContinue(
        completedAyah.numberInSurah,
        studioShouldStopNow || !nextAyahObj ? null : nextAyahObj.numberInSurah,
        recitationStudio.mode
      );
      if (studioShouldStopNow) {
        studioCompletedRangeRef.current = true;
        activeWordIndexRef.current = totalWords;
        setActiveWordIndex(totalWords);
        stopListening(true, true);
        showToast(
          recitationStudio.stopAfterEachAyah
            ? t.recStudioAyahCompleteToast.replace('{ayah}', String(completedAyah.numberInSurah))
            : t.recStudioRangeCompleteToast
        );
        return false;
      }
    }

    if (hasNextAyah) {
      const nextAyahIdx = curAyahIdx + 1;
      surahCompletedAwaitingNextRef.current = false;
      setHighestAyah((prev) => Math.max(prev, nextAyahIdx));
      activeAyahIndexRef.current = nextAyahIdx;
      activeWordIndexRef.current = 0;
      setActiveAyahIndex(nextAyahIdx);
      setActiveWordIndex(0);
      if (recordMistakes) {
        if (micEngineRef.current === 'direct') resetDirectClipSegment();
        else if (!isMobileSpeechDevice()) resetSegment();
      }
      return true;
    }

    if (activeSurah.number < 114) {
      // Keep microphone live & ready to transition seamlessly into the next Surah when user continues reciting
      surahCompletedAwaitingNextRef.current = true;
      recentSpokenBufferRef.current = [];
      activeWordIndexRef.current = totalWords;
      errorWordIndexRef.current = null;
      errorCountRef.current = 0;
      setActiveWordIndex(totalWords);
      setErrorWordIndex(null);
      setErrorCount(0);
      flushSession();
      showToast(t.surahCompleteNextReady);
      return false;
    }

    stopListening(true, recitationStudio.enabled && studioSessionWasActiveRef.current);
    showToast(t.surahComplete);
    return false;
  };

  const triggerJumpCandidate = (
    type: 'page' | 'surah',
    candidates: JumpCandidate[]
  ): boolean => {
    const activeSurah = surahRef.current || surah;
    if (candidates.length === 0 || mode !== 'read' || crossSurahMode === 'off') return false;

    if (crossSurahMode === 'auto') {
      if (candidates.length === 1) {
        const c = candidates[0];
        if (c.surahNumber === activeSurah?.number) {
          handleBackwardJump(c.ayahIndexInSurah);
          const nextW = c.nextWordIndex ?? 0;
          surahCompletedAwaitingNextRef.current = false;
          activeAyahIndexRef.current = c.ayahIndexInSurah;
          activeWordIndexRef.current = nextW;
          errorWordIndexRef.current = null;
          errorCountRef.current = 0;
          setActiveAyahIndex(c.ayahIndexInSurah);
          setActiveWordIndex(nextW);
          setErrorWordIndex(null);
          setErrorCount(0);
          setShowFloatingJump(false);
        } else {
          setPendingAyahNumberInSurah(c.ayahNumberInSurah);
          setTargetInitialAyah(c.ayahIndexInSurah);
          setPendingPageOffset(0);
          setSelectedSurah(c.surahNumber);
          setShowFloatingJump(false);
        }
        return true;
      } else {
        setPendingJump({ type, items: candidates });
        setShowJumpModal(true);
        setShowFloatingJump(false);
        return true;
      }
    }

    if (crossSurahMode === 'popup') {
      setPendingJump({ type, items: candidates });
      setShowJumpModal(true);
      setShowFloatingJump(false);
      return true;
    }

    if (crossSurahMode === 'floating') {
      setPendingJump({ type, items: candidates });
      setShowFloatingJump(true);
      return true;
    }

    return false;
  };

  const handleSpokenText = async (
    text: string,
    isFinal: boolean,
    resultKey = 'default',
    alternatives: string[] = []
  ) => {
    const activeSurah = surahRef.current || surah;
    if (!activeSurah || mode === 'listen' || playingAyah) return;
    if (
      mode === 'imitate' &&
      (!imitateSessionActiveRef.current || imitatePhaseRef.current !== 'user_turn')
    ) {
      return;
    }

    if (autoCloseOnSadaqallah && isVoiceCloseSadaqallahCommand(text)) {
      utteranceConsumedRef.current.clear();
      if (mode === 'imitate' && imitateSessionActiveRef.current) {
        void stopImitationSession(true);
      } else {
        stopListening(true);
      }
      showToast(t.voiceClosedToast);
      return;
    }

    const spokenWords = stripTashkeel(text)
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    if (spokenWords.length === 0) return;

    if (mode === 'imitate' && imitateSessionActiveRef.current && imitatePhaseRef.current === 'user_turn') {
      imitateSpeechHeardInTurnRef.current = true;
      clearImitationUserSilenceTimer();
      imitateUserSilenceTimerRef.current = window.setTimeout(() => {
        if (imitateSessionActiveRef.current && imitatePhaseRef.current === 'user_turn') {
          void advanceImitationAfterUserTurn();
        }
      }, 4200);
    }

    const altWordsList = alternatives
      .map((alt) =>
        stripTashkeel(alt)
          .trim()
          .split(/\s+/)
          .filter((w) => w.length > 0)
      )
      .filter((arr) => arr.length > 0);

    const prevConsumed = Math.min(
      utteranceConsumedRef.current.get(resultKey) ?? 0,
      spokenWords.length
    );

    const wordsToProcess = spokenWords.slice(prevConsumed);
    if (wordsToProcess.length === 0) {
      return;
    }

    const minWordLen = level === 'reading' ? 3 : 2;
    const maxLookahead = toleranceMode === 'strict' ? 1 : 3;
    const activeSurahPages = Array.from(new Set(activeSurah.ayahs.map((a) => a.page)));

    const pushRecentBuffer = (word: string) => {
      const now = Date.now();
      const recent = recentSpokenBufferRef.current.filter((item) => now - item.ts < 4500);
      recent.push({ word, ts: now });
      if (recent.length > 6) recent.shift();
      recentSpokenBufferRef.current = recent;
    };

    const getRecentPrefixWords = (maxCount = 3): string[] => {
      const now = Date.now();
      return recentSpokenBufferRef.current
        .filter((item) => now - item.ts < 4500)
        .slice(-maxCount)
        .map((item) => item.word);
    };

    const studioLockedBounds =
      recitationStudio.enabled && studioSessionWasActiveRef.current
        ? studioLockedBoundsRef.current
        : null;

    const isBasmalaOrIstiadhaWords = (words: string[]): boolean => {
      if (words.length === 0) return false;
      const prefixSet = new Set([
        'اعوذ',
        'بالله',
        'من',
        'الشيطان',
        'الرجيم',
        'بسم',
        'باسم',
        'الله',
        'الرحمن',
        'الرحيم',
        'صدق',
        'العظيم',
      ]);
      return words.every((w) => prefixSet.has(w));
    };

    const applyLocalIntraSurahMatch = (
      localMatch: NonNullable<ReturnType<typeof findAyahInCurrentSurah>>,
      globalPos: number,
      usedCurrentWordsCount: number
    ): boolean => {
      if (
        studioLockedBounds &&
        (localMatch.index < studioLockedBounds.minIdx ||
          localMatch.index > studioLockedBounds.maxIdx)
      ) {
        return true;
      }
      const matchedAyah = activeSurah.ayahs[localMatch.index];
      if (!matchedAyah) return false;
      const matchedTokensLen = tokenizeAyah(matchedAyah.text).filter(
        (tk) => !tk.isOrnament
      ).length;

      surahCompletedAwaitingNextRef.current = false;
      recentSpokenBufferRef.current = [];
      handleBackwardJump(localMatch.index);
      lastMatchedRawWordRef.current = '';
      errorWordIndexRef.current = null;
      errorCountRef.current = 0;
      setErrorWordIndex(null);
      setErrorCount(0);
      setShowFloatingJump(false);
      setShowJumpModal(false);
      setPendingJump(null);
      if (recordMistakes) {
        if (micEngineRef.current === 'direct') resetDirectClipSegment();
        else if (!isMobileSpeechDevice()) resetSegment();
      }
      utteranceConsumedRef.current.set(
        resultKey,
        Math.min(spokenWords.length, globalPos + Math.max(1, usedCurrentWordsCount))
      );
      activeAyahIndexRef.current = localMatch.index;
      setActiveAyahIndex(localMatch.index);
      const targetPageIdx = activeSurahPages.indexOf(matchedAyah.page);
      if (targetPageIdx >= 0 && targetPageIdx !== currentPageIdx) {
        setFlipDirection(targetPageIdx > currentPageIdx ? 'next' : 'prev');
        setCurrentPageIdx(targetPageIdx);
      }
      return advancePositionFrom(localMatch.index, localMatch.nextWordIndex, matchedTokensLen);
    };

    const tryAutoContinueToNextSurah = async (
      fromWPos: number
    ): Promise<boolean> => {
      if (mode === 'imitate' || activeSurah.number >= 114) return false;
      const nextNum = activeSurah.number + 1;
      let nextData =
        nextSurahCacheRef.current?.number === nextNum ? nextSurahCacheRef.current : null;
      if (!nextData) {
        try {
          nextData = await fetchSurah(nextNum);
          nextSurahCacheRef.current = nextData;
        } catch {
          return false;
        }
      }
      const remainingSlice = wordsToProcess.slice(fromWPos);
      let openingMatch = matchSurahOpeningWords(nextData, remainingSlice);
      let tailWords: string[] = [];

      if (openingMatch) {
        tailWords = openingMatch.matchedBasmala
          ? remainingSlice.slice(openingMatch.consumedCount)
          : remainingSlice;
      } else {
        const recentPrefix = getRecentPrefixWords(3);
        if (recentPrefix.length === 0) return false;
        const combinedSlice = [...recentPrefix, ...remainingSlice];
        openingMatch = matchSurahOpeningWords(nextData, combinedSlice);
        if (!openingMatch) return false;
        if (openingMatch.matchedBasmala) {
          const netRemaining = Math.max(0, openingMatch.consumedCount - recentPrefix.length);
          tailWords = remainingSlice.slice(netRemaining);
        } else {
          tailWords = combinedSlice;
        }
      }

      utteranceConsumedRef.current.set(resultKey, spokenWords.length);
      transitionToNextSurahAuto(nextNum, tailWords, isFinal);
      return true;
    };

    for (let wPos = 0; wPos < wordsToProcess.length; wPos++) {
      const globalPos = prevConsumed + wPos;
      const primaryWord = wordsToProcess[wPos];

      const awaitingNextSurah =
        surahCompletedAwaitingNextRef.current && activeSurah.number < 114;

      // Mode A: Condition 1 met (last Ayah of current Surah finished).
      // Check Condition 2 (immediate next Surah N+1) or intra-Surah revisit;
      // if neither matches, fall through cleanly to Step 5 (crossSurahMode rules).
      if (awaitingNextSurah) {
        if (primaryWord === 'امين') {
          utteranceConsumedRef.current.set(resultKey, globalPos + 1);
          continue;
        }
        if (await tryAutoContinueToNextSurah(wPos)) {
          return;
        }
        if (mode === 'read') {
          const prefix = getRecentPrefixWords(3);
          const curSlice = wordsToProcess.slice(wPos, wPos + 5);
          const combined =
            curSlice.length < 3 && prefix.length > 0 ? [...prefix, ...curSlice] : curSlice;
          const prependedCount = combined.length - curSlice.length;
          const localBack =
            combined.length >= 2
              ? findAyahInCurrentSurah(activeSurah.ayahs, combined, activeSurah.ayahs.length)
              : null;
          if (localBack && !(activeSurah.number === 1 && localBack.index === 0)) {
            const consumedCur =
              localBack.queryOffset < prependedCount
                ? Math.max(1, localBack.matchedCount - (prependedCount - localBack.queryOffset))
                : localBack.queryOffset - prependedCount + localBack.matchedCount;
            applyLocalIntraSurahMatch(localBack, globalPos, consumedCur);
            wPos += Math.max(0, consumedCur - 1);
            continue;
          }
        }
      }

      const wordCandidates: string[] = [primaryWord];
      for (const altArr of altWordsList) {
        const candidate = altArr[globalPos];
        if (candidate && !wordCandidates.includes(candidate)) {
          wordCandidates.push(candidate);
        }
      }

      const curAyahIdx = activeAyahIndexRef.current;
      const curWordIdx = activeWordIndexRef.current;
      const currentAyah = activeSurah.ayahs[curAyahIdx];
      if (!currentAyah) return;

      const spokenOnlyTokens = tokenizeAyah(currentAyah.text).filter((tk) => !tk.isOrnament);
      if (spokenOnlyTokens.length === 0) return;

      if (!awaitingNextSurah) {
        const expectedToken = spokenOnlyTokens[curWordIdx];
        if (!expectedToken) return;

        // 1. Direct match on expected word (including Muqatta'at multi-word phrases & SpeechRecognition alternatives)
        const muqMatchedCount =
          curWordIdx === 0 && curAyahIdx === 0
            ? matchMuqattaatPhrase(expectedToken.raw, wordsToProcess.slice(wPos))
            : 0;
        const matchedCurrent =
          muqMatchedCount > 0 ||
          wordCandidates.some((wc) => isQuranWordMatch(wc, expectedToken.raw, level));

        if (matchedCurrent) {
          const advanceInputWords = muqMatchedCount > 0 ? muqMatchedCount : 1;
          lastMatchedRawWordRef.current = expectedToken.raw;
          recentSpokenBufferRef.current = [];
          errorWordIndexRef.current = null;
          errorCountRef.current = 0;
          setErrorWordIndex(null);
          setErrorCount(0);
          setShowFloatingJump(false);
          utteranceConsumedRef.current.set(
            resultKey,
            Math.min(spokenWords.length, globalPos + advanceInputWords)
          );
          const keepGoing = advancePositionFrom(curAyahIdx, curWordIdx + 1, spokenOnlyTokens.length);
          if (advanceInputWords > 1) {
            wPos += advanceInputWords - 1;
          }
          if (!keepGoing) {
            if (surahCompletedAwaitingNextRef.current && wPos + 1 < wordsToProcess.length) {
              continue;
            }
            return;
          }
          continue;
        }

        // 1b. Skip opening Isti'adha & Basmala prefix words at Ayah 1 word 0 (for Surahs 2..114 except 9)
        if (
          curAyahIdx === 0 &&
          curWordIdx === 0 &&
          activeSurah.number !== 1 &&
          activeSurah.number !== 9
        ) {
          const openingPrefixWords = new Set([
            'اعوذ',
            'بالله',
            'من',
            'الشيطان',
            'الرجيم',
            'بسم',
            'باسم',
            'الله',
            'الرحمن',
            'الرحيم',
          ]);
          if (openingPrefixWords.has(primaryWord)) {
            utteranceConsumedRef.current.set(resultKey, globalPos + 1);
            continue;
          }
        }

        // 2. Lookahead inside current Ayah
        let matchedAhead = false;
        for (let lookahead = 1; lookahead <= maxLookahead; lookahead++) {
          const aheadIndex = curWordIdx + lookahead;
          if (aheadIndex < spokenOnlyTokens.length) {
            const aheadToken = spokenOnlyTokens[aheadIndex];
            const isAheadCorrect = wordCandidates.some((wc) =>
              isQuranWordMatch(wc, aheadToken.raw, level)
            );
            if (isAheadCorrect) {
              if (toleranceMode === 'flexible' || mode === 'imitate') {
                let ayErrMap = sessionAyahMistakesMapRef.current.get(currentAyah.numberInSurah);
                if (!ayErrMap) {
                  ayErrMap = new Map<number, string>();
                  sessionAyahMistakesMapRef.current.set(currentAyah.numberInSurah, ayErrMap);
                }
                for (let skipped = curWordIdx; skipped < aheadIndex; skipped++) {
                  const skippedWord = spokenOnlyTokens[skipped].raw;
                  if (!ayErrMap.has(skipped)) {
                    ayErrMap.set(skipped, primaryWord);
                  }
                  if (
                    !sessionMistakesRef.current.some(
                      (m) => m.ayahNumber === currentAyah.number && m.wordIndex === skipped
                    )
                  ) {
                    sessionMistakesRef.current.push({
                      ayahNumber: currentAyah.number,
                      ayahNumberInSurah: currentAyah.numberInSurah,
                      wordIndex: skipped,
                      correctWord: skippedWord,
                    });
                    setMistakeRenderTick((v) => v + 1);
                  }
                }
              }
              lastMatchedRawWordRef.current = aheadToken.raw;
              recentSpokenBufferRef.current = [];
              errorWordIndexRef.current = null;
              errorCountRef.current = 0;
              setErrorWordIndex(null);
              setErrorCount(0);
              setShowFloatingJump(false);
              utteranceConsumedRef.current.set(resultKey, globalPos + 1);
              matchedAhead = true;
              const keepGoing = advancePositionFrom(
                curAyahIdx,
                aheadIndex + 1,
                spokenOnlyTokens.length
              );
              if (!keepGoing) {
                if (surahCompletedAwaitingNextRef.current && wPos + 1 < wordsToProcess.length) {
                  break;
                }
                return;
              }
              break;
            }
          }
        }
        if (matchedAhead) continue;

        // 3. Natural progression to immediate NEXT Ayah when finishing current Ayah (skip in Imitation mode so Reciter leads next Ayah)
        if (
          mode !== 'imitate' &&
          curAyahIdx + 1 < activeSurah.ayahs.length &&
          curWordIdx >= spokenOnlyTokens.length - 2
        ) {
          const nextAyahObj = activeSurah.ayahs[curAyahIdx + 1];
          const nextAyahTokens = tokenizeAyah(nextAyahObj.text).filter((tk) => !tk.isOrnament);
          if (
            nextAyahTokens.length > 0 &&
            wordCandidates.some((wc) => isQuranWordMatch(wc, nextAyahTokens[0].raw, level))
          ) {
            trackWirdAyahCompleted(currentAyah);
            const studioTargetEnd =
              recitationStudio.useRange && recitationStudio.toAyah
                ? Math.min(recitationStudio.toAyah, activeSurah.ayahs.length)
                : null;
            const studioShouldStopHere =
              recitationStudio.enabled &&
              studioSessionWasActiveRef.current &&
              (recitationStudio.stopAfterEachAyah ||
                (studioTargetEnd !== null && currentAyah.numberInSurah >= studioTargetEnd));

            if (recitationStudio.enabled && studioSessionWasActiveRef.current) {
              void commitStudioAyahAndContinue(
                currentAyah.numberInSurah,
                studioShouldStopHere || (studioLockedBounds && curAyahIdx >= studioLockedBounds.maxIdx)
                  ? null
                  : nextAyahObj.numberInSurah,
                recitationStudio.mode
              );
              if (
                studioShouldStopHere ||
                (studioLockedBounds !== null && curAyahIdx >= studioLockedBounds.maxIdx)
              ) {
                studioCompletedRangeRef.current = true;
                utteranceConsumedRef.current.set(resultKey, globalPos + 1);
                stopListening(true, true);
                showToast(
                  recitationStudio.stopAfterEachAyah
                    ? t.recStudioAyahCompleteToast.replace('{ayah}', String(currentAyah.numberInSurah))
                    : t.recStudioRangeCompleteToast
                );
                return;
              }
            }

            if (studioLockedBounds && curAyahIdx >= studioLockedBounds.maxIdx) {
              return;
            }

            lastMatchedRawWordRef.current = nextAyahTokens[0].raw;
            recentSpokenBufferRef.current = [];
            errorWordIndexRef.current = null;
            errorCountRef.current = 0;
            setErrorWordIndex(null);
            setErrorCount(0);
            setHighestAyah((prev) => Math.max(prev, curAyahIdx + 1));
            activeAyahIndexRef.current = curAyahIdx + 1;
            activeWordIndexRef.current = 1 < nextAyahTokens.length ? 1 : 0;
            setActiveAyahIndex(curAyahIdx + 1);
            setActiveWordIndex(1 < nextAyahTokens.length ? 1 : 0);
            if (recordMistakes) {
              if (micEngineRef.current === 'direct') resetDirectClipSegment();
              else if (!isMobileSpeechDevice()) resetSegment();
            }
            utteranceConsumedRef.current.set(resultKey, globalPos + 1);
            continue;
          }
        }

        // 4. Live Intra-Surah Ayah Skipping in Read mode OR strictly within Locked Studio Range
        if (mode === 'read' || studioLockedBounds !== null) {
          const curSlice = wordsToProcess.slice(wPos, wPos + 6);
          const recentPrefix = curSlice.length < 3 ? getRecentPrefixWords(3) : [];
          const searchSlice =
            recentPrefix.length > 0 ? [...recentPrefix, ...curSlice] : curSlice;
          const prependedCount = searchSlice.length - curSlice.length;

          const searchPool = studioLockedBounds
            ? activeSurah.ayahs.slice(studioLockedBounds.minIdx, studioLockedBounds.maxIdx + 1)
            : activeSurah.ayahs;
          const searchCurIdx = studioLockedBounds
            ? Math.max(0, curAyahIdx - studioLockedBounds.minIdx)
            : curAyahIdx;

          const rawLocalMatch =
            searchSlice.length >= 2 && searchPool.length > 1
              ? findAyahInCurrentSurah(searchPool, searchSlice, searchCurIdx)
              : null;
          const localMatch =
            rawLocalMatch !== null
              ? {
                  ...rawLocalMatch,
                  index: rawLocalMatch.index + (studioLockedBounds ? studioLockedBounds.minIdx : 0),
                }
              : null;

          if (localMatch !== null) {
            const consumedCur =
              localMatch.queryOffset < prependedCount
                ? Math.max(1, localMatch.matchedCount - (prependedCount - localMatch.queryOffset))
                : localMatch.queryOffset - prependedCount + localMatch.matchedCount;
            const keepGoing = applyLocalIntraSurahMatch(localMatch, globalPos, consumedCur);
            wPos += Math.max(0, consumedCur - 1);
            if (!keepGoing) {
              if (surahCompletedAwaitingNextRef.current && wPos + 1 < wordsToProcess.length) {
                continue;
              }
              return;
            }
            continue;
          }
        }
      }

      // 5. Cross-Surah search + Wrong-Surah Guard during Studio Recording
      // Strictly aborts & discards recording with a clear warning if recording inside an open Surah while reciting a different Surah.
      let hasCrossSurahOffered = false;
      const isStudioGuardActive =
        recitationStudio.enabled &&
        studioSessionWasActiveRef.current &&
        (mode === 'read' || mode === 'memorize');
      if (mode === 'read' || isStudioGuardActive) {
        const forwardSlice = wordsToProcess.slice(wPos, wPos + 4);
        const recentCrossPrefix = forwardSlice.length < 3 ? getRecentPrefixWords(3) : [];
        const crossSlice =
          forwardSlice.length >= 3
            ? forwardSlice
            : [...recentCrossPrefix, ...forwardSlice].slice(-4);
        const queryKey = crossSlice.join(' ');
        const now = Date.now();
        if (
          crossSlice.length >= 3 &&
          !isBasmalaOrIstiadhaWords(crossSlice) &&
          (isStudioGuardActive || crossSurahMode !== 'off' || awaitingNextSurah) &&
          (queryKey !== lastCrossSearchKeyRef.current || now - lastCrossSearchAtRef.current > 1800)
        ) {
          lastCrossSearchKeyRef.current = queryKey;
          lastCrossSearchAtRef.current = now;
          const results = await searchQuran(crossSlice);
          const sameSurahHits = results.filter(
            (r) => r.surah && r.surah.number === activeSurah.number
          );
          const otherSurahs = results.filter(
            (r) => r.surah && r.surah.number !== activeSurah.number
          );

          // If Condition 1 (last Ayah completed) holds AND no range lock is active AND matched Surah IS N+1, auto-advance
          const nextSurahHit =
            awaitingNextSurah && studioLockedBounds === null
              ? otherSurahs.find((r) => r.surah?.number === activeSurah.number + 1)
              : undefined;
          if (nextSurahHit) {
            utteranceConsumedRef.current.set(resultKey, spokenWords.length);
            transitionToNextSurahAuto(activeSurah.number + 1, wordsToProcess.slice(wPos), isFinal);
            return;
          }

          // Wrong-Surah Recording Guard: refuse to save audio if user is reciting a different Surah!
          if (isStudioGuardActive && otherSurahs.length > 0 && sameSurahHits.length === 0) {
            utteranceConsumedRef.current.set(resultKey, spokenWords.length);
            abortRecordingForWrongSurah(otherSurahs[0].surah?.name || '');
            return;
          }

          if (mode === 'read' && crossSurahMode !== 'off' && otherSurahs.length > 0) {
            const uniqueCandidates: JumpCandidate[] = [];
            const seen = new Set<number>();
            for (const r of otherSurahs) {
              if (r.surah && !seen.has(r.surah.number)) {
                seen.add(r.surah.number);
                uniqueCandidates.push({
                  surahNumber: r.surah.number,
                  surahName: r.surah.name,
                  ayahIndexInSurah: r.numberInSurah - 1,
                  ayahNumberInSurah: r.numberInSurah,
                  page: r.page,
                  text: r.text,
                });
              }
            }
            hasCrossSurahOffered = triggerJumpCandidate('surah', uniqueCandidates.slice(0, 5));
            if (hasCrossSurahOffered) {
              utteranceConsumedRef.current.set(resultKey, spokenWords.length);
              return;
            }
          }
        }
      }

      // 6. Wait for trailing interim word to stabilize; never lock/error unfinalized interim prefixes
      if (!isFinal) {
        if (wPos === wordsToProcess.length - 1) {
          break;
        }
        continue;
      }

      // 6b. Ignore a single boundary repeat of the immediately preceding matched word
      if (
        !awaitingNextSurah &&
        lastMatchedRawWordRef.current &&
        wordCandidates.some((wc) => isQuranWordMatch(wc, lastMatchedRawWordRef.current, level))
      ) {
        lastMatchedRawWordRef.current = '';
        utteranceConsumedRef.current.set(resultKey, globalPos + 1);
        continue;
      }

      // 7. Finalized unmatched word -> buffer for phrase bridging + mistake handling
      pushRecentBuffer(primaryWord);
      utteranceConsumedRef.current.set(resultKey, globalPos + 1);
      if (
        !awaitingNextSurah &&
        !hasCrossSurahOffered &&
        toleranceMode !== 'tracking_only' &&
        primaryWord.length >= minWordLen
      ) {
        const expectedToken = spokenOnlyTokens[curWordIdx];
        if (expectedToken && errorWordIndexRef.current !== curWordIdx) {
          const mistakeKey = `mistake_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          errorWordIndexRef.current = curWordIdx;
          const newCount = errorCountRef.current + 1;
          errorCountRef.current = newCount;
          setErrorWordIndex(curWordIdx);
          setErrorCount(newCount);

          let ayErrMap = sessionAyahMistakesMapRef.current.get(currentAyah.numberInSurah);
          if (!ayErrMap) {
            ayErrMap = new Map<number, string>();
            sessionAyahMistakesMapRef.current.set(currentAyah.numberInSurah, ayErrMap);
          }
          if (!ayErrMap.has(curWordIdx)) {
            ayErrMap.set(curWordIdx, primaryWord);
          }

          let savedAudioKey: string | undefined;
          if (recordMistakes) {
            if (micEngineRef.current === 'direct') {
              const ok = await captureDirectClip(mistakeKey);
              if (ok) savedAudioKey = mistakeKey;
            } else if (!isMobileSpeechDevice()) {
              const ok = await captureMistakeClip(mistakeKey);
              if (ok) savedAudioKey = mistakeKey;
            }
          }

          sessionMistakesRef.current.push({
            ayahNumber: currentAyah.number,
            ayahNumberInSurah: currentAyah.numberInSurah,
            wordIndex: curWordIdx,
            correctWord: expectedToken.raw,
            spokenWord: primaryWord,
            userAudioKey: savedAudioKey,
          });
          setMistakeRenderTick((v) => v + 1);

          // Studio Recording 4-Mode Mistake Handling (Read / Memorize)
          if (
            mode !== 'imitate' &&
            recitationStudio.enabled &&
            studioSessionWasActiveRef.current
          ) {
            if (recitationStudio.mode === 'clean_correct') {
              markStudioTakeDirty();
              errorWordIndexRef.current = null;
              errorCountRef.current = 0;
              activeWordIndexRef.current = 0;
              setActiveWordIndex(0);
              setErrorWordIndex(null);
              setErrorCount(0);
              showToast(
                t.recStudioRetakeToast.replace('{ayah}', String(currentAyah.numberInSurah))
              );
              if (autoCorrect) {
                studioResumeAfterAutoCorrectRef.current = true;
                void pauseStudioAndDiscardTake();
                pendingAutoCorrectResumeRef.current = true;
                setIsListening(false);
                isListeningRef.current = false;
                stopDirectMic();
                if (recognitionRef.current) {
                  try {
                    recognitionRef.current.onend = null;
                    recognitionRef.current.stop();
                  } catch {
                    // ignore
                  }
                }
                void startAutoCorrectPlayback(
                  activeSurah,
                  curAyahIdx,
                  curWordIdx,
                  spokenOnlyTokens.length
                );
                return;
              }
              void restartStudioAyahTake(currentAyah.numberInSurah);
              utteranceConsumedRef.current.set(resultKey, spokenWords.length);
              return;
            }

            if (recitationStudio.mode === 'strict_retry_alert') {
              playStrictRetryAlertTone();
              markStudioTakeDirty();
              errorWordIndexRef.current = null;
              errorCountRef.current = 0;
              activeWordIndexRef.current = 0;
              setActiveWordIndex(0);
              setErrorWordIndex(null);
              setErrorCount(0);
              showToast(
                t.recStudioStrictAlertToast.replace('{ayah}', String(currentAyah.numberInSurah))
              );
              void restartStudioAyahTake(currentAyah.numberInSurah);
              utteranceConsumedRef.current.set(resultKey, spokenWords.length);
              return;
            }

            if (recitationStudio.mode === 'reciter_correct_retry') {
              markStudioTakeDirty();
              errorWordIndexRef.current = null;
              errorCountRef.current = 0;
              activeWordIndexRef.current = 0;
              setActiveWordIndex(0);
              setErrorWordIndex(null);
              setErrorCount(0);
              studioResumeAfterAutoCorrectRef.current = true;
              void pauseStudioAndDiscardTake();
              pendingAutoCorrectResumeRef.current = true;
              setIsListening(false);
              isListeningRef.current = false;
              stopDirectMic();
              if (recognitionRef.current) {
                try {
                  recognitionRef.current.onend = null;
                  recognitionRef.current.stop();
                } catch {
                  // ignore
                }
              }
              showToast(
                t.recStudioReciterRetryToast.replace('{ayah}', String(currentAyah.numberInSurah))
              );
              void startAutoCorrectPlayback(
                activeSurah,
                curAyahIdx,
                curWordIdx,
                spokenOnlyTokens.length,
                true
              );
              return;
            }

            if (recitationStudio.mode === 'full') {
              markStudioTakeDirty();
            }
          } else if (mode === 'imitate' && studioSessionWasActiveRef.current) {
            markStudioTakeDirty();
          }

          if (
            mode !== 'imitate' &&
            !(
              recitationStudio.enabled &&
              recitationStudio.mode === 'full' &&
              studioSessionWasActiveRef.current
            ) &&
            newCount >= 5
          ) {
            stopListening(true);
            showToast(t.tooManyMistakes);
            return;
          }

          if (autoCorrect && mode !== 'imitate') {
            pendingAutoCorrectResumeRef.current = true;
            setIsListening(false);
            isListeningRef.current = false;
            stopDirectMic();
            if (recognitionRef.current) {
              try {
                recognitionRef.current.onend = null;
                recognitionRef.current.stop();
              } catch {
                // ignore
              }
            }
            void startAutoCorrectPlayback(
              activeSurah,
              curAyahIdx,
              curWordIdx,
              spokenOnlyTokens.length
            );
            return;
          }
        }
      }
    }
  };

  useEffect(() => {
    handleSpokenTextRef.current = handleSpokenText;
  });

  const revealNextMemorizeWord = (targetIdx?: number) => {
    if (!surah) return;
    const i = typeof targetIdx === 'number' ? targetIdx : activeAyahIndex;
    const ay = surah.ayahs[i];
    if (!ay) return;
    const totalWords = tokenizeAyah(ay.text).filter((tk) => !tk.isOrnament).length;
    if (totalWords === 0) return;

    const baseFrontier = i === activeAyahIndex ? activeWordIndex : 0;
    const currentShown = Math.max(baseFrontier, hintRevealedMap[i] ?? 0);

    if (currentShown < totalWords) {
      const nextCount = currentShown + 1;
      setHintRevealedMap((prev) => ({ ...prev, [i]: nextCount }));
    } else if (i + 1 < surah.ayahs.length) {
      const nextAyahIdx = i + 1;
      setActiveAyahIndex(nextAyahIdx);
      setActiveWordIndex(0);
      setHintRevealedMap((prev) => ({ ...prev, [nextAyahIdx]: Math.max(1, prev[nextAyahIdx] ?? 0) }));
    }
  };

  const hideMemorizeWordStep = (targetIdx?: number) => {
    if (!surah) return;
    const i = typeof targetIdx === 'number' ? targetIdx : activeAyahIndex;
    const ay = surah.ayahs[i];
    if (!ay) return;
    const totalWords = tokenizeAyah(ay.text).filter((tk) => !tk.isOrnament).length;
    if (totalWords === 0) return;

    if (revealedAyahs.has(i)) {
      setRevealedAyahs((prev) => {
        const next = new Set(prev);
        next.delete(i);
        return next;
      });
      const reduced = Math.max(0, totalWords - 1);
      if (i === activeAyahIndex && activeWordIndex > reduced) {
        activeWordIndexRef.current = reduced;
        setActiveWordIndex(reduced);
      }
      setHintRevealedMap((prev) => ({ ...prev, [i]: reduced }));
      return;
    }

    const baseFrontier = i === activeAyahIndex ? activeWordIndex : 0;
    const hintedCount = hintRevealedMap[i] ?? 0;

    if (hintedCount > baseFrontier) {
      const nextHint = hintedCount - 1;
      setHintRevealedMap((prev) => {
        const copy = { ...prev };
        if (nextHint <= 0) delete copy[i];
        else copy[i] = nextHint;
        return copy;
      });
      return;
    }

    if (i === activeAyahIndex && activeWordIndex > 0) {
      const prevW = activeWordIndex - 1;
      activeWordIndexRef.current = prevW;
      setActiveWordIndex(prevW);
      setHintRevealedMap((prev) => {
        const copy = { ...prev };
        if (prevW <= 0) delete copy[i];
        else copy[i] = prevW;
        return copy;
      });
      return;
    }

    if (i > 0) {
      const prevAyahIdx = i - 1;
      const prevAy = surah.ayahs[prevAyahIdx];
      const prevTotal = prevAy
        ? tokenizeAyah(prevAy.text).filter((tk) => !tk.isOrnament).length
        : 0;
      const targetPrevW = Math.max(0, prevTotal - 1);
      setRevealedAyahs((prev) => {
        if (!prev.has(prevAyahIdx)) return prev;
        const next = new Set(prev);
        next.delete(prevAyahIdx);
        return next;
      });
      activeAyahIndexRef.current = prevAyahIdx;
      activeWordIndexRef.current = targetPrevW;
      setActiveAyahIndex(prevAyahIdx);
      setActiveWordIndex(targetPrevW);
      setErrorWordIndex(null);
      setErrorCount(0);
      setHintRevealedMap((prev) => {
        const copy = { ...prev };
        if (targetPrevW <= 0) delete copy[prevAyahIdx];
        else copy[prevAyahIdx] = targetPrevW;
        return copy;
      });
    }
  };

  const resetMemorizeHintsForAyah = (targetIdx?: number) => {
    const i = typeof targetIdx === 'number' ? targetIdx : activeAyahIndex;
    setRevealedAyahs((prev) => {
      if (!prev.has(i)) return prev;
      const next = new Set(prev);
      next.delete(i);
      return next;
    });
    if (i === activeAyahIndex) {
      activeWordIndexRef.current = 0;
      setActiveWordIndex(0);
      setErrorWordIndex(null);
      setErrorCount(0);
    }
    setHintRevealedMap((prev) => {
      if (!(i in prev)) return prev;
      const copy = { ...prev };
      delete copy[i];
      return copy;
    });
  };

  const applyJumpCandidate = (c: JumpCandidate) => {
    if (surah && c.surahNumber === surah.number) {
      handleBackwardJump(c.ayahIndexInSurah);
      const nextW = c.nextWordIndex ?? 0;
      activeAyahIndexRef.current = c.ayahIndexInSurah;
      activeWordIndexRef.current = nextW;
      setActiveAyahIndex(c.ayahIndexInSurah);
      setActiveWordIndex(nextW);
      setErrorWordIndex(null);
      setErrorCount(0);
      const pIdx = pages.indexOf(c.page);
      if (pIdx >= 0) {
        setFlipDirection(pIdx > currentPageIdx ? 'next' : 'prev');
        setCurrentPageIdx(pIdx);
      }
    } else {
      setPendingAyahNumberInSurah(c.ayahNumberInSurah);
      setTargetInitialAyah(c.ayahIndexInSurah);
      setPendingPageOffset(0);
      setSelectedSurah(c.surahNumber);
    }
    setShowJumpModal(false);
    setShowFloatingJump(false);
    setPendingJump(null);
  };

  // Page Flip Handlers (seamlessly continue to Next/Prev Surah at Surah boundaries)
  const goNextPage = () => {
    if (!surah) return;
    if (currentPageIdx + 1 < pages.length) {
      const finishedPageNum = pages[currentPageIdx];
      if (!countedWirdPagesRef.current.has(finishedPageNum)) {
        countedWirdPagesRef.current.add(finishedPageNum);
        recordWirdProgress(1, 0, surah.number, currentPageIdx + 1);
      }
      setFlipDirection('next');
      setCurrentPageIdx((p) => p + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (surah.number < 114) {
      const finishedPageNum = pages[currentPageIdx];
      if (finishedPageNum && !countedWirdPagesRef.current.has(finishedPageNum)) {
        countedWirdPagesRef.current.add(finishedPageNum);
        recordWirdProgress(1, 0, surah.number, currentPageIdx + 1);
      }
      setFlipDirection('next');
      setTargetInitialAyah(0);
      setPendingAyahNumberInSurah(undefined);
      setPendingPageOffset(0);
      setSelectedSurah(surah.number + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goPrevPage = () => {
    if (!surah) return;
    if (currentPageIdx > 0) {
      setFlipDirection('prev');
      setCurrentPageIdx((p) => p - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (surah.number > 1) {
      setFlipDirection('prev');
      setTargetInitialAyah(0);
      setPendingAyahNumberInSurah(undefined);
      setPendingPageOffset(999);
      setSelectedSurah(surah.number - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const pageFlipRef = useRef<{ goNext: () => void; goPrev: () => void }>({
    goNext: goNextPage,
    goPrev: goPrevPage,
  });
  pageFlipRef.current = { goNext: goNextPage, goPrev: goPrevPage };

  useEffect(() => {
    const anyModalOpen =
      showSettings ||
      showSurahMenu ||
      showReciterModal ||
      showTafsirModal ||
      showTafsirBookPicker ||
      showTranslationModal ||
      showDownloadsModal ||
      showAboutModal ||
      showLiteCustomizer ||
      showStudioRecordingModal ||
      showJumpModal ||
      showSecretStudio;
    if (!isViewActive || anyModalOpen || mushafLayout !== 'book') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (language === 'ar') pageFlipRef.current.goNext();
        else pageFlipRef.current.goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (language === 'ar') pageFlipRef.current.goPrev();
        else pageFlipRef.current.goNext();
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        pageFlipRef.current.goNext();
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        pageFlipRef.current.goPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isViewActive,
    language,
    mushafLayout,
    showSettings,
    showSurahMenu,
    showReciterModal,
    showTafsirModal,
    showTafsirBookPicker,
    showTranslationModal,
    showDownloadsModal,
    showAboutModal,
    showLiteCustomizer,
    showStudioRecordingModal,
    showJumpModal,
    showSecretStudio,
  ]);

  const handleBookTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleBookTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    const dy = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (language === 'ar') {
        if (dx > 0) goNextPage();
        else goPrevPage();
      } else {
        if (dx < 0) goNextPage();
        else goPrevPage();
      }
    }
  };

  const mushafCardThemeClass = useMemo(() => {
    switch (mushafStyle) {
      case 'madani':
        return 'mushaf-madani rounded-3xl';
      case 'makki':
        return 'mushaf-makki rounded-3xl';
      case 'classic':
        return 'mushaf-classic rounded-3xl';
      case 'modern':
      default:
        return 'mushaf-modern rounded-3xl';
    }
  }, [mushafStyle]);

  const filteredReciters = useMemo(() => {
    const q = reciterSearch.trim();
    if (!q) return recitersPool;
    return recitersPool
      .map((r) => ({ reciter: r, score: scoreReciterMatch(r, q) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        // Put newly auto-fetched reciters clearly visible at top alongside highest score
        if (b.score !== a.score) return b.score - a.score;
        return (b.reciter.isCustom ? 1 : 0) - (a.reciter.isCustom ? 1 : 0);
      })
      .map((item) => item.reciter);
  }, [reciterSearch, recitersPool]);

  const formatAudioTime = (secs: number) => {
    if (!Number.isFinite(secs) || secs <= 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const uiDir = language === 'ar' ? 'rtl' : 'ltr';
  const renderedPages =
    mushafLayout === 'book' && pages.length > 0
      ? [pages[Math.min(currentPageIdx, pages.length - 1)]]
      : pages;

  return (
    <div
      className="flex flex-col w-full min-h-[100dvh] overflow-x-clip relative bg-transparent"
      dir={uiDir}
    >
      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={() => {
          if (
            (pendingAutoCorrectWindowRef.current || pendingAutoCorrectAyahSpotRef.current) &&
            audioRef.current
          ) {
            applyAutoCorrectWindow(audioRef.current);
            return;
          }
          if (pendingImitateSegmentRef.current && surah && audioRef.current) {
            const pend = pendingImitateSegmentRef.current;
            pendingImitateSegmentRef.current = null;
            scheduleImitationSegmentWindow(surah, pend.ayahIndex, pend.segment, audioRef.current);
            return;
          }
          if (pendingSeekAyahIndexRef.current !== null) {
            const targetIdx = pendingSeekAyahIndexRef.current;
            pendingSeekAyahIndexRef.current = null;
            seekSurahAudioToAyah(targetIdx);
          }
        }}
        onEnded={handleAudioEnd}
        onTimeUpdate={handleAudioTimeUpdate}
        onError={() => {
          const activeSurah = surahRef.current;
          if (!activeSurah) return;
          const errKey = `${selectedReciter.id}:${activeSurah.number}`;
          if (
            !audioErrorFallbackSurahsRef.current.has(errKey) &&
            !selectedReciter.isUserVoice &&
            selectedReciter.id !== USER_SELF_RECITER_ID &&
            selectedReciter.id !== getCompleteFallbackReciter().id
          ) {
            audioErrorFallbackSurahsRef.current.add(errKey);
            const curIdx = activeAyahIndexRef.current;
            const curAy = activeSurah.ayahs[curIdx] || activeSurah.ayahs[0];
            if (curAy) {
              void playAyahWithSurah(activeSurah, curAy.number, curIdx, false, true);
            }
          }
        }}
      />

      {/* Non-blocking Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-md ui-panel rounded-3xl p-3.5 shadow-2xl border-[var(--color-secondary)] flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-medium text-[var(--color-on-surface)]">
            {toastMsg.text}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {toastMsg.actionLabel && toastMsg.onAction && (
              <button
                onClick={() => {
                  toastMsg.onAction?.();
                  setToastMsg(null);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
              >
                {toastMsg.actionLabel}
              </button>
            )}
            <button
              onClick={() => setToastMsg(null)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Jump Modal (Popup Mode or Multi-Match Selection — always waits for click) */}
      {showJumpModal && pendingJump && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-md max-h-[88dvh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[var(--color-secondary)]">
                {t.jumpModalTitle}
              </h3>
              <button
                onClick={() => setShowJumpModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
              >
                <X size={22} />
              </button>
            </div>
            <p className="text-[var(--color-on-surface-variant)] text-sm mb-4">
              {pendingJump.type === 'page'
                ? t.jumpModalPageDesc
                : pendingJump.items.length === 1
                ? t.jumpModalSingleDesc
                : t.jumpModalMultiDesc}
            </p>
            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto">
              {pendingJump.items.map((res, idx) => (
                <button
                  key={idx}
                  onClick={() => applyJumpCandidate(res)}
                  className="p-4 liquid-inner-card rounded-3xl hover:border-[var(--color-primary)] text-start group cursor-pointer"
                >
                  <span className="block text-[var(--color-primary)] text-xs font-bold mb-1.5">
                    {t.jumpConfirmBtn}:{' '}
                    <span lang="ar" dir="rtl">
                      {res.surahName}
                    </span>{' '}
                    · {t.pageLabel} {res.page} ({t.ayahWord} {res.ayahNumberInSurah})
                  </span>
                  <span
                    className="font-quran text-lg text-[var(--color-on-surface)] group-hover:text-[var(--color-secondary)] block"
                    lang="ar"
                    dir="rtl"
                  >
                    {res.text}
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowJumpModal(false)}
              className="mt-4 w-full min-h-[44px] rounded-full liquid-inner-card text-sm font-semibold text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] cursor-pointer"
            >
              {t.stayHereBtn}
            </button>
          </div>
        </div>
      )}

      {/* Non-intrusive Floating Jump Chip (NEVER auto-jumps, waits for user click) */}
      {showFloatingJump && pendingJump && pendingJump.items.length > 0 && (
        <div
          className={cn(
            'fixed max-w-[calc(100vw-24px)] z-50 flex items-center gap-1 liquid-glass-pill border-[var(--color-primary)]/50 shadow-xl px-2 py-1 transition-all',
            language === 'ar' ? 'left-3 sm:left-4' : 'right-3 sm:right-4',
            sessionUiHidden
              ? 'bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(8.6rem+env(safe-area-inset-bottom,0px))]'
          )}
        >
          <button
            onClick={() => {
              if (pendingJump.items.length === 1) {
                applyJumpCandidate(pendingJump.items[0]);
              } else {
                setShowJumpModal(true);
              }
            }}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[var(--color-primary)] cursor-pointer min-w-0"
          >
            <Book size={15} className="shrink-0" />
            <span className="truncate">
              {pendingJump.items.length === 1
                ? pendingJump.type === 'page'
                  ? `${t.floatingJumpPrefix} ${t.pageLabel} ${pendingJump.items[0].page} · ${t.ayahWord} ${pendingJump.items[0].ayahNumberInSurah}`
                  : `${t.floatingJumpPrefix} ${pendingJump.items[0].surahName}`
                : `${t.floatingMultiPrefix} ${pendingJump.items.length}`}
            </span>
          </button>
          <button
            onClick={() => setShowFloatingJump(false)}
            aria-label="Dismiss"
            className="p-1.5 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Compact Floating Liquid-Glass Top Bar OR Semi-Transparent Restore Pill (+ Full UI Backup Recovery) */}
      {(isHeaderHidden || sessionUiHidden) && (
        <button
          type="button"
          onClick={() => {
            setUserForceShowUi(true);
            restoreHiddenUiAll();
          }}
          aria-label={t.restoreUiBackupBtn}
          title={t.restoreUiBackupBtn}
          className={`fixed top-[max(8px,env(safe-area-inset-top))] ${
            language === 'ar' ? 'left-2.5 sm:left-4' : 'right-2.5 sm:right-4'
          } z-50 min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 py-1 rounded-full bg-[var(--glass-bg)] hover:brightness-110 backdrop-blur-2xl border border-[var(--color-primary)]/45 opacity-90 hover:opacity-100 shadow-lg flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[var(--color-on-surface)] transition-all cursor-pointer`}
        >
          <PanelTopOpen size={14} className="text-[var(--color-primary)] shrink-0" />
          <span className="max-w-[160px] truncate">
            {sessionUiHidden ? t.restoreUiBackupBtn : surah ? surah.name : t.showTopBarLabel}
          </span>
        </button>
      )}
      {!isHeaderHidden && (
        <header className="car-compact-header sticky top-[max(4px,env(safe-area-inset-top))] mx-auto w-[calc(100%-10px)] sm:w-[calc(100%-24px)] max-w-5xl z-40 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-3xl liquid-glass-bar transition-all">
          <div className="flex items-center justify-between gap-1 sm:gap-2">
            {/* Surah Dropdown Trigger */}
            <div className="relative min-w-0 max-w-[38vw] min-[400px]:max-w-[42vw] sm:max-w-[220px] shrink">
              <button
                data-coach-id="mushaf-surah-btn"
                onClick={() => {
                  setShowSurahMenu(!showSurahMenu);
                  setShowSettings(false);
                }}
                className="min-h-[34px] sm:min-h-[40px] max-w-full flex items-center gap-1 px-2.5 sm:px-3.5 py-0.5 sm:py-1 liquid-inner-card rounded-full hover:border-[var(--color-primary)]/60 transition-colors cursor-pointer"
              >
                <span
                  className="text-[11px] sm:text-base font-bold text-[var(--color-on-surface)] font-quran truncate"
                  lang="ar"
                  dir="rtl"
                >
                  {surah ? surah.name : t.loading}
                </span>
                <ChevronDown size={13} className="text-[var(--color-on-surface-variant)] shrink-0" />
              </button>
              <HelpTrigger id="mushaf-surah-btn" corner className="absolute -top-1 -end-1" />
            </div>

            {/* Mode Tabs (Desktop inline) */}
            <div className="hidden md:flex liquid-glass-pill p-1 gap-1.5 shrink-0">
              <div className="relative">
                <button
                  data-coach-id="mushaf-mode-read"
                  onClick={() => {
                    if (imitateSessionActiveRef.current) void stopImitationSession(true);
                    else stopImitationReciterPlayback();
                    setMode('read');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer',
                    mode === 'read'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                  )}
                >
                  <Book size={14} />
                  <span>{t.modeRead}</span>
                </button>
                <HelpTrigger id="mushaf-mode-read" corner className="absolute -top-1 -end-1" />
              </div>
              <div className="relative">
                <button
                  data-coach-id="mushaf-mode-listen"
                  onClick={() => {
                    if (imitateSessionActiveRef.current) void stopImitationSession(true);
                    else stopImitationReciterPlayback();
                    stopListening(true);
                    setMode('listen');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer',
                    mode === 'listen'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                  )}
                >
                  <Headphones size={14} />
                  <span>{t.modeListen}</span>
                </button>
                <HelpTrigger id="mushaf-mode-listen" corner className="absolute -top-1 -end-1" />
              </div>
              <div className="relative">
                <button
                  data-coach-id="mushaf-mode-memorize"
                  onClick={() => {
                    if (imitateSessionActiveRef.current) void stopImitationSession(true);
                    else stopImitationReciterPlayback();
                    setMode('memorize');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer',
                    mode === 'memorize'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                  )}
                >
                  <Check size={14} />
                  <span>{t.modeMemorize}</span>
                </button>
                <HelpTrigger id="mushaf-mode-memorize" corner className="absolute -top-1 -end-1" />
              </div>
              <div className="relative">
                <button
                  data-coach-id="mushaf-mode-imitate"
                  onClick={() => {
                    if (isListening && mode !== 'imitate') stopListening(true);
                    if (!imitateSessionActiveRef.current) stopImitationReciterPlayback();
                    setMode('imitate');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer',
                    mode === 'imitate'
                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                  )}
                >
                  <AudioWaveform size={14} />
                  <span>{t.modeImitate}</span>
                </button>
                <HelpTrigger id="mushaf-mode-imitate" corner className="absolute -top-1 -end-1" />
              </div>
              <div className="relative">
                <button
                  data-coach-id="mushaf-mode-exam"
                  onClick={() => {
                    if (imitateSessionActiveRef.current) void stopImitationSession(true);
                    else stopImitationReciterPlayback();
                    if (isListening) stopListening(true);
                    if (playingAyah || isSurahPlaying) {
                      audioRef.current?.pause();
                      setPlayingAyah(null);
                      setIsSurahPlaying(false);
                    }
                    setMode('exam');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer',
                    mode === 'exam'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                  )}
                >
                  <ClipboardCheck size={14} />
                  <span>{t.modeExam}</span>
                </button>
                <HelpTrigger id="mushaf-mode-exam" corner className="absolute -top-1 -end-1" />
              </div>
            </div>

            {/* Right Utilities */}
            <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0 min-w-0">
              <span
                className="hidden sm:inline-flex min-h-[38px] px-3 rounded-full liquid-inner-card text-[var(--color-primary)] items-center gap-1.5 text-xs font-bold tabular-nums"
                title={t.todayMinutesLabel}
              >
                <Clock size={13} className="shrink-0" />
                <span>
                  {String(Math.floor(sessionSeconds / 60)).padStart(2, '0')}:
                  {String(sessionSeconds % 60).padStart(2, '0')}
                </span>
              </span>

              {!isFocusMode && (
                <span
                  className="hidden md:inline-flex min-h-[38px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/35 text-[var(--color-secondary)] items-center gap-1 text-xs font-bold tabular-nums"
                  title={t.hasanatTotalLabel}
                >
                  <Sparkles size={13} className="shrink-0" />
                  <span>{totalHasanat.toLocaleString()}</span>
                </span>
              )}

              <div className="relative">
                <button
                  data-coach-id="mushaf-focus"
                  onClick={() => setIsFocusMode((v) => !v)}
                  aria-label={isFocusMode ? t.focusModeExit : t.focusModeLabel}
                  title={isFocusMode ? t.focusModeExit : t.focusModeLabel}
                  className={cn(
                    'min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-2 sm:px-2.5 rounded-full border flex items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors',
                    isFocusMode
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]'
                  )}
                >
                  {isFocusMode ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span className="hidden lg:inline">
                    {isFocusMode ? t.focusModeExit : t.focusModeLabel}
                  </span>
                </button>
                <HelpTrigger id="mushaf-focus" corner className="absolute -top-1 -end-1" />
              </div>

              <div className="relative">
                <button
                  data-coach-id="mushaf-reciter"
                  onClick={() => {
                    setShowReciterModal(true);
                    setShowSettings(false);
                    setShowSurahMenu(false);
                  }}
                  aria-label={t.reciterBrowserTitle}
                  title={t.reciterBrowserTitle}
                  className="min-h-[34px] min-w-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] hover:border-[var(--color-primary)] flex items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer max-w-[36px] min-[400px]:max-w-[92px] sm:max-w-[165px]"
                >
                  <Search size={13} className="shrink-0" />
                  <span className="hidden min-[400px]:inline truncate">
                    {language === 'ar' ? selectedReciter.nameAr : selectedReciter.nameEn}
                  </span>
                </button>
                <HelpTrigger id="mushaf-reciter" corner className="absolute -top-1 -end-1" />
              </div>

              <div className="relative">
                <button
                  data-coach-id="mushaf-lang"
                  onClick={() => updateSettings({ language: language === 'ar' ? 'en' : 'ar' })}
                  aria-label={t.languageLabel}
                  className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-2 rounded-full liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer"
                >
                  <Languages size={14} className="shrink-0" />
                  <span className="hidden sm:inline">{t.switchLang}</span>
                </button>
                <HelpTrigger id="mushaf-lang" corner className="absolute -top-1 -end-1" />
              </div>

              <div className="relative">
                <button
                  data-coach-id="mushaf-theme"
                  onClick={() => updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
                  aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
                  className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] rounded-full liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center justify-center cursor-pointer"
                >
                  {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
                <HelpTrigger id="mushaf-theme" corner className="absolute -top-1 -end-1" />
              </div>

              <div className="relative">
                <button
                  data-coach-id="mushaf-settings"
                  onClick={() => {
                    const nextOpen = !showSettings;
                    setShowSettings(nextOpen);
                    if (nextOpen) setOpenSettingsGroup(null);
                    setShowSurahMenu(false);
                  }}
                  aria-label={t.settingsTitle}
                  className={cn(
                    'min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] rounded-full flex items-center justify-center cursor-pointer transition-colors',
                    showSettings
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'liquid-inner-card text-[var(--color-on-surface)] hover:border-[var(--color-primary)]'
                  )}
                >
                  <Settings size={14} />
                </button>
                <HelpTrigger id="mushaf-settings" corner className="absolute -top-1 -end-1" />
              </div>

              <div className="relative">
                <button
                  data-coach-id="mushaf-hidebar"
                  type="button"
                  onClick={() => {
                    autoHiddenByListenRef.current = false;
                    setShowSettings(false);
                    setShowSurahMenu(false);
                    setIsHeaderHidden(true);
                  }}
                  aria-label={t.hideTopBarLabel}
                  title={t.hideTopBarLabel}
                  className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)] flex items-center justify-center cursor-pointer"
                >
                  <PanelTopClose size={14} />
                </button>
                <HelpTrigger id="mushaf-hidebar" corner className="absolute -top-1 -end-1" />
              </div>
            </div>
          </div>

          {/* Mobile Mode Switcher Row (Compact 5-mode grid) */}
          <div className="md:hidden mt-1.5 grid grid-cols-5 liquid-glass-pill p-0.5 gap-0.5">
            <div className="relative min-w-0">
              <button
                data-coach-id="mushaf-mode-read"
                onClick={() => {
                  if (imitateSessionActiveRef.current) void stopImitationSession(true);
                  else stopImitationReciterPlayback();
                  setMode('read');
                }}
                className={cn(
                  'w-full min-h-[34px] px-1 py-0.5 rounded-full flex items-center justify-center gap-0.5 text-[9.5px] min-[380px]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer',
                  mode === 'read'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                <Book size={10} className="shrink-0" />
                <span className="truncate">{t.modeRead}</span>
              </button>
              <HelpTrigger id="mushaf-mode-read" corner className="absolute -top-1 -end-0.5" />
            </div>
            <div className="relative min-w-0">
              <button
                data-coach-id="mushaf-mode-listen"
                onClick={() => {
                  if (imitateSessionActiveRef.current) void stopImitationSession(true);
                  else stopImitationReciterPlayback();
                  stopListening(true);
                  setMode('listen');
                }}
                className={cn(
                  'w-full min-h-[34px] px-1 py-0.5 rounded-full flex items-center justify-center gap-0.5 text-[9.5px] min-[380px]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer',
                  mode === 'listen'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                <Headphones size={10} className="shrink-0" />
                <span className="truncate">{t.modeListen}</span>
              </button>
              <HelpTrigger id="mushaf-mode-listen" corner className="absolute -top-1 -end-0.5" />
            </div>
            <div className="relative min-w-0">
              <button
                data-coach-id="mushaf-mode-memorize"
                onClick={() => {
                  if (imitateSessionActiveRef.current) void stopImitationSession(true);
                  else stopImitationReciterPlayback();
                  setMode('memorize');
                }}
                className={cn(
                  'w-full min-h-[34px] px-1 py-0.5 rounded-full flex items-center justify-center gap-0.5 text-[9.5px] min-[380px]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer',
                  mode === 'memorize'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                <Check size={10} className="shrink-0" />
                <span className="truncate">{t.modeMemorize}</span>
              </button>
              <HelpTrigger id="mushaf-mode-memorize" corner className="absolute -top-1 -end-0.5" />
            </div>
            <div className="relative min-w-0">
              <button
                data-coach-id="mushaf-mode-imitate"
                onClick={() => {
                  if (isListening && mode !== 'imitate') stopListening(true);
                  if (!imitateSessionActiveRef.current) stopImitationReciterPlayback();
                  setMode('imitate');
                }}
                className={cn(
                  'w-full min-h-[34px] px-1 py-0.5 rounded-full flex items-center justify-center gap-0.5 text-[9.5px] min-[380px]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer',
                  mode === 'imitate'
                    ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                <AudioWaveform size={10} className="shrink-0" />
                <span className="truncate">{t.modeImitateShort}</span>
              </button>
              <HelpTrigger id="mushaf-mode-imitate" corner className="absolute -top-1 -end-0.5" />
            </div>
            <div className="relative min-w-0">
              <button
                data-coach-id="mushaf-mode-exam"
                onClick={() => {
                  if (imitateSessionActiveRef.current) void stopImitationSession(true);
                  else stopImitationReciterPlayback();
                  if (isListening) stopListening(true);
                  if (playingAyah || isSurahPlaying) {
                    audioRef.current?.pause();
                    setPlayingAyah(null);
                    setIsSurahPlaying(false);
                  }
                  setMode('exam');
                }}
                className={cn(
                  'w-full min-h-[34px] px-1 py-0.5 rounded-full flex items-center justify-center gap-0.5 text-[9.5px] min-[380px]:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer',
                  mode === 'exam'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                <ClipboardCheck size={10} className="shrink-0" />
                <span className="truncate">{t.modeExamShort}</span>
              </button>
              <HelpTrigger id="mushaf-mode-exam" corner className="absolute -top-1 -end-0.5" />
            </div>
          </div>
        </header>
      )}

      {/* Surah & Juz Selector Sheet / Modal (Rendered outside header so backdrop-blur never traps fixed positioning) */}
      {showSurahMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4"
          onClick={() => setShowSurahMenu(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-panel w-full sm:max-w-md max-h-[82dvh] sm:max-h-[78dvh] rounded-t-[28px] rounded-b-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--color-on-surface-variant)]/30 mx-auto mt-2.5 mb-0.5 shrink-0" />
            <div className="px-4 py-2.5 border-b border-[var(--glass-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="grid grid-cols-2 gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => setSurahMenuTab('surahs')}
                  className={cn(
                    'min-h-[40px] rounded-full text-xs font-bold cursor-pointer transition-colors',
                    surahMenuTab === 'surahs'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.surahsTabLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setSurahMenuTab('juz')}
                  className={cn(
                    'min-h-[40px] rounded-full text-xs font-bold cursor-pointer transition-colors',
                    surahMenuTab === 'juz'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.juzTabLabel}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSurahMenu(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom,0px)]">
              {surahMenuTab === 'juz'
                ? getOrderedJuzList(mushafOrderMode).map((j) => (
                    <button
                      key={j.juz}
                      onClick={() => {
                        setTargetInitialAyah(0);
                        setPendingAyahNumberInSurah(j.ayah);
                        setPendingPageOffset(0);
                        setSelectedSurah(j.surah);
                        setShowSurahMenu(false);
                      }}
                      className="w-full min-h-[48px] text-start px-4 py-2.5 hover:bg-[var(--color-surface-variant)]/45 transition-colors border-b border-[var(--glass-border)]/40 flex justify-between items-center cursor-pointer"
                    >
                      <span className="font-quran text-base sm:text-lg" lang="ar" dir="rtl">
                        {j.displayShortAr}
                      </span>
                      <span className="text-xs font-bold text-[var(--color-primary)] tabular-nums">
                        {j.displayJuz}/30
                      </span>
                    </button>
                  ))
                : (mushafOrderMode === 'reversed' ? [...surahsList].reverse() : surahsList).map((s) => (
                    <button
                      key={s.number}
                      onClick={() => {
                        setTargetInitialAyah(0);
                        setPendingAyahNumberInSurah(undefined);
                        setPendingPageOffset(0);
                        setSelectedSurah(s.number);
                        setShowSurahMenu(false);
                      }}
                      className={cn(
                        'w-full min-h-[48px] text-start px-4 py-2.5 hover:bg-[var(--color-surface-variant)]/45 transition-colors border-b border-[var(--glass-border)]/40 flex justify-between items-center cursor-pointer',
                        s.number === selectedSurah &&
                          'text-[var(--color-primary)] bg-[var(--color-primary-dim)]/30'
                      )}
                    >
                      <span className="font-quran text-lg sm:text-xl" lang="ar" dir="rtl">
                        {s.name}
                      </span>
                      <span className="text-xs text-[var(--color-on-surface-variant)] tabular-nums">
                        {s.number}
                      </span>
                    </button>
                  ))}
            </div>
          </div>
        </div>
      )}

      {/* Mushaf Settings Modal (Bottom sheet on Mobile, Centered Modal on Tablet & Desktop) */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md p-0 sm:p-4"
          onClick={() => setShowSettings(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'ui-panel w-full sm:max-w-lg lg:max-w-xl rounded-t-[28px] rounded-b-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all',
              openSettingsGroup !== null
                ? 'h-[86dvh] sm:h-[80dvh]'
                : 'max-h-[86dvh] sm:max-h-[84dvh]'
            )}
          >
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--color-on-surface-variant)]/30 mx-auto mt-2.5 mb-0.5 shrink-0" />
            <div className="px-4 sm:px-5 py-3 border-b border-[var(--glass-border)] flex items-center justify-between gap-2 shrink-0">
              <span className="text-sm sm:text-base font-bold text-[var(--color-on-surface)] flex items-center gap-2 min-w-0 truncate">
                <SlidersHorizontal size={17} className="text-[var(--color-primary)] shrink-0" />
                <span className="truncate">{t.settingsTitle}</span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {openSettingsGroup !== null && (
                  <button
                    type="button"
                    onClick={() => setOpenSettingsGroup(null)}
                    className="min-h-[38px] px-3 rounded-full bg-[var(--color-primary-dim)]/55 border border-[var(--color-primary)]/45 text-[var(--color-primary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110 whitespace-nowrap"
                  >
                    <Minimize2 size={14} className="shrink-0" />
                    <span>{t.settingsCollapseBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    setShowAboutModal(true);
                  }}
                  aria-label={t.aboutAppBtn}
                  title={t.aboutAppBtn}
                  className="min-h-[40px] min-w-[40px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-secondary)] hover:border-[var(--color-secondary)] cursor-pointer shrink-0"
                >
                  <Info size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  aria-label="Close"
                  className="min-h-[40px] min-w-[40px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3.5 sm:px-5 py-3.5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] space-y-2.5">
              {/* 1. DISPLAY, LAYOUT & FONT */}
              {(openSettingsGroup === null || openSettingsGroup === 'display') && (
                <div className="liquid-inner-card rounded-3xl overflow-hidden">
                  <button
                    type="button"
                    data-coach-id="ms-cat-display"
                    onClick={() =>
                      setOpenSettingsGroup((g) => (g === 'display' ? null : 'display'))
                    }
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-start cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <span>{t.settingsCatDisplay}</span>
                      <HelpTrigger id="ms-cat-display" />
                    </span>
                    {openSettingsGroup === 'display' ? (
                      <Minimize2 size={15} className="text-[var(--color-primary)] shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-[var(--color-on-surface-variant)] shrink-0" />
                    )}
                  </button>
                  {openSettingsGroup === 'display' && (
                    <div className="px-4 pb-4 pt-3 space-y-4 border-t border-[var(--glass-border)]/50">
                      {/* Auto / Manual Device Theme & Language Sync */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-[var(--glass-border)]/50">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                            {t.themeLabel}
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              onClick={() => updateSettings({ themeMode: 'auto' })}
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                themeMode === 'auto'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.themeAutoDevice}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSettings({ theme: 'dark', themeMode: 'manual' })}
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                themeMode === 'manual' && theme === 'dark'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.dark}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSettings({ theme: 'light', themeMode: 'manual' })}
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                themeMode === 'manual' && theme === 'light'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.light}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                            {t.languageLabel}
                          </span>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              onClick={() => updateSettings({ languageMode: 'auto' })}
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                languageMode === 'auto'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.langAutoDevice}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSettings({ language: 'ar', languageMode: 'manual' })
                              }
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                languageMode === 'manual' && language === 'ar'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.langArabic}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSettings({ language: 'en', languageMode: 'manual' })
                              }
                              className={cn(
                                'min-h-[36px] px-1.5 rounded-full border text-[11px] font-semibold cursor-pointer truncate',
                                languageMode === 'manual' && language === 'en'
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {t.langEnglish}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Quran Font Size */}
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-fontsize">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <TypeIcon size={13} />
                          <span>{t.quranFontSizeLabel}</span>
                          <HelpTrigger id="ms-fontsize" />
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              ['sm', t.fontSm],
                              ['md', t.fontMd],
                              ['lg', t.fontLg],
                              ['xl', t.fontXl],
                            ] as const
                          ).map(([sz, label]) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => updateSettings({ quranFontSize: sz })}
                              className={cn(
                                'min-h-[42px] px-2.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors truncate',
                                quranFontSize === sz
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Layout */}
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-layout">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.mushafLayoutLabel}</span>
                          <HelpTrigger id="ms-layout" />
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSettings({ mushafLayout: 'book' })}
                            className={cn(
                              'min-h-[38px] px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer',
                              mushafLayout === 'book'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.layoutBook}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ mushafLayout: 'scroll' })}
                            className={cn(
                              'min-h-[38px] px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer',
                              mushafLayout === 'scroll'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.layoutScroll}
                          </button>
                        </div>
                      </div>

                      {/* Mushaf Progression & Page Number Order */}
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-mushaf-order">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.mushafOrderLabel}</span>
                          <HelpTrigger id="ms-mushaf-order" />
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSettings({ mushafOrderMode: 'standard' })}
                            className={cn(
                              'min-h-[38px] px-3 py-1 rounded-full border text-[11px] font-semibold cursor-pointer',
                              mushafOrderMode === 'standard'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.mushafOrderStandard}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ mushafOrderMode: 'reversed' })}
                            className={cn(
                              'min-h-[38px] px-3 py-1 rounded-full border text-[11px] font-semibold cursor-pointer',
                              mushafOrderMode === 'reversed'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.mushafOrderReversed}
                          </button>
                        </div>
                      </div>

                      {/* Mushaf Style */}
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-mushafstyle">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.mushafStyleLabel}</span>
                          <HelpTrigger id="ms-mushafstyle" />
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ['madani', t.mushafMadani],
                              ['makki', t.mushafMakki],
                              ['classic', t.mushafClassic],
                              ['modern', t.mushafModern],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => updateSettings({ mushafStyle: val })}
                              className={cn(
                                'min-h-[38px] px-3 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer',
                                mushafStyle === val
                                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                  : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Mushaf Verses Language (Arabic Pure vs Arabic + English Sahih Meanings & Transliteration) */}
                      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]/50" data-coach-id="ms-displaylang">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <Globe size={13} />
                          <span>{t.quranDisplayLangLabel}</span>
                          <HelpTrigger id="ms-displaylang" />
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSettings({ quranTranslationLang: 'ar' })}
                            className={cn(
                              'min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors',
                              quranTranslationLang === 'ar'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.quranDisplayLangAr}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ quranTranslationLang: 'en' })}
                            className={cn(
                              'min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors',
                              quranTranslationLang === 'en'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.quranDisplayLangEn}
                          </button>
                        </div>

                        {quranTranslationLang === 'en' && (
                          <div className="space-y-2 pt-1">
                            <label data-coach-id="ms-translit" className="flex items-center justify-between gap-2 cursor-pointer min-h-[38px]">
                              <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                                <span>{t.showTransliterationLabel}</span>
                                <HelpTrigger id="ms-translit" />
                              </span>
                              <input
                                type="checkbox"
                                checked={showQuranTransliteration}
                                onChange={(e) =>
                                  updateSettings({ showQuranTransliteration: e.target.checked })
                                }
                                className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0"
                              />
                            </label>
                            <div className="p-2.5 rounded-2xl border border-[var(--color-secondary)]/40 bg-[var(--color-secondary)]/10 text-[11px] text-[var(--color-on-surface)] leading-relaxed">
                              {t.sahihMeaningNotice}
                            </div>
                          </div>
                        )}
                      </div>

                      <label data-coach-id="ms-autohide" className="flex items-start justify-between gap-2 cursor-pointer min-h-[40px] pt-2 border-t border-[var(--glass-border)]/50">
                        <div className="flex flex-col">
                          <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                            <span>{t.autoHideBarOnListenLabel}</span>
                            <HelpTrigger id="ms-autohide" />
                          </span>
                          <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                            {t.autoHideBarOnListenDesc}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={autoHideBarOnListen}
                          onChange={(e) =>
                            updateSettings({ autoHideBarOnListen: e.target.checked })
                          }
                          className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0 mt-0.5"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* 2. RECITATION, AUTO-CORRECTION LEVELS, MIC ENGINE & VOICE COMMANDS */}
              {(openSettingsGroup === null || openSettingsGroup === 'recitation') && (
                <div className="liquid-inner-card rounded-3xl overflow-hidden">
                  <button
                    type="button"
                    data-coach-id="ms-cat-recitation"
                    onClick={() =>
                      setOpenSettingsGroup((g) => (g === 'recitation' ? null : 'recitation'))
                    }
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-start cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <span>{t.settingsCatRecitation}</span>
                      <HelpTrigger id="ms-cat-recitation" />
                    </span>
                    {openSettingsGroup === 'recitation' ? (
                      <Minimize2 size={15} className="text-[var(--color-primary)] shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-[var(--color-on-surface-variant)] shrink-0" />
                    )}
                  </button>
                  {openSettingsGroup === 'recitation' && (
                    <div className="px-4 pb-4 pt-3 space-y-4 border-t border-[var(--glass-border)]/50">
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-tolerance">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.toleranceTitle}</span>
                          <HelpTrigger id="ms-tolerance" />
                        </span>
                        <div className="flex flex-col gap-1">
                          {(
                            [
                              [
                                'strict',
                                t.tolStrict,
                                'bg-[var(--color-error-dim)]/45 text-[var(--color-error)]',
                              ],
                              [
                                'flexible',
                                t.tolFlexible,
                                'bg-[var(--color-secondary)]/20 text-[var(--color-secondary)]',
                              ],
                              [
                                'tracking_only',
                                t.tolTracking,
                                'bg-[var(--color-primary-dim)]/45 text-[var(--color-primary)]',
                              ],
                            ] as const
                          ).map(([val, label, activeClass]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setToleranceMode(val)}
                              className={cn(
                                'min-h-[38px] text-xs font-semibold py-1.5 px-3.5 rounded-full transition-colors text-start cursor-pointer',
                                toleranceMode === val
                                  ? activeClass
                                  : 'text-[var(--color-on-surface-variant)] hover:bg-[var(--color-surface-variant)]/40'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5" data-coach-id="ms-level">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.levelTitle}</span>
                          <HelpTrigger id="ms-level" />
                        </span>
                        <div className="flex liquid-glass-pill p-1 gap-1">
                          {(
                            [
                              ['reading', t.lvlReading],
                              ['tashkeel', t.lvlTashkeel],
                              ['tajweed', t.lvlTajweed],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setLevel(val)}
                              className={cn(
                                'flex-1 min-h-[36px] text-xs font-semibold py-1 rounded-full transition-colors cursor-pointer',
                                level === val
                                  ? 'bg-[var(--color-primary)] text-[var(--color-surface)] font-bold'
                                  : 'text-[var(--color-on-surface-variant)]'
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5" data-coach-id="ms-crosssurah">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.crossSurahLabel}</span>
                          <HelpTrigger id="ms-crosssurah" />
                        </span>
                        <select
                          value={crossSurahMode}
                          onChange={(e) => updateSettings({ crossSurahMode: e.target.value as any })}
                          className="min-h-[40px] liquid-inner-card rounded-full px-3.5 py-1.5 text-xs text-[var(--color-on-surface)] outline-none"
                        >
                          <option value="floating">{t.crossFloating}</option>
                          <option value="popup">{t.crossPopup}</option>
                          <option value="auto">{t.crossAuto}</option>
                          <option value="off">{t.crossOff}</option>
                        </select>
                      </div>

                      {/* Voice Auto-Correction + 3 Levels */}
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--glass-border)]/50">
                        <label data-coach-id="ms-autocorrect" className="flex items-center justify-between gap-2 cursor-pointer min-h-[34px]">
                          <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                            <span>{t.autoCorrectLabel}</span>
                            <HelpTrigger id="ms-autocorrect" />
                          </span>
                          <input
                            type="checkbox"
                            checked={autoCorrect}
                            onChange={(e) => setAutoCorrect(e.target.checked)}
                            className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0"
                          />
                        </label>

                        {autoCorrect && (
                          <div className="flex flex-col gap-1.5 pt-1" data-coach-id="ms-autocorrect-levels">
                            <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                              <span>{t.autoCorrectLevelLabel}</span>
                              <HelpTrigger id="ms-autocorrect-levels" />
                            </span>
                            <div className="space-y-1.5">
                              {(
                                [
                                  [
                                    'ayah_full',
                                    t.autoCorrectLvlFullAyah,
                                    t.autoCorrectLvlFullAyahDesc,
                                    true,
                                  ],
                                  [
                                    'from_page_start',
                                    t.autoCorrectLvlFromPageStart,
                                    t.autoCorrectLvlFromPageStartDesc,
                                    false,
                                  ],
                                  [
                                    'mistake_spot',
                                    t.autoCorrectLvlMistakeSpot,
                                    t.autoCorrectLvlMistakeSpotDesc,
                                    false,
                                  ],
                                ] as const
                              ).map(([lvlVal, title, desc, isRec]) => (
                                <button
                                  key={lvlVal}
                                  type="button"
                                  onClick={() => updateSettings({ autoCorrectLevel: lvlVal })}
                                  className={cn(
                                    'w-full p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                                    autoCorrectLevel === lvlVal
                                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                                      : 'liquid-inner-card'
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span
                                        className={cn(
                                          'text-xs font-bold',
                                          autoCorrectLevel === lvlVal
                                            ? 'text-[var(--color-primary)]'
                                            : 'text-[var(--color-on-surface)]'
                                        )}
                                      >
                                        {title}
                                      </span>
                                      {isRec && (
                                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-[9px] font-bold shrink-0">
                                          {t.autoCorrectRecommendedBadge}
                                        </span>
                                      )}
                                    </div>
                                    {autoCorrectLevel === lvlVal && (
                                      <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                                    {desc}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <label data-coach-id="ms-recordmistakes" className="flex items-center justify-between gap-2 cursor-pointer min-h-[34px]">
                          <span className="text-xs text-[var(--color-on-surface)] flex items-center gap-1.5">
                            <span>{t.recordMistakesLabel}</span>
                            <HelpTrigger id="ms-recordmistakes" />
                          </span>
                          <input
                            type="checkbox"
                            checked={recordMistakes}
                            onChange={(e) => setRecordMistakes(e.target.checked)}
                            className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0"
                          />
                        </label>
                      </div>

                      {/* Smart Recitation Studio Recorder (Ayah Range, Clean Correct-Only Merge & Send) */}
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--glass-border)]/50">
                        <span className="text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                          <AudioWaveform size={14} className="shrink-0" />
                          <span>{t.recStudioTitle}</span>
                        </span>
                        <label data-coach-id="ms-recstudio-enable" className="flex items-start justify-between gap-2 cursor-pointer min-h-[38px]">
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                              <span>{t.recStudioEnableLabel}</span>
                              <HelpTrigger id="ms-recstudio-enable" />
                            </span>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                              {t.recStudioEnableDesc}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={recitationStudio.enabled}
                            onChange={(e) =>
                              updateRecitationStudio({ enabled: e.target.checked })
                            }
                            className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0 mt-0.5"
                          />
                        </label>

                        {recitationStudio.enabled && (
                          <div className="space-y-2.5 pt-1">
                            <div className="flex flex-col gap-1.5" data-coach-id="ms-recstudio-modes">
                              <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                                <span>{t.recStudioModeLabel}</span>
                                <HelpTrigger id="ms-recstudio-modes" />
                              </span>
                              <button
                                type="button"
                                onClick={() => updateRecitationStudio({ mode: 'clean_correct' })}
                                className={cn(
                                  'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                                  recitationStudio.mode === 'clean_correct'
                                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                                    : 'liquid-inner-card'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={cn(
                                      'text-xs font-bold',
                                      recitationStudio.mode === 'clean_correct'
                                        ? 'text-[var(--color-primary)]'
                                        : 'text-[var(--color-on-surface)]'
                                    )}
                                  >
                                    {t.recStudioModeClean}
                                  </span>
                                  {recitationStudio.mode === 'clean_correct' && (
                                    <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                                  {t.recStudioModeCleanDesc}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => updateRecitationStudio({ mode: 'strict_retry_alert' })}
                                className={cn(
                                  'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                                  recitationStudio.mode === 'strict_retry_alert'
                                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                                    : 'liquid-inner-card'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={cn(
                                      'text-xs font-bold',
                                      recitationStudio.mode === 'strict_retry_alert'
                                        ? 'text-[var(--color-primary)]'
                                        : 'text-[var(--color-on-surface)]'
                                    )}
                                  >
                                    {t.recStudioModeStrict}
                                  </span>
                                  {recitationStudio.mode === 'strict_retry_alert' && (
                                    <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                                  {t.recStudioModeStrictDesc}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => updateRecitationStudio({ mode: 'reciter_correct_retry' })}
                                className={cn(
                                  'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                                  recitationStudio.mode === 'reciter_correct_retry'
                                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                                    : 'liquid-inner-card'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={cn(
                                      'text-xs font-bold',
                                      recitationStudio.mode === 'reciter_correct_retry'
                                        ? 'text-[var(--color-primary)]'
                                        : 'text-[var(--color-on-surface)]'
                                    )}
                                  >
                                    {t.recStudioModeReciterRetry}
                                  </span>
                                  {recitationStudio.mode === 'reciter_correct_retry' && (
                                    <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                                  {t.recStudioModeReciterRetryDesc}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => updateRecitationStudio({ mode: 'full' })}
                                className={cn(
                                  'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                                  recitationStudio.mode === 'full'
                                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                                    : 'liquid-inner-card'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={cn(
                                      'text-xs font-bold',
                                      recitationStudio.mode === 'full'
                                        ? 'text-[var(--color-primary)]'
                                        : 'text-[var(--color-on-surface)]'
                                    )}
                                  >
                                    {t.recStudioModeFull}
                                  </span>
                                  {recitationStudio.mode === 'full' && (
                                    <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                                  {t.recStudioModeFullDesc}
                                </span>
                              </button>
                            </div>

                            {/* Scope / Ayah Range */}
                            <div className="flex flex-col gap-1.5" data-coach-id="ms-recstudio-scope">
                              <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                                <span>{t.recStudioScopeLabel}</span>
                                <HelpTrigger id="ms-recstudio-scope" />
                              </span>
                              <div className="grid grid-cols-1 gap-1.5">
                                {(
                                  [
                                    [
                                      'open',
                                      t.recStudioScopeOpen,
                                      !recitationStudio.useRange && !recitationStudio.stopAfterEachAyah,
                                    ],
                                    [
                                      'single',
                                      t.recStudioScopeSingleAyah,
                                      recitationStudio.stopAfterEachAyah,
                                    ],
                                    [
                                      'range',
                                      t.recStudioScopeRange,
                                      recitationStudio.useRange && !recitationStudio.stopAfterEachAyah,
                                    ],
                                  ] as const
                                ).map(([scopeKey, scopeLabel, active]) => (
                                  <button
                                    key={scopeKey}
                                    type="button"
                                    onClick={() => {
                                      if (scopeKey === 'open') {
                                        updateRecitationStudio({
                                          useRange: false,
                                          stopAfterEachAyah: false,
                                        });
                                      } else if (scopeKey === 'single') {
                                        updateRecitationStudio({
                                          useRange: false,
                                          stopAfterEachAyah: true,
                                        });
                                      } else {
                                        const curNum =
                                          surah?.ayahs[activeAyahIndex]?.numberInSurah ?? 1;
                                        const maxNum = surah?.ayahs.length ?? curNum;
                                        updateRecitationStudio({
                                          useRange: true,
                                          stopAfterEachAyah: false,
                                          fromAyah: recitationStudio.fromAyah ?? curNum,
                                          toAyah:
                                            recitationStudio.toAyah ??
                                            Math.min(maxNum, curNum + 2),
                                        });
                                      }
                                    }}
                                    className={cn(
                                      'min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors',
                                      active
                                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)]'
                                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                                    )}
                                  >
                                    <span>{scopeLabel}</span>
                                    {active && <Check size={14} className="shrink-0" />}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {recitationStudio.useRange && !recitationStudio.stopAfterEachAyah && (
                              <div className="space-y-2 p-3 rounded-3xl liquid-inner-card">
                                {surah && (
                                  <button
                                    type="button"
                                    data-coach-id="ms-recstudio-pickrange"
                                    onClick={() => {
                                      setShowSettings(false);
                                      setAyahRangePickerTarget('studio');
                                    }}
                                    className="w-full min-h-[40px] px-3.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 shadow-sm"
                                  >
                                    <Star size={14} className="shrink-0" />
                                    <span>{t.recStudioPickRangeBtn}</span>
                                    <HelpTrigger id="ms-recstudio-pickrange" onPrimary />
                                  </button>
                                )}
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="flex flex-col gap-1">
                                    <span className="text-[10px] font-bold text-[var(--color-on-surface-variant)]">
                                      {t.recStudioFromAyahLabel}
                                    </span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={surah?.ayahs.length || 286}
                                      value={recitationStudio.fromAyah ?? ''}
                                      onChange={(e) =>
                                        updateRecitationStudio({
                                          fromAyah: e.target.value
                                            ? Math.max(1, Number(e.target.value))
                                            : null,
                                        })
                                      }
                                      className="min-h-[36px] liquid-inner-card rounded-full px-3 py-1 text-xs text-[var(--color-on-surface)] outline-none tabular-nums"
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <span className="text-[10px] font-bold text-[var(--color-on-surface-variant)]">
                                      {t.recStudioToAyahLabel}
                                    </span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={surah?.ayahs.length || 286}
                                      value={recitationStudio.toAyah ?? ''}
                                      onChange={(e) =>
                                        updateRecitationStudio({
                                          toAyah: e.target.value
                                            ? Math.max(1, Number(e.target.value))
                                            : null,
                                        })
                                      }
                                      className="min-h-[36px] liquid-inner-card rounded-full px-3 py-1 text-xs text-[var(--color-on-surface)] outline-none tabular-nums"
                                    />
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const curNum =
                                      surah?.ayahs[activeAyahIndex]?.numberInSurah ?? 1;
                                    updateRecitationStudio({
                                      fromAyah: curNum,
                                      toAyah: curNum,
                                    });
                                  }}
                                  className="w-full min-h-[34px] px-3 rounded-full bg-[var(--color-primary-dim)]/30 text-[var(--color-primary)] text-[11px] font-bold cursor-pointer"
                                >
                                  {t.recStudioUseCurrentAyahBtn} (
                                  {surah?.ayahs[activeAyahIndex]?.numberInSurah ?? 1})
                                </button>
                              </div>
                            )}

                            {studioReadyRecording && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowSettings(false);
                                  setShowStudioRecordingModal(true);
                                }}
                                className="w-full min-h-[40px] px-3.5 py-1.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer shadow-md"
                              >
                                {t.recStudioOpenReadyBtn
                                  .replace('{start}', String(studioReadyRecording.startAyah))
                                  .replace('{end}', String(studioReadyRecording.endAyah))}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Reciter Imitation Settings (Reciter-First Automated Coaching) */}
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--glass-border)]/50">
                        <span className="text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                          <AudioWaveform size={14} className="shrink-0" />
                          <span>{t.imitateSettingsTitle}</span>
                        </span>
                        <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                          {t.imitateReciterFirstNote}
                        </p>

                        <div className="flex flex-col gap-1.5" data-coach-id="ms-imitate-speed">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                            <span>{t.imitateSpeedLabel}</span>
                            <HelpTrigger id="ms-imitate-speed" />
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {([0.75, 0.85, 1] as const).map((spd) => (
                              <button
                                key={spd}
                                type="button"
                                onClick={() => updateImitateConfig({ speed: spd })}
                                className={cn(
                                  'min-h-[38px] rounded-full border text-xs font-bold tabular-nums cursor-pointer transition-colors',
                                  imitateConfig.speed === spd
                                    ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18 text-[var(--color-secondary)]'
                                    : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                                )}
                              >
                                {spd}×
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5" data-coach-id="ms-imitate-scope">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                            <span>{t.imitateScopeLabel}</span>
                            <HelpTrigger id="ms-imitate-scope" />
                          </span>
                          <div className="grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateImitateConfig({ useRange: false })}
                              className={cn(
                                'min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center justify-between cursor-pointer',
                                !imitateConfig.useRange
                                  ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18 text-[var(--color-secondary)]'
                                  : 'liquid-inner-card text-[var(--color-on-surface)]'
                              )}
                            >
                              <span>{t.imitateScopeFull}</span>
                              {!imitateConfig.useRange && <Check size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const curNum = surah?.ayahs[activeAyahIndex]?.numberInSurah ?? 1;
                                const maxNum = surah?.ayahs.length ?? curNum;
                                updateImitateConfig({
                                  useRange: true,
                                  fromAyah: imitateConfig.fromAyah ?? curNum,
                                  toAyah: imitateConfig.toAyah ?? Math.min(maxNum, curNum + 3),
                                });
                              }}
                              className={cn(
                                'min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center justify-between cursor-pointer',
                                imitateConfig.useRange
                                  ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18 text-[var(--color-secondary)]'
                                  : 'liquid-inner-card text-[var(--color-on-surface)]'
                              )}
                            >
                              <span>
                                {t.imitateScopeRange}
                                {imitateConfig.useRange && imitateConfig.fromAyah && imitateConfig.toAyah
                                  ? ` (${imitateConfig.fromAyah}–${imitateConfig.toAyah})`
                                  : ''}
                              </span>
                              {imitateConfig.useRange && <Check size={14} />}
                            </button>
                          </div>

                          {imitateConfig.useRange && surah && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowSettings(false);
                                setAyahRangePickerTarget('imitate');
                              }}
                              className="w-full min-h-[40px] px-3.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 shadow-sm mt-1"
                            >
                              <Star size={14} className="shrink-0" />
                              <span>{t.imitatePickRangeBtn}</span>
                            </button>
                          )}
                        </div>

                        <label data-coach-id="ms-imitate-segment" className="flex items-start justify-between gap-2 cursor-pointer min-h-[38px] pt-1">
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                              <span>{t.imitateSegmentToggleLabel}</span>
                              <HelpTrigger id="ms-imitate-segment" />
                            </span>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                              {t.imitateSegmentToggleDesc}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={imitateConfig.segmentByPhrase}
                            onChange={(e) =>
                              updateImitateConfig({ segmentByPhrase: e.target.checked })
                            }
                            className="accent-[var(--color-secondary)] w-5 h-5 cursor-pointer shrink-0 mt-0.5"
                          />
                        </label>
                      </div>

                      {/* Merged Microphone Engine */}
                      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]/50" data-coach-id="ms-mic-engine">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.micEngineLabel}</span>
                          <HelpTrigger id="ms-mic-engine" />
                        </span>
                        <button
                          type="button"
                          onClick={() => switchMicEngine('browser')}
                          className={cn(
                            'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                            micEngine === 'browser'
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                              : 'liquid-inner-card'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'text-xs font-bold flex items-center gap-1.5',
                                micEngine === 'browser'
                                  ? 'text-[var(--color-primary)]'
                                  : 'text-[var(--color-on-surface)]'
                              )}
                            >
                              <Mic size={14} className="shrink-0" />
                              <span>{t.micEngineBrowser}</span>
                            </span>
                            {micEngine === 'browser' && (
                              <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                            {t.micEngineBrowserDesc}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => switchMicEngine('direct')}
                          className={cn(
                            'p-3 rounded-3xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                            micEngine === 'direct'
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                              : 'liquid-inner-card'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'text-xs font-bold flex items-center gap-1.5',
                                micEngine === 'direct'
                                  ? 'text-[var(--color-primary)]'
                                  : 'text-[var(--color-on-surface)]'
                              )}
                            >
                              <VolumeX size={14} className="shrink-0" />
                              <span>{t.micEngineDirect}</span>
                            </span>
                            {micEngine === 'direct' && (
                              <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                            {t.micEngineDirectDesc}
                          </span>
                        </button>

                        {micEngine === 'direct' && (
                          <div>
                            {directModelState === 'ready' ? (
                              <div className="px-3.5 py-2 rounded-full bg-[var(--color-primary-dim)]/30 text-[var(--color-primary)] text-[11px] font-semibold flex items-center gap-1.5">
                                <Check size={13} className="shrink-0" />
                                <span>{t.directMicReadyBadge}</span>
                              </div>
                            ) : directModelState === 'loading' ? (
                              <div className="px-3.5 py-2.5 rounded-3xl liquid-inner-card flex flex-col gap-1.5">
                                <div className="flex items-center justify-between text-[11px] text-[var(--color-on-surface)]">
                                  <span className="flex items-center gap-1.5">
                                    <Loader2 size={12} className="animate-spin text-[var(--color-primary)]" />
                                    <span>{t.directMicLoading}</span>
                                  </span>
                                  <span className="font-bold text-[var(--color-primary)] tabular-nums">
                                    {directLoadProgress}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-variant)] overflow-hidden">
                                  <div
                                    className="h-full bg-[var(--color-primary)] transition-all duration-300"
                                    style={{ width: `${directLoadProgress}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={preloadDirectModel}
                                className="w-full min-h-[38px] px-3.5 py-1 rounded-full bg-[var(--color-primary-dim)]/35 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold hover:bg-[var(--color-primary-dim)]/55 transition-colors cursor-pointer"
                              >
                                {t.directMicPreloadBtn}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Merged Voice Commands */}
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--glass-border)]/50">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                          {t.voiceTriggersTitle}
                        </span>
                        <label data-coach-id="ms-voice-sadaqallah" className="flex items-start justify-between gap-2 cursor-pointer min-h-[38px]">
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                              <span>{t.voiceCloseSadaqallahLabel}</span>
                              <HelpTrigger id="ms-voice-sadaqallah" />
                            </span>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                              {t.voiceCloseSadaqallahDesc}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={autoCloseOnSadaqallah}
                            onChange={(e) =>
                              updateSettings({ autoCloseOnSadaqallah: e.target.checked })
                            }
                            className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0 mt-0.5"
                          />
                        </label>
                        <label data-coach-id="ms-voice-basmala" className="flex items-start justify-between gap-2 cursor-pointer min-h-[38px]">
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5">
                              <span>{t.voiceOpenBasmalaLabel}</span>
                              <HelpTrigger id="ms-voice-basmala" />
                            </span>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                              {t.voiceOpenBasmalaDesc}
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={autoOpenOnBasmala}
                            onChange={(e) =>
                              updateSettings({ autoOpenOnBasmala: e.target.checked })
                            }
                            className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0 mt-0.5"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. RECITERS, TAFSIR LIBRARY, AI VOICE & ADVANCED LISTEN REPEAT */}
              {(openSettingsGroup === null || openSettingsGroup === 'audio') && (
                <div className="liquid-inner-card rounded-3xl overflow-hidden">
                  <button
                    type="button"
                    data-coach-id="ms-cat-audio"
                    onClick={() =>
                      setOpenSettingsGroup((g) => (g === 'audio' ? null : 'audio'))
                    }
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-start cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <span>{t.settingsCatAudio}</span>
                      <HelpTrigger id="ms-cat-audio" />
                    </span>
                    {openSettingsGroup === 'audio' ? (
                      <Minimize2 size={15} className="text-[var(--color-primary)] shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-[var(--color-on-surface-variant)] shrink-0" />
                    )}
                  </button>
                  {openSettingsGroup === 'audio' && (
                    <div className="px-4 pb-4 pt-3 space-y-4 border-t border-[var(--glass-border)]/50">
                      {/* AI Reader Voice Gender */}
                      <div className="flex flex-col gap-1.5" data-coach-id="ms-ai-gender">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <Volume2 size={13} />
                          <span>{t.aiVoiceGenderLabel}</span>
                          <HelpTrigger id="ms-ai-gender" />
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSettings({ aiVoiceGender: 'male' })}
                            className={cn(
                              'min-h-[36px] px-3 rounded-full border text-xs font-semibold cursor-pointer',
                              aiVoiceGender === 'male'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.aiVoiceMale}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ aiVoiceGender: 'female' })}
                            className={cn(
                              'min-h-[36px] px-3 rounded-full border text-xs font-semibold cursor-pointer',
                              aiVoiceGender === 'female'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] font-bold'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.aiVoiceFemale}
                          </button>
                        </div>
                      </div>

                      {/* Reciter Search + Offline Audio Cache for Current Surah */}
                      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]/50" data-coach-id="ms-reciter-search">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                            <span>{t.reciterLabel}</span>
                            <HelpTrigger id="ms-reciter-search" />
                          </span>
                          <span className="text-[10px] text-[var(--color-on-surface-variant)] tabular-nums">
                            {recitersPool.length} {t.reciterCountTotal}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder={t.searchReciter}
                            value={reciterSearch}
                            onChange={(e) => setReciterSearch(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') runGlobalReciterLookup(reciterSearch, true);
                            }}
                            className="flex-1 min-h-[38px] liquid-inner-card rounded-full px-3.5 py-1 text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => runGlobalReciterLookup(reciterSearch, true)}
                            className="min-h-[38px] min-w-[38px] px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer shrink-0 flex items-center justify-center"
                          >
                            <Search size={14} />
                          </button>
                        </div>
                        {searchingGlobalReciters && (
                          <span className="text-[11px] text-[var(--color-secondary)]">
                            {t.searchingGlobalReciters}
                          </span>
                        )}
                        <div className="max-h-44 overflow-y-auto rounded-2xl border border-[var(--glass-border)] bg-[var(--color-surface)]/55">
                          {filteredReciters.length === 0 && globalSearchResults.length === 0 ? (
                            <div className="p-3 text-xs text-[var(--color-on-surface-variant)] text-center">
                              {searchingGlobalReciters ? t.searchingGlobalReciters : t.reciterNotFound}
                            </div>
                          ) : (
                            <>
                              {filteredReciters.map((r) => (
                                <div
                                  key={r.id}
                                  className="w-full min-h-[44px] px-3.5 py-1.5 hover:bg-[var(--color-surface-variant)]/45 transition-colors flex items-center justify-between gap-2 border-b border-[var(--glass-border)]/40"
                                >
                                  <button
                                    type="button"
                                    onClick={() => selectReciterItem(r, false, false)}
                                    className="flex-1 text-start flex flex-col min-w-0 cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          'text-xs truncate',
                                          r.id === selectedReciterId
                                            ? 'text-[var(--color-primary)] font-bold'
                                            : 'text-[var(--color-on-surface)]'
                                        )}
                                      >
                                        {language === 'ar' ? r.nameAr : r.nameEn}
                                      </span>
                                      {r.isCustom && (
                                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] text-[9px] font-bold shrink-0">
                                          {t.reciterAutoAddedBadge}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-[var(--color-on-surface-variant)]">
                                      {language === 'ar' ? r.countryAr : r.countryEn} ·{' '}
                                      {r.audioType === 'ayah'
                                        ? t.ayahByAyahBadge
                                        : r.mp3ReadId
                                        ? t.timedAyahBadge
                                        : t.fullSurahBadge}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {r.id === selectedReciterId && (
                                      <Check size={15} className="text-[var(--color-primary)] shrink-0" />
                                    )}
                                    {r.isCustom && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCustomReciter(r.id)}
                                        aria-label={t.reciterRemoveCustomBtn}
                                        className="p-1 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {reciterSearch.trim().length >= 2 && globalSearchResults.length > 0 && (
                                <>
                                  <div className="px-3.5 py-1.5 bg-[var(--color-primary-dim)]/30 text-[10px] font-bold text-[var(--color-primary)] border-b border-[var(--glass-border)]/40">
                                    {t.reciterGlobalPickHint}
                                  </div>
                                  {globalSearchResults.map((r) => (
                                    <button
                                      key={r.id}
                                      type="button"
                                      onClick={() => selectReciterItem(r, true, false)}
                                      className="w-full min-h-[44px] text-start px-3.5 py-1.5 hover:bg-[var(--color-primary-dim)]/25 transition-colors flex items-center justify-between border-b border-[var(--glass-border)]/40 cursor-pointer"
                                    >
                                      <div className="flex flex-col min-w-0">
                                        <span className="text-xs text-[var(--color-on-surface)] truncate">
                                          {language === 'ar' ? r.nameAr : r.nameEn}
                                        </span>
                                        <span className="text-[10px] text-[var(--color-on-surface-variant)]">
                                          {language === 'ar' ? r.countryAr : r.countryEn}
                                        </span>
                                      </div>
                                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] font-bold shrink-0">
                                        + {t.reciterAddBtn}
                                      </span>
                                    </button>
                                  ))}
                                </>
                              )}
                            </>
                          )}
                        </div>

                        {surah && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={Boolean(downloadingReciterId)}
                              onClick={() => handleDownloadReciterOffline(selectedReciter, surah.number)}
                              className="flex-1 min-h-[36px] px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Download size={13} />
                              <span>{t.reciterDownloadSurahBtn}</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(downloadingReciterId)}
                              onClick={() => handleExportReciterMp3(selectedReciter, surah.number)}
                              className="min-h-[36px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/50 text-[var(--color-secondary)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <FileAudio size={13} />
                              <span>{t.reciterExportMp3Btn}</span>
                            </button>
                            {downloadedSurahsSet.has(surah.number) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReciterCache(selectedReciter, surah.number)}
                                aria-label={t.reciterDeleteCacheBtn}
                                className="min-h-[36px] min-w-[36px] rounded-full liquid-inner-card text-[var(--color-error)] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Global Tafsir Book Library */}
                      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]/50" data-coach-id="ms-tafsir-search">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                            <span>{t.tafsirBookLabel}</span>
                            <HelpTrigger id="ms-tafsir-search" />
                          </span>
                          <span className="text-[10px] text-[var(--color-on-surface-variant)] tabular-nums">
                            {tafsirsPool.length} {t.tafsirCountTotal}
                          </span>
                        </div>
                        <div className="px-3 py-1.5 rounded-full bg-[var(--color-primary-dim)]/30 border border-[var(--color-primary)]/40 text-xs font-bold text-[var(--color-primary)] flex items-center justify-between gap-2">
                          <span className="truncate">
                            {language === 'ar' ? activeTafsirBook.nameAr : activeTafsirBook.nameEn}
                          </span>
                          <BookMarked size={14} className="shrink-0" />
                        </div>
                        <input
                          type="text"
                          placeholder={t.tafsirSearchPlaceholder}
                          value={tafsirSearch}
                          onChange={(e) => setTafsirSearch(e.target.value)}
                          className="w-full min-h-[36px] liquid-inner-card rounded-full px-3.5 py-1 text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                        />
                        {searchingGlobalTafsirs && (
                          <span className="text-[11px] text-[var(--color-secondary)]">
                            {t.tafsirLoading}
                          </span>
                        )}
                        <div className="max-h-40 overflow-y-auto rounded-2xl border border-[var(--glass-border)] bg-[var(--color-surface)]/55">
                          {filteredTafsirs.length === 0 && globalTafsirResults.length === 0 ? (
                            <div className="p-3 text-xs text-[var(--color-on-surface-variant)] text-center">
                              {t.tafsirNotFound}
                            </div>
                          ) : (
                            <>
                              {filteredTafsirs.map((bk) => (
                                <div
                                  key={bk.id}
                                  className="w-full min-h-[42px] px-3.5 py-1.5 hover:bg-[var(--color-surface-variant)]/45 transition-colors flex items-center justify-between gap-2 border-b border-[var(--glass-border)]/40"
                                >
                                  <button
                                    type="button"
                                    onClick={() => selectTafsirBookItem(bk, false)}
                                    className="flex-1 text-start flex flex-col min-w-0 cursor-pointer"
                                  >
                                    <span
                                      className={cn(
                                        'text-xs truncate',
                                        bk.id === selectedTafsirId
                                          ? 'text-[var(--color-primary)] font-bold'
                                          : 'text-[var(--color-on-surface)]'
                                      )}
                                    >
                                      {language === 'ar' ? bk.nameAr : bk.nameEn}
                                    </span>
                                    <span className="text-[10px] text-[var(--color-on-surface-variant)] truncate">
                                      {language === 'ar' ? bk.authorAr : bk.authorEn}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {bk.id === selectedTafsirId && (
                                      <Check size={14} className="text-[var(--color-primary)]" />
                                    )}
                                    {bk.isCustom && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCustomTafsir(bk.id)}
                                        className="p-1 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {tafsirSearch.trim().length >= 2 && globalTafsirResults.length > 0 && (
                                <>
                                  <div className="px-3.5 py-1.5 bg-[var(--color-primary-dim)]/30 text-[10px] font-bold text-[var(--color-primary)] border-b border-[var(--glass-border)]/40">
                                    {t.tafsirGlobalPickHint}
                                  </div>
                                  {globalTafsirResults.map((bk) => (
                                    <button
                                      key={bk.id}
                                      type="button"
                                      onClick={() => selectTafsirBookItem(bk, true)}
                                      className="w-full min-h-[42px] text-start px-3.5 py-1.5 hover:bg-[var(--color-primary-dim)]/25 transition-colors flex items-center justify-between gap-2 border-b border-[var(--glass-border)]/40 cursor-pointer"
                                    >
                                      <div className="flex flex-col min-w-0">
                                        <span className="text-xs text-[var(--color-on-surface)] truncate">
                                          {language === 'ar' ? bk.nameAr : bk.nameEn}
                                        </span>
                                        <span className="text-[10px] text-[var(--color-on-surface-variant)] truncate">
                                          {language === 'ar' ? bk.authorAr : bk.authorEn}
                                        </span>
                                      </div>
                                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] font-bold shrink-0">
                                        + {t.reciterAddBtn}
                                      </span>
                                    </button>
                                  ))}
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Merged Advanced Listen Repeat & Ayah Range */}
                      <div className="flex flex-col gap-3 pt-2 border-t border-[var(--glass-border)]/50" data-coach-id="ms-listen-range">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                            <span>{t.listenSurahLabel}</span>
                            <HelpTrigger id="ms-listen-range" />
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateListenConfig({
                                targetSurah: null,
                                fromAyah: null,
                                toAyah: null,
                                autoScope: 'surah',
                                ayahRepeat: 1,
                                surahRepeat: 1,
                              })
                            }
                            className="px-2.5 py-1 rounded-full border border-[var(--glass-border)] text-[10px] font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            {t.listenResetRangeBtn}
                          </button>
                        </div>

                        <select
                          value={listenConfig.targetSurah ?? ''}
                          onChange={(e) => {
                            const v = e.target.value ? Number(e.target.value) : null;
                            updateListenConfig({ targetSurah: v, fromAyah: null, toAyah: null });
                          }}
                          className="min-h-[38px] liquid-inner-card rounded-full px-3.5 text-xs text-[var(--color-on-surface)] outline-none"
                        >
                          <option value="">{t.listenSurahAutoCurrent}</option>
                          {surahsList.map((s) => (
                            <option key={s.number} value={s.number}>
                              {s.number}. {s.name} ({s.numberOfAyahs})
                            </option>
                          ))}
                        </select>

                        <div className="grid grid-cols-1 gap-1">
                          <button
                            type="button"
                            onClick={() => updateListenConfig({ autoScope: 'surah' })}
                            className={cn(
                              'min-h-[34px] px-3 rounded-full border text-[11px] font-semibold text-start cursor-pointer',
                              listenConfig.autoScope === 'surah'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.listenScopeSurah}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateListenConfig({ autoScope: 'page' })}
                            className={cn(
                              'min-h-[34px] px-3 rounded-full border text-[11px] font-semibold text-start cursor-pointer',
                              listenConfig.autoScope === 'page'
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.listenScopePage}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {t.listenFromAyahLabel}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={286}
                              placeholder={t.listenAutoPlaceholder}
                              value={listenConfig.fromAyah ?? ''}
                              onChange={(e) =>
                                updateListenConfig({
                                  fromAyah: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                                })
                              }
                              className="min-h-[36px] liquid-inner-card rounded-full px-3 text-xs text-[var(--color-on-surface)] text-center outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {t.listenToAyahLabel}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={286}
                              placeholder={t.listenAutoPlaceholder}
                              value={listenConfig.toAyah ?? ''}
                              onChange={(e) =>
                                updateListenConfig({
                                  toAyah: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                                })
                              }
                              className="min-h-[36px] liquid-inner-card rounded-full px-3 text-xs text-[var(--color-on-surface)] text-center outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {t.listenAyahRepeatLabel}
                            </label>
                            <select
                              value={listenConfig.ayahRepeat}
                              onChange={(e) =>
                                updateListenConfig({ ayahRepeat: Number(e.target.value) })
                              }
                              className="min-h-[36px] liquid-inner-card rounded-full px-3 text-xs text-[var(--color-on-surface)] outline-none"
                            >
                              {Array.from({ length: 20 }, (_, idx) => idx + 1).map((n) => (
                                <option key={n} value={n}>
                                  {n}×
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {t.listenSurahRepeatLabel}
                            </label>
                            <select
                              value={listenConfig.surahRepeat}
                              onChange={(e) =>
                                updateListenConfig({ surahRepeat: Number(e.target.value) })
                              }
                              className="min-h-[36px] liquid-inner-card rounded-full px-3 text-xs text-[var(--color-on-surface)] outline-none"
                            >
                              {Array.from({ length: 20 }, (_, idx) => idx + 1).map((n) => (
                                <option key={n} value={n}>
                                  {n}×
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleStartListenConfigured}
                          className="w-full min-h-[40px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
                        >
                          <Play size={14} fill="currentColor" />
                          <span>{t.listenStartNowBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. DOWNLOADS CENTER, OFFLINE EDITIONS & ABOUT APP */}
              {(openSettingsGroup === null || openSettingsGroup === 'downloads') && (
                <div className="liquid-inner-card rounded-3xl overflow-hidden">
                  <button
                    type="button"
                    data-coach-id="ms-cat-downloads"
                    onClick={() =>
                      setOpenSettingsGroup((g) => (g === 'downloads' ? null : 'downloads'))
                    }
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-start cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <span>{t.settingsCatDownloads}</span>
                      <HelpTrigger id="ms-cat-downloads" />
                    </span>
                    {openSettingsGroup === 'downloads' ? (
                      <Minimize2 size={15} className="text-[var(--color-primary)] shrink-0" />
                    ) : (
                      <ChevronDown size={16} className="text-[var(--color-on-surface-variant)] shrink-0" />
                    )}
                  </button>
                  {openSettingsGroup === 'downloads' && (
                    <div className="px-4 pb-4 pt-3 space-y-4 border-t border-[var(--glass-border)]/50">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                          <span>{t.settingsCatDownloads}</span>
                          <HelpTrigger id="ms-downloads-grid" />
                        </span>
                      </div>
                      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2" data-coach-id="ms-downloads-grid">
                        {surah && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(bundleExportLabel)}
                              onClick={() =>
                                runBundleExportTask(t.downloadSurahPdfBtn, (onP, sig) =>
                                  exportSurahPdf(surah, theme, onP, sig)
                                )
                              }
                              className="min-h-[42px] px-3 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <FileText size={13} className="shrink-0" />
                              <span className="truncate">{t.downloadSurahPdfBtn}</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(bundleExportLabel)}
                              onClick={() =>
                                runBundleExportTask(t.downloadSurahZipBtn, (onP, sig) =>
                                  exportSurahImagesZip(surah, theme, onP, sig)
                                )
                              }
                              className="min-h-[42px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/40 text-[var(--color-secondary)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Archive size={13} className="shrink-0" />
                              <span className="truncate">{t.downloadSurahZipBtn}</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(bundleExportLabel)}
                          onClick={() =>
                            runBundleExportTask(t.downloadFullQuranPdfBtn, (onP, sig) =>
                              exportFullQuranPdf(theme, onP, sig)
                            )
                          }
                          className="min-h-[42px] px-3 rounded-full liquid-inner-card text-[var(--color-on-surface)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileText size={13} className="shrink-0" />
                          <span className="truncate">{t.downloadFullQuranPdfBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(bundleExportLabel)}
                          onClick={() =>
                            runBundleExportTask(t.downloadFullQuranZipBtn, (onP, sig) =>
                              exportFullQuranImagesZip(theme, onP, sig)
                            )
                          }
                          className="min-h-[42px] px-3 rounded-full liquid-inner-card text-[var(--color-on-surface)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Image size={13} className="shrink-0" />
                          <span className="truncate">{t.downloadFullQuranZipBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(bundleExportLabel)}
                          onClick={() =>
                            runBundleExportTask(t.downloadFullReciterOfflineBtn, (onP, sig) =>
                              downloadFullQuranAudioOfflineForReciter(selectedReciter, onP, sig)
                            )
                          }
                          className="min-[380px]:col-span-2 min-h-[42px] px-3 rounded-full bg-[var(--color-primary-dim)]/35 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <HardDriveDownload size={13} className="shrink-0" />
                          <span className="truncate">{t.downloadFullReciterOfflineBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(bundleExportLabel)}
                          onClick={() =>
                            runBundleExportTask(t.downloadFullReciterZipBtn, (onP, sig) =>
                              exportFullQuranReciterZipToDevice(selectedReciter, onP, sig)
                            )
                          }
                          className="min-[380px]:col-span-2 min-h-[42px] px-3 rounded-full bg-[var(--color-secondary)]/15 border border-[var(--color-secondary)]/40 text-[var(--color-secondary)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileAudio size={13} className="shrink-0" />
                          <span className="truncate">{t.downloadFullReciterZipBtn}</span>
                        </button>
                      </div>

                      {/* Standalone Offline HTML Editions (Full 114 vs Lite Mobile) */}
                      <div className="space-y-2 pt-2 border-t border-[var(--glass-border)]/50">
                        <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                          {t.offlineCardTitle}
                        </span>
                        <div className="grid grid-cols-1 gap-2">
                          <button
                            type="button"
                            disabled={Boolean(exportingOfflineEdition)}
                            onClick={() => void handleExportOfflineHtml('full')}
                            className="p-3 rounded-3xl bg-[var(--color-primary)] text-[var(--color-surface)] text-start flex flex-col gap-0.5 cursor-pointer hover:brightness-110 disabled:opacity-60"
                          >
                            <span className="text-xs font-bold flex items-center gap-1.5">
                              <Download size={13} className="shrink-0" />
                              <span>
                                {exportingOfflineEdition === 'full'
                                  ? t.downloadingOffline
                                  : t.downloadOfflineFullBtn}
                              </span>
                            </span>
                            <span className="text-[10px] opacity-85 leading-relaxed">
                              {t.downloadOfflineFullDesc}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(exportingOfflineEdition)}
                            onClick={() => {
                              setShowSettings(false);
                              setShowLiteCustomizer(true);
                            }}
                            className="p-3 rounded-3xl liquid-inner-card border-[var(--color-secondary)]/45 text-[var(--color-on-surface)] text-start flex flex-col gap-0.5 cursor-pointer hover:border-[var(--color-primary)] disabled:opacity-60"
                          >
                            <span className="text-xs font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                              <Download size={13} className="shrink-0" />
                              <span>
                                {exportingOfflineEdition === 'lite'
                                  ? t.downloadingOffline
                                  : t.downloadOfflineLiteBtn}
                              </span>
                            </span>
                            <span className="text-[10px] text-[var(--color-on-surface-variant)] leading-relaxed">
                              {t.downloadOfflineLiteDesc}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Interactive '?' Guides Restore, Voice Narration & Optional Quran Tube Toggle */}
                      <div
                        data-coach-id="ms-guides-restore"
                        className="p-3 rounded-3xl liquid-inner-card space-y-2.5 border-t border-[var(--glass-border)]/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                            <HelpCircle size={13} />
                            <span>{t.settingsGuideSectionTitle}</span>
                          </span>
                          <HelpTrigger id="ms-guides-restore" />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ showHelpTriggers: !showHelpTriggers })
                            }
                            className={cn(
                              'min-h-[36px] px-2.5 rounded-full border text-[10px] font-bold cursor-pointer truncate',
                              showHelpTriggers
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            ? : {showHelpTriggers ? 'ON' : 'OFF'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ guideVoiceEnabled: !guideVoiceEnabled })
                            }
                            className={cn(
                              'min-h-[36px] px-2.5 rounded-full border text-[10px] font-bold cursor-pointer truncate',
                              guideVoiceEnabled
                                ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/16 text-[var(--color-secondary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {t.spotlightListenVoice}: {guideVoiceEnabled ? 'ON' : 'OFF'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={restoreAllGuides}
                            className="flex-1 min-h-[38px] px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <RotateCcw size={12} />
                            <span>
                              {t.guideRestoreAllBtn} ({dismissedGuideIds.length})
                            </span>
                          </button>
                          {onOpenGuideCenter && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowSettings(false);
                                onOpenGuideCenter();
                              }}
                              className="min-h-[38px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-secondary)] cursor-pointer"
                            >
                              {t.homeGuideBtn}
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        data-coach-id="ms-tube-toggle"
                        className="p-3 rounded-3xl liquid-inner-card flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                            <PlaySquare size={13} />
                            <span className="truncate">{t.settingsShowTubeLabel}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({ showIslamicTubeTab: !showIslamicTubeTab })
                            }
                            className={cn(
                              'min-h-[34px] px-3 rounded-full border text-[11px] font-bold cursor-pointer',
                              showIslamicTubeTab
                                ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {showIslamicTubeTab ? 'ON' : 'OFF'}
                          </button>
                          <HelpTrigger id="ms-tube-toggle" />
                        </div>
                      </div>

                      <div
                        data-coach-id="ms-radio-toggle"
                        className="p-3 rounded-3xl liquid-inner-card flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                            <Radio size={13} />
                            <span className="truncate">{t.settingsShowRadioLabel}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateSettings({ showRadioTab: !showRadioTab })}
                            className={cn(
                              'min-h-[34px] px-3 rounded-full border text-[11px] font-bold cursor-pointer',
                              showRadioTab
                                ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                                : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                            )}
                          >
                            {showRadioTab ? 'ON' : 'OFF'}
                          </button>
                          <HelpTrigger id="ms-radio-toggle" />
                        </div>
                      </div>

                      {/* About Program & Usage Guide Trigger */}
                      <button
                        type="button"
                        data-coach-id="ms-about-btn"
                        onClick={() => {
                          setShowSettings(false);
                          setShowAboutModal(true);
                        }}
                        className="w-full min-h-[44px] px-4 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110"
                      >
                        <Info size={15} className="shrink-0" />
                        <span>{t.aboutAppBtn}</span>
                        <HelpTrigger id="ms-about-btn" />
                      </button>

                      {/* Discreet Access Code */}
                      <div data-coach-id="ms-access-code" className="flex items-center gap-1.5 pt-2 border-t border-[var(--glass-border)]/50">
                        <KeyRound size={13} className="text-[var(--color-on-surface-variant)] shrink-0" />
                        <input
                          type="text"
                          value={accessCodeInput}
                          onChange={(e) => setAccessCodeInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleApplyAccessCode();
                          }}
                          placeholder={t.accessCodePlaceholder}
                          aria-label={t.accessCodeLabel}
                          className="flex-1 min-w-0 min-h-[34px] liquid-inner-card rounded-full px-3 text-[11px] text-[var(--color-on-surface)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyAccessCode}
                          className="min-h-[34px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] cursor-pointer"
                        >
                          {t.accessCodeApplyBtn}
                        </button>
                        <HelpTrigger id="ms-access-code" />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
      )}

      {/* Global Reciter Browser, Offline Download & MP3 Export Modal */}
      {showReciterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-lg max-h-[88dvh] flex flex-col gap-3 sm:gap-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-[var(--color-on-surface)]">
                  {t.reciterBrowserTitle}
                </h3>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                  {t.reciterBrowserSubtitle}
                </p>
              </div>
              <button
                onClick={() => setShowReciterModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2" data-coach-id="modal-reciter-search">
              <input
                type="text"
                autoFocus
                placeholder={t.searchReciter}
                value={reciterSearch}
                onChange={(e) => setReciterSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') runGlobalReciterLookup(reciterSearch, true);
                }}
                className="flex-1 min-w-0 min-h-[44px] liquid-inner-card rounded-full px-4 text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
              />
              <button
                type="button"
                onClick={toggleReciterVoiceSearch}
                title={t.reciterVoiceHint}
                aria-label={t.reciterVoiceHint}
                className={cn(
                  'min-h-[44px] min-w-[44px] rounded-full border flex items-center justify-center cursor-pointer shrink-0',
                  reciterVoiceListening
                    ? 'bg-[var(--color-error-dim)] border-[var(--color-error)] text-[var(--color-error)]'
                    : 'liquid-inner-card text-[var(--color-primary)]'
                )}
              >
                {reciterVoiceListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <button
                type="button"
                onClick={() => runGlobalReciterLookup(reciterSearch, true)}
                className="min-h-[44px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles size={15} />
                <span>{t.reciterFetchBtn}</span>
              </button>
              <HelpTrigger id="modal-reciter-search" />
            </div>

            {downloadingReciterId && downloadProgress && (
              <div className="px-3.5 py-2.5 rounded-3xl liquid-inner-card flex flex-col gap-1.5">
                <div className="flex justify-between text-xs font-bold text-[var(--color-primary)] tabular-nums">
                  <span>{t.reciterDownloadSurahBtn}</span>
                  <span>
                    {downloadProgress.percent}% ({downloadProgress.completedUnits}/
                    {downloadProgress.totalUnits})
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-variant)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all duration-200"
                    style={{ width: `${downloadProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-[var(--color-on-surface-variant)]">
              <span>
                {searchingGlobalReciters
                  ? t.searchingGlobalReciters
                  : `${filteredReciters.length} / ${recitersPool.length} ${t.reciterCountTotal}`}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto rounded-3xl border border-[var(--glass-border)] bg-[var(--color-surface)]/55">
              {filteredReciters.length === 0 && globalSearchResults.length === 0 ? (
                <div className="p-6 text-center text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
                  {searchingGlobalReciters
                    ? t.searchingGlobalReciters
                    : reciterSearchAttempted
                    ? t.reciterNotFound
                    : t.reciterNotFound}
                </div>
              ) : (
                <>
                  {filteredReciters.map((r) => {
                    const isCached = Boolean(reciterSurahCachedMap[r.id]);
                    return (
                      <div
                        key={r.id}
                        className="w-full px-4 py-3 hover:bg-[var(--color-surface-variant)]/45 transition-colors flex flex-col gap-2 border-b border-[var(--glass-border)]/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => selectReciterItem(r, false, true)}
                            className="flex-1 text-start flex flex-col min-w-0 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  'text-sm truncate',
                                  r.id === selectedReciterId
                                    ? 'text-[var(--color-primary)] font-bold'
                                    : 'text-[var(--color-on-surface)]'
                                )}
                              >
                                {language === 'ar' ? r.nameAr : r.nameEn}
                              </span>
                              {r.isCustom && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] text-[10px] font-bold shrink-0">
                                  {t.reciterAutoAddedBadge}
                                </span>
                              )}
                              {isCached && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-dim)] text-[var(--color-primary)] text-[10px] font-bold shrink-0">
                                  {t.reciterDownloadedBadge}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {language === 'ar' ? r.countryAr : r.countryEn} ·{' '}
                              {r.audioType === 'ayah'
                                ? t.ayahByAyahBadge
                                : r.mp3ReadId
                                ? t.timedAyahBadge
                                : t.fullSurahBadge}
                              {(!r.availableSurahs || r.availableSurahs.length === 0) &&
                              !r.isUserVoice
                                ? ` · ${t.reciterAllSurahsBadge}`
                                : ''}
                            </span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {r.id === selectedReciterId && (
                              <Check size={18} className="text-[var(--color-primary)] shrink-0" />
                            )}
                            {r.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomReciter(r.id)}
                                aria-label={t.reciterRemoveCustomBtn}
                                title={t.reciterRemoveCustomBtn}
                                className="p-1.5 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>

                        {surah && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={Boolean(downloadingReciterId)}
                              onClick={() => handleDownloadReciterOffline(r, surah.number)}
                              className="min-h-[32px] px-3 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Download size={12} />
                              <span>{t.reciterDownloadSurahBtn}</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(downloadingReciterId)}
                              onClick={() => handleExportReciterMp3(r, surah.number)}
                              className="min-h-[32px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/40 text-[var(--color-secondary)] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <FileAudio size={12} />
                              <span>{t.reciterExportMp3Btn}</span>
                            </button>
                            {isCached && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReciterCache(r, surah.number)}
                                className="min-h-[32px] px-2.5 rounded-full liquid-inner-card text-[var(--color-error)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={12} />
                                <span>{t.reciterDeleteCacheBtn}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {reciterSearch.trim().length >= 2 && globalSearchResults.length > 0 && (
                    <>
                      <div className="px-4 py-2 bg-[var(--color-primary-dim)]/30 text-xs font-bold text-[var(--color-primary)] border-b border-[var(--glass-border)]/40">
                        {t.reciterGlobalPickHint}
                      </div>
                      {globalSearchResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => selectReciterItem(r, true, true)}
                          className="w-full min-h-[56px] text-start px-4 py-2.5 hover:bg-[var(--color-primary-dim)]/25 transition-colors flex items-center justify-between gap-2 border-b border-[var(--glass-border)]/40 cursor-pointer"
                        >
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm text-[var(--color-on-surface)] truncate">
                              {language === 'ar' ? r.nameAr : r.nameEn}
                            </span>
                            <span className="text-[11px] text-[var(--color-on-surface-variant)]">
                              {language === 'ar' ? r.countryAr : r.countryEn} ·{' '}
                              {r.audioType === 'ayah'
                                ? t.ayahByAyahBadge
                                : r.mp3ReadId
                                ? t.timedAyahBadge
                                : t.fullSurahBadge}
                            </span>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold shrink-0">
                            + {t.reciterAddBtn}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Tafsir Book & Full/Concise Viewer Modal */}
      {showTafsirModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-xl max-h-[88dvh] overflow-y-auto flex flex-col gap-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--color-primary)] min-w-0">
                <BookMarked size={19} className="shrink-0" />
                <h3 className="text-base sm:text-lg font-bold truncate">{t.tafsirModalTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTafsirModal(false);
                  setShowTafsirBookPicker(false);
                }}
                className="min-h-[38px] min-w-[38px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            {/* Active Tafsir Book Pill + Change Book Drawer Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 liquid-inner-card px-3.5 py-2 rounded-full">
              <span className="text-xs font-bold text-[var(--color-primary)] truncate">
                {language === 'ar' ? activeTafsirBook.nameAr : activeTafsirBook.nameEn}
              </span>
              <button
                type="button"
                onClick={() => setShowTafsirBookPicker((v) => !v)}
                className="px-3 py-1 rounded-full bg-[var(--color-primary-dim)]/50 text-[var(--color-primary)] text-[11px] font-bold cursor-pointer shrink-0"
              >
                {t.tafsirChangeBookBtn}
              </button>
            </div>

            {showTafsirBookPicker && (
              <div className="liquid-inner-card p-3 rounded-3xl flex flex-col gap-2">
                <input
                  type="text"
                  placeholder={t.tafsirSearchPlaceholder}
                  value={tafsirSearch}
                  onChange={(e) => setTafsirSearch(e.target.value)}
                  className="w-full min-h-[38px] liquid-inner-card rounded-full px-3.5 text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                />
                <div className="max-h-44 overflow-y-auto rounded-2xl border border-[var(--glass-border)] bg-[var(--color-surface)]/55">
                  {filteredTafsirs.map((bk) => (
                    <button
                      key={bk.id}
                      type="button"
                      onClick={() => selectTafsirBookItem(bk, false)}
                      className="w-full text-start px-3.5 py-2 hover:bg-[var(--color-surface-variant)]/45 border-b border-[var(--glass-border)]/40 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex flex-col min-w-0">
                        <span
                          className={cn(
                            'text-xs truncate',
                            bk.id === selectedTafsirId
                              ? 'text-[var(--color-primary)] font-bold'
                              : 'text-[var(--color-on-surface)]'
                          )}
                        >
                          {language === 'ar' ? bk.nameAr : bk.nameEn}
                        </span>
                        <span className="text-[10px] text-[var(--color-on-surface-variant)] truncate">
                          {language === 'ar' ? bk.authorAr : bk.authorEn}
                        </span>
                      </div>
                      {bk.id === selectedTafsirId && (
                        <Check size={14} className="text-[var(--color-primary)] shrink-0" />
                      )}
                    </button>
                  ))}
                  {tafsirSearch.trim().length >= 2 &&
                    globalTafsirResults.map((bk) => (
                      <button
                        key={bk.id}
                        type="button"
                        onClick={() => selectTafsirBookItem(bk, true)}
                        className="w-full text-start px-3.5 py-2 hover:bg-[var(--color-primary-dim)]/25 border-b border-[var(--glass-border)]/40 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs text-[var(--color-on-surface)] truncate">
                            {language === 'ar' ? bk.nameAr : bk.nameEn}
                          </span>
                          <span className="text-[10px] text-[var(--color-on-surface-variant)] truncate">
                            {language === 'ar' ? bk.authorAr : bk.authorEn}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] font-bold shrink-0">
                          + {t.reciterAddBtn}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Full Book vs Concise Summary (from SAME selected book) */}
            <div className="flex items-center gap-1.5">
              <div data-coach-id="modal-tafsir-mode" className="flex-1 grid grid-cols-2 gap-1.5 liquid-glass-pill p-1">
                <button
                  type="button"
                  onClick={() => setTafsirViewTab('full')}
                  className={cn(
                    'min-h-[36px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                    tafsirViewTab === 'full'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.tafsirFullTab}
                </button>
                <button
                  type="button"
                  onClick={() => setTafsirViewTab('concise')}
                  className={cn(
                    'min-h-[36px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                    tafsirViewTab === 'concise'
                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.tafsirConciseTab}
                </button>
              </div>
              <HelpTrigger id="modal-tafsir-mode" />
            </div>

            {tafsirLoading ? (
              <div className="py-10 flex flex-col items-center gap-3 text-xs text-[var(--color-on-surface-variant)]">
                <Loader2 size={24} className="animate-spin text-[var(--color-primary)]" />
                <span>{t.tafsirLoading}</span>
              </div>
            ) : !tafsirAyahMeta || !tafsirResult ? (
              <p className="text-sm text-[var(--color-error)] text-center py-6">{t.tafsirError}</p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="liquid-inner-card p-3.5 rounded-3xl text-center" dir="rtl" lang="ar">
                  <span className="block text-[11px] font-bold text-[var(--color-secondary)] mb-1.5">
                    {tafsirAyahMeta.surahName} · {t.ayahWord} {tafsirAyahMeta.ayahNum}
                  </span>
                  <p className="font-quran text-xl leading-loose text-[var(--color-on-surface)]">
                    {tafsirAyahMeta.ayahText}
                  </p>
                </div>

                {tafsirViewTab === 'concise' && (
                  <p className="text-[11px] text-[var(--color-secondary)] text-center font-semibold">
                    {t.tafsirConciseNote}
                  </p>
                )}

                <div className="liquid-inner-card p-4 rounded-3xl flex flex-col gap-2.5" dir="rtl" lang="ar">
                  <p className="text-sm sm:text-base leading-loose text-[var(--color-on-surface)] whitespace-pre-line">
                    {tafsirViewTab === 'concise'
                      ? tafsirResult.conciseText
                      : tafsirResult.fullText}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        toggleAiVoicePlayback(
                          `tafsir_${tafsirViewTab}`,
                          tafsirViewTab === 'concise'
                            ? tafsirResult.conciseText
                            : tafsirResult.fullText,
                          activeTafsirBook.language === 'en' ? 'en' : 'ar'
                        )
                      }
                      className="min-h-[36px] px-3.5 rounded-full bg-[var(--color-primary-dim)]/45 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {aiVoiceLoading && aiVoicePlayingKey === `tafsir_${tafsirViewTab}` ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : aiVoicePlayingKey === `tafsir_${tafsirViewTab}` ? (
                        <Square size={13} fill="currentColor" />
                      ) : (
                        <Volume2 size={14} />
                      )}
                      <span>
                        {aiVoiceLoading && aiVoicePlayingKey === `tafsir_${tafsirViewTab}`
                          ? t.aiLoadingVoice
                          : aiVoicePlayingKey === `tafsir_${tafsirViewTab}`
                          ? t.aiStopReadBtn
                          : t.aiReadAloudBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTafsirModal(false);
                        openTranslationModal('ayah', tafsirAyahMeta.ayahIndex);
                      }}
                      className="min-h-[36px] px-3.5 rounded-full liquid-inner-card text-[var(--color-secondary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Globe size={14} />
                      <span>{t.ctxTranslateAyahAction}</span>
                    </button>
                  </div>
                </div>

                {tafsirResult.englishTranslation && (
                  <div className="liquid-inner-card p-3.5 rounded-3xl flex flex-col gap-2" dir="ltr" lang="en">
                    <span className="block text-xs font-bold text-[var(--color-secondary)]">
                      {t.tafsirEnglishTitle}
                    </span>
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-on-surface-variant)]">
                      {tafsirResult.englishTranslation}
                    </p>
                    <div className="flex">
                      <button
                        type="button"
                        onClick={() =>
                          toggleAiVoicePlayback(
                            'tafsir_en',
                            tafsirResult.englishTranslation || '',
                            'en'
                          )
                        }
                        className="min-h-[32px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/40 text-[var(--color-secondary)] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {aiVoicePlayingKey === 'tafsir_en' ? (
                          <Square size={12} fill="currentColor" />
                        ) : (
                          <Volume2 size={13} />
                        )}
                        <span>
                          {aiVoicePlayingKey === 'tafsir_en'
                            ? t.aiStopReadBtn
                            : t.aiReadAloudBtn}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!surah || tafsirAyahMeta.ayahIndex <= 0}
                    onClick={() => openAyahTafsir(tafsirAyahMeta.ayahIndex - 1)}
                    className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] disabled:opacity-40 cursor-pointer"
                  >
                    {t.tafsirPrevAyah}
                  </button>
                  <button
                    type="button"
                    disabled={!surah || tafsirAyahMeta.ayahIndex >= surah.ayahs.length - 1}
                    onClick={() => openAyahTafsir(tafsirAyahMeta.ayahIndex + 1)}
                    className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] disabled:opacity-40 cursor-pointer"
                  >
                    {t.tafsirNextAyah}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => downloadAyahShareCard(tafsirAyahMeta.ayahIndex)}
                    className="min-h-[42px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
                  >
                    <Image size={15} />
                    <span>{t.shareCardBtnLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSingleAyahMp3(tafsirAyahMeta.ayahIndex)}
                    className="min-h-[42px] rounded-full liquid-inner-card border-[var(--color-secondary)]/50 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileAudio size={15} />
                    <span>{t.ctxDownloadAyahMp3}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Authentic Scholarly Quran Translation Modal (Arabic & English Only + AI Voice) */}
      {showTranslationModal && surah && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-xl max-h-[88dvh] overflow-y-auto flex flex-col gap-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--color-primary)] min-w-0">
                <Globe size={19} className="shrink-0" />
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {t.translationModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  translationAbortRef.current?.abort();
                  stopAiVoicePlayback();
                  setShowTranslationModal(false);
                }}
                className="min-h-[38px] min-w-[38px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-[11px] text-[var(--color-secondary)] font-semibold px-3 py-2 rounded-2xl bg-[var(--color-secondary)]/10 border border-[var(--color-secondary)]/30">
              {t.translationAuthenticNote}
            </p>

            {/* Target Language Selector (Arabic or English ONLY) */}
            <div data-coach-id="modal-trans-lang" className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
                <span>{t.translationTargetLangLabel}</span>
                <HelpTrigger id="modal-trans-lang" />
              </span>
              <div className="flex liquid-glass-pill p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setTranslationTargetLang('ar');
                    void loadTranslationEntries(translationModeTab, translationAyahIdx, 'ar');
                  }}
                  className={cn(
                    'min-h-[32px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                    translationTargetLang === 'ar'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.translationLangAr}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTranslationTargetLang('en');
                    void loadTranslationEntries(translationModeTab, translationAyahIdx, 'en');
                  }}
                  className={cn(
                    'min-h-[32px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                    translationTargetLang === 'en'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {t.translationLangEn}
                </button>
              </div>
            </div>

            {/* Single Ayah vs Full Surah Translation Tabs */}
            <div className="grid grid-cols-2 gap-1.5 liquid-glass-pill p-1">
              <button
                type="button"
                onClick={() => {
                  setTranslationModeTab('ayah');
                  void loadTranslationEntries('ayah', translationAyahIdx, translationTargetLang);
                }}
                className={cn(
                  'min-h-[36px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                  translationModeTab === 'ayah'
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                {t.translateAyahTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTranslationModeTab('surah');
                  void loadTranslationEntries('surah', translationAyahIdx, translationTargetLang);
                }}
                className={cn(
                  'min-h-[36px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors',
                  translationModeTab === 'surah'
                    ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                    : 'text-[var(--color-on-surface-variant)]'
                )}
              >
                {t.translateSurahTab}
              </button>
            </div>

            {translationLoading ? (
              <div className="py-8 flex flex-col items-center gap-3 text-xs text-[var(--color-on-surface-variant)]">
                <Loader2 size={24} className="animate-spin text-[var(--color-primary)]" />
                <span>{t.translatingProgress}</span>
                {translationProgress && translationProgress.total > 1 && (
                  <span className="font-bold text-[var(--color-primary)] tabular-nums">
                    {translationProgress.done} / {translationProgress.total}
                  </span>
                )}
              </div>
            ) : translationErrorMsg ? (
              <p className="text-sm text-[var(--color-error)] text-center py-6">
                {translationErrorMsg}
              </p>
            ) : translationModeTab === 'ayah' ? (
              (() => {
                const curAy = surah.ayahs[translationAyahIdx] || surah.ayahs[0];
                const trEntry = translationEntries.find(
                  (e) => e.numberInSurah === curAy?.numberInSurah
                );
                const trText = trEntry?.translation || '';
                return (
                  <div className="flex flex-col gap-3">
                    <div className="liquid-inner-card p-3.5 rounded-3xl text-center" dir="rtl" lang="ar">
                      <span className="block text-[11px] font-bold text-[var(--color-secondary)] mb-1.5">
                        {surah.name} · {t.ayahWord} {curAy?.numberInSurah}
                      </span>
                      <p className="font-quran text-xl leading-loose text-[var(--color-on-surface)]">
                        {curAy?.text}
                      </p>
                    </div>
                    <div
                      className="liquid-inner-card p-4 rounded-3xl flex flex-col gap-2.5"
                      dir={translationTargetLang === 'ar' ? 'rtl' : 'ltr'}
                      lang={translationTargetLang}
                    >
                      <p className="text-sm sm:text-base leading-relaxed text-[var(--color-on-surface)] whitespace-pre-line">
                        {trText}
                      </p>
                      {trText && (
                        <div className="flex">
                          <button
                            type="button"
                            onClick={() =>
                              toggleAiVoicePlayback('trans_single', trText, translationTargetLang)
                            }
                            className="min-h-[36px] px-3.5 rounded-full bg-[var(--color-primary-dim)]/45 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            {aiVoiceLoading && aiVoicePlayingKey === 'trans_single' ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : aiVoicePlayingKey === 'trans_single' ? (
                              <Square size={13} fill="currentColor" />
                            ) : (
                              <Volume2 size={14} />
                            )}
                            <span>
                              {aiVoiceLoading && aiVoicePlayingKey === 'trans_single'
                                ? t.aiLoadingVoice
                                : aiVoicePlayingKey === 'trans_single'
                                ? t.aiStopReadBtn
                                : t.aiReadAloudBtn}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={translationAyahIdx <= 0}
                        onClick={() => {
                          const nextI = translationAyahIdx - 1;
                          setTranslationAyahIdx(nextI);
                          void loadTranslationEntries('ayah', nextI, translationTargetLang);
                        }}
                        className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] disabled:opacity-40 cursor-pointer"
                      >
                        {t.tafsirPrevAyah}
                      </button>
                      <button
                        type="button"
                        disabled={translationAyahIdx >= surah.ayahs.length - 1}
                        onClick={() => {
                          const nextI = translationAyahIdx + 1;
                          setTranslationAyahIdx(nextI);
                          void loadTranslationEntries('ayah', nextI, translationTargetLang);
                        }}
                        className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] disabled:opacity-40 cursor-pointer"
                      >
                        {t.tafsirNextAyah}
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="flex flex-col gap-2.5 max-h-[54dvh] overflow-y-auto pr-1">
                {translationEntries.map((entry) => {
                  const ayObj = surah.ayahs.find((a) => a.numberInSurah === entry.numberInSurah);
                  const rowKey = `trans_row_${entry.numberInSurah}`;
                  return (
                    <div
                      key={entry.numberInSurah}
                      className="liquid-inner-card p-3.5 rounded-3xl flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[var(--color-secondary)]">
                          {t.ayahWord} {entry.numberInSurah}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            toggleAiVoicePlayback(rowKey, entry.translation, translationTargetLang)
                          }
                          className="min-h-[30px] px-2.5 rounded-full liquid-inner-card text-[var(--color-primary)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {aiVoicePlayingKey === rowKey ? (
                            <Square size={11} fill="currentColor" />
                          ) : (
                            <Volume2 size={12} />
                          )}
                          <span>
                            {aiVoicePlayingKey === rowKey ? t.aiStopReadBtn : t.aiReadAloudBtn}
                          </span>
                        </button>
                      </div>
                      {ayObj && (
                        <p
                          className="font-quran text-lg leading-loose text-[var(--color-on-surface)]"
                          dir="rtl"
                          lang="ar"
                        >
                          {ayObj.text}
                        </p>
                      )}
                      <p
                        className="text-xs sm:text-sm leading-relaxed text-[var(--color-on-surface-variant)]"
                        dir={translationTargetLang === 'ar' ? 'rtl' : 'ltr'}
                        lang={translationTargetLang}
                      >
                        {entry.translation}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Surah & Full Quran Downloads Center Modal */}
      {showDownloadsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-md max-h-[86dvh] overflow-y-auto shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
              <div className="flex items-center gap-2 text-[var(--color-primary)]">
                <Archive size={18} />
                <h3 className="text-base sm:text-lg font-bold">{t.downloadsCenterTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadsModal(false)}
                className="min-h-[38px] min-w-[38px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
              >
                <X size={19} />
              </button>
            </div>

            {surah && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[var(--color-secondary)] font-quran" lang="ar" dir="rtl">
                  {surah.name}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(bundleExportLabel)}
                    onClick={() =>
                      runBundleExportTask(t.downloadSurahPdfBtn, (onP, sig) =>
                        exportSurahPdf(surah, theme, onP, sig)
                      )
                    }
                    className="min-h-[42px] px-3 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileText size={14} />
                    <span>{t.downloadSurahPdfBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(bundleExportLabel)}
                    onClick={() =>
                      runBundleExportTask(t.downloadSurahZipBtn, (onP, sig) =>
                        exportSurahImagesZip(surah, theme, onP, sig)
                      )
                    }
                    className="min-h-[42px] px-3 rounded-full liquid-inner-card border-[var(--color-secondary)]/40 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Image size={14} />
                    <span>{t.downloadSurahZipBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloadingReciterId)}
                    onClick={() => handleExportReciterMp3(selectedReciter, surah.number)}
                    className="min-h-[42px] px-3 rounded-full liquid-inner-card text-[var(--color-on-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileAudio size={14} />
                    <span>{t.reciterExportMp3Btn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSingleAyahMp3(activeAyahIndex)}
                    className="min-h-[42px] px-3 rounded-full liquid-inner-card text-[var(--color-on-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download size={14} />
                    <span>{t.ctxDownloadAyahMp3}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]">
              <span className="text-xs font-bold text-[var(--color-primary)]">
                {t.surahsTabLabel} (1–114)
              </span>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={Boolean(bundleExportLabel)}
                  onClick={() =>
                    runBundleExportTask(t.downloadFullQuranPdfBtn, (onP, sig) =>
                      exportFullQuranPdf(theme, onP, sig)
                    )
                  }
                  className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FileText size={15} />
                  <span>{t.downloadFullQuranPdfBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(bundleExportLabel)}
                  onClick={() =>
                    runBundleExportTask(t.downloadFullQuranZipBtn, (onP, sig) =>
                      exportFullQuranImagesZip(theme, onP, sig)
                    )
                  }
                  className="min-h-[42px] px-4 rounded-full liquid-inner-card border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Archive size={15} />
                  <span>{t.downloadFullQuranZipBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(bundleExportLabel)}
                  onClick={() =>
                    runBundleExportTask(t.downloadFullReciterOfflineBtn, (onP, sig) =>
                      downloadFullQuranAudioOfflineForReciter(selectedReciter, onP, sig)
                    )
                  }
                  className="min-h-[42px] px-4 rounded-full liquid-inner-card text-[var(--color-on-surface)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <HardDriveDownload size={15} />
                  <span>{t.downloadFullReciterOfflineBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(bundleExportLabel)}
                  onClick={() =>
                    runBundleExportTask(t.downloadFullReciterZipBtn, (onP, sig) =>
                      exportFullQuranReciterZipToDevice(selectedReciter, onP, sig)
                    )
                  }
                  className="min-h-[42px] px-4 rounded-full liquid-inner-card border-[var(--color-secondary)]/50 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FileAudio size={15} />
                  <span>{t.downloadFullReciterZipBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingOfflineEdition)}
                  onClick={() => void handleExportOfflineHtml('full')}
                  className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary-dim)]/35 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download size={15} />
                  <span>
                    {exportingOfflineEdition === 'full'
                      ? t.downloadingOffline
                      : t.downloadOfflineFullBtn}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingOfflineEdition)}
                  onClick={() => {
                    setShowDownloadsModal(false);
                    setShowLiteCustomizer(true);
                  }}
                  className="min-h-[42px] px-4 rounded-full liquid-inner-card border-[var(--color-secondary)]/45 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download size={15} />
                  <span>
                    {exportingOfflineEdition === 'lite'
                      ? t.downloadingOffline
                      : t.downloadOfflineLiteBtn}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bundle Export Progress Pill with Cancel Button */}
      {bundleExportLabel && bundleExportProgress && (
        <div className="fixed bottom-[calc(8.6rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-sm ui-panel rounded-3xl p-3.5 shadow-2xl border-[var(--color-primary)]/50 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="truncate text-[var(--color-on-surface)] flex items-center gap-1.5">
              <Loader2 size={14} className="animate-spin text-[var(--color-primary)] shrink-0" />
              <span className="truncate">{bundleExportLabel}</span>
            </span>
            <span className="text-[var(--color-primary)] tabular-nums shrink-0">
              {bundleExportProgress.percent}% ({bundleExportProgress.completedUnits}/
              {bundleExportProgress.totalUnits})
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-variant)] overflow-hidden">
            <div
              className="h-full bg-[var(--color-primary)] transition-all duration-200"
              style={{ width: `${bundleExportProgress.percent}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => bundleAbortRef.current?.abort()}
            className="self-end px-3 py-1 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-error)] cursor-pointer"
          >
            {t.cancelDownloadBtn}
          </button>
        </div>
      )}

      {/* Ayah Right-Click & Mobile Long-Press Floating Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-60 ui-panel rounded-3xl p-2 shadow-2xl border-[var(--color-primary)]/45 flex flex-col gap-1"
          dir={uiDir}
        >
          <div className="px-3 py-1.5 border-b border-[var(--glass-border)]/60 flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--color-secondary)]">
              {t.ctxAyahTitle} · {t.ayahWord} {contextMenu.ayah.numberInSurah}
            </span>
            <button
              type="button"
              onClick={() => setContextMenu(null)}
              className="p-0.5 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              const idx = contextMenu.ayahIndex;
              setContextMenu(null);
              void openAyahTafsir(idx);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-primary-dim)]/40 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <BookMarked size={14} className="text-[var(--color-primary)] shrink-0" />
            <span>{t.ctxTafsirAction}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = contextMenu.ayahIndex;
              setContextMenu(null);
              openTranslationModal('ayah', idx);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-primary-dim)]/40 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <Globe size={14} className="text-[var(--color-primary)] shrink-0" />
            <span>{t.ctxTranslateAyahAction}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = contextMenu.ayahIndex;
              setContextMenu(null);
              openTranslationModal('surah', idx);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-secondary)]/20 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <Languages size={14} className="text-[var(--color-secondary)] shrink-0" />
            <span>{t.ctxTranslateSurahAction}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = contextMenu.ayahIndex;
              setContextMenu(null);
              void handleExportSingleAyahMp3(idx);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-primary-dim)]/40 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <FileAudio size={14} className="text-[var(--color-primary)] shrink-0" />
            <span>{t.ctxDownloadAyahMp3}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = contextMenu.ayahIndex;
              setContextMenu(null);
              downloadAyahShareCard(idx);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-primary-dim)]/40 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <Image size={14} className="text-[var(--color-secondary)] shrink-0" />
            <span>{t.ctxDownloadCardPng}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const ayNum = contextMenu.ayah.numberInSurah;
              const ayIdx = contextMenu.ayahIndex;
              setContextMenu(null);
              studioCompletedRangeRef.current = false;
              updateRecitationStudio({
                enabled: true,
                useRange: true,
                stopAfterEachAyah: false,
                fromAyah: ayNum,
                toAyah: ayNum,
              });
              activeAyahIndexRef.current = ayIdx;
              activeWordIndexRef.current = 0;
              setActiveAyahIndex(ayIdx);
              setActiveWordIndex(0);
              setAyahRangePickerTarget('studio');
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-secondary)]/20 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <AudioWaveform size={14} className="text-[var(--color-secondary)] shrink-0" />
            <span>{t.recStudioPickAyahShortBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              setShowDownloadsModal(true);
            }}
            className="w-full min-h-[36px] px-3 rounded-full hover:bg-[var(--color-primary-dim)]/40 text-xs font-semibold text-[var(--color-on-surface)] flex items-center gap-2 text-start cursor-pointer"
          >
            <Archive size={14} className="text-[var(--color-primary)] shrink-0" />
            <span>{t.ctxSurahDownloads}</span>
          </button>
        </div>
      )}

      {/* Hidden Creator Studio Modal */}
      <SecretAdStudioModal
        isOpen={showSecretStudio}
        onClose={() => setShowSecretStudio(false)}
      />

      {/* About Program & Creator Modal */}
      <AboutAppModal
        isOpen={showAboutModal}
        onClose={() => setShowAboutModal(false)}
      />

      {/* Customizable Lite Offline Edition Modal */}
      <LiteOfflineCustomizerModal
        isOpen={showLiteCustomizer}
        onClose={() => setShowLiteCustomizer(false)}
        downloading={exportingOfflineEdition === 'lite'}
        onConfirmDownload={(config) => void handleExportOfflineHtml('lite', config)}
      />

      {/* Ready Studio Recitation Playback / Share / Download Modal */}
      <RecitationRecordingModal
        recording={studioReadyRecording}
        isOpen={showStudioRecordingModal}
        onClose={() => setShowStudioRecordingModal(false)}
        onRecordAgain={() => {
          if (mode === 'imitate') {
            if (!imitateSessionActiveRef.current) {
              void startImitationSession();
            }
          } else if (!isListening) {
            startListening();
          }
        }}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Wird-Style Interactive Ayah Range Picker Modal (For Recording Studio & Imitation Mode) */}
      {ayahRangePickerTarget !== null && surah && (
        <AyahRangePickerModal
          isOpen={true}
          title={
            ayahRangePickerTarget === 'imitate'
              ? t.imitatePickRangeBtn
              : t.recStudioPickRangeBtn
          }
          surahName={surah.name}
          ayahs={pickerAyahItems}
          initialStart={
            ayahRangePickerTarget === 'imitate'
              ? imitateConfig.fromAyah
              : recitationStudio.fromAyah ??
                surah.ayahs[activeAyahIndex]?.numberInSurah ??
                1
          }
          initialEnd={
            ayahRangePickerTarget === 'imitate'
              ? imitateConfig.toAyah
              : recitationStudio.toAyah ??
                recitationStudio.fromAyah ??
                surah.ayahs[activeAyahIndex]?.numberInSurah ??
                1
          }
          onClose={() => setAyahRangePickerTarget(null)}
          onConfirm={(startAyah, endAyah) => {
            if (ayahRangePickerTarget === 'imitate') {
              updateImitateConfig({
                useRange: true,
                fromAyah: startAyah,
                toAyah: endAyah,
              });
            } else {
              studioCompletedRangeRef.current = false;
              updateRecitationStudio({
                enabled: true,
                useRange: true,
                stopAfterEachAyah: false,
                fromAyah: startAyah,
                toAyah: endAyah,
              });
            }
            const targetIdx = Math.max(0, Math.min(startAyah - 1, surah.ayahs.length - 1));
            activeAyahIndexRef.current = targetIdx;
            activeWordIndexRef.current = 0;
            setActiveAyahIndex(targetIdx);
            setActiveWordIndex(0);
            const targetAy = surah.ayahs[targetIdx];
            if (targetAy && pages.length > 0) {
              const pIdx = pages.indexOf(targetAy.page);
              if (pIdx >= 0) setCurrentPageIdx(pIdx);
            }
            window.setTimeout(() => ensureActiveAyahVisible(), 80);
          }}
        />
      )}

      {/* Mushaf Reading Canvas */}
      <div
        ref={mushafCanvasTopRef}
        className={cn(
          'w-full max-w-4xl lg:max-w-5xl mx-auto px-2 sm:px-6 flex-1 transition-all',
          sessionUiHidden
            ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-[calc(11.5rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(12.5rem+env(safe-area-inset-bottom,0px))]',
          isHeaderHidden ? 'pt-11 sm:pt-14' : 'pt-2.5 sm:pt-5'
        )}
      >
        {wrongSurahWarning && (
          <div
            dir={uiDir}
            className="mb-3 p-3.5 sm:p-4 rounded-3xl ui-panel border-2 border-[var(--color-error)] bg-[var(--color-error-dim)]/25 flex items-start justify-between gap-3 shadow-xl"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle size={20} className="text-[var(--color-error)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[var(--color-error)]">
                  {t.recStudioWrongSurahTitle}
                </p>
                <p className="text-xs sm:text-sm text-[var(--color-on-surface)] mt-0.5 leading-relaxed">
                  {wrongSurahWarning}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWrongSurahWarning(null)}
              className="p-1.5 rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {mode === 'exam' ? (
          <QuranExamPanel
            surahsList={surahsList}
            initialSurahNumber={selectedSurah}
            initialSurahData={surah}
            selectedReciter={selectedReciter}
            onOpenSurahInMushaf={(sNum, ayNum) => {
              setMode('read');
              setTargetInitialAyah(Math.max(0, ayNum - 1));
              setPendingAyahNumberInSurah(ayNum);
              setPendingPageOffset(0);
              setSelectedSurah(sNum);
            }}
          />
        ) : loading ? (
          <div className="flex flex-col justify-center items-center h-64 gap-3">
            <div className="w-9 h-9 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-[var(--color-on-surface-variant)]">{t.loading}</span>
          </div>
        ) : loadError || !surah ? (
          <div className="ui-panel p-8 flex flex-col items-center justify-center text-center gap-4">
            <AlertCircle size={36} className="text-[var(--color-error)]" />
            <p className="text-sm text-[var(--color-on-surface-variant)]">{t.loadError}</p>
            <button
              onClick={() => loadSelectedSurah(selectedSurah, pendingPageOffset)}
              className="min-h-[44px] px-5 py-2.5 ui-button bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-sm flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw size={16} />
              <span>{t.retry}</span>
            </button>
          </div>
        ) : (
          <div className={mushafLayout === 'book' ? 'book-stage' : ''}>
            {renderedPages.map((pageNum) => {
              const pageAyahs = surah.ayahs.filter((a) => a.page === pageNum);
              const firstAyahOfPage = pageAyahs[0];
              const displayPage = getDisplayPageNumber(pageNum, mushafOrderMode);
              const displayJuz = firstAyahOfPage?.juz
                ? getDisplayJuzNumber(firstAyahOfPage.juz, mushafOrderMode)
                : null;
              const pageInSurahNum = Math.max(1, pages.indexOf(pageNum) + 1);
              const animClass =
                mushafLayout === 'book' && flipDirection === 'next'
                  ? 'animate-flip-next'
                  : mushafLayout === 'book' && flipDirection === 'prev'
                  ? 'animate-flip-prev'
                  : '';

              const fontTierVerseClass =
                quranFontSize === 'sm'
                  ? 'text-[clamp(16px,4.5vw,21px)] sm:text-[24px]'
                  : quranFontSize === 'lg'
                  ? 'text-[clamp(22px,6.5vw,31px)] sm:text-[37px]'
                  : quranFontSize === 'xl'
                  ? 'text-[clamp(25px,7.4vw,35px)] sm:text-[43px]'
                  : 'text-[clamp(19px,5.6vw,26px)] sm:text-[31px]';

              const fontTierBismillahClass =
                quranFontSize === 'sm'
                  ? 'text-[clamp(17px,4.8vw,22px)] sm:text-[25px]'
                  : quranFontSize === 'lg'
                  ? 'text-[clamp(23px,6.7vw,32px)] sm:text-[38px]'
                  : quranFontSize === 'xl'
                  ? 'text-[clamp(26px,7.5vw,36px)] sm:text-[44px]'
                  : 'text-[clamp(20px,5.8vw,28px)] sm:text-3xl';

              return (
                <article
                  key={`${pageNum}-${mushafLayout}`}
                  onTouchStart={mushafLayout === 'book' ? handleBookTouchStart : undefined}
                  onTouchEnd={mushafLayout === 'book' ? handleBookTouchEnd : undefined}
                  className={cn(
                    'w-full mb-5 flex flex-col gap-3 sm:gap-6 transition-all',
                    isFocusMode ? 'p-3.5 sm:p-10 lg:p-12 text-[1.08em]' : 'p-3 sm:p-8 lg:p-10',
                    mushafCardThemeClass,
                    animClass
                  )}
                  dir="rtl"
                  lang="ar"
                >
                  {/* Always-visible Mushaf Page & Juz Header Strip */}
                  <div
                    dir={uiDir}
                    className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-current/15 text-[11px] sm:text-xs font-ui font-bold opacity-85 tabular-nums"
                  >
                    <span className="px-2.5 py-0.5 rounded-full bg-current/[0.06] border border-current/15">
                      {t.pageOfTotal
                        .replace('{page}', String(displayPage))
                        .replace('{total}', String(TOTAL_MUSHAF_PAGES))}
                    </span>
                    <div className="flex items-center gap-2">
                      {displayJuz !== null && (
                        <span>
                          {language === 'ar' ? `الجزء ${displayJuz}` : `Juz ${displayJuz}`}
                        </span>
                      )}
                      {pages.length > 1 && (
                        <span className="opacity-70">
                          · {pageInSurahNum}/{pages.length}
                        </span>
                      )}
                    </div>
                  </div>

                  {pageAyahs.some((a) => a.numberInSurah === 1) && (
                    <div className="flex flex-col items-center gap-2.5 sm:gap-4 pb-2.5 sm:pb-4 border-b border-current/15">
                      <div className="px-5 sm:px-9 py-1.5 sm:py-2.5 rounded-full border border-current/25 bg-current/[0.04] text-center max-w-full">
                        <h2 className="font-quran text-[clamp(18px,5.5vw,26px)] sm:text-3xl font-bold tracking-wide">
                          {surah.name}
                        </h2>
                      </div>
                      {surah.number !== 1 && surah.number !== 9 && (
                        <div className={cn('font-quran text-center leading-relaxed', fontTierBismillahClass)}>
                          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                        </div>
                      )}
                    </div>
                  )}

                  {/* Authentic Sahih International Meaning Disclaimer Banner */}
                  {quranTranslationLang === 'en' && (
                    <div
                      dir={uiDir}
                      className="rounded-2xl border border-[var(--color-secondary)]/35 bg-[var(--color-secondary)]/10 px-3.5 py-2.5 text-[11px] sm:text-xs font-medium leading-relaxed flex flex-wrap items-center justify-between gap-2 font-ui"
                    >
                      <span>{t.sahihMeaningNotice}</span>
                      {loadingEnglishStudy && (
                        <span className="inline-flex items-center gap-1.5 text-[var(--color-primary)] font-bold shrink-0">
                          <Loader2 size={13} className="animate-spin" />
                          <span>{t.loadingEnglishStudy}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Quran Verses */}
                  <div
                    className={cn(
                      quranTranslationLang === 'en'
                        ? 'flex flex-col gap-3.5 sm:gap-4'
                        : 'text-right leading-[2.25] sm:leading-[2.65] break-words'
                    )}
                    dir="rtl"
                    lang="ar"
                  >
                    {pageAyahs.map((ayah) => {
                      const i = surah.ayahs.findIndex((a) => a.number === ayah.number);
                      const isActiveAyah =
                        i === activeAyahIndex &&
                        (isListening || (mode === 'imitate' && imitateSessionActive));
                      const tokens = tokenizeAyah(ayah.text);
                      const isFatihahBismillah = surah.number === 1 && ayah.numberInSurah === 1;
                      const inStarRange =
                        targetStars.length === 2 && i > targetStars[0] && i < targetStars[1];
                      const inActiveWirdTarget =
                        dailyWird.planActive &&
                        dailyWird.targets.some(
                          (tg) =>
                            tg.surahNumber === surah.number &&
                            ayah.numberInSurah >= tg.startAyah &&
                            ayah.numberInSurah <= tg.endAyah
                        );
                      const inStudioSelectedRange =
                        recitationStudio.enabled &&
                        recitationStudio.useRange &&
                        !recitationStudio.stopAfterEachAyah &&
                        recitationStudio.fromAyah !== null &&
                        ayah.numberInSurah >= recitationStudio.fromAyah &&
                        ayah.numberInSurah <=
                          (recitationStudio.toAyah ?? recitationStudio.fromAyah);
                      const englishEntry =
                        quranTranslationLang === 'en'
                          ? englishStudyMap[ayah.numberInSurah]
                          : undefined;

                      const ayahSpanEl = (
                        <span
                          key={quranTranslationLang === 'ar' ? ayah.number : undefined}
                          ref={i === activeAyahIndex ? activeAyahRef : null}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openAyahContextMenu(e.clientX, e.clientY, i, ayah);
                          }}
                          onTouchStart={(e) => startAyahLongPress(e, i, ayah)}
                          onTouchMove={cancelAyahLongPressIfMoved}
                          onTouchEnd={clearAyahLongPress}
                          onTouchCancel={clearAyahLongPress}
                          onClick={() => {
                            if (longPressFiredRef.current) {
                              longPressFiredRef.current = false;
                              return;
                            }
                            if (mode === 'listen') {
                              playAyah(ayah.number, i);
                            } else if (mode === 'memorize') {
                              if (i === activeAyahIndex) {
                                revealNextMemorizeWord(i);
                              } else {
                                handleBackwardJump(i);
                                surahCompletedAwaitingNextRef.current = false;
                                activeAyahIndexRef.current = i;
                                activeWordIndexRef.current = 0;
                                errorWordIndexRef.current = null;
                                errorCountRef.current = 0;
                                setActiveAyahIndex(i);
                                setActiveWordIndex(0);
                                setErrorWordIndex(null);
                                setErrorCount(0);
                              }
                            } else {
                              handleBackwardJump(i);
                              surahCompletedAwaitingNextRef.current = false;
                              activeAyahIndexRef.current = i;
                              activeWordIndexRef.current = 0;
                              errorWordIndexRef.current = null;
                              errorCountRef.current = 0;
                              setActiveAyahIndex(i);
                              setActiveWordIndex(0);
                              setErrorWordIndex(null);
                              setErrorCount(0);
                            }
                          }}
                          className={cn(
                            'font-quran px-1 rounded-lg transition-colors cursor-pointer select-none sm:select-text',
                            quranTranslationLang === 'en'
                              ? cn('block text-right leading-[2.15] sm:leading-[2.45]', fontTierVerseClass)
                              : isFatihahBismillah
                              ? cn('block w-full text-center mb-4', fontTierBismillahClass)
                              : cn('inline', fontTierVerseClass),
                            inActiveWirdTarget &&
                              'bg-[var(--color-primary)]/8 border-b border-[var(--color-primary)]/35',
                            inStudioSelectedRange &&
                              'bg-[var(--color-secondary)]/14 border-b-2 border-[var(--color-secondary)]/55',
                            inStarRange && 'bg-[var(--color-secondary)]/10',
                            playingAyah === ayah.number &&
                              'bg-[var(--color-primary)]/15 text-[var(--color-primary)]',
                            mode === 'imitate' &&
                              i === activeAyahIndex &&
                              'bg-[var(--color-secondary)]/12 border-b border-[var(--color-secondary)]/45',
                            isListening &&
                              i === activeAyahIndex &&
                              mode !== 'memorize' &&
                              'bg-current/[0.06]'
                          )}
                        >
                          {tokens.map((tok, tIdx) => {
                            if (tok.isOrnament) {
                              return (
                                <span key={tIdx} className="mx-1 opacity-80">
                                  {tok.raw}{' '}
                                </span>
                              );
                            }

                            const wIdx = tok.wordIndex;
                            const isCurrentWord = isActiveAyah && wIdx === activeWordIndex;
                            const isError = isActiveAyah && wIdx === errorWordIndex;
                            const isPassed = isActiveAyah && wIdx < activeWordIndex;
                            const isSessionMistake =
                              mistakeRenderTick >= 0 &&
                              sessionMistakesRef.current.some(
                                (m) => m.ayahNumber === ayah.number && m.wordIndex === wIdx
                              );

                            const visibleFrontier =
                              i < activeAyahIndex
                                ? Number.MAX_SAFE_INTEGER
                                : i === activeAyahIndex
                                ? Math.max(activeWordIndex, hintRevealedMap[i] ?? 0)
                                : hintRevealedMap[i] ?? 0;

                            const isHintPeeked =
                              mode === 'memorize' &&
                              !revealedAyahs.has(i) &&
                              ((i === activeAyahIndex &&
                                wIdx >= activeWordIndex &&
                                wIdx < (hintRevealedMap[i] ?? 0)) ||
                                (i > activeAyahIndex && wIdx < (hintRevealedMap[i] ?? 0)));

                            const isObscured =
                              mode === 'memorize' && !revealedAyahs.has(i) && wIdx >= visibleFrontier;

                            return (
                              <span
                                key={tIdx}
                                className={cn(
                                  'inline rounded px-0.5 transition-colors',
                                  isCurrentWord &&
                                    !isError &&
                                    !isSessionMistake &&
                                    mode !== 'memorize' &&
                                    'text-[var(--color-secondary)] underline decoration-2 underline-offset-8',
                                  isPassed &&
                                    !isSessionMistake &&
                                    mode !== 'memorize' &&
                                    'text-[var(--color-primary)]',
                                  isHintPeeked &&
                                    !isError &&
                                    !isSessionMistake &&
                                    'text-[var(--color-secondary)] bg-[var(--color-secondary)]/12',
                                  (isError || isSessionMistake) &&
                                    'text-[var(--color-error)] bg-[var(--color-error-dim)]/30 border-b-2 border-[var(--color-error)]',
                                  isObscured &&
                                    !isError &&
                                    !isSessionMistake &&
                                    'text-transparent bg-current/15 rounded select-none'
                                )}
                              >
                                {tok.raw}{' '}
                              </span>
                            );
                          })}

                          <button
                            type="button"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              handleAyahDoubleClick(i);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              playAyah(ayah.number, i);
                            }}
                            aria-label={`Ayah ${ayah.numberInSurah}`}
                            className={cn(
                              'inline-flex items-center justify-center w-7 h-7 sm:w-9 sm:h-9 mx-1 sm:mx-1.5 rounded-full border border-[var(--color-secondary)]/60 font-ui text-[10px] sm:text-xs align-middle hover:bg-[var(--color-secondary)]/15 transition-colors cursor-pointer tabular-nums',
                              playingAyah === ayah.number &&
                                'bg-[var(--color-secondary)] text-[var(--color-surface)] font-bold',
                              targetStars.includes(i) &&
                                'bg-[var(--color-secondary)] text-black border-[var(--color-secondary)]'
                            )}
                          >
                            {targetStars.includes(i) ? (
                              <Star size={14} fill="currentColor" />
                            ) : playingAyah === ayah.number ? (
                              <Pause size={13} fill="currentColor" />
                            ) : (
                              ayah.numberInSurah
                            )}
                          </button>
                        </span>
                      );

                      if (quranTranslationLang !== 'en') {
                        return ayahSpanEl;
                      }

                      return (
                        <div
                          key={ayah.number}
                          className={cn(
                            'p-3 sm:p-4 rounded-2xl border border-current/15 bg-current/[0.025] flex flex-col gap-2 transition-colors',
                            i === activeAyahIndex &&
                              'border-[var(--color-secondary)]/45 bg-[var(--color-secondary)]/[0.06]'
                          )}
                        >
                          {ayahSpanEl}
                          {showQuranTransliteration && englishEntry?.transliteration && (
                            <p
                              dir="ltr"
                              lang="en"
                              className="font-ui text-left text-xs sm:text-sm italic opacity-75 leading-relaxed pt-1.5 border-t border-current/10"
                            >
                              {englishEntry.transliteration}
                            </p>
                          )}
                          {englishEntry?.sahihTranslation && (
                            <p
                              dir="ltr"
                              lang="en"
                              className="font-ui text-left text-xs sm:text-[15px] opacity-90 leading-relaxed"
                            >
                              {englishEntry.sahihTranslation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Mushaf Page Footer & Book Navigation (Auto-hides during active Read/Memorize/Listen/Imitate sessions) */}
                  {!sessionUiHidden && (
                    <footer className="pt-3 sm:pt-4 border-t border-current/15 flex flex-col gap-2.5 sm:gap-3" dir={uiDir}>
                      <div className="flex items-center justify-between text-xs opacity-80 font-ui tabular-nums">
                        <span>
                          {t.pageOfTotal
                            .replace('{page}', String(displayPage))
                            .replace('{total}', String(TOTAL_MUSHAF_PAGES))}
                        </span>
                        {displayJuz !== null && (
                          <span>
                            {language === 'ar'
                              ? `الجزء ${displayJuz}`
                              : `Juz ${displayJuz}`}
                          </span>
                        )}
                        {mushafLayout === 'book' && pages.length > 1 && (
                          <span>
                            {currentPageIdx + 1} {t.ofLabel} {pages.length}
                          </span>
                        )}
                      </div>

                      {mushafLayout === 'book' && (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            data-coach-id="mushaf-prev-page"
                            onClick={goPrevPage}
                            disabled={currentPageIdx === 0 && (!surah || surah.number <= 1)}
                            className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full border border-current/20 hover:bg-current/10 disabled:opacity-35 flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {language === 'ar' ? (
                              <ChevronRight size={16} />
                            ) : (
                              <ChevronLeft size={16} />
                            )}
                            <span>
                              {currentPageIdx === 0 && surah && surah.number > 1
                                ? t.prevSurahBtn
                                : t.prevPage}
                            </span>
                            <HelpTrigger id="mushaf-prev-page" />
                          </button>
                          <span className="hidden sm:inline text-[11px] opacity-65">
                            {t.swipeHint}
                          </span>
                          <button
                            data-coach-id="mushaf-next-page"
                            onClick={goNextPage}
                            disabled={
                              currentPageIdx >= pages.length - 1 && (!surah || surah.number >= 114)
                            }
                            className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full border border-current/20 hover:bg-current/10 disabled:opacity-35 flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            <HelpTrigger id="mushaf-next-page" />
                            <span>
                              {currentPageIdx >= pages.length - 1 && surah && surah.number < 114
                                ? t.nextSurahBtn
                                : t.nextPage}
                            </span>
                            {language === 'ar' ? (
                              <ChevronLeft size={16} />
                            ) : (
                              <ChevronRight size={16} />
                            )}
                          </button>
                        </div>
                      )}
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Bottom Action Controls (Compact & Uncluttered; auto-hides Tafsir/Translation buttons, Page Nav & Repeat Picker during active sessions) */}
      <div
        className={cn(
          'car-compact-dock fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 sm:gap-2.5 w-[calc(100%-16px)] sm:w-[calc(100%-32px)] max-w-md pointer-events-none transition-all duration-200',
          sessionUiHidden
            ? 'bottom-[max(14px,env(safe-area-inset-bottom,0px))]'
            : 'bottom-[calc(4.1rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))]'
        )}
      >
        {mode === 'listen' && !sessionUiHidden && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 liquid-glass-pill shadow-lg text-[11px] sm:text-xs">
            <Repeat size={13} className="text-[var(--color-secondary)] shrink-0" />
            {[1, 2, 3, 5, 10].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => {
                  ayahRepeatCounterRef.current = 0;
                  updateListenConfig({ ayahRepeat: cnt });
                }}
                className={cn(
                  'min-h-[24px] sm:min-h-[28px] px-2 sm:px-2.5 rounded-full font-bold text-[10px] sm:text-[11px] cursor-pointer tabular-nums transition-colors',
                  listenConfig.ayahRepeat === cnt
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                )}
              >
                {cnt}×
              </button>
            ))}
            {loopStatusBadge && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-[10px] font-bold tabular-nums">
                {t.listenLoopStatus} {loopStatusBadge.ayahRun}/{listenConfig.ayahRepeat}
                {listenConfig.surahRepeat > 1
                  ? ` · ${loopStatusBadge.surahRun}/${listenConfig.surahRepeat}`
                  : ''}
              </span>
            )}
          </div>
        )}
        {mode === 'listen' && sessionUiHidden && loopStatusBadge && (
          <div className="pointer-events-auto px-2.5 py-1 rounded-full liquid-glass-pill text-[10px] font-bold text-[var(--color-secondary)] tabular-nums shadow-md">
            {t.listenLoopStatus} {loopStatusBadge.ayahRun}/{listenConfig.ayahRepeat}
            {listenConfig.surahRepeat > 1
              ? ` · ${loopStatusBadge.surahRun}/${listenConfig.surahRepeat}`
              : ''}
          </div>
        )}

        {wakeStandbyActive && !isListening && mode !== 'listen' && (
          <div className="pointer-events-auto px-3 py-1 rounded-full liquid-glass-pill border-[var(--color-primary)]/40 text-[10px] sm:text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1.5 shadow-md">
            <Mic size={11} className="animate-pulse shrink-0" />
            <span>{t.voiceWakeStandbyBadge}</span>
          </div>
        )}

        {recitationStudio.enabled &&
          !isListening &&
          !studioMerging &&
          !sessionUiHidden &&
          surah &&
          (mode === 'read' || mode === 'memorize') && (
            <button
              type="button"
              onClick={() => setAyahRangePickerTarget('studio')}
              className="pointer-events-auto px-3 py-1 rounded-full liquid-glass-pill border-[var(--color-secondary)]/45 text-[10px] sm:text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5 shadow-md hover:border-[var(--color-primary)] cursor-pointer"
            >
              <AudioWaveform size={12} className="shrink-0" />
              <span>
                {recitationStudio.useRange && recitationStudio.fromAyah
                  ? t.recStudioLockedRangeBadge
                      .replace('{start}', String(recitationStudio.fromAyah))
                      .replace(
                        '{end}',
                        String(recitationStudio.toAyah ?? recitationStudio.fromAyah)
                      )
                  : t.recStudioPickAyahShortBtn}
              </span>
            </button>
          )}

        {recitationStudio.enabled &&
          (studioRecordingActive || studioMerging) &&
          (mode === 'read' || mode === 'memorize' || (mode === 'imitate' && imitateSessionActive)) && (
          <div className="pointer-events-auto px-3 py-1 rounded-full liquid-glass-pill border-[var(--color-error)]/45 text-[10px] sm:text-[11px] font-bold text-[var(--color-on-surface)] flex flex-wrap items-center justify-center gap-1.5 shadow-md tabular-nums">
            {studioMerging ? (
              <>
                <Loader2 size={12} className="animate-spin text-[var(--color-primary)] shrink-0" />
                <span>{t.recStudioMergingText}</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-[var(--color-error)] animate-pulse shrink-0" />
                <span className="text-[var(--color-error)]">{t.recStudioBadgeRecording}</span>
                <span>·</span>
                <span>
                  {t.recStudioBadgeCleanCount} {studioCommittedAyahs.length}
                </span>
                {recitationStudio.mode === 'clean_correct' && studioRetakesSkipped > 0 && (
                  <span className="text-[var(--color-secondary)]">
                    (-{studioRetakesSkipped})
                  </span>
                )}
                {recitationStudio.useRange && recitationStudio.toAyah && (
                  <span>
                    · {t.recStudioBadgeGoal} {recitationStudio.toAyah}
                  </span>
                )}
              </>
            )}
          </div>
        )}

        {/* Compact Live Automated Reciter-First Imitation Phase Bar */}
        {mode === 'imitate' && imitateSessionActive && surah && (
          <div
            className="pointer-events-auto max-w-full px-3 py-1.5 rounded-full liquid-glass-pill border-[var(--color-secondary)]/45 shadow-lg flex flex-wrap items-center justify-center gap-2 text-[11px] sm:text-xs font-bold"
            dir={uiDir}
          >
            {imitatePhase === 'reciter_turn' ? (
              <span className="flex items-center gap-1.5 text-[var(--color-secondary)] tabular-nums">
                <Volume2 size={14} className="animate-pulse shrink-0" />
                <span>
                  {t.imitatePhaseReciter
                    .replace(
                      '{reciter}',
                      language === 'ar' ? selectedReciter.nameAr : selectedReciter.nameEn
                    )
                    .replace(
                      '{ayah}',
                      String(surah.ayahs[activeAyahIndex]?.numberInSurah ?? 1)
                    )}
                </span>
              </span>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-[var(--color-primary)] tabular-nums">
                  <Mic size={14} className="animate-pulse shrink-0" />
                  <span>
                    {t.imitatePhaseUser.replace(
                      '{ayah}',
                      String(surah.ayahs[activeAyahIndex]?.numberInSurah ?? 1)
                    )}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void advanceImitationAfterUserTurn()}
                  className="min-h-[28px] px-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:brightness-110 shrink-0"
                >
                  <span>{t.imitateNextAyahBtn}</span>
                </button>
              </>
            )}
          </div>
        )}

        {repetitions.length > 0 && (mode === 'read' || mode === 'memorize') && (
          <div className="pointer-events-auto flex gap-1.5 max-w-full overflow-x-auto p-1 liquid-glass-pill shadow-lg">
            {repetitions.map((rep, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[var(--color-primary-dim)]/35 rounded-full whitespace-nowrap text-[11px] tabular-nums"
              >
                <span className="text-[var(--color-on-surface)]">
                  {rep.start === rep.end
                    ? `${t.ayahWord} ${rep.start + 1}`
                    : `${t.ayahsWord} ${rep.start + 1}-${rep.end + 1}`}
                </span>
                <span className="font-bold text-[var(--color-primary)]">
                  {rep.count} {t.repeatCount}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Compact Scrubber when playing Surah-level audio */}
        {selectedReciter.audioType === 'surah' && isSurahPlaying && (
          <div className="pointer-events-auto w-full ui-panel rounded-3xl px-3.5 sm:px-4 py-2 sm:py-2.5 flex flex-col gap-1 shadow-xl">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-[var(--color-on-surface-variant)] tabular-nums">
              <span className="font-bold text-[var(--color-primary)] truncate">
                {language === 'ar' ? selectedReciter.nameAr : selectedReciter.nameEn}
              </span>
              <span>
                {formatAudioTime(surahAudioTime)} / {formatAudioTime(surahAudioDuration)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => {
                  if (audioRef.current)
                    audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
                }}
                className="p-1 rounded-full hover:bg-[var(--color-surface-variant)] text-[var(--color-on-surface)] cursor-pointer"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw size={15} />
              </button>
              <input
                type="range"
                min={0}
                max={surahAudioDuration || 100}
                value={surahAudioTime}
                onChange={(e) => {
                  if (audioRef.current) audioRef.current.currentTime = Number(e.target.value);
                }}
                className="flex-1 accent-[var(--color-primary)] cursor-pointer"
              />
              <button
                onClick={() => {
                  if (audioRef.current)
                    audioRef.current.currentTime = Math.min(
                      surahAudioDuration || 9999,
                      audioRef.current.currentTime + 10
                    );
                }}
                className="p-1 rounded-full hover:bg-[var(--color-surface-variant)] text-[var(--color-on-surface)] cursor-pointer"
                aria-label="Forward 10 seconds"
              >
                <RotateCw size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Direct Silent Mic Live Status / First-Time Cache Progress */}
        {isListening &&
          micEngine === 'direct' &&
          (mode === 'read' || mode === 'memorize' || (mode === 'imitate' && imitatePhase === 'user_turn')) && (
          <div className="pointer-events-auto max-w-full px-3.5 py-1.5 rounded-3xl liquid-glass-bar border-[var(--color-primary)]/40 shadow-lg flex flex-col gap-1.5">
            {directModelState === 'loading' ? (
              <>
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-[var(--color-on-surface)]">
                    <Loader2 size={13} className="animate-spin text-[var(--color-primary)] shrink-0" />
                    <span>{t.directMicLoading}</span>
                  </span>
                  <span className="font-bold text-[var(--color-primary)] tabular-nums shrink-0">
                    {directLoadProgress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-variant)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all duration-300"
                    style={{ width: `${directLoadProgress}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchMicEngine('browser')}
                    className="text-[10px] font-bold text-[var(--color-secondary)] underline cursor-pointer"
                  >
                    {t.directMicSwitchToBrowser}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--color-on-surface)]">
                <div className="flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
                  {[0.45, 0.9, 0.65, 1.0].map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[var(--color-primary)] transition-all duration-75"
                      style={{
                        height: `${Math.max(25, Math.min(100, Math.round((0.2 + directAudioLevel * mult * 1.1) * 100)))}%`,
                      }}
                    />
                  ))}
                </div>
                <span className="truncate">
                  {directIsProcessing ? t.directMicProcessing : t.directMicListening}
                </span>
              </div>
            )}
          </div>
        )}

        {surah && !sessionUiHidden && (
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              data-coach-id="mushaf-tafsir-btn"
              onClick={() => openAyahTafsir()}
              className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 rounded-full liquid-glass-pill text-[11px] sm:text-xs font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] flex items-center gap-1 shadow-md cursor-pointer"
            >
              <BookMarked size={13} />
              <span>{t.tafsirBtnLabel}</span>
              <HelpTrigger id="mushaf-tafsir-btn" />
            </button>
            <button
              type="button"
              data-coach-id="mushaf-translate-btn"
              onClick={() => openTranslationModal('ayah')}
              className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 rounded-full liquid-glass-pill text-[11px] sm:text-xs font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center gap-1 shadow-md cursor-pointer"
            >
              <Globe size={13} />
              <span>{t.ctxTranslateAyahAction}</span>
              <HelpTrigger id="mushaf-translate-btn" />
            </button>
            <button
              type="button"
              data-coach-id="mushaf-share-btn"
              onClick={() => downloadAyahShareCard()}
              className="hidden sm:flex min-h-[36px] px-3.5 py-1 rounded-full liquid-glass-pill text-xs font-bold text-[var(--color-secondary)] hover:border-[var(--color-secondary)] items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Image size={14} />
              <span>{t.shareCardBtnLabel}</span>
              <HelpTrigger id="mushaf-share-btn" />
            </button>
          </div>
        )}

        {/* Permanent Tarteel-Style Progressive Word-by-Word Reveal & Re-Hide Bar (Never disappears in Memorize Mode) */}
        {surah && mode === 'memorize' && (() => {
          const activeAy = surah.ayahs[activeAyahIndex];
          const totalW = activeAy
            ? tokenizeAyah(activeAy.text).filter((tk) => !tk.isOrnament).length
            : 0;
          const shownW = revealedAyahs.has(activeAyahIndex)
            ? totalW
            : Math.min(totalW, Math.max(activeWordIndex, hintRevealedMap[activeAyahIndex] ?? 0));
          const canHideBack = shownW > 0 || activeAyahIndex > 0;
          const canResetAyah = shownW > 0 || revealedAyahs.has(activeAyahIndex);
          return (
            <div
              className="pointer-events-auto liquid-glass-pill p-1 shadow-xl border border-[var(--color-secondary)]/35 flex flex-wrap sm:flex-nowrap items-center justify-center gap-1 max-w-full"
              dir={uiDir}
            >
              <button
                type="button"
                data-coach-id="mushaf-mem-nextword"
                onClick={() => revealNextMemorizeWord()}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-[11px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer hover:brightness-110 active:scale-95 transition-all whitespace-nowrap shrink-0"
              >
                <Plus size={14} className="shrink-0" />
                <span>{t.hintNextWordBtn}</span>
                <HelpTrigger id="mushaf-mem-nextword" onPrimary />
              </button>

              <span className="px-1.5 text-[11px] font-bold text-[var(--color-on-surface)] tabular-nums whitespace-nowrap shrink-0">
                {shownW}/{totalW}
              </span>

              <button
                type="button"
                data-coach-id="mushaf-mem-hideword"
                disabled={!canHideBack}
                onClick={() => hideMemorizeWordStep()}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-full liquid-inner-card text-[var(--color-on-surface)] hover:text-[var(--color-primary)] disabled:opacity-40 text-[11px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed active:scale-95 transition-all whitespace-nowrap shrink-0"
              >
                <Minus size={13} className="shrink-0" />
                <span>{t.hintHideWordBtn}</span>
                <HelpTrigger id="mushaf-mem-hideword" />
              </button>

              <button
                type="button"
                data-coach-id="mushaf-mem-reset"
                disabled={!canResetAyah}
                onClick={() => resetMemorizeHintsForAyah()}
                aria-label={t.hintResetAyahBtn}
                title={t.hintResetAyahBtn}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] disabled:opacity-40 text-[11px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed active:scale-95 transition-all whitespace-nowrap shrink-0"
              >
                <EyeOff size={13} className="shrink-0" />
                <span className="hidden min-[350px]:inline">{t.hintResetAyahBtn}</span>
                <HelpTrigger id="mushaf-mem-reset" />
              </button>
            </div>
          );
        })()}

        <div className="pointer-events-auto">
          {mode === 'read' || mode === 'memorize' || mode === 'imitate' ? (() => {
            const micActive = mode === 'imitate' ? imitateSessionActive : isListening;
            return (
              <div className="relative">
                {micActive && micStyle === 'glow' && (
                  <div className="absolute inset-0 bg-[var(--color-primary)]/30 rounded-full scale-150 blur-xl animate-pulse" />
                )}
                <button
                  data-coach-id="mushaf-main-mic"
                  onClick={toggleListening}
                  aria-label={micActive ? 'Stop microphone' : 'Start microphone'}
                  className={cn(
                    'relative flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 shadow-2xl cursor-pointer',
                    micStyle === 'minimal'
                      ? 'w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)]'
                      : 'w-12 h-12 sm:w-16 sm:h-16 ui-button',
                    micActive
                      ? 'bg-[var(--color-error-dim)] border-2 border-[var(--color-error)] text-[var(--color-error)]'
                      : micStyle === 'minimal'
                      ? mode === 'imitate'
                        ? 'text-[var(--color-secondary)]'
                        : 'text-[var(--color-primary)]'
                      : mode === 'imitate'
                      ? 'bg-[var(--color-secondary)]/20 border border-[var(--color-secondary)]/65 text-[var(--color-secondary)]'
                      : 'bg-[var(--color-primary-dim)] border border-[var(--color-primary)]/60 text-[var(--color-primary)]'
                  )}
                >
                  {micActive ? (
                    <MicOff size={22} className="sm:w-[26px] sm:h-[26px]" />
                  ) : (
                    <Mic size={22} className="sm:w-[26px] sm:h-[26px]" />
                  )}
                </button>
                {!sessionUiHidden && (
                  <HelpTrigger id="mushaf-main-mic" corner className="absolute -top-1 -end-2.5" />
                )}
              </div>
            );
          })() : mode === 'listen' ? (
            <div className="relative">
              <button
                data-coach-id="mushaf-main-play"
                onClick={() => {
                  if (playingAyah || isSurahPlaying) {
                    pendingAutoCorrectResumeRef.current = false;
                    audioRef.current?.pause();
                    setPlayingAyah(null);
                    setIsSurahPlaying(false);
                  } else if (surah) {
                    playAyah(surah.ayahs[activeAyahIndex].number, activeAyahIndex);
                  }
                }}
                aria-label={playingAyah || isSurahPlaying ? 'Pause' : 'Play'}
                className="w-12 h-12 sm:w-16 sm:h-16 ui-button bg-[var(--color-secondary)] text-[var(--color-surface)] flex items-center justify-center shadow-2xl hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              >
                {playingAyah || isSurahPlaying ? (
                  <Pause size={24} className="sm:w-[28px] sm:h-[28px]" fill="currentColor" />
                ) : (
                  <Play size={24} className="sm:w-[28px] sm:h-[28px] ms-0.5" fill="currentColor" />
                )}
              </button>
              {!sessionUiHidden && (
                <HelpTrigger id="mushaf-main-play" corner className="absolute -top-1 -end-2.5" />
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
