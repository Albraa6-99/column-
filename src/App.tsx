import { useState, useEffect, useCallback } from 'react';
import { BottomNav } from './components/BottomNav';
import { Home } from './views/Home';
import { Mushaf, type MushafBackgroundPlaybackInfo } from './views/Mushaf';
import { WirdView } from './views/WirdView';
import { HistoryView } from './views/HistoryView';
import { IslamicTubeView, type TubeBackgroundPlaybackInfo } from './views/IslamicTubeView';
import { RadioView, type RadioBackgroundPlaybackInfo } from './views/RadioView';
import { AdhanView } from './views/AdhanView';
import { GuideView } from './views/GuideView';
import { WelcomeOnboardingModal } from './components/WelcomeOnboardingModal';
import { WhatsNewModal } from './components/WhatsNewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { type PrayerKey, type Tab } from './types';
import { Moon, Sun, Languages, BellRing, X, BookOpen, Headphones, Pause, Tv, Radio } from 'lucide-react';
import { useSettings } from './SettingsContext';
import { FirebaseProvider } from './contexts/FirebaseContext';
import { safeStorage, sendBrowserNotification } from './lib/safeStorage';
import { sendNativeNotification } from './lib/nativeNotifications';
import { fetchPrayerTimesForConfig } from './lib/prayerTimes';
import { findMuezzinById } from './data/muezzins';
import { playAdhanWithOptions, stopAdhanPlayback, subscribeAdhanPlayback } from './lib/adhanPlayer';
import { getIslamicReminderForToday } from './lib/islamicReminders';
import { SpotlightProvider, HelpTrigger, useSpotlight } from './components/SpotlightGuide';

interface BannerData {
  title: string;
  body: string;
}

const WELCOME_SESSION_KEY = 'rattil_welcome_skipped_session';
const WHATS_NEW_SESSION_KEY = 'rattil_whats_new_skipped_session';

