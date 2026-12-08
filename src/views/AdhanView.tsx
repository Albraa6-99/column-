import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Clock,
  Compass,
  Edit3,
  EyeOff,
  Globe,
  Loader2,
  MapPin,
  Mic,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import {
  ADHAN_DUA_AR,
  ADHAN_DUA_EN,
  findMuezzinById,
  MuezzinEntry,
  searchMuezzins,
} from '../data/muezzins';
import {
  ADHAN_CALC_METHODS,
  ADHAN_CITIES,
  fetchPrayerTimesForConfig,
  getNextPrayerInfo,
  PrayerScheduleResult,
} from '../lib/prayerTimes';
import {
  playAdhanWithOptions,
  stopAdhanPlayback,
  subscribeAdhanPlayback,
  type AdhanPlaybackState,
} from '../lib/adhanPlayer';
import {
  getNativeNotificationPermission,
  requestNativeNotificationPermission,
  sendNativeNotification,
} from '../lib/nativeNotifications';
import { AdhanLengthMode, PrayerKey } from '../types';
import { cn } from '../lib/utils';

interface AdhanViewProps {
  onHiddenExit: () => void;
  externalPauseSignal?: number;
}

const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function AdhanView({ onHiddenExit, externalPauseSignal = 0 }: AdhanViewProps) {
  const { language, t, adhanConfig, updateAdhanConfig, updateSettings } = useSettings();
  const isRtl = language === 'ar';

  const [schedule, setSchedule] = useState<PrayerScheduleResult | null>(null);
  const [loadingTimes, setLoadingTimes] = useState(false);
  const [tickNow, setTickNow] = useState(() => new Date());
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [editingPrayer, setEditingPrayer] = useState<PrayerKey | null>(null);
  const [editingValue, setEditingValue] = useState('');

  const [muezzinQuery, setMuezzinQuery] = useState('');
  const [previewMuezzinId, setPreviewMuezzinId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<AdhanPlaybackState>(() => ({
    playing: false,
    muezzinNameAr: '',
    muezzinNameEn: '',
    prayerKey: 'preview',
    phase: 'idle',
  }));
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAdhanPlayback((st) => {
      setPlaybackState(st);
      if (!st.playing) {
        setPreviewMuezzinId(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (externalPauseSignal > 0) {
      stopAdhanPlayback();
    }
  }, [externalPauseSignal]);

  const loadTimes = useCallback(async () => {
    setLoadingTimes(true);
    try {
      const res = await fetchPrayerTimesForConfig(adhanConfig, new Date());
      setSchedule(res);
    } finally {
      setLoadingTimes(false);
    }
  }, [adhanConfig]);

  useEffect(() => {
    void loadTimes();
  }, [loadTimes]);

  useEffect(() => {
    const timer = setInterval(() => setTickNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const selectedMuezzin = useMemo(
    () => findMuezzinById(adhanConfig.muezzinId),
    [adhanConfig.muezzinId]
  );

  const filteredMuezzins = useMemo(
    () => searchMuezzins(muezzinQuery),
    [muezzinQuery]
  );

  const nextPrayer = useMemo(() => {
    if (!schedule) return null;
    return getNextPrayerInfo(schedule.times, adhanConfig.enabledPrayers, tickNow);
  }, [schedule, adhanConfig.enabledPrayers, tickNow]);

  const getPrayerLabel = (key: PrayerKey): string => {
    switch (key) {
      case 'fajr':
        return t.adhanPrayerFajr;
      case 'dhuhr':
        return t.adhanPrayerDhuhr;
      case 'asr':
        return t.adhanPrayerAsr;
      case 'maghrib':
        return t.adhanPrayerMaghrib;
      case 'isha':
        return t.adhanPrayerIsha;
    }
  };

  const handleSelectCity = (cityId: string) => {
    const found = ADHAN_CITIES.find((c) => c.id === cityId);
    if (!found) return;
    setGpsStatus(null);
    updateAdhanConfig({
      countryCode: found.countryCode,
      cityId: found.id,
      cityNameAr: found.nameAr,
      cityNameEn: found.nameEn,
      latitude: found.latitude,
      longitude: found.longitude,
      methodId: found.methodId,
    });
  };

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus(isRtl ? 'الموقع الجغرافي غير مدعوم في هذا المتصفح.' : 'Geolocation is unsupported.');
      return;
    }
    setLocatingGps(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        updateAdhanConfig({
          countryCode: 'GPS',
          cityId: 'gps_current',
          cityNameAr: isRtl ? 'موقعي الحالي (GPS)' : 'My GPS Location',
          cityNameEn: 'My GPS Location',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsStatus(
          isRtl
            ? 'تم تحديث المواقيت حسب إحداثيات جهازك بنجاح.'
            : 'Prayer times updated to your device GPS coordinates.'
        );
      },
      () => {
        setLocatingGps(false);
        setGpsStatus(
          isRtl
            ? 'تعذر الوصول لإحداثيات الموقع. يمكنك اختيار المدينة من القائمة.'
            : 'Could not read GPS location. Select your city from the list.'
        );
      },
      { timeout: 8000 }
    );
  };

  const handleTogglePrayer = (key: PrayerKey) => {
    updateAdhanConfig({
      enabledPrayers: {
        ...adhanConfig.enabledPrayers,
        [key]: !adhanConfig.enabledPrayers[key],
      },
    });
  };

  const handleSaveManualTime = (key: PrayerKey) => {
    if (/^\d{1,2}:\d{2}$/.test(editingValue.trim())) {
      const [hRaw, mRaw] = editingValue.trim().split(':');
      const hh = String(Math.min(23, Math.max(0, Number(hRaw)))).padStart(2, '0');
      const mm = String(Math.min(59, Math.max(0, Number(mRaw)))).padStart(2, '0');
      updateAdhanConfig({
        manualTimes: {
          ...adhanConfig.manualTimes,
          [key]: `${hh}:${mm}`,
        },
      });
    }
    setEditingPrayer(null);
  };

  const handleClearManualTime = (key: PrayerKey) => {
    const next = { ...adhanConfig.manualTimes };
    delete next[key];
    updateAdhanConfig({ manualTimes: next });
  };

  const handlePlayMuezzin = async (m: MuezzinEntry, asPreviewOnly: boolean) => {
    if (playbackState.playing && (!asPreviewOnly || previewMuezzinId === m.id)) {
      stopAdhanPlayback();
      return;
    }
    if (asPreviewOnly) {
      setPreviewMuezzinId(m.id);
    } else {
      setPreviewMuezzinId(null);
    }
    await playAdhanWithOptions({
      muezzin: m,
      lengthMode: adhanConfig.lengthMode,
      prayerKey: nextPrayer?.key || 'preview',
      language,
      cityLabel: isRtl ? adhanConfig.cityNameAr : adhanConfig.cityNameEn,
      announceFirst: !asPreviewOnly && adhanConfig.announceBeforeAdhan,
    });
  };

  const handleTestNotification = async () => {
    const perm = await requestNativeNotificationPermission();
    if (perm === 'denied') {
      setNotifStatus(
        isRtl
          ? 'تم حظر إشعارات النظام في المتصفح. اسمح بها من إعدادات الموقع ليصلك الأذان على أندرويد وويندوز.'
          : 'OS notifications are blocked in browser settings. Enable them to receive Adhan alerts.'
      );
      return;
    }
    const pLabel = nextPrayer ? getPrayerLabel(nextPrayer.key) : t.adhanPrayerDhuhr;
    const sent = await sendNativeNotification(
      isRtl ? `تجربة أذان ${pLabel} · رتِّل` : `Rattil Adhan Test · ${pLabel}`,
      isRtl
        ? `سيصلك تنبيه مماثل مثل واتساب وإشعارات ويندوز بصوت ${selectedMuezzin.nameAr} عند وقت الصلاة.`
        : `You will receive native OS alerts with ${selectedMuezzin.nameEn} at prayer time.`,
      {
        tag: `rattil-adhan-test-${Date.now()}`,
        urgent: true,
        tab: 'adhan',
      }
    );
    setNotifStatus(
      sent
        ? isRtl
          ? 'تم إرسال إشعار نظام تجريبي لجهازك بنجاح!'
          : 'Test OS notification dispatched!'
        : isRtl
        ? 'تم التفعيل داخل التطبيق؛ ثبّت التطبيق PWA لاستلام الإشعارات بالخلفية.'
        : 'In-app alert ready; install PWA for full background OS alerts.'
    );
  };

  const permState = getNativeNotificationPermission();

  return (
    <div
      className="w-full max-w-5xl mx-auto pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] px-3 sm:px-6 flex flex-col gap-5"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Compass size={22} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-on-surface)]">
              {t.adhanTitle}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
              {t.adhanSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            stopAdhanPlayback();
            updateSettings({ showAdhanTab: false });
            onHiddenExit();
          }}
          className="px-3 py-2 rounded-full border border-[var(--color-surface-variant)] text-xs font-semibold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] flex items-center gap-1.5 cursor-pointer"
        >
          <EyeOff size={14} />
          <span>{t.adhanHideTabBtn}</span>
        </button>
      </div>

      {/* Hero Next Prayer Countdown & Live Controls */}
      <section className="ui-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-[var(--color-primary)]/30 bg-gradient-to-br from-[var(--color-primary-dim)]/30 to-transparent">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
            <Clock size={14} />
            <span>{t.adhanNextPrayerLabel}</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-surface)]/80 text-[var(--color-on-surface)] border border-[var(--color-surface-variant)]">
              {isRtl ? adhanConfig.cityNameAr : adhanConfig.cityNameEn}
            </span>
            {schedule?.hijriDateAr && (
              <span className="text-[var(--color-on-surface-variant)]">
                {isRtl ? schedule.hijriDateAr : schedule.hijriDateEn}
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-2xl sm:text-3xl font-bold text-[var(--color-on-surface)]">
              {nextPrayer ? getPrayerLabel(nextPrayer.key) : '—'}
            </span>
            <span className="text-xl sm:text-2xl font-mono font-bold text-[var(--color-primary)]">
              {nextPrayer?.timeHHMM || '--:--'}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
            {isRtl ? 'المتبقي للأذان:' : 'Time remaining:'}{' '}
            <span className="font-mono font-bold text-[var(--color-secondary)]">
              {nextPrayer?.remainingFormatted || '--:--:--'}
            </span>{' '}
            · {isRtl ? selectedMuezzin.nameAr : selectedMuezzin.nameEn}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePlayMuezzin(selectedMuezzin, false)}
            className={cn(
              'min-h-[44px] px-4 py-2.5 rounded-full font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors',
              playbackState.playing
                ? 'bg-[var(--color-error)] text-white'
                : 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
            )}
          >
            {playbackState.playing ? <Square size={16} /> : <Play size={16} />}
            <span>
              {playbackState.playing ? t.adhanStopNowBtn : t.adhanPlayNowBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleTestNotification()}
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-[var(--color-surface-variant)] bg-[var(--color-surface)]/80 hover:border-[var(--color-primary)] text-xs sm:text-sm font-semibold text-[var(--color-on-surface)] flex items-center gap-2 cursor-pointer"
          >
            <BellRing size={15} className="text-[var(--color-primary)]" />
            <span>{t.adhanTestNotifBtn}</span>
          </button>
        </div>
      </section>

      {playbackState.playing && (
        <div className="px-4 py-3 rounded-2xl bg-[var(--color-primary-dim)]/40 border border-[var(--color-primary)]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[var(--color-on-surface)]">
            <Volume2 size={18} className="text-[var(--color-primary)] animate-pulse" />
            <span>
              {playbackState.phase === 'announcer'
                ? isRtl
                  ? 'المذيع الصوتي يعلن دخول وقت الصلاة...'
                  : 'Voice announcer introducing prayer time...'
                : playbackState.phase === 'dua'
                ? isRtl
                  ? 'دعاء ما بعد الأذان...'
                  : 'Post-Adhan Dua...'
                : isRtl
                ? `يرفع الأذان الآن: ${playbackState.muezzinNameAr}`
                : `Adhan Playing: ${playbackState.muezzinNameEn}`}
            </span>
          </div>
          <button
            type="button"
            onClick={stopAdhanPlayback}
            className="px-3 py-1 rounded-full bg-[var(--color-error)] text-white text-xs font-bold cursor-pointer"
          >
            {isRtl ? 'إيقاف' : 'Stop'}
          </button>
        </div>
      )}

      {notifStatus && (
        <div className="px-4 py-2.5 rounded-2xl bg-[var(--color-surface-variant)]/40 text-xs sm:text-sm text-[var(--color-on-surface)] flex items-center justify-between gap-2">
          <span>{notifStatus}</span>
          <span className="text-[11px] opacity-70">({permState})</span>
        </div>
      )}

      {/* Location & Calculation Settings */}
      <section className="ui-panel p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm sm:text-base text-[var(--color-on-surface)] flex items-center gap-2">
            <MapPin size={17} className="text-[var(--color-primary)]" />
            <span>{t.adhanLocationTitle}</span>
          </h2>
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locatingGps}
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--color-primary-dim)]/50 text-[var(--color-primary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {locatingGps ? <Loader2 size={14} className="animate-spin" /> : <Navigation size={14} />}
            <span>{t.adhanUseGpsBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[var(--color-on-surface-variant)]">
              {t.adhanSelectCityLabel}
            </label>
            <select
              value={adhanConfig.cityId}
              onChange={(e) => handleSelectCity(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-sm text-[var(--color-on-surface)]"
            >
              {adhanConfig.cityId === 'gps_current' && (
                <option value="gps_current">
                  {isRtl ? adhanConfig.cityNameAr : adhanConfig.cityNameEn}
                </option>
              )}
              {ADHAN_CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {isRtl
                    ? `${city.countryAr} — ${city.nameAr}`
                    : `${city.countryEn} — ${city.nameEn}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[var(--color-on-surface-variant)]">
              {t.adhanMethodLabel}
            </label>
            <select
              value={adhanConfig.methodId}
              onChange={(e) => updateAdhanConfig({ methodId: Number(e.target.value) })}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-sm text-[var(--color-on-surface)]"
            >
              {ADHAN_CALC_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {isRtl ? m.nameAr : m.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {gpsStatus && (
          <p className="text-xs text-[var(--color-primary)]">{gpsStatus}</p>
        )}
      </section>

      {/* 5 Prayer Times Grid with Manual Adjustments */}
      <section className="ui-panel p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm sm:text-base text-[var(--color-on-surface)]">
            {t.adhanTodayTimingsTitle}
          </h2>
          {loadingTimes && <Loader2 size={16} className="animate-spin text-[var(--color-primary)]" />}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {PRAYER_ORDER.map((key) => {
            const timeVal = schedule?.times?.[key] || '--:--';
            const isEnabled = adhanConfig.enabledPrayers[key] !== false;
            const isNext = nextPrayer?.key === key;
            const hasManual = Boolean(adhanConfig.manualTimes?.[key]);

            return (
              <div
                key={key}
                className={cn(
                  'p-3.5 rounded-2xl border flex flex-col gap-2 transition-colors',
                  isNext
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/30'
                    : 'border-[var(--color-surface-variant)] bg-[var(--color-surface)]/70'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[var(--color-on-surface)]">
                    {getPrayerLabel(key)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTogglePrayer(key)}
                    aria-label={getPrayerLabel(key)}
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors',
                      isEnabled
                        ? 'bg-[var(--color-primary-dim)]/60 text-[var(--color-primary)]'
                        : 'bg-[var(--color-surface-variant)]/40 text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    {isEnabled ? <Bell size={15} /> : <BellOff size={15} />}
                  </button>
                </div>

                {editingPrayer === key ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[var(--color-background)] border border-[var(--color-primary)] text-xs font-mono text-[var(--color-on-surface)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveManualTime(key)}
                      className="p-1.5 rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)] cursor-pointer"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xl font-mono font-bold text-[var(--color-primary)]">
                      {timeVal}
                    </span>
                    <div className="flex items-center gap-1">
                      {hasManual && (
                        <button
                          type="button"
                          onClick={() => handleClearManualTime(key)}
                          title={isRtl ? 'إرجاع التوقيت التلقائي' : 'Reset auto time'}
                          className="p-1 rounded-full text-[var(--color-secondary)] hover:bg-[var(--color-surface-variant)]/40 cursor-pointer"
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPrayer(key);
                          setEditingValue(timeVal.includes(':') ? timeVal : '12:00');
                        }}
                        title={t.adhanManualTimeBtn}
                        className="p-1 rounded-full text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] cursor-pointer"
                      >
                        <Edit3 size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Adhan Playback Style & Voice Announcer */}
      <section className="ui-panel p-4 sm:p-5 flex flex-col gap-3">
        <h2 className="font-bold text-sm sm:text-base text-[var(--color-on-surface)] flex items-center gap-2">
          <Sparkles size={17} className="text-[var(--color-secondary)]" />
          <span>{t.adhanLengthLabel}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              ['full', t.adhanLengthFull, isRtl ? 'الأذان كاملاً بصوت المؤذن' : 'Complete Adhan call'],
              ['short', t.adhanLengthShort, isRtl ? 'تكبيرات الدخول والشهادتان (~٢٢ ثانية)' : 'Concise Takbir & Shahadah (~22s)'],
              ['with_dua', t.adhanLengthWithDua, isRtl ? 'الأذان كاملاً يليه الدعاء المأثور' : 'Full Adhan + Prophetic Dua'],
            ] as Array<[AdhanLengthMode, string, string]>
          ).map(([mode, title, desc]) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateAdhanConfig({ lengthMode: mode })}
              className={cn(
                'p-3.5 rounded-2xl border text-start transition-colors cursor-pointer flex flex-col gap-1',
                adhanConfig.lengthMode === mode
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40'
                  : 'border-[var(--color-surface-variant)] hover:border-[var(--color-primary)]/50'
              )}
            >
              <span className="font-bold text-xs sm:text-sm text-[var(--color-on-surface)]">
                {title}
              </span>
              <span className="text-[11px] text-[var(--color-on-surface-variant)]">{desc}</span>
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--color-surface-variant)]/50 cursor-pointer">
          <div className="flex items-center gap-2">
            <Mic size={16} className="text-[var(--color-primary)]" />
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-on-surface)]">
              {t.adhanAnnouncerToggle}
            </span>
          </div>
          <input
            type="checkbox"
            checked={adhanConfig.announceBeforeAdhan}
            onChange={(e) => updateAdhanConfig({ announceBeforeAdhan: e.target.checked })}
            className="w-5 h-5 accent-[var(--color-primary)]"
          />
        </label>

        {adhanConfig.lengthMode === 'with_dua' && (
          <div className="p-3 rounded-xl bg-[var(--color-surface-variant)]/25 text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
            {isRtl ? ADHAN_DUA_AR : ADHAN_DUA_EN}
          </div>
        )}
      </section>

      {/* Searchable Worldwide Muezzins */}
      <section className="ui-panel p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-[var(--color-on-surface)] flex items-center gap-2">
              <Globe size={17} className="text-[var(--color-primary)]" />
              <span>{t.adhanMuezzinsTitle}</span>
            </h2>
            <p className="text-xs text-[var(--color-on-surface-variant)]">
              {t.adhanMuezzinsSubtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={15}
              className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--color-on-surface-variant)]"
            />
            <input
              type="text"
              value={muezzinQuery}
              onChange={(e) => setMuezzinQuery(e.target.value)}
              placeholder={t.adhanSearchMuezzinPlaceholder}
              className="w-full min-h-[42px] ps-9 pe-3 rounded-full bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-xs sm:text-sm text-[var(--color-on-surface)] focus:border-[var(--color-primary)] outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[440px] overflow-y-auto pe-1">
          {filteredMuezzins.map((m) => {
            const isSelected = adhanConfig.muezzinId === m.id;
            const isPreviewing = playbackState.playing && previewMuezzinId === m.id;

            return (
              <div
                key={m.id}
                onClick={() => updateAdhanConfig({ muezzinId: m.id })}
                className={cn(
                  'p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors',
                  isSelected
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35'
                    : 'border-[var(--color-surface-variant)] bg-[var(--color-surface)]/75 hover:border-[var(--color-primary)]/45'
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs sm:text-sm text-[var(--color-on-surface)] truncate">
                      {isRtl ? m.nameAr : m.nameEn}
                    </span>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[10px] font-bold shrink-0">
                        {isRtl ? 'مختار' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--color-on-surface-variant)] truncate">
                    {isRtl ? `${m.countryAr} · ${m.mosqueAr}` : `${m.countryEn} · ${m.mosqueEn}`}
                  </p>
                  <p className="text-[10px] text-[var(--color-secondary)] truncate mt-0.5">
                    {isRtl ? m.styleTagAr : m.styleTagEn}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateAdhanConfig({ muezzinId: m.id });
                    void handlePlayMuezzin(m, true);
                  }}
                  aria-label={isPreviewing ? 'Stop preview' : 'Preview Muezzin'}
                  className={cn(
                    'w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                    isPreviewing
                      ? 'bg-[var(--color-error)] text-white'
                      : 'bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--color-on-primary)]'
                  )}
                >
                  {isPreviewing ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
