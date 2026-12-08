export type Tab = 'home' | 'mushaf' | 'wird' | 'history' | 'tube' | 'radio' | 'adhan' | 'guide';
export type MushafOrderMode = 'standard' | 'reversed';
export type Language = 'ar' | 'en';
export type Theme = 'dark' | 'light';
export type AutoManualMode = 'auto' | 'manual';

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AdhanLengthMode = 'full' | 'short' | 'with_dua';

export interface AdhanConfig {
  countryCode: string;
  cityId: string;
  cityNameAr: string;
  cityNameEn: string;
  latitude: number;
  longitude: number;
  methodId: number;
  muezzinId: string;
  lengthMode: AdhanLengthMode;
  announceBeforeAdhan: boolean;
  enabledPrayers: Record<PrayerKey, boolean>;
  manualTimes: Partial<Record<PrayerKey, string>>;
}

export interface LiteOfflineConfig {
  visualMode: 'fast_mobile' | 'full_glass';
  includeMemorize: boolean;
  includeWird: boolean;
  searchMode: 'surah_only' | 'full_ayahs' | 'off';
  historyMode: 'compact_10' | 'full' | 'off';
  correctionAlertMode: 'visual_chime' | 'visual_only';
  includeQuickGuide: boolean;
  includeOnlineReciterStream: boolean;
}

export type Level = 'reading' | 'tashkeel' | 'tajweed';
export type Evaluation = 'excellent' | 'very_good' | 'good' | 'needs_revision';
export type Mode = 'read' | 'listen' | 'memorize' | 'imitate' | 'exam';
export type ExamScope = 'juz' | 'full_quran' | 'ayah_range';
export type ExamLengthOption = 1 | 2 | 3;
export type ExamQuestionStatus = 'pending' | 'correct' | 'review' | 'skipped';

export type AppStyle = 'default' | 'glass' | 'minimal' | 'liquid';
export type ColorTheme = 'emerald' | 'blue' | 'purple';
export type MushafLayout = 'book' | 'scroll';
export type MushafStyle = 'madani' | 'makki' | 'classic' | 'modern';
export type MicStyle = 'glow' | 'minimal';
export type CrossSurahMode = 'floating' | 'popup' | 'auto' | 'off';
export type ToleranceMode = 'strict' | 'flexible' | 'tracking_only';
export type WirdUnit = 'pages' | 'ayahs';
export type ListenAutoScope = 'surah' | 'page';
export type QuranFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type AiVoiceGender = 'male' | 'female';
export type AutoCorrectLevel = 'ayah_full' | 'from_page_start' | 'mistake_spot';
export type OfflineEdition = 'full' | 'lite';
export type QuranTranslationLang = 'ar' | 'en';
export type TubeGenderFilter = 'male' | 'female' | 'all';
export type IslamicTubeFeedTab =
  | 'quran'
  | 'shorts'
  | 'podcasts'
  | 'posts'
  | 'live'
  | 'subscriptions'
  | 'history'
  | 'liked'
  | 'downloads';
export type IslamicTubeCategory =
  | 'quran'
  | 'tafsir'
  | 'tajweed'
  | 'hadith'
  | 'azkar'
  | 'nasheed'
  | 'podcast'
  | 'islamic'
  | 'live'
  | 'shorts';

export interface IslamicTubeVideo {
  id: string; // 11-char YouTube ID or 'comm_...' for community uploads
  title: string;
  channelId: string;
  channelTitle: string;
  channelAvatar?: string;
  category: IslamicTubeCategory;
  speakerGender: 'male' | 'female';
  isShort: boolean;
  isLive: boolean;
  durationLabel: string;
  viewsLabel: string;
  publishedLabel: string;
  surahHint?: string;
  likesCount?: number;
  isNew?: boolean;
  description?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  isCommunityUpload?: boolean;
  isNasheed?: boolean;
}

export type RadioStationKind = 'live_radio' | 'reciter_radio' | 'podcast_radio';

export interface RadioStation {
  id: string;
  nameAr: string;
  nameEn: string;
  url: string;
  fallbackUrl?: string;
  countryAr: string;
  countryEn: string;
  category?: string;
  isRealLive?: boolean;
  stationKind?: RadioStationKind;
  youtubeId?: string;
  reciterBaseUrl?: string;
  surahCount?: number;
}

export interface SimulatedRadioNow {
  channel: string;
  channelTitleAr: string;
  channelTitleEn: string;
  reciterNameAr: string;
  reciterNameEn: string;
  surahNumber: number;
  surahNameAr: string;
  ayahNumber: number;
  ayahTextAr: string;
  audioUrl: string;
  nextAudioUrl?: string;
  announcerScriptAr: string;
  announcerScriptEn: string;
  zikrTextAr: string;
  zikrTextEn: string;
  offsetSeconds: number;
  remainingSeconds: number;
  serverTimeMs: number;
  segmentKind?: 'quran' | 'podcast' | 'azkar' | 'adhan_alert';
  countryLabelAr?: string;
  countryLabelEn?: string;
}

