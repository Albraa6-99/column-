import { useState, useEffect, useRef } from 'react';
import {
  fetchSurahsList,
  stripTashkeel,
  parseVoiceNavigationCommand,
  getOrderedJuzList,
  SurahMeta,
} from '../lib/quranUtils';
import { downloadOfflineHtmlApp } from '../lib/offlineExport';
import { AboutAppModal } from '../components/AboutAppModal';
import { LiteOfflineCustomizerModal } from '../components/LiteOfflineCustomizerModal';
import { LiteOfflineConfig, OfflineEdition } from '../types';
import {
  BookOpen,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  Check,
  Mic,
  MicOff,
  Download,
  Compass,
  Info,
  HelpCircle,
  RotateCcw,
  Volume2,
  PlaySquare,
  Radio,
  Sparkles,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { useFirebase } from '../contexts/FirebaseContext';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
import { cn } from '../lib/utils';
import { HelpTrigger } from '../components/SpotlightGuide';

interface HomeProps {
  onSelectSurah: (surahNumber: number, pageOffset?: number, initialAyahNum?: number) => void;
  onOpenGuideCenter: () => void;
  onReopenWelcome: () => void;
}

export function Home({ onSelectSurah, onOpenGuideCenter, onReopenWelcome }: HomeProps) {
  const {
    language,
    languageMode,
    theme,
    themeMode,
    appStyle,
    colorTheme,
    mushafStyle,
    mushafLayout,
    micStyle,
    crossSurahMode,
    showHelpTriggers,
    dismissedGuideIds,
    guideVoiceEnabled,
    showIslamicTubeTab,
    showRadioTab,
    showAdhanTab,
    mushafOrderMode,
    t,
    updateSettings,
    restoreAllGuides,
  } = useSettings();
  const { user, signInWithGoogle, signOutGoogle } = useFirebase();

  const [surahs, setSurahs] = useState<SurahMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);

  // Voice Command Mic on Home
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  // Offline Export State
  const [exportingOfflineEdition, setExportingOfflineEdition] = useState<OfflineEdition | null>(
    null
  );
  const [offlineStatus, setOfflineStatus] = useState<string | null>(null);
  const [showLiteCustomizer, setShowLiteCustomizer] = useState(false);

  const loadSurahs = () => {
    setLoading(true);
    setLoadError(false);
    fetchSurahsList()
      .then((list) => {
        setSurahs(list);
        setLoading(false);
      })
      .catch(() => {
        setLoadError(true);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadSurahs();
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggleVoiceCommand = () => {
    if (voiceListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setVoiceListening(false);
      return;
    }

    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      setVoiceFeedback(t.speechUnsupported);
      return;
    }

    setVoiceFeedback(null);
    setVoiceTranscript('');
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    let handled = false;
    let latestTranscript = '';

    const runStart = (langCode: string) => {
      const recognition = new SpeechRecognition();
      recognition.lang = langCode;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognition.onresult = (event: any) => {
        let txt = '';
        let isFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          txt += event.results[i][0].transcript + ' ';
          if (event.results[i].isFinal) isFinal = true;
        }
        const cleanedTxt = txt.trim();
        latestTranscript = cleanedTxt;
        setVoiceTranscript(cleanedTxt);

        if (isFinal && cleanedTxt) {
          handled = true;
          const parsed = parseVoiceNavigationCommand(cleanedTxt, surahs);
          setVoiceListening(false);
          if (parsed) {
            const zeroBasedPageOffset = parsed.pageWithinSurah
              ? Math.max(0, parsed.pageWithinSurah - 1)
              : 0;
            onSelectSurah(parsed.surahNumber, zeroBasedPageOffset);
          } else {
            setSearch(cleanedTxt);
            setVoiceFeedback(t.voiceNotMatched);
          }
        }
      };

      recognition.onerror = (ev: any) => {
        const err = String(ev?.error || '');
        if (err === 'language-not-supported' && langCode === 'ar-SA') {
          runStart('ar');
          return;
        }
        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
          setVoiceFeedback(t.micDenied);
        } else if (err === 'network') {
          setVoiceFeedback(t.speechNetworkError);
        }
        setVoiceListening(false);
      };

      recognition.onend = () => {
        setVoiceListening(false);
        if (!handled && latestTranscript) {
          handled = true;
          const parsed = parseVoiceNavigationCommand(latestTranscript, surahs);
          if (parsed) {
            const zeroBasedPageOffset = parsed.pageWithinSurah
              ? Math.max(0, parsed.pageWithinSurah - 1)
              : 0;
            onSelectSurah(parsed.surahNumber, zeroBasedPageOffset);
          } else {
            setSearch(latestTranscript);
            setVoiceFeedback(t.voiceNotMatched);
          }
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setVoiceListening(true);
      } catch {
        setVoiceListening(false);
      }
    };

    runStart('ar-SA');
  };

  const handleDownloadOffline = async (
    edition: OfflineEdition,
    customLiteConfig?: LiteOfflineConfig
  ) => {
    if (exportingOfflineEdition) return;
    setExportingOfflineEdition(edition);
    setOfflineStatus(null);
    try {
      await downloadOfflineHtmlApp(edition, customLiteConfig);
      setOfflineStatus(t.offlineDownloadSuccess);
      if (edition === 'lite') {
        setShowLiteCustomizer(false);
      }
    } catch {
      setOfflineStatus(t.offlineDownloadFailed);
    } finally {
      setExportingOfflineEdition(null);
    }
  };

  const normalizedQuery = stripTashkeel(search.trim()).toLowerCase();
  const baseSurahs = mushafOrderMode === 'reversed' ? [...surahs].reverse() : surahs;
  const filteredSurahs = baseSurahs.filter((s) => {
    if (!normalizedQuery) return true;
    const arClean = stripTashkeel(s.name).toLowerCase();
    const enClean = s.englishName.toLowerCase();
    const numStr = String(s.number);
    return (
      arClean.includes(normalizedQuery) ||
      enClean.includes(normalizedQuery) ||
      numStr === normalizedQuery
    );
  });
  const orderedJuzList = getOrderedJuzList(mushafOrderMode);

  return (
    <div
      className="w-full max-w-7xl mx-auto pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6 lg:px-8"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <header className="flex items-end justify-between gap-3 pt-2 sm:pt-4 mb-5 sm:mb-6">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[clamp(1.75rem,7vw,3rem)] text-[var(--color-secondary)] leading-tight font-quran">
              {t.appName}
            </h1>
          </div>
          <p className="text-xs sm:text-base text-[var(--color-on-surface-variant)] max-w-xl">
            {t.tagline}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id="home-guide-btn"
              onClick={onOpenGuideCenter}
              aria-label={t.homeGuideBtn}
              title={t.homeGuideBtn}
              className="min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 liquid-glass-pill flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <HelpCircle size={17} />
              <span className="hidden md:inline">{t.homeGuideBtn}</span>
            </button>
            <HelpTrigger id="home-guide-btn" />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id="home-about"
              onClick={() => setShowAboutModal(true)}
              aria-label={t.aboutAppBtn}
              title={t.aboutAppBtn}
              className="min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 liquid-glass-pill flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Info size={17} className="text-[var(--color-secondary)]" />
              <span className="hidden lg:inline">{t.aboutModalTitle}</span>
            </button>
            <HelpTrigger id="home-about" />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              data-coach-id="home-settings-toggle"
              onClick={() => setShowSettings(!showSettings)}
              aria-expanded={showSettings}
              className="min-h-[42px] sm:min-h-[44px] px-3.5 sm:px-4 py-2 liquid-glass-pill flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <SlidersHorizontal size={17} className="text-[var(--color-primary)]" />
              <span className="hidden sm:inline">{t.settingsTitle}</span>
            </button>
            <HelpTrigger id="home-settings-toggle" />
          </div>
        </div>
      </header>

      <PWAInstallBanner />

      {/* Customization Panel */}
      {showSettings && (
        <section className="mb-8 p-5 sm:p-6 ui-panel flex flex-col gap-6">
          <div className="flex items-center justify-between border-b border-[var(--color-surface-variant)] pb-3">
            <h2 className="font-bold text-[var(--color-on-surface)] text-lg">
              {t.settingsTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="flex flex-col gap-4">
              <div data-coach-id="hs-theme" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.themeLabel}
                  </span>
                  <HelpTrigger id="hs-theme" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ themeMode: 'auto' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      themeMode === 'auto'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.themeAutoDevice}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'dark', themeMode: 'manual' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      themeMode === 'manual' && theme === 'dark'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.dark}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'light', themeMode: 'manual' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      themeMode === 'manual' && theme === 'light'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.light}
                  </button>
                </div>
                {themeMode === 'auto' && (
                  <span className="text-[11px] text-[var(--color-primary)] px-1">
                    {t.themeAutoBadge}
                  </span>
                )}
              </div>

              <div data-coach-id="hs-language" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.languageLabel}
                  </span>
                  <HelpTrigger id="hs-language" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ languageMode: 'auto' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      languageMode === 'auto'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.langAutoDevice}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'ar', languageMode: 'manual' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      languageMode === 'manual' && language === 'ar'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.langArabic}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'en', languageMode: 'manual' })}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      languageMode === 'manual' && language === 'en'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    {t.langEnglish}
                  </button>
                </div>
                {languageMode === 'auto' && (
                  <span className="text-[11px] text-[var(--color-primary)] px-1">
                    {t.langAutoBadge}
                  </span>
                )}
              </div>

              <div data-coach-id="hs-palette" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.paletteLabel}
                  </span>
                  <HelpTrigger id="hs-palette" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['emerald', t.emerald],
                      ['blue', t.blue],
                      ['purple', t.purple],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => updateSettings({ colorTheme: val })}
                      className={`min-h-[44px] px-3 py-2 rounded-full border text-sm font-semibold transition-colors cursor-pointer ${
                        colorTheme === val
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div data-coach-id="hs-appstyle" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.appStyleLabel}
                  </span>
                  <HelpTrigger id="hs-appstyle" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['liquid', t.styleLiquid],
                      ['glass', t.styleGlass],
                      ['default', t.styleDefault],
                      ['minimal', t.styleMinimal],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => updateSettings({ appStyle: val })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        appStyle === val
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div data-coach-id="hs-mushafstyle" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.mushafStyleLabel}
                  </span>
                  <HelpTrigger id="hs-mushafstyle" />
                </div>
                <div className="grid grid-cols-2 gap-2">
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
                      onClick={() => updateSettings({ mushafStyle: val })}
                      className={`min-h-[44px] px-3 py-2 rounded-full border text-sm font-semibold transition-colors cursor-pointer ${
                        mushafStyle === val
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div data-coach-id="hs-layout" className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--color-on-surface)]">
                      {t.mushafLayoutLabel}
                    </span>
                    <HelpTrigger id="hs-layout" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => updateSettings({ mushafLayout: 'book' })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        mushafLayout === 'book'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {t.layoutBook}
                    </button>
                    <button
                      onClick={() => updateSettings({ mushafLayout: 'scroll' })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        mushafLayout === 'scroll'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {t.layoutScroll}
                    </button>
                  </div>
                </div>

                <div data-coach-id="hs-micstyle" className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--color-on-surface)]">
                      {t.micStyleLabel}
                    </span>
                    <HelpTrigger id="hs-micstyle" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => updateSettings({ micStyle: 'glow' })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        micStyle === 'glow'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {t.micGlow}
                    </button>
                    <button
                      onClick={() => updateSettings({ micStyle: 'minimal' })}
                      className={`min-h-[44px] px-2.5 py-2 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        micStyle === 'minimal'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      {t.micMinimal}
                    </button>
                  </div>
                </div>
              </div>

              <div data-coach-id="hs-crosssurah" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.crossSurahLabel}
                  </span>
                  <HelpTrigger id="hs-crosssurah" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['floating', t.crossFloating],
                      ['popup', t.crossPopup],
                      ['auto', t.crossAuto],
                      ['off', t.crossOff],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => updateSettings({ crossSurahMode: val })}
                      className={`min-h-[44px] px-3 py-2 rounded-full border text-xs font-semibold text-start transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        crossSurahMode === val
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      }`}
                    >
                      <span>{label}</span>
                      {crossSurahMode === val && <Check size={14} className="shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              <div data-coach-id="hs-mushaf-order" className="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]/45">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.mushafOrderLabel}
                  </span>
                  <HelpTrigger id="hs-mushaf-order" />
                </div>
                <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                  {t.mushafOrderDesc}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ mushafOrderMode: 'standard' })}
                    className={`min-h-[44px] px-3 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      mushafOrderMode === 'standard'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    <span>{t.mushafOrderStandard}</span>
                    {mushafOrderMode === 'standard' && <Check size={14} className="shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ mushafOrderMode: 'reversed' })}
                    className={`min-h-[44px] px-3 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      mushafOrderMode === 'reversed'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    }`}
                  >
                    <span>{t.mushafOrderReversed}</span>
                    {mushafOrderMode === 'reversed' && <Check size={14} className="shrink-0" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Guide, Restore '?' Icons, Voice Narration & Optional Quran Tube Toggle */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-[var(--glass-border)]/60">
            <div data-coach-id="hs-guides-restore" className="liquid-inner-card rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                  <HelpCircle size={16} />
                  <span>{t.settingsGuideSectionTitle}</span>
                </span>
                <HelpTrigger id="hs-guides-restore" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateSettings({ showHelpTriggers: !showHelpTriggers })}
                  className={cn(
                    'min-h-[42px] px-3 rounded-full border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer',
                    showHelpTriggers
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                      : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                  )}
                >
                  <span className="truncate">{t.guideHelpTriggersToggle}</span>
                  <span>{showHelpTriggers ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ guideVoiceEnabled: !guideVoiceEnabled })}
                  className={cn(
                    'min-h-[42px] px-3 rounded-full border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer',
                    guideVoiceEnabled
                      ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/16 text-[var(--color-secondary)]'
                      : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                  )}
                >
                  <span className="flex items-center gap-1 truncate">
                    <Volume2 size={14} className="shrink-0" />
                    <span className="truncate">{t.guideVoiceNarrationToggle}</span>
                  </span>
                  <span>{guideVoiceEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={restoreAllGuides}
                  className="min-h-[38px] px-3.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                >
                  <RotateCcw size={13} />
                  <span>
                    {t.guideRestoreAllBtn} ({dismissedGuideIds.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenGuideCenter}
                  className="min-h-[38px] px-3.5 rounded-full liquid-glass-pill text-xs font-bold text-[var(--color-on-surface)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass size={13} className="text-[var(--color-secondary)]" />
                  <span>{t.homeGuideBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={onReopenWelcome}
                  className="min-h-[38px] px-3.5 rounded-full liquid-glass-pill text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles size={13} className="text-[var(--color-secondary)]" />
                  <span>{t.guideReenableWelcomeBtn}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div data-coach-id="hs-tube-toggle" className="liquid-inner-card rounded-3xl p-4 space-y-2.5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                      <PlaySquare size={16} />
                      <span>{t.settingsShowTubeLabel}</span>
                    </span>
                    <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                      {t.settingsShowTubeDesc}
                    </p>
                  </div>
                  <HelpTrigger id="hs-tube-toggle" />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateSettings({ showIslamicTubeTab: !showIslamicTubeTab })}
                    className={cn(
                      'min-h-[42px] px-4 rounded-full border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors',
                      showIslamicTubeTab
                        ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    <PlaySquare size={14} />
                    <span>{showIslamicTubeTab ? t.tubeTabQuran + ' · ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              <div data-coach-id="hs-radio-toggle" className="liquid-inner-card rounded-3xl p-4 space-y-2.5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <Radio size={16} />
                      <span>{t.settingsShowRadioLabel}</span>
                    </span>
                    <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                      {t.settingsShowRadioDesc}
                    </p>
                  </div>
                  <HelpTrigger id="hs-radio-toggle" />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateSettings({ showRadioTab: !showRadioTab })}
                    className={cn(
                      'min-h-[42px] px-4 rounded-full border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors',
                      showRadioTab
                        ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    <Radio size={14} />
                    <span>{showRadioTab ? t.navRadio + ' · ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              <div data-coach-id="hs-adhan-toggle" className="liquid-inner-card rounded-3xl p-4 space-y-2.5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                      <Compass size={16} />
                      <span>{t.settingsShowAdhanLabel}</span>
                    </span>
                    <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                      {t.settingsShowAdhanDesc}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateSettings({ showAdhanTab: !showAdhanTab })}
                    className={cn(
                      'min-h-[42px] px-4 rounded-full border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors',
                      showAdhanTab
                        ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                        : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    <Compass size={14} />
                    <span>{showAdhanTab ? t.navAdhan + ' · ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              <div className="liquid-inner-card rounded-3xl p-4 space-y-2.5 flex flex-col justify-between">
                <div>
                  <span className="text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                    <Sparkles size={16} />
                    <span>{t.cloudAccountTitle}</span>
                  </span>
                  <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                    {t.cloudAccountDesc}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {user ? (
                    <>
                      <span className="text-xs font-bold text-[var(--color-on-surface)] truncate max-w-[200px]">
                        {t.cloudSyncedAsLabel} {user.displayName || user.email}
                      </span>
                      <button
                        type="button"
                        onClick={() => void signOutGoogle().catch(() => {})}
                        className="min-h-[38px] px-4 rounded-full border border-[var(--color-error)]/45 text-xs font-bold text-[var(--color-error)] cursor-pointer"
                      >
                        {t.googleSignOutBtn}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle().catch(() => {})}
                      className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
                    >
                      {t.googleSignInBtn}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Search + Voice Command Microphone */}
      <div className="mb-6 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center gap-1.5">
            <input
              data-coach-id="home-search-input"
              type="text"
              placeholder={t.searchSurah}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 min-w-0 min-h-[48px] liquid-glass-pill px-5 py-3 text-[var(--color-on-surface)] placeholder:text-[var(--color-on-surface-variant)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"
            />
            <HelpTrigger id="home-search-input" />
          </div>
          <div className="inline-flex items-center gap-1 shrink-0">
            <button
              data-coach-id="home-voice-mic"
              onClick={toggleVoiceCommand}
              aria-label={t.voiceSearchBtn}
              title={t.voiceSearchBtn}
              className={cn(
                'min-h-[48px] min-w-[48px] px-4 rounded-full border flex items-center justify-center gap-2 font-bold text-sm transition-colors cursor-pointer shrink-0',
                voiceListening
                  ? 'bg-[var(--color-error-dim)] border-[var(--color-error)] text-[var(--color-error)]'
                  : 'liquid-glass-pill hover:border-[var(--color-primary)] text-[var(--color-primary)]'
              )}
            >
              {voiceListening ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            <HelpTrigger id="home-voice-mic" />
          </div>
        </div>

        {(voiceListening || voiceTranscript || voiceFeedback) && (
          <p className="text-xs text-[var(--color-secondary)] px-2">
            {voiceListening ? voiceTranscript || t.voiceListening : voiceFeedback}
          </p>
        )}
      </div>

      {/* Offline Download Card for Android & Windows (Full 114 Surahs vs Lite Mobile) */}
      <div className="mb-6 p-4 sm:p-5 ui-panel rounded-3xl flex flex-col gap-3.5">
        <div className="min-w-0">
          <h2 className="font-bold text-sm sm:text-base text-[var(--color-on-surface)]">
            {t.offlineCardTitle}
          </h2>
          <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5 max-w-2xl">
            {offlineStatus || t.offlineCardDesc}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            data-coach-id="home-offline-full"
            onClick={() => handleDownloadOffline('full')}
            disabled={Boolean(exportingOfflineEdition)}
            className="p-3.5 rounded-3xl bg-[var(--color-primary)] text-[var(--color-surface)] text-start flex flex-col gap-1 cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
          >
            <span className="font-bold text-xs sm:text-sm flex items-center justify-between gap-2 w-full">
              <span className="flex items-center gap-2 min-w-0">
                <Download size={16} className="shrink-0" />
                <span>
                  {exportingOfflineEdition === 'full' ? t.downloadingOffline : t.downloadOfflineFullBtn}
                </span>
              </span>
              <HelpTrigger id="home-offline-full" onPrimary />
            </span>
            <span className="text-[11px] opacity-85 leading-relaxed">
              {t.downloadOfflineFullDesc}
            </span>
          </button>

          <button
            type="button"
            data-coach-id="home-offline-lite"
            onClick={() => setShowLiteCustomizer(true)}
            disabled={Boolean(exportingOfflineEdition)}
            className="p-3.5 rounded-3xl liquid-inner-card border-[var(--color-secondary)]/50 text-[var(--color-on-surface)] text-start flex flex-col gap-1 cursor-pointer hover:border-[var(--color-primary)] transition-all disabled:opacity-60"
          >
            <span className="font-bold text-xs sm:text-sm text-[var(--color-secondary)] flex items-center justify-between gap-2 w-full">
              <span className="flex items-center gap-2 min-w-0">
                <Download size={16} className="shrink-0" />
                <span>
                  {exportingOfflineEdition === 'lite' ? t.downloadingOffline : t.downloadOfflineLiteBtn}
                </span>
              </span>
              <HelpTrigger id="home-offline-lite" />
            </span>
            <span className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
              {t.downloadOfflineLiteDesc}
            </span>
          </button>
        </div>
      </div>

      {/* Built-in 30-Juz Quick Navigator */}
      <section data-coach-id="home-juz-nav" className="mb-6 ui-panel rounded-3xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Compass size={16} className="text-[var(--color-primary)]" />
            <h2 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)]">
              {t.juzQuickNavTitle}
            </h2>
          </div>
          <HelpTrigger id="home-juz-nav" />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
          {orderedJuzList.map((j) => (
            <button
              key={j.juz}
              onClick={() => onSelectSurah(j.surah, 0, j.ayah)}
              className="liquid-inner-card shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full hover:border-[var(--color-primary)] text-xs font-bold text-[var(--color-on-surface)] hover:text-[var(--color-primary)] cursor-pointer transition-colors"
              lang="ar"
              dir="rtl"
            >
              {j.displayShortAr}
            </button>
          ))}
        </div>
      </section>

      {/* Surahs Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="ui-panel rounded-3xl p-5 h-24 animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="ui-panel rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-4">
          <AlertCircle size={36} className="text-[var(--color-error)]" />
          <p className="text-sm text-[var(--color-on-surface-variant)]">{t.loadError}</p>
          <button
            onClick={loadSurahs}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-sm flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={16} />
            <span>{t.retry}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {filteredSurahs.map((surah, idx) => (
            <button
              key={surah.number}
              data-coach-id={idx === 0 ? 'home-surah-list' : undefined}
              onClick={() => onSelectSurah(surah.number, 0)}
              className="flex items-center justify-between p-4 sm:p-5 ui-panel rounded-3xl hover:border-[var(--color-primary)]/60 transition-all group cursor-pointer text-start min-h-[76px] min-w-0"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[var(--color-primary)]/14 flex items-center justify-center text-[var(--color-primary)] font-bold tabular-nums shrink-0">
                  {surah.number}
                </div>
                <div className="flex flex-col items-start min-w-0">
                  <span
                    className="text-xl font-quran text-[var(--color-on-surface)] group-hover:text-[var(--color-secondary)] transition-colors truncate"
                    lang="ar"
                    dir="rtl"
                  >
                    {surah.name}
                  </span>
                  <span className="text-xs text-[var(--color-on-surface-variant)] tabular-nums">
                    {language === 'en' ? `${surah.englishName} · ` : ''}
                    {surah.revelationType === 'Meccan' ? t.meccan : t.medinan} ·{' '}
                    {surah.numberOfAyahs} {t.ayahsCount}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {idx === 0 && <HelpTrigger id="home-surah-list" />}
                <BookOpen
                  className="text-[var(--color-surface-variant)] group-hover:text-[var(--color-primary)] transition-colors shrink-0"
                  size={22}
                />
              </div>
            </button>
          ))}
        </div>
      )}
      <AboutAppModal isOpen={showAboutModal} onClose={() => setShowAboutModal(false)} />
      <LiteOfflineCustomizerModal
        isOpen={showLiteCustomizer}
        onClose={() => setShowLiteCustomizer(false)}
        downloading={exportingOfflineEdition === 'lite'}
        onConfirmDownload={(config) => void handleDownloadOffline('lite', config)}
      />
    </div>
  );
}