function AppShell() {
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [selectedSurah, setSelectedSurah] = useState<number>(() => {
    const saved = safeStorage.getItem('rattil_last_surah');
    const parsed = saved ? parseInt(saved, 10) : 1;
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 114 ? parsed : 1;
  });
  const [selectedPageOffset, setSelectedPageOffset] = useState<number>(0);
  const [selectedInitialAyah, setSelectedInitialAyah] = useState<number | undefined>(undefined);
  const [navNonce, setNavNonce] = useState<number>(0);
  const [wirdBanner, setWirdBanner] = useState<BannerData | null>(null);
  const [testReminderOffset, setTestReminderOffset] = useState(0);
  const [hideBottomNav, setHideBottomNav] = useState(false);
  const [hasVisitedMushaf, setHasVisitedMushaf] = useState(false);
  const [bgPlayback, setBgPlayback] = useState<MushafBackgroundPlaybackInfo | null>(null);
  const [externalPauseSignal, setExternalPauseSignal] = useState(0);
  const [tubeBgPlayback, setTubeBgPlayback] = useState<TubeBackgroundPlaybackInfo | null>(null);
  const [tubePauseSignal, setTubePauseSignal] = useState(0);
  const [radioBgPlayback, setRadioBgPlayback] = useState<RadioBackgroundPlaybackInfo | null>(null);
  const [radioPauseSignal, setRadioPauseSignal] = useState(0);
  const [adhanPauseSignal, setAdhanPauseSignal] = useState(0);
  const [adhanPlaying, setAdhanPlaying] = useState(false);

  useEffect(() => {
    if (activeTab === 'mushaf') {
      setHasVisitedMushaf(true);
    }
  }, [activeTab]);

  useEffect(() => {
    return subscribeAdhanPlayback((st) => {
      setAdhanPlaying(st.playing);
      if (st.playing) {
        setExternalPauseSignal((n) => n + 1);
        setTubePauseSignal((n) => n + 1);
        setRadioPauseSignal((n) => n + 1);
      }
    });
  }, []);

  const {
    theme,
    language,
    dailyWird,
    wirdProfiles,
    activeProfileName,
    neverShowWelcomeModal,
    neverShowWhatsNewModal,
    showIslamicTubeTab,
    showRadioTab,
    showAdhanTab,
    adhanConfig,
    t,
    updateSettings,
    setActiveTabTheme,
  } = useSettings();

  const { openGuide } = useSpotlight();

  // First-Run & Session-Reset Welcome Modal
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(() => {
    if (neverShowWelcomeModal) return false;
    if (typeof window !== 'undefined') {
      return window.sessionStorage.getItem(WELCOME_SESSION_KEY) !== '1';
    }
    return true;
  });

  // First-Time What's New Opt-In Modal (shown after Welcome or directly when Welcome was dismissed)
  const [showWhatsNewModal, setShowWhatsNewModal] = useState<boolean>(() => {
    if (neverShowWhatsNewModal) return false;
    if (typeof window !== 'undefined') {
      return window.sessionStorage.getItem(WHATS_NEW_SESSION_KEY) !== '1';
    }
    return true;
  });

  useEffect(() => {
    if (neverShowWelcomeModal) {
      setShowWelcomeModal(false);
    }
  }, [neverShowWelcomeModal]);

  useEffect(() => {
    if (neverShowWhatsNewModal) {
      setShowWhatsNewModal(false);
    }
  }, [neverShowWhatsNewModal]);

  useEffect(() => {
    if (!showIslamicTubeTab && activeTab === 'tube') {
      setActiveTab('home');
    }
    if (!showRadioTab && activeTab === 'radio') {
      setActiveTab('home');
    }
    if (!showAdhanTab && activeTab === 'adhan') {
      setActiveTab('home');
    }
  }, [showIslamicTubeTab, showRadioTab, showAdhanTab, activeTab]);

  // Handle Service Worker notification click routing
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'NAVIGATE_TAB' && typeof ev.data.tab === 'string') {
        const target = ev.data.tab as Tab;
        if (target === 'adhan' && !showAdhanTab) {
          updateSettings({ showAdhanTab: true });
        }
        setActiveTab(target);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [showAdhanTab, updateSettings]);

  const handleMushafAudioChange = useCallback((info: MushafBackgroundPlaybackInfo | null) => {
    setBgPlayback(info);
    if (info?.playing) {
      setTubePauseSignal((n) => n + 1);
      setRadioPauseSignal((n) => n + 1);
      setAdhanPauseSignal((n) => n + 1);
      stopAdhanPlayback();
    }
  }, []);

  const handleTubePlaybackChange = useCallback((info: TubeBackgroundPlaybackInfo | null) => {
    setTubeBgPlayback(info);
    if (info?.playing) {
      setExternalPauseSignal((n) => n + 1);
      setRadioPauseSignal((n) => n + 1);
      setAdhanPauseSignal((n) => n + 1);
      stopAdhanPlayback();
    }
  }, []);

  const handleRadioPlaybackChange = useCallback((info: RadioBackgroundPlaybackInfo | null) => {
    setRadioBgPlayback(info);
    if (info?.playing) {
      setExternalPauseSignal((n) => n + 1);
      setTubePauseSignal((n) => n + 1);
      setAdhanPauseSignal((n) => n + 1);
      stopAdhanPlayback();
    }
  }, []);

  useEffect(() => {
    setActiveTabTheme(activeTab);
    if (activeTab !== 'mushaf') {
      setHideBottomNav(false);
    }
  }, [activeTab, setActiveTabTheme]);

  useEffect(() => {
    safeStorage.setItem('rattil_last_surah', String(selectedSurah));
  }, [selectedSurah]);

  // Smart Notification Engine: Scheduled Wird, Overdue Alert, & Islamic Inactivity Reminders
  useEffect(() => {
    const isCompletedToday =
      dailyWird.todayCompleted ||
      (dailyWird.autoComplete &&
        ((dailyWird.unit === 'pages' ? dailyWird.todayPagesDone : dailyWird.todayAyahsDone) >=
          Math.max(1, dailyWird.dailyTarget) ||
          (dailyWird.targets.length > 0 && dailyWird.targets.every((tg) => tg.completed))));

    const checkNotifications = () => {
      const now = new Date();
      const todayKey = now.toDateString();

      const profileSuffix = wirdProfiles.length > 1 ? ` · ${activeProfileName}` : '';
      if (dailyWird.planActive && dailyWird.reminderEnabled && dailyWird.time && !isCompletedToday) {
        const [schedH, schedM] = dailyWird.time.split(':').map((n) => parseInt(n, 10));
        const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;

        if (currentHHMM === dailyWird.time && safeStorage.getItem('rattil_last_notified') !== todayKey) {
          safeStorage.setItem('rattil_last_notified', todayKey);
          const title = `${t.wirdBannerTitle}${profileSuffix}`;
          sendBrowserNotification(title, t.wirdBannerBody);
          setWirdBanner({ title, body: t.wirdBannerBody });
          return;
        }

        if (Number.isFinite(schedH) && Number.isFinite(schedM)) {
          const schedMinutes = schedH * 60 + schedM;
          const nowMinutes = now.getHours() * 60 + now.getMinutes();
          if (
            nowMinutes >= schedMinutes + 30 &&
            safeStorage.getItem('rattil_last_overdue_notified') !== todayKey
          ) {
            safeStorage.setItem('rattil_last_overdue_notified', todayKey);
            const title = `${t.wirdOverdueTitle}${profileSuffix}`;
            sendBrowserNotification(title, t.wirdOverdueBody);
            setWirdBanner({ title, body: t.wirdOverdueBody });
            return;
          }
        }
      }

      if (dailyWird.islamicRemindersEnabled) {
        const lastReadMs = dailyWird.lastQuranReadAt
          ? new Date(dailyWird.lastQuranReadAt).getTime()
          : 0;
        const hoursSinceRead = lastReadMs > 0 ? (Date.now() - lastReadMs) / 3600000 : 0;
        const lastIslamicKey = safeStorage.getItem('rattil_last_islamic_notified');

        const isEveningWithoutReading =
          now.getHours() >= 20 &&
          dailyWird.todayPagesDone === 0 &&
          dailyWird.todayAyahsDone === 0 &&
          !isCompletedToday;

        if ((hoursSinceRead >= 24 || isEveningWithoutReading) && lastIslamicKey !== todayKey) {
          safeStorage.setItem('rattil_last_islamic_notified', todayKey);
          const rem = getIslamicReminderForToday(0);
          const title = language === 'ar' ? rem.titleAr : rem.titleEn;
          const body = language === 'ar' ? rem.bodyAr : rem.bodyEn;
          sendBrowserNotification(title, body);
          setWirdBanner({ title, body });
        }
      }
    };

    checkNotifications();
    const interval = setInterval(checkNotifications, 20000);
    return () => clearInterval(interval);
  }, [
    dailyWird.planActive,
    dailyWird.reminderEnabled,
    dailyWird.islamicRemindersEnabled,
    dailyWird.time,
    dailyWird.todayCompleted,
    dailyWird.todayPagesDone,
    dailyWird.todayAyahsDone,
    dailyWird.autoComplete,
    dailyWird.dailyTarget,
    dailyWird.unit,
    dailyWird.targets,
    dailyWird.lastQuranReadAt,
    wirdProfiles.length,
    activeProfileName,
    language,
    t,
  ]);

  // Background Adhan Prayer Time Scheduler (active only when showAdhanTab is enabled)
  useEffect(() => {
    if (!showAdhanTab) return;
    let cancelled = false;
    const prayerOrder: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const prayerNameAr: Record<PrayerKey, string> = {
      fajr: 'الفجر',
      dhuhr: 'الظهر',
      asr: 'العصر',
      maghrib: 'المغرب',
      isha: 'العشاء',
    };
    const prayerNameEn: Record<PrayerKey, string> = {
      fajr: 'Fajr',
      dhuhr: 'Dhuhr',
      asr: 'Asr',
      maghrib: 'Maghrib',
      isha: 'Isha',
    };

    const tickAdhanScheduler = async () => {
      try {
        const now = new Date();
        const curHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const dateKey = now.toISOString().slice(0, 10);
        const schedule = await fetchPrayerTimesForConfig(adhanConfig, now);
        if (cancelled) return;

        for (const pKey of prayerOrder) {
          if (adhanConfig.enabledPrayers[pKey] === false) continue;
          if (schedule.times[pKey] === curHHMM) {
            const firedKey = `rattil_adhan_fired:${dateKey}:${pKey}`;
            if (safeStorage.getItem(firedKey) === '1') continue;
            safeStorage.setItem(firedKey, '1');

            const muezzin = findMuezzinById(adhanConfig.muezzinId);
            const title =
              language === 'ar'
                ? `حان الآن موعد أذان ${prayerNameAr[pKey]}`
                : `It is time for ${prayerNameEn[pKey]} Adhan`;
            const body =
              language === 'ar'
                ? `بتوقيت ${adhanConfig.cityNameAr} · بصوت ${muezzin.nameAr}`
                : `${adhanConfig.cityNameEn} · ${muezzin.nameEn}`;

            void sendNativeNotification(title, body, {
              urgent: true,
              tag: `adhan-${dateKey}-${pKey}`,
              tab: 'adhan',
            });
            setWirdBanner({ title, body });
            void playAdhanWithOptions({
              muezzin,
              lengthMode: adhanConfig.lengthMode,
              prayerKey: pKey,
              language,
              cityLabel: language === 'ar' ? adhanConfig.cityNameAr : adhanConfig.cityNameEn,
              announceFirst: adhanConfig.announceBeforeAdhan,
            });
            break;
          }
        }
      } catch {
        // ignore transient errors
      }
    };

    void tickAdhanScheduler();
    const id = setInterval(() => void tickAdhanScheduler(), 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [showAdhanTab, adhanConfig, language]);

  const toggleTheme = () => {
    updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' });
  };

  const toggleLanguage = () => {
    updateSettings({ language: language === 'ar' ? 'en' : 'ar' });
  };

  const goToMushaf = (surahNumber: number, pageOffset = 0, initialAyahNum?: number) => {
    setSelectedSurah(surahNumber);
    setSelectedPageOffset(pageOffset);
    setSelectedInitialAyah(initialAyahNum);
    setNavNonce((n) => n + 1);
    setActiveTab('mushaf');
  };

  const triggerTestBanner = (mode: 'scheduled' | 'islamic' = 'scheduled') => {
    const profileSuffix = wirdProfiles.length > 1 ? ` · ${activeProfileName}` : '';
    if (mode === 'islamic') {
      const rem = getIslamicReminderForToday(testReminderOffset);
      setTestReminderOffset((n) => n + 1);
      const title = language === 'ar' ? rem.titleAr : rem.titleEn;
      const body = language === 'ar' ? rem.bodyAr : rem.bodyEn;
      sendBrowserNotification(title, body);
      setWirdBanner({ title, body });
    } else {
      setWirdBanner({
        title: `${t.wirdBannerTitle}${profileSuffix}`,
        body: t.wirdBannerBody,
      });
    }
  };

  const dismissWelcomeForSession = () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    }
    setShowWelcomeModal(false);
  };

  const handleJumpToSpotlight = useCallback(
    (targetTab: Tab, coachId: string) => {
      setActiveTab(targetTab);
      window.setTimeout(() => {
        openGuide(coachId);
      }, 280);
    },
    [openGuide]
  );

  return (
    <div
      className="w-full min-h-[100dvh] overflow-x-clip text-[var(--color-on-surface)] font-ui selection:bg-[var(--color-primary)] selection:text-[var(--color-surface)]"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      {activeTab !== 'mushaf' && (
        <div
          className={`fixed top-[max(10px,env(safe-area-inset-top))] ${
            language === 'ar' ? 'left-3 sm:left-4' : 'right-3 sm:right-4'
          } z-40 flex items-center gap-1.5 sm:gap-2`}
        >
          <div className="relative inline-flex items-center">
            <button
              data-coach-id="global-lang"
              onClick={toggleLanguage}
              aria-label={t.languageLabel}
              className="liquid-glass-pill min-h-[38px] sm:min-h-[44px] min-w-[38px] sm:min-w-[44px] px-2.5 sm:px-3 rounded-full text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center justify-center gap-1 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Languages size={15} />
              <span className="max-[300px]:hidden">{t.switchLang}</span>
            </button>
            <HelpTrigger id="global-lang" corner className="absolute -top-1 -end-1" />
          </div>
          <div className="relative inline-flex items-center">
            <button
              data-coach-id="global-theme"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              className="liquid-glass-pill min-h-[38px] sm:min-h-[44px] min-w-[38px] sm:min-w-[44px] rounded-full text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <HelpTrigger id="global-theme" corner className="absolute -top-1 -end-1" />
          </div>
        </div>
      )}

      {wirdBanner && (
        <div className="fixed top-[max(56px,calc(env(safe-area-inset-top)+48px))] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-20px)] max-w-md max-h-[75dvh] overflow-y-auto ui-panel rounded-3xl p-4 sm:p-5 border-[var(--color-secondary)] shadow-2xl flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 sm:p-2.5 rounded-full bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] shrink-0">
                <BellRing size={18} />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-xs sm:text-sm text-[var(--color-on-surface)]">
                  {wirdBanner.title}
                </h4>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
                  {wirdBanner.body}
                </p>
              </div>
            </div>
            <button
              onClick={() => setWirdBanner(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>
          <button
            onClick={() => {
              setWirdBanner(null);
              goToMushaf(dailyWird.lastSurah || 1, dailyWird.lastPageOffset || 0);
            }}
            className="w-full min-h-[42px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookOpen size={15} />
            <span>{t.wirdReadNowBtn}</span>
          </button>
        </div>
      )}

      <main className="w-full min-h-[100dvh]">
        {activeTab === 'home' && (
          <Home
            onSelectSurah={goToMushaf}
            onOpenGuideCenter={() => setActiveTab('guide')}
            onReopenWelcome={() => {
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem(WELCOME_SESSION_KEY);
              }
              updateSettings({ neverShowWelcomeModal: false });
              setShowWelcomeModal(true);
            }}
          />
        )}
        {(hasVisitedMushaf || activeTab === 'mushaf') && (
          <div className={activeTab === 'mushaf' ? 'block' : 'hidden'}>
            <Mushaf
              initialSurah={selectedSurah}
              initialPageOffset={selectedPageOffset}
              initialAyahNumberInSurah={selectedInitialAyah}
              navNonce={navNonce}
              isViewActive={activeTab === 'mushaf'}
              externalPauseSignal={externalPauseSignal}
              onSessionHideUiChange={setHideBottomNav}
              onAudioPlaybackChange={handleMushafAudioChange}
              onOpenGuideCenter={() => setActiveTab('guide')}
            />
          </div>
        )}
        {activeTab === 'wird' && (
          <WirdView
            onOpenMushafAt={goToMushaf}
            onTriggerTestBanner={triggerTestBanner}
          />
        )}
        {activeTab === 'history' && <HistoryView />}
        {showIslamicTubeTab && (activeTab === 'tube' || Boolean(tubeBgPlayback?.playing)) && (
          <div
            className={
              activeTab === 'tube'
                ? 'block'
                : 'fixed -left-[9999px] top-0 w-[320px] h-[180px] opacity-0 pointer-events-none overflow-hidden'
            }
          >
            <IslamicTubeView
              onHiddenExit={() => setActiveTab('home')}
              isViewActive={activeTab === 'tube'}
              externalPauseSignal={tubePauseSignal}
              onPlaybackChange={handleTubePlaybackChange}
            />
          </div>
        )}
        {showRadioTab && (activeTab === 'radio' || Boolean(radioBgPlayback?.playing)) && (
          <div
            className={
              activeTab === 'radio'
                ? 'block'
                : 'fixed -left-[9999px] top-0 w-[320px] h-[180px] opacity-0 pointer-events-none overflow-hidden'
            }
          >
            <RadioView
              onHiddenExit={() => setActiveTab('home')}
              isViewActive={activeTab === 'radio'}
              externalPauseSignal={radioPauseSignal}
              onPlaybackChange={handleRadioPlaybackChange}
            />
          </div>
        )}
        {showAdhanTab && activeTab === 'adhan' && (
          <AdhanView
            onHiddenExit={() => setActiveTab('home')}
            externalPauseSignal={adhanPauseSignal}
          />
        )}
        {activeTab === 'guide' && (
          <GuideView
            onBackHome={() => setActiveTab('home')}
            onJumpToSpotlight={handleJumpToSpotlight}
          />
        )}
      </main>

      {activeTab !== 'mushaf' && bgPlayback?.playing && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-[calc(4.3rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-16px)] max-w-md liquid-glass-pill px-3 py-2 shadow-xl flex items-center justify-between gap-2 border border-[var(--color-primary)]/45"
        >
          <button
            type="button"
            onClick={() => setActiveTab('mushaf')}
            className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Headphones size={15} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--color-on-surface)] truncate">
                <span className="font-quran">{bgPlayback.surahName}</span> · {t.ayahWord}{' '}
                <span className="tabular-nums">{bgPlayback.ayahNumberInSurah}</span>
              </p>
              <p className="text-[11px] text-[var(--color-on-surface-variant)] truncate">
                {bgPlayback.reciterName} · {t.bgListenPlayingLabel}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setExternalPauseSignal((n) => n + 1)}
            aria-label={t.bgListenPauseBtn}
            className="min-h-[38px] px-3 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Pause size={13} fill="currentColor" />
            <span>{t.bgListenPauseBtn}</span>
          </button>
        </div>
      )}

      {activeTab !== 'tube' && showIslamicTubeTab && tubeBgPlayback?.playing && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-[calc(4.3rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-16px)] max-w-md liquid-glass-pill px-3 py-2 shadow-xl flex items-center justify-between gap-2 border border-[var(--color-secondary)]/55"
        >
          <button
            type="button"
            onClick={() => setActiveTab('tube')}
            className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] flex items-center justify-center shrink-0">
              <Tv size={15} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--color-on-surface)] truncate">
                {tubeBgPlayback.title}
              </p>
              <p className="text-[11px] text-[var(--color-on-surface-variant)] truncate">
                {tubeBgPlayback.channelTitle} · {t.tubeBgPlayingLabel}
              </p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('tube')}
              className="min-h-[34px] px-2.5 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] cursor-pointer"
            >
              {t.tubeBgReturnBtn}
            </button>
            <button
              type="button"
              onClick={() => setTubePauseSignal((n) => n + 1)}
              aria-label={t.tubeBgPauseBtn}
              className="min-h-[34px] px-3 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Pause size={13} fill="currentColor" />
              <span>{t.tubeBgPauseBtn}</span>
            </button>
          </div>
        </div>
      )}

      {activeTab !== 'radio' && showRadioTab && radioBgPlayback?.playing && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-[calc(4.3rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-16px)] max-w-md liquid-glass-pill px-3 py-2 shadow-xl flex items-center justify-between gap-2 border border-[var(--color-primary)]/50"
        >
          <button
            type="button"
            onClick={() => setActiveTab('radio')}
            className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--color-primary)]/18 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Radio size={15} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--color-on-surface)] truncate">
                {radioBgPlayback.stationName}
              </p>
              <p className="text-[11px] text-[var(--color-on-surface-variant)] truncate">
                {radioBgPlayback.modeLabel} · {t.radioBgPlayingLabel}
              </p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('radio')}
              className="min-h-[34px] px-2.5 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] cursor-pointer"
            >
              {t.radioBgReturnBtn}
            </button>
            <button
              type="button"
              onClick={() => setRadioPauseSignal((n) => n + 1)}
              aria-label={t.radioBgPauseBtn}
              className="min-h-[34px] px-3 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Pause size={13} fill="currentColor" />
              <span>{t.radioBgPauseBtn}</span>
            </button>
          </div>
        </div>
      )}

      {activeTab !== 'adhan' && adhanPlaying && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-[calc(4.3rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-16px)] max-w-md liquid-glass-pill px-3 py-2 shadow-xl flex items-center justify-between gap-2 border border-[var(--color-primary)]/50"
        >
          <button
            type="button"
            onClick={() => setActiveTab('adhan')}
            className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--color-primary)]/18 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <BellRing size={15} className="animate-pulse" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--color-on-surface)] truncate">
                {t.adhanTitle}
              </p>
              <p className="text-[11px] text-[var(--color-on-surface-variant)] truncate">
                {language === 'ar' ? adhanConfig.cityNameAr : adhanConfig.cityNameEn}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => stopAdhanPlayback()}
            className="min-h-[34px] px-3 rounded-full bg-[var(--color-error)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Pause size={13} fill="currentColor" />
            <span>{t.adhanStopNowBtn}</span>
          </button>
        </div>
      )}

      {!hideBottomNav && activeTab !== 'guide' && (
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
      )}

      <WelcomeOnboardingModal
        isOpen={showWelcomeModal}
        onSkipSession={dismissWelcomeForSession}
        onNeverShow={() => {
          updateSettings({ neverShowWelcomeModal: true });
          dismissWelcomeForSession();
        }}
        onStartTour={() => {
          dismissWelcomeForSession();
          updateSettings({ showHelpTriggers: true, guideVoiceEnabled: true });
          setActiveTab('home');
          window.setTimeout(() => {
            openGuide('home-guide-btn');
          }, 260);
        }}
        onOpenGuidePage={() => {
          dismissWelcomeForSession();
          setActiveTab('guide');
        }}
      />

      <WhatsNewModal
        open={!showWelcomeModal && showWhatsNewModal}
        onEnableAdhanAndOpen={() => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(WHATS_NEW_SESSION_KEY, '1');
          }
          setShowWhatsNewModal(false);
          updateSettings({ showAdhanTab: true, neverShowWhatsNewModal: true });
          setActiveTab('adhan');
        }}
        onDismissOnce={() => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(WHATS_NEW_SESSION_KEY, '1');
          }
          setShowWhatsNewModal(false);
        }}
        onNeverShowAgain={() => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(WHATS_NEW_SESSION_KEY, '1');
          }
          updateSettings({ neverShowWhatsNewModal: true });
          setShowWhatsNewModal(false);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <SpotlightProvider>
          <AppShell />
        </SpotlightProvider>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