export interface IslamicTubePost {
  id: string;
  channelId: string;
  channelTitle: string;
  channelAvatar?: string;
  speakerGender: 'male' | 'female';
  category: 'quran' | 'hadith' | 'tafsir' | 'reminder';
  title: string;
  body: string;
  verseRef?: string;
  imageUrl?: string;
  attachedVideo?: IslamicTubeVideo;
  pollOptions?: string[];
  postUrl?: string;
  publishedLabel: string;
  likesCount: number;
  isNew?: boolean;
}

export interface IslamicTubeSubscription {
  channelId: string;
  channelTitle: string;
  speakerGender: 'male' | 'female';
  category: IslamicTubeCategory;
  subscribedAt: string;
  lastSeenVideoId?: string;
  sampleVideoId?: string;
}

export interface IslamicTubePlaylist {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl?: string;
  videoCountLabel?: string;
}

export interface IslamicTubeWatchEntry {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  category: IslamicTubeCategory;
  watchedAt: string;
}
export type RecitationStudioMode =
  | 'clean_correct'
  | 'strict_retry_alert'
  | 'reciter_correct_retry'
  | 'full';

export interface ImitateConfig {
  speed: number; // 0.75 | 0.85 | 1
  useRange: boolean;
  fromAyah: number | null;
  toAyah: number | null;
  segmentByPhrase: boolean;
}

export interface RecordedAyahWordEval {
  raw: string;
  isCorrect: boolean;
  spokenWord?: string;
}

export interface RecordedAyahEntry {
  ayahNumber: number; // global 1..6236
  ayahNumberInSurah: number;
  text: string;
  isCorrect: boolean;
  accuracyPercent: number;
  durationSec: number;
  audioKey: string;
  wordsEval: RecordedAyahWordEval[];
}

export interface RecordedRecitationSession {
  id: string;
  createdAt: string;
  surahNumber: number;
  surahName: string;
  surahEnglishName?: string;
  sourceMode: 'read' | 'memorize' | 'imitate';
  studioMode: RecitationStudioMode;
  startAyah: number;
  endAyah: number;
  durationSec: number;
  accuracyPercent: number;
  cleanAyahsCount: number;
  mistakeAyahsCount: number;
  ayahs: RecordedAyahEntry[];
}

export interface RecitationStudioConfig {
  enabled: boolean;
  mode: RecitationStudioMode;
  useRange: boolean;
  fromAyah: number | null;
  toAyah: number | null;
  stopAfterEachAyah: boolean;
}

export interface ListenConfig {
  targetSurah: number | null; // null = currently open Surah
  fromAyah: number | null; // null = automatic
  toAyah: number | null; // null = automatic
  autoScope: ListenAutoScope;
  ayahRepeat: number; // 1..20
  surahRepeat: number; // 1..20
}

export interface TafsirBook {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  authorAr: string;
  authorEn: string;
  language: 'ar' | 'en';
  source: 'spa5k' | 'alquran';
  isCustom?: boolean;
}

export interface Reciter {
  id: string;
  nameAr: string;
  nameEn: string;
  countryAr: string;
  countryEn: string;
  audioType: 'ayah' | 'surah';
  audioFormat?: 'everyayah' | 'alquran_global';
  baseUrl: string;
  availableSurahs?: number[];
  mp3ReadId?: number;
  isCustom?: boolean;
  isUserVoice?: boolean;
}

export interface AyahTiming {
  ayah: number;
  start_time: number; // ms
  end_time: number; // ms
}

export interface Mistake {
  ayahNumber: number; // global ayah number 1..6236
  ayahNumberInSurah: number;
  wordIndex: number;
  correctWord: string;
  spokenWord?: string;
  userAudioKey?: string;
}

export interface Session {
  id: string;
  date: string;
  surahNumber: number;
  surahName: string;
  surahEnglishName?: string;
  mistakes: Mistake[];
  level: Level;
  evaluation?: Evaluation;
  type: 'mushaf' | 'memorize';
}

export interface WirdSurahTarget {
  id: string;
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  completedAyahs: number[]; // ayah numberInSurah values finished today
  completed: boolean;
}

export interface DailyWirdState {
  planActive: boolean;
  autoComplete: boolean;
  reminderEnabled: boolean;
  islamicRemindersEnabled: boolean;
  time: string;
  unit: WirdUnit;
  dailyTarget: number;
  todayDate: string; // YYYY-MM-DD
  todayPagesDone: number;
  todayAyahsDone: number;
  todayCompleted: boolean;
  streak: number;
  totalPages: number;
  totalAyahs: number;
  lastSurah: number;
  lastPageOffset: number;
  lastQuranReadAt?: string;
  historyDays: Record<string, number>;
  targets: WirdSurahTarget[];
}

export interface WirdProfile {
  id: string;
  name: string;
  wird: DailyWirdState;
}
