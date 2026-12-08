import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AdhanConfig,
  AppStyle,
  AutoManualMode,
  ColorTheme,
  CrossSurahMode,
  DailyWirdState,
  Language,
  ListenConfig,
  LiteOfflineConfig,
  MicStyle,
  MushafLayout,
  MushafOrderMode,
  MushafStyle,
  QuranFontSize,
  AiVoiceGender,
  AutoCorrectLevel,
  ImitateConfig,
  QuranTranslationLang,
  RecitationStudioConfig,
  RecitationStudioMode,
  Tab,
  Theme,
  TubeGenderFilter,
  WirdProfile,
  WirdSurahTarget,
} from './types';
import { safeStorage } from './lib/safeStorage';
import { getT } from './lib/i18n';

const getTodayKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const getYesterdayKey = (): string => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const detectBrowserLanguage = (): Language => {
  if (typeof navigator === 'undefined') return 'ar';
  const raw = String(
    navigator.language || (Array.isArray(navigator.languages) ? navigator.languages[0] : '') || 'ar'
  ).toLowerCase();
  return raw.startsWith('ar') ? 'ar' : 'en';
};

const detectBrowserTheme = (): Theme => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export const DEFAULT_LITE_OFFLINE_CONFIG: LiteOfflineConfig = {
  visualMode: 'fast_mobile',
  includeMemorize: true,
  includeWird: true,
  searchMode: 'surah_only',
  historyMode: 'compact_10',
  correctionAlertMode: 'visual_chime',
  includeQuickGuide: true,
  includeOnlineReciterStream: false,
};

interface Settings {
  language: Language;
  languageMode: AutoManualMode;
  theme: Theme;
  themeMode: AutoManualMode;
  appStyle: AppStyle;
  colorTheme: ColorTheme;
  mushafStyle: MushafStyle;
  mushafLayout: MushafLayout;
  mushafOrderMode: MushafOrderMode;
  micStyle: MicStyle;
  crossSurahMode: CrossSurahMode;
  activeProfileId: string;
  wirdProfiles: WirdProfile[];
  totalHasanat: number;
  todayMinutesDate: string;
  todayMinutesRead: number;
  selectedTafsirId: string;
  autoCloseOnSadaqallah: boolean;
  autoOpenOnBasmala: boolean;
  autoHideBarOnListen: boolean;
  quranFontSize: QuranFontSize;
  quranTranslationLang: QuranTranslationLang;
  showQuranTransliteration: boolean;
  aiVoiceGender: AiVoiceGender;
  autoCorrectLevel: AutoCorrectLevel;
  showHelpTriggers: boolean;
  dismissedGuideIds: string[];
  guideVoiceEnabled: boolean;
  neverShowWelcomeModal: boolean;
  neverShowWhatsNewModal: boolean;
  showIslamicTubeTab: boolean;
  showRadioTab: boolean;
  showAdhanTab: boolean;
  adhanConfig: AdhanConfig;
  tubeGenderFilter: TubeGenderFilter;
  tubeIncludeNasheeds: boolean;
  liteOfflineConfig: LiteOfflineConfig;
  listenConfig: ListenConfig;
  recitationStudio: RecitationStudioConfig;
  imitateConfig: ImitateConfig;
}

interface SettingsContextType extends Settings {
  dailyWird: DailyWirdState;
  activeProfileName: string;
  activeTab: Tab;
  setActiveTabTheme: (tab: Tab) => void;
  t: ReturnType<typeof getT>;
  dismissGuideId: (id: string) => void;
  restoreGuideId: (id: string) => void;
  restoreAllGuides: () => void;
  isGuideDismissed: (id: string) => boolean;
  updateSettings: (
    newSettings: Partial<
      Omit<
        Settings,
        'wirdProfiles' | 'activeProfileId' | 'listenConfig' | 'recitationStudio' | 'imitateConfig' | 'adhanConfig'
      >
    >
  ) => void;
  updateAdhanConfig: (partial: Partial<AdhanConfig>) => void;
  updateListenConfig: (partial: Partial<ListenConfig>) => void;
  updateRecitationStudio: (partial: Partial<RecitationStudioConfig>) => void;
  updateImitateConfig: (partial: Partial<ImitateConfig>) => void;
  updateDailyWird: (partial: Partial<DailyWirdState>) => void;
  recordWirdProgress: (
    pagesDelta: number,
    ayahsDelta: number,
    surahNum?: number,
    pageOffset?: number
  ) => void;
  addWirdSurahTarget: (
    target: Omit<WirdSurahTarget, 'id' | 'completedAyahs' | 'completed'>
  ) => void;
  removeWirdSurahTarget: (targetId: string) => void;
  markWirdAyahRead: (surahNumber: number, ayahNumberInSurah: number) => void;
  toggleWirdTargetComplete: (targetId: string) => void;
  touchLastQuranRead: () => void;
  addWirdProfile: (name: string) => void;
  switchWirdProfile: (id: string) => void;
  renameWirdProfile: (id: string, name: string) => void;
  deleteWirdProfile: (id: string) => void;
  distributeWirdAcrossProfiles: (
    assignments: Array<{
      profileId: string;
      surahNumber: number;
      surahName: string;
      startAyah: number;
      endAyah: number;
    }>
  ) => void;
  addHasanat: (lettersCount: number) => void;
  addReadingMinutes: (minutesDelta: number) => void;
}

const createDefaultDailyWird = (): DailyWirdState => ({
  planActive: true,
  autoComplete: true,
  reminderEnabled: false,
  islamicRemindersEnabled: true,
  time: '06:00',
  unit: 'pages',
  dailyTarget: 4,
  todayDate: getTodayKey(),
  todayPagesDone: 0,
  todayAyahsDone: 0,
  todayCompleted: false,
  streak: 0,
  totalPages: 0,
  totalAyahs: 0,
  lastSurah: 1,
  lastPageOffset: 0,
  historyDays: {},
  targets: [],
});

const defaultListenConfig: ListenConfig = {
  targetSurah: null,
  fromAyah: null,
  toAyah: null,
  autoScope: 'surah',
  ayahRepeat: 1,
  surahRepeat: 1,
};

const defaultRecitationStudio: RecitationStudioConfig = {
  enabled: false,
  mode: 'clean_correct',
  useRange: false,
  fromAyah: null,
  toAyah: null,
  stopAfterEachAyah: false,
};

const defaultImitateConfig: ImitateConfig = {
  speed: 1,
  useRange: false,
  fromAyah: null,
  toAyah: null,
  segmentByPhrase: false,
};

const defaultAdhanConfig: AdhanConfig = {
  countryCode: 'SA',
  cityId: 'makkah',
  cityNameAr: 'مكة المكرمة',
  cityNameEn: 'Makkah',
  latitude: 21.4225,
  longitude: 39.8262,
  methodId: 4,
  muezzinId: 'makkah_ali_mulla',
  lengthMode: 'full',
  announceBeforeAdhan: true,
  enabledPrayers: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
  manualTimes: {},
};

const defaultSettings: Settings = {
  language: detectBrowserLanguage(),
  languageMode: 'auto',
  theme: detectBrowserTheme(),
  themeMode: 'auto',
  appStyle: 'liquid',
  colorTheme: 'emerald',
  mushafStyle: 'madani',
  mushafLayout: 'book',
  mushafOrderMode: 'standard',
  micStyle: 'glow',
  crossSurahMode: 'floating',
  activeProfileId: 'primary',
  wirdProfiles: [
    {
      id: 'primary',
      name: 'أنت (الأساسي)',
      wird: createDefaultDailyWird(),
    },
  ],
  totalHasanat: 0,
  todayMinutesDate: getTodayKey(),
  todayMinutesRead: 0,
  selectedTafsirId: 'ar-tafseer-al-saddi',
  autoCloseOnSadaqallah: true,
  autoOpenOnBasmala: false,
  autoHideBarOnListen: true,
  quranFontSize: 'md',
  quranTranslationLang: 'ar',
  showQuranTransliteration: true,
  aiVoiceGender: 'male',
  autoCorrectLevel: 'ayah_full',
  showHelpTriggers: true,
  dismissedGuideIds: [],
  guideVoiceEnabled: true,
  neverShowWelcomeModal: false,
  neverShowWhatsNewModal: false,
  showIslamicTubeTab: true,
  showRadioTab: true,
  showAdhanTab: false, // Opt-in by default via What's New banner or Settings
  adhanConfig: defaultAdhanConfig,
  tubeGenderFilter: 'male',
  tubeIncludeNasheeds: true,
  liteOfflineConfig: DEFAULT_LITE_OFFLINE_CONFIG,
  listenConfig: defaultListenConfig,
  recitationStudio: defaultRecitationStudio,
  imitateConfig: defaultImitateConfig,
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const checkDailyCompletion = (
  w: DailyWirdState,
  pagesDone: number,
  ayahsDone: number,
  targets: WirdSurahTarget[]
): boolean => {
  if (!w.autoComplete) return w.todayCompleted;
  if (targets.length > 0 && targets.every((tg) => tg.completed)) return true;
  const doneVal = w.unit === 'pages' ? pagesDone : ayahsDone;
  return doneVal >= Math.max(1, w.dailyTarget);
};

const rolloverWirdState = (rawWird: Partial<DailyWirdState> | undefined): DailyWirdState => {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const rawTargets: WirdSurahTarget[] = Array.isArray(rawWird?.targets) ? rawWird.targets : [];
  const merged: DailyWirdState = {
    ...createDefaultDailyWird(),
    ...(rawWird || {}),
    historyDays: { ...(rawWird?.historyDays || {}) },
    targets: rawTargets,
  };

  if (merged.todayDate !== today) {
    const hadYesterdayActivity = (merged.historyDays[yesterday] || 0) > 0;
    if (!hadYesterdayActivity && merged.todayDate !== yesterday && merged.streak > 0) {
      merged.streak = 0;
    }
    merged.todayDate = today;
    merged.todayPagesDone = 0;
    merged.todayAyahsDone = 0;
    merged.todayCompleted = false;
    merged.targets = merged.targets.map((tg) => ({
      ...tg,
      completedAyahs: [],
      completed: false,
    }));
  }
  return merged;
};

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<Tab>('home');

  const [settings, setSettings] = useState<Settings>(() => {
    const saved = safeStorage.getItem('rattil_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        let profiles: WirdProfile[] = [];

        if (Array.isArray(parsed.wirdProfiles) && parsed.wirdProfiles.length > 0) {
          profiles = parsed.wirdProfiles.map((p: any, idx: number) => ({
            id: String(p.id || `profile_${idx}`),
            name: String(p.name || 'قارئ'),
            wird: rolloverWirdState(p.wird),
          }));
        } else {
          profiles = [
            {
              id: 'primary',
              name: parsed.language === 'en' ? 'You (Primary)' : 'أنت (الأساسي)',
              wird: rolloverWirdState(parsed.dailyWird),
            },
          ];
        }

        const activeId =
          parsed.activeProfileId && profiles.some((p) => p.id === parsed.activeProfileId)
            ? parsed.activeProfileId
            : profiles[0].id;

        const today = getTodayKey();
        const isSameMinDay = parsed.todayMinutesDate === today;

        const rawListen = parsed.listenConfig || {};
        const listenConfig: ListenConfig = {
          targetSurah:
            typeof rawListen.targetSurah === 'number' && rawListen.targetSurah >= 1
              ? rawListen.targetSurah
              : null,
          fromAyah:
            typeof rawListen.fromAyah === 'number' && rawListen.fromAyah >= 1
              ? rawListen.fromAyah
              : null,
          toAyah:
            typeof rawListen.toAyah === 'number' && rawListen.toAyah >= 1
              ? rawListen.toAyah
              : null,
          autoScope: rawListen.autoScope === 'page' ? 'page' : 'surah',
          ayahRepeat:
            typeof rawListen.ayahRepeat === 'number' && rawListen.ayahRepeat >= 1
              ? Math.min(20, rawListen.ayahRepeat)
              : 1,
          surahRepeat:
            typeof rawListen.surahRepeat === 'number' && rawListen.surahRepeat >= 1
              ? Math.min(20, rawListen.surahRepeat)
              : 1,
        };

        const rawStudio = parsed.recitationStudio || {};
        const validStudioModes: RecitationStudioMode[] = [
          'clean_correct',
          'strict_retry_alert',
          'reciter_correct_retry',
          'full',
        ];
        const recitationStudio: RecitationStudioConfig = {
          enabled: Boolean(rawStudio.enabled),
          mode: validStudioModes.includes(rawStudio.mode) ? rawStudio.mode : 'clean_correct',
          useRange: Boolean(rawStudio.useRange),
          fromAyah:
            typeof rawStudio.fromAyah === 'number' && rawStudio.fromAyah >= 1
              ? rawStudio.fromAyah
              : null,
          toAyah:
            typeof rawStudio.toAyah === 'number' && rawStudio.toAyah >= 1
              ? rawStudio.toAyah
              : null,
          stopAfterEachAyah: Boolean(rawStudio.stopAfterEachAyah),
        };

        const rawImitate = parsed.imitateConfig || {};
        const imitateConfig: ImitateConfig = {
          speed:
            rawImitate.speed === 0.75 || rawImitate.speed === 0.85 || rawImitate.speed === 1
              ? rawImitate.speed
              : 1,
          useRange: Boolean(rawImitate.useRange),
          fromAyah:
            typeof rawImitate.fromAyah === 'number' && rawImitate.fromAyah >= 1
              ? rawImitate.fromAyah
              : null,
          toAyah:
            typeof rawImitate.toAyah === 'number' && rawImitate.toAyah >= 1
              ? rawImitate.toAyah
              : null,
          segmentByPhrase: Boolean(rawImitate.segmentByPhrase),
        };

        const rawLite = parsed.liteOfflineConfig || {};
        const liteOfflineConfig: LiteOfflineConfig = {
          visualMode: rawLite.visualMode === 'full_glass' ? 'full_glass' : 'fast_mobile',
          includeMemorize: typeof rawLite.includeMemorize === 'boolean' ? rawLite.includeMemorize : true,
          includeWird: typeof rawLite.includeWird === 'boolean' ? rawLite.includeWird : true,
          searchMode:
            rawLite.searchMode === 'full_ayahs' || rawLite.searchMode === 'off'
              ? rawLite.searchMode
              : 'surah_only',
          historyMode:
            rawLite.historyMode === 'full' || rawLite.historyMode === 'off'
              ? rawLite.historyMode
              : 'compact_10',
          correctionAlertMode:
            rawLite.correctionAlertMode === 'visual_only' ? 'visual_only' : 'visual_chime',
          includeQuickGuide:
            typeof rawLite.includeQuickGuide === 'boolean' ? rawLite.includeQuickGuide : true,
          includeOnlineReciterStream: Boolean(rawLite.includeOnlineReciterStream),
        };

        const resolvedLangMode: AutoManualMode =
          parsed.languageMode === 'manual' ? 'manual' : 'auto';
        const resolvedThemeMode: AutoManualMode =
          parsed.themeMode === 'manual' ? 'manual' : 'auto';

        return {
          ...defaultSettings,
          languageMode: resolvedLangMode,
          language:
            resolvedLangMode === 'auto'
              ? detectBrowserLanguage()
              : parsed.language === 'en'
              ? 'en'
              : 'ar',
          themeMode: resolvedThemeMode,
          theme:
            resolvedThemeMode === 'auto'
              ? detectBrowserTheme()
              : parsed.theme === 'light'
              ? 'light'
              : 'dark',
          appStyle: parsed.appStyle || 'liquid',
          colorTheme: parsed.colorTheme || 'emerald',
          mushafStyle: parsed.mushafStyle || 'madani',
          mushafLayout: parsed.mushafLayout === 'scroll' ? 'scroll' : 'book',
          mushafOrderMode: parsed.mushafOrderMode === 'reversed' ? 'reversed' : 'standard',
          micStyle: parsed.micStyle === 'minimal' ? 'minimal' : 'glow',
          crossSurahMode: parsed.crossSurahMode || 'floating',
          activeProfileId: activeId,
          wirdProfiles: profiles,
          totalHasanat: Number.isFinite(parsed.totalHasanat) ? Math.max(0, parsed.totalHasanat) : 0,
          todayMinutesDate: today,
          todayMinutesRead:
            isSameMinDay && Number.isFinite(parsed.todayMinutesRead)
              ? Math.max(0, parsed.todayMinutesRead)
              : 0,
          selectedTafsirId: String(parsed.selectedTafsirId || defaultSettings.selectedTafsirId),
          autoCloseOnSadaqallah:
            typeof parsed.autoCloseOnSadaqallah === 'boolean' ? parsed.autoCloseOnSadaqallah : true,
          autoOpenOnBasmala:
            typeof parsed.autoOpenOnBasmala === 'boolean' ? parsed.autoOpenOnBasmala : false,
          autoHideBarOnListen:
            typeof parsed.autoHideBarOnListen === 'boolean' ? parsed.autoHideBarOnListen : true,
          quranFontSize:
            parsed.quranFontSize === 'sm' ||
            parsed.quranFontSize === 'md' ||
            parsed.quranFontSize === 'lg' ||
            parsed.quranFontSize === 'xl'
              ? parsed.quranFontSize
              : 'md',
          quranTranslationLang: parsed.quranTranslationLang === 'en' ? 'en' : 'ar',
          showQuranTransliteration:
            typeof parsed.showQuranTransliteration === 'boolean'
              ? parsed.showQuranTransliteration
              : true,
          aiVoiceGender: parsed.aiVoiceGender === 'female' ? 'female' : 'male',
          autoCorrectLevel:
            parsed.autoCorrectLevel === 'from_page_start' ||
            parsed.autoCorrectLevel === 'mistake_spot' ||
            parsed.autoCorrectLevel === 'ayah_full'
              ? parsed.autoCorrectLevel
              : 'ayah_full',
          showHelpTriggers:
            typeof parsed.showHelpTriggers === 'boolean' ? parsed.showHelpTriggers : true,
          dismissedGuideIds: Array.isArray(parsed.dismissedGuideIds)
            ? parsed.dismissedGuideIds.filter((x: unknown): x is string => typeof x === 'string')
            : [],
          guideVoiceEnabled:
            typeof parsed.guideVoiceEnabled === 'boolean' ? parsed.guideVoiceEnabled : true,
          neverShowWelcomeModal:
            typeof parsed.neverShowWelcomeModal === 'boolean'
              ? parsed.neverShowWelcomeModal
              : false,
          neverShowWhatsNewModal:
            typeof parsed.neverShowWhatsNewModal === 'boolean'
              ? parsed.neverShowWhatsNewModal
              : false,
          showIslamicTubeTab:
            typeof parsed.showIslamicTubeTab === 'boolean' ? parsed.showIslamicTubeTab : true,
          showRadioTab:
            typeof parsed.showRadioTab === 'boolean' ? parsed.showRadioTab : true,
          showAdhanTab:
            typeof parsed.showAdhanTab === 'boolean' ? parsed.showAdhanTab : false,
          adhanConfig: {
            ...defaultAdhanConfig,
            ...(parsed.adhanConfig || {}),
            enabledPrayers: {
              ...defaultAdhanConfig.enabledPrayers,
              ...(parsed.adhanConfig?.enabledPrayers || {}),
            },
            manualTimes: {
              ...(parsed.adhanConfig?.manualTimes || {}),
            },
          },
          tubeGenderFilter:
            parsed.tubeGenderFilter === 'female' ||
            parsed.tubeGenderFilter === 'all' ||
            parsed.tubeGenderFilter === 'male'
              ? parsed.tubeGenderFilter
              : 'male',
          tubeIncludeNasheeds:
            typeof parsed.tubeIncludeNasheeds === 'boolean' ? parsed.tubeIncludeNasheeds : true,
          liteOfflineConfig,
          listenConfig,
          recitationStudio,
          imitateConfig,
        };
      } catch {
        // fallback to defaults
      }
    }
    return defaultSettings;
  });

  useEffect(() => {
    safeStorage.setItem('rattil_settings', JSON.stringify(settings));

    const root = document.documentElement;
    root.classList.remove(
      'light',
      'dark',
      'theme-emerald',
      'theme-blue',
      'theme-purple',
      'theme-glass',
      'theme-minimal',
      'theme-liquid'
    );

    root.classList.add(settings.theme);
    root.classList.add(`theme-${settings.colorTheme}`);
    if (settings.appStyle !== 'default') {
      root.classList.add(`theme-${settings.appStyle}`);
    }

    // Ensure any previous store color overrides are completely cleared
    root.style.removeProperty('--color-surface');
    root.style.removeProperty('--color-surface-container');
    root.style.removeProperty('--color-surface-variant');
    root.style.removeProperty('--color-primary');
    root.style.removeProperty('--color-primary-dim');
    root.style.removeProperty('--color-secondary');
    root.style.removeProperty('--color-on-surface');
    root.style.removeProperty('--color-on-surface-variant');
    root.style.removeProperty('--radius-container');

    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings]);

  // Live Browser/Device Sync for Language & Dark/Light Mode when in 'auto' mode
  useEffect(() => {
    const syncDevicePrefs = () => {
      setSettings((prev) => {
        const nextLang = prev.languageMode === 'auto' ? detectBrowserLanguage() : prev.language;
        const nextTheme = prev.themeMode === 'auto' ? detectBrowserTheme() : prev.theme;
        if (nextLang === prev.language && nextTheme === prev.theme) return prev;
        return { ...prev, language: nextLang, theme: nextTheme };
      });
    };

    const mql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    if (mql) {
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', syncDevicePrefs);
      } else if (typeof (mql as any).addListener === 'function') {
        (mql as any).addListener(syncDevicePrefs);
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('languagechange', syncDevicePrefs);
    }

    return () => {
      if (mql) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', syncDevicePrefs);
        } else if (typeof (mql as any).removeListener === 'function') {
          (mql as any).removeListener(syncDevicePrefs);
        }
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('languagechange', syncDevicePrefs);
      }
    };
  }, []);

  const activeProfile =
    settings.wirdProfiles.find((p) => p.id === settings.activeProfileId) ||
    settings.wirdProfiles[0];
  const dailyWird = activeProfile.wird;

  const updateActiveWird = (updater: (prevWird: DailyWirdState) => DailyWirdState) => {
    setSettings((prev) => ({
      ...prev,
      wirdProfiles: prev.wirdProfiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, wird: updater(p.wird) } : p
      ),
    }));
  };

  const updateSettings = (
    newSettings: Partial<
      Omit<
        Settings,
        'wirdProfiles' | 'activeProfileId' | 'listenConfig' | 'recitationStudio' | 'imitateConfig' | 'adhanConfig'
      >
    >
  ) => {
    setSettings((prev) => {
      const next: Settings = { ...prev, ...newSettings };
      if (newSettings.languageMode === 'auto') {
        next.language = detectBrowserLanguage();
      } else if (newSettings.language !== undefined && newSettings.languageMode === undefined) {
        next.languageMode = 'manual';
      }
      if (newSettings.themeMode === 'auto') {
        next.theme = detectBrowserTheme();
      } else if (newSettings.theme !== undefined && newSettings.themeMode === undefined) {
        next.themeMode = 'manual';
      }
      return next;
    });
  };

  const updateAdhanConfig = useCallback((partial: Partial<AdhanConfig>) => {
    setSettings((prev) => ({
      ...prev,
      adhanConfig: {
        ...prev.adhanConfig,
        ...partial,
        enabledPrayers: {
          ...prev.adhanConfig.enabledPrayers,
          ...(partial.enabledPrayers || {}),
        },
        manualTimes: partial.manualTimes ?? prev.adhanConfig.manualTimes,
      },
    }));
  }, []);

  const dismissGuideId = useCallback((id: string) => {
    if (!id) return;
    setSettings((prev) =>
      prev.dismissedGuideIds.includes(id)
        ? prev
        : { ...prev, dismissedGuideIds: [...prev.dismissedGuideIds, id] }
    );
  }, []);

  const restoreGuideId = useCallback((id: string) => {
    setSettings((prev) => ({
      ...prev,
      showHelpTriggers: true,
      dismissedGuideIds: prev.dismissedGuideIds.filter((g) => g !== id),
    }));
  }, []);

  const restoreAllGuides = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      showHelpTriggers: true,
      dismissedGuideIds: [],
    }));
  }, []);

  const isGuideDismissed = useCallback(
    (id: string) => !settings.showHelpTriggers || settings.dismissedGuideIds.includes(id),
    [settings.showHelpTriggers, settings.dismissedGuideIds]
  );

  const updateListenConfig = useCallback((partial: Partial<ListenConfig>) => {
    setSettings((prev) => ({
      ...prev,
      listenConfig: {
        ...prev.listenConfig,
        ...partial,
      },
    }));
  }, []);

  const updateRecitationStudio = useCallback((partial: Partial<RecitationStudioConfig>) => {
    setSettings((prev) => ({
      ...prev,
      recitationStudio: {
        ...prev.recitationStudio,
        ...partial,
      },
    }));
  }, []);

  const updateImitateConfig = useCallback((partial: Partial<ImitateConfig>) => {
    setSettings((prev) => ({
      ...prev,
      imitateConfig: {
        ...prev.imitateConfig,
        ...partial,
      },
    }));
  }, []);

  const updateDailyWird = (partial: Partial<DailyWirdState>) => {
    setSettings((prev) => ({
      ...prev,
      wirdProfiles: prev.wirdProfiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, wird: { ...p.wird, ...partial } } : p
      ),
    }));
  };

  const touchLastQuranRead = () => {
    const nowIso = new Date().toISOString();
    updateActiveWird((w) => ({ ...w, lastQuranReadAt: nowIso }));
  };

  const recordWirdProgress = (
    pagesDelta: number,
    ayahsDelta: number,
    surahNum?: number,
    pageOffset?: number
  ) => {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const nowIso = new Date().toISOString();

    setSettings((prev) => {
      const nextProfiles = prev.wirdProfiles.map((p) => {
        if (p.id !== prev.activeProfileId) return p;
        const w = p.wird;
        const isNewDay = w.todayDate !== today;
        const basePages = isNewDay ? 0 : w.todayPagesDone;
        const baseAyahs = isNewDay ? 0 : w.todayAyahsDone;
        const baseTargets = isNewDay
          ? w.targets.map((tg) => ({ ...tg, completedAyahs: [], completed: false }))
          : w.targets;

        const nextPages = Math.max(0, basePages + pagesDelta);
        const nextAyahs = Math.max(0, baseAyahs + ayahsDelta);
        const prevTodayValue = w.historyDays[today] || 0;
        const addedValue = w.unit === 'pages' ? Math.max(0, pagesDelta) : Math.max(0, ayahsDelta);
        const nextTodayValue = prevTodayValue + addedValue;

        let nextStreak = w.streak;
        if (prevTodayValue === 0 && nextTodayValue > 0) {
          const hadYesterday = (w.historyDays[yesterday] || 0) > 0;
          nextStreak = hadYesterday ? w.streak + 1 : 1;
        }

        const nextCompleted = isNewDay
          ? false
          : checkDailyCompletion(w, nextPages, nextAyahs, baseTargets);

        return {
          ...p,
          wird: {
            ...w,
            todayDate: today,
            todayPagesDone: nextPages,
            todayAyahsDone: nextAyahs,
            todayCompleted: nextCompleted,
            totalPages: Math.max(0, w.totalPages + Math.max(0, pagesDelta)),
            totalAyahs: Math.max(0, w.totalAyahs + Math.max(0, ayahsDelta)),
            streak: nextStreak,
            lastSurah: surahNum ?? w.lastSurah,
            lastPageOffset: pageOffset ?? w.lastPageOffset,
            lastQuranReadAt: nowIso,
            targets: baseTargets,
            historyDays: {
              ...w.historyDays,
              [today]: nextTodayValue,
            },
          },
        };
      });

      return {
        ...prev,
        wirdProfiles: nextProfiles,
      };
    });
  };

  const addWirdSurahTarget = (
    target: Omit<WirdSurahTarget, 'id' | 'completedAyahs' | 'completed'>
  ) => {
    const newTarget: WirdSurahTarget = {
      ...target,
      id: `${target.surahNumber}_${target.startAyah}_${target.endAyah}_${Date.now()}`,
      completedAyahs: [],
      completed: false,
    };
    updateActiveWird((w) => ({
      ...w,
      planActive: true,
      todayCompleted: false,
      targets: [...w.targets, newTarget],
    }));
  };

  const removeWirdSurahTarget = (targetId: string) => {
    updateActiveWird((w) => ({
      ...w,
      targets: w.targets.filter((tg) => tg.id !== targetId),
    }));
  };

  const markWirdAyahRead = (surahNumber: number, ayahNumberInSurah: number) => {
    const today = getTodayKey();
    const nowIso = new Date().toISOString();

    setSettings((prev) => {
      const nextProfiles = prev.wirdProfiles.map((p) => {
        if (p.id !== prev.activeProfileId) return p;
        const w = p.wird;
        const hasMatchingTarget = w.targets.some(
          (tg) =>
            tg.surahNumber === surahNumber &&
            ayahNumberInSurah >= tg.startAyah &&
            ayahNumberInSurah <= tg.endAyah
        );
        if (!hasMatchingTarget) {
          return { ...p, wird: { ...w, lastQuranReadAt: nowIso } };
        }

        const isNewDay = w.todayDate !== today;
        const baseTargets = isNewDay
          ? w.targets.map((tg) => ({ ...tg, completedAyahs: [], completed: false }))
          : w.targets;

        const updatedTargets = baseTargets.map((tg) => {
          if (
            tg.surahNumber === surahNumber &&
            ayahNumberInSurah >= tg.startAyah &&
            ayahNumberInSurah <= tg.endAyah
          ) {
            const nextRead = tg.completedAyahs.includes(ayahNumberInSurah)
              ? tg.completedAyahs
              : [...tg.completedAyahs, ayahNumberInSurah];
            const neededCount = tg.endAyah - tg.startAyah + 1;
            const autoDone = w.autoComplete && nextRead.length >= neededCount;
            return {
              ...tg,
              completedAyahs: nextRead,
              completed: tg.completed || autoDone,
            };
          }
          return tg;
        });

        const nextCompleted = isNewDay
          ? false
          : checkDailyCompletion(w, w.todayPagesDone, w.todayAyahsDone, updatedTargets);

        return {
          ...p,
          wird: {
            ...w,
            todayDate: today,
            lastQuranReadAt: nowIso,
            targets: updatedTargets,
            todayCompleted: nextCompleted,
          },
        };
      });

      return {
        ...prev,
        wirdProfiles: nextProfiles,
      };
    });
  };

  const toggleWirdTargetComplete = (targetId: string) => {
    setSettings((prev) => {
      const nextProfiles = prev.wirdProfiles.map((p) => {
        if (p.id !== prev.activeProfileId) return p;
        const w = p.wird;
        const nextTargets = w.targets.map((tg) =>
          tg.id === targetId ? { ...tg, completed: !tg.completed } : tg
        );
        const allDone = nextTargets.length > 0 && nextTargets.every((tg) => tg.completed);
        return {
          ...p,
          wird: {
            ...w,
            targets: nextTargets,
            todayCompleted: allDone ? true : w.todayCompleted,
          },
        };
      });
      return {
        ...prev,
        wirdProfiles: nextProfiles,
      };
    });
  };

  const addWirdProfile = (name: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const id = `person_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newProfile: WirdProfile = {
      id,
      name: cleanName,
      wird: createDefaultDailyWird(),
    };
    setSettings((prev) => ({
      ...prev,
      activeProfileId: id,
      wirdProfiles: [...prev.wirdProfiles, newProfile],
    }));
  };

  const switchWirdProfile = (id: string) => {
    setSettings((prev) => ({
      ...prev,
      activeProfileId: prev.wirdProfiles.some((p) => p.id === id) ? id : prev.activeProfileId,
    }));
  };

  const renameWirdProfile = (id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSettings((prev) => ({
      ...prev,
      wirdProfiles: prev.wirdProfiles.map((p) => (p.id === id ? { ...p, name: clean } : p)),
    }));
  };

  const deleteWirdProfile = (id: string) => {
    setSettings((prev) => {
      if (prev.wirdProfiles.length <= 1) return prev;
      const nextList = prev.wirdProfiles.filter((p) => p.id !== id);
      const nextActive =
        prev.activeProfileId === id ? nextList[0].id : prev.activeProfileId;
      return {
        ...prev,
        activeProfileId: nextActive,
        wirdProfiles: nextList,
      };
    });
  };

  const distributeWirdAcrossProfiles = (
    assignments: Array<{
      profileId: string;
      surahNumber: number;
      surahName: string;
      startAyah: number;
      endAyah: number;
    }>
  ) => {
    setSettings((prev) => ({
      ...prev,
      wirdProfiles: prev.wirdProfiles.map((p) => {
        const personShares = assignments.filter((a) => a.profileId === p.id);
        if (personShares.length === 0) return p;
        const newTargets: WirdSurahTarget[] = personShares.map((s, idx) => ({
          id: `${s.surahNumber}_${s.startAyah}_${s.endAyah}_${Date.now()}_${idx}`,
          surahNumber: s.surahNumber,
          surahName: s.surahName,
          startAyah: s.startAyah,
          endAyah: s.endAyah,
          completedAyahs: [],
          completed: false,
        }));
        return {
          ...p,
          wird: {
            ...p.wird,
            planActive: true,
            todayCompleted: false,
            targets: [...p.wird.targets, ...newTargets],
          },
        };
      }),
    }));
  };

  const addHasanat = useCallback((lettersCount: number) => {
    if (lettersCount <= 0) return;
    setSettings((prev) => ({
      ...prev,
      totalHasanat: prev.totalHasanat + lettersCount * 10,
    }));
  }, []);

  const addReadingMinutes = useCallback((minutesDelta: number) => {
    if (minutesDelta <= 0) return;
    const today = getTodayKey();
    setSettings((prev) => ({
      ...prev,
      todayMinutesDate: today,
      todayMinutesRead:
        (prev.todayMinutesDate === today ? prev.todayMinutesRead : 0) + minutesDelta,
    }));
  }, []);

  const t = getT(settings.language);

  return (
    <SettingsContext.Provider
      value={{
        ...settings,
        dailyWird,
        activeProfileName: activeProfile.name,
        activeTab,
        setActiveTabTheme: setActiveTab,
        t,
        dismissGuideId,
        restoreGuideId,
        restoreAllGuides,
        isGuideDismissed,
        updateSettings,
        updateAdhanConfig,
        updateListenConfig,
        updateRecitationStudio,
        updateImitateConfig,
        updateDailyWird,
        recordWirdProgress,
        addWirdSurahTarget,
        removeWirdSurahTarget,
        markWirdAyahRead,
        toggleWirdTargetComplete,
        touchLastQuranRead,
        addWirdProfile,
        switchWirdProfile,
        renameWirdProfile,
        deleteWirdProfile,
        distributeWirdAcrossProfiles,
        addHasanat,
        addReadingMinutes,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) throw new Error('useSettings must be used within SettingsProvider');
  return context;
};
