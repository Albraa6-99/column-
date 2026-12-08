import { useState, useEffect } from 'react';
import { useSettings } from '../SettingsContext';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification,
} from '../lib/safeStorage';
import { fetchSurahsList, fetchSurah, stripTashkeel, SurahMeta, SurahData } from '../lib/quranUtils';
import {
  Flame,
  BookOpenCheck,
  Bell,
  Plus,
  CheckCircle2,
  RotateCcw,
  BookOpen,
  Trash2,
  X,
  Sparkles,
  HeartHandshake,
  Users,
  UserPlus,
  Pencil,
  Check,
  Split,
  Clock,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { HelpTrigger } from '../components/SpotlightGuide';

interface WirdViewProps {
  onOpenMushafAt: (surahNumber: number, pageOffset?: number, initialAyahNum?: number) => void;
  onTriggerTestBanner: (mode?: 'scheduled' | 'islamic') => void;
}

export function WirdView({ onOpenMushafAt, onTriggerTestBanner }: WirdViewProps) {
  const {
    language,
    dailyWird,
    wirdProfiles,
    activeProfileId,
    activeProfileName,
    totalHasanat,
    todayMinutesRead,
    t,
    updateDailyWird,
    recordWirdProgress,
    addWirdSurahTarget,
    removeWirdSurahTarget,
    toggleWirdTargetComplete,
    addWirdProfile,
    switchWirdProfile,
    renameWirdProfile,
    deleteWirdProfile,
    distributeWirdAcrossProfiles,
  } = useSettings();

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );

  // Add/Edit Person Profile State
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // In-Page Surah + Ayah Selector Modal (strictly inside WirdView!)
  const [showInPagePicker, setShowInPagePicker] = useState(false);
  const [surahsList, setSurahsList] = useState<SurahMeta[]>([]);
  const [surahSearch, setSurahSearch] = useState('');
  const [pickerSurah, setPickerSurah] = useState<SurahData | null>(null);
  const [loadingPickerSurah, setLoadingPickerSurah] = useState(false);
  const [pickRange, setPickRange] = useState<{ start: number; end: number } | null>(null);
  const [wirdNotice, setWirdNotice] = useState<string | null>(null);

  // Split Wird Among Multiple People Modal
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitSurahNum, setSplitSurahNum] = useState<number>(36); // e.g. Ya-Sin or user choice
  const [splitFromAyah, setSplitFromAyah] = useState<number>(1);
  const [splitToAyah, setSplitToAyah] = useState<number>(83);
  const [selectedSplitIds, setSelectedSplitIds] = useState<string[]>(() =>
    wirdProfiles.map((p) => p.id)
  );

  useEffect(() => {
    if ((showInPagePicker || showSplitModal) && surahsList.length === 0) {
      fetchSurahsList().then(setSurahsList).catch(() => {});
    }
  }, [showInPagePicker, showSplitModal, surahsList.length]);

  useEffect(() => {
    setSelectedSplitIds((prev) => {
      const valid = prev.filter((id) => wirdProfiles.some((p) => p.id === id));
      return valid.length > 0 ? valid : wirdProfiles.map((p) => p.id);
    });
  }, [wirdProfiles]);

  const showNotice = (msg: string) => {
    setWirdNotice(msg);
    setTimeout(() => setWirdNotice((curr) => (curr === msg ? null : curr)), 4500);
  };

  const dir = language === 'ar' ? 'rtl' : 'ltr';
  const doneToday =
    dailyWird.unit === 'pages' ? dailyWird.todayPagesDone : dailyWird.todayAyahsDone;
  const remainingToday = Math.max(0, dailyWird.dailyTarget - doneToday);
  const isCompletedToday =
    dailyWird.todayCompleted ||
    (dailyWird.autoComplete &&
      (remainingToday === 0 ||
        (dailyWird.targets.length > 0 && dailyWird.targets.every((tg) => tg.completed))));

  const percent = isCompletedToday
    ? 100
    : dailyWird.dailyTarget > 0
    ? Math.min(100, Math.round((doneToday / dailyWird.dailyTarget) * 100))
    : 0;

  const handleOpenPickerForSurah = async (surahNumber: number) => {
    setLoadingPickerSurah(true);
    setPickRange(null);
    try {
      const data = await fetchSurah(surahNumber);
      setPickerSurah(data);
    } catch {
      showNotice(t.loadError);
    } finally {
      setLoadingPickerSurah(false);
    }
  };

  const handleTapAyahInPicker = (ayahNum: number) => {
    setPickRange((prev) => {
      if (!prev) return { start: ayahNum, end: ayahNum };
      if (prev.start === prev.end && prev.start === ayahNum) return null;
      if (ayahNum === prev.start && prev.end > prev.start) {
        return { start: prev.start + 1, end: prev.end };
      }
      if (ayahNum === prev.end && prev.end > prev.start) {
        return { start: prev.start, end: prev.end - 1 };
      }
      return {
        start: Math.min(prev.start, ayahNum),
        end: Math.max(prev.end, ayahNum),
      };
    });
  };

  const saveInPageSelection = (andOpenMushaf: boolean) => {
    if (!pickerSurah || !pickRange) {
      showNotice(t.wirdPickerEmptyWarn);
      return;
    }
    addWirdSurahTarget({
      surahNumber: pickerSurah.number,
      surahName: pickerSurah.name,
      startAyah: pickRange.start,
      endAyah: pickRange.end,
    });
    const chosenSurah = pickerSurah.number;
    const chosenStart = pickRange.start;
    setShowInPagePicker(false);
    setPickerSurah(null);
    setPickRange(null);

    if (andOpenMushaf) {
      onOpenMushafAt(chosenSurah, 0, chosenStart);
    } else {
      showNotice(t.wirdPickerSavedToast);
    }
  };

  const handleToggleReminder = async () => {
    const next = !dailyWird.reminderEnabled;
    updateDailyWird({ reminderEnabled: next });
    if (next) {
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
    }
  };

  const handleToggleIslamicReminders = async () => {
    const next = !dailyWird.islamicRemindersEnabled;
    updateDailyWird({ islamicRemindersEnabled: next });
    if (next) {
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
    }
  };

  const handleTestNotification = async () => {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    sendBrowserNotification(t.wirdBannerTitle, t.wirdBannerBody);
    onTriggerTestBanner('scheduled');
  };

  const handleTestIslamicNotification = async () => {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    onTriggerTestBanner('islamic');
  };

  const handleAddUnit = () => {
    if (dailyWird.unit === 'pages') {
      recordWirdProgress(1, 0);
    } else {
      recordWirdProgress(0, 5);
    }
  };

  const handleCompleteToday = () => {
    if (remainingToday > 0) {
      if (dailyWird.unit === 'pages') {
        recordWirdProgress(remainingToday, 0);
      } else {
        recordWirdProgress(0, remainingToday);
      }
    }
    updateDailyWird({ todayCompleted: true });
  };

  const handleResetToday = () => {
    updateDailyWird({
      todayPagesDone: 0,
      todayAyahsDone: 0,
      todayCompleted: false,
      targets: dailyWird.targets.map((tg) => ({
        ...tg,
        completedAyahs: [],
        completed: false,
      })),
    });
  };

  const getPermMessage = () => {
    if (notifPerm === 'granted') return t.wirdPermGranted;
    if (notifPerm === 'denied') return t.wirdPermDenied;
    if (notifPerm === 'unsupported') return t.wirdPermUnsupported;
    return t.wirdPermDefault;
  };

  const filteredSurahs = surahsList.filter((s) => {
    const q = stripTashkeel(surahSearch.trim()).toLowerCase();
    if (!q) return true;
    return (
      stripTashkeel(s.name).toLowerCase().includes(q) ||
      s.englishName.toLowerCase().includes(q) ||
      String(s.number) === q
    );
  });

  // Compute live even split preview for Split Modal
  const splitSurahMeta = surahsList.find((s) => s.number === splitSurahNum);
  const splitParticipants = wirdProfiles.filter((p) => selectedSplitIds.includes(p.id));
  const computedSplitAssignments = (() => {
    if (!splitSurahMeta || splitParticipants.length === 0) return [];
    const safeStart = Math.max(1, Math.min(splitFromAyah, splitSurahMeta.numberOfAyahs));
    const safeEnd = Math.max(safeStart, Math.min(splitToAyah, splitSurahMeta.numberOfAyahs));
    const total = safeEnd - safeStart + 1;
    const count = splitParticipants.length;
    const base = Math.floor(total / count);
    const rem = total % count;
    let cursor = safeStart;
    return splitParticipants
      .map((person, idx) => {
        const size = base + (idx < rem ? 1 : 0);
        if (size <= 0) return null;
        const startAyah = cursor;
        const endAyah = cursor + size - 1;
        cursor = endAyah + 1;
        return {
          profileId: person.id,
          profileName: person.name,
          surahNumber: splitSurahMeta.number,
          surahName: splitSurahMeta.name,
          startAyah,
          endAyah,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  })();

  const last7Days = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const val = dailyWird.historyDays[key] || 0;
    const label = d.toLocaleDateString(language === 'ar' ? 'ar-SA' : 'en-US', {
      weekday: 'short',
    });
    return { key, val, label };
  });

  return (
    <div className="w-full max-w-5xl mx-auto pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6" dir={dir}>
      <header className="mb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-on-surface)] mb-1">
          {t.wirdPageTitle}
        </h1>
        <p className="text-sm text-[var(--color-on-surface-variant)]">{t.wirdPageSubtitle}</p>
      </header>

      {/* Hasanat & Today's Reading Minutes Pills */}
      <section className="ui-panel rounded-3xl p-4 sm:p-5 mb-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
        <div className="liquid-inner-card px-4 py-2 rounded-full flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-on-surface)] tabular-nums">
          <Sparkles size={15} className="text-[var(--color-secondary)]" />
          <span>
            {totalHasanat.toLocaleString()} {t.hasanatWord}
          </span>
        </div>

        <div className="liquid-inner-card px-4 py-2 rounded-full flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-on-surface)] tabular-nums">
          <Clock size={15} className="text-[var(--color-primary)]" />
          <span>
            {todayMinutesRead} {t.todayMinutesLabel}
          </span>
        </div>
      </section>

      {wirdNotice && (
        <div className="mb-5 p-3.5 rounded-3xl bg-[var(--color-primary-dim)]/40 border border-[var(--color-primary)] text-xs sm:text-sm font-semibold text-[var(--color-primary)]">
          {wirdNotice}
        </div>
      )}

      {/* Multi-Person Device Profiles Switcher & Divider */}
      <section className="ui-panel rounded-3xl p-4 sm:p-5 mb-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-on-surface)]">
            <Users size={17} className="text-[var(--color-primary)]" />
            <span>{t.wirdProfileLabel}</span>
            <span className="text-[var(--color-secondary)]">{activeProfileName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                data-coach-id="wird-add-person"
                onClick={() => setShowAddPerson((v) => !v)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-[var(--color-surface-variant)] hover:border-[var(--color-primary)] text-xs font-bold text-[var(--color-on-surface)] flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus size={14} className="text-[var(--color-primary)]" />
                <span>{t.wirdAddPersonBtn}</span>
              </button>
              <HelpTrigger id="wird-add-person" />
            </div>

            {wirdProfiles.length >= 2 && (
              <div className="inline-flex items-center gap-1">
                <button
                  data-coach-id="wird-split"
                  onClick={() => setShowSplitModal(true)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Split size={14} />
                  <span>{t.wirdSplitBtn}</span>
                </button>
                <HelpTrigger id="wird-split" />
              </div>
            )}
          </div>
        </div>

        {/* Profiles Chip Strip */}
        <div data-coach-id="wird-profiles" className="flex flex-wrap items-center gap-2">
          <HelpTrigger id="wird-profiles" />
          {wirdProfiles.map((p) => {
            const isActive = p.id === activeProfileId;
            const pDone =
              p.wird.todayCompleted ||
              (p.wird.targets.length > 0 && p.wird.targets.every((tg) => tg.completed));
            return (
              <div
                key={p.id}
                className={cn(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1.5 transition-colors',
                  isActive
                    ? 'bg-[var(--color-primary-dim)]/50 border-[var(--color-primary)] text-[var(--color-primary)]'
                    : 'bg-[var(--color-surface)] border-[var(--color-surface-variant)] text-[var(--color-on-surface)]'
                )}
              >
                {renamingId === p.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      placeholder={t.wirdRenamePlaceholder}
                      className="w-28 px-2 py-0.5 text-xs rounded bg-[var(--color-surface)] border border-[var(--color-primary)] text-[var(--color-on-surface)] outline-none"
                    />
                    <button
                      onClick={() => {
                        renameWirdProfile(p.id, renameText);
                        setRenamingId(null);
                      }}
                      className="p-1 text-[var(--color-primary)] cursor-pointer"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => switchWirdProfile(p.id)}
                      className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{p.name}</span>
                      {pDone && <CheckCircle2 size={13} className="text-[var(--color-primary)]" />}
                    </button>
                    <button
                      onClick={() => {
                        setRenamingId(p.id);
                        setRenameText(p.name);
                      }}
                      aria-label="Rename profile"
                      className="p-1 opacity-65 hover:opacity-100 cursor-pointer"
                    >
                      <Pencil size={12} />
                    </button>
                    {wirdProfiles.length > 1 && (
                      <button
                        onClick={() => deleteWirdProfile(p.id)}
                        aria-label="Delete profile"
                        className="p-1 opacity-65 hover:opacity-100 hover:text-[var(--color-error)] cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Inline Add Person Form */}
        {showAddPerson && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newPersonName.trim()) {
                  addWirdProfile(newPersonName);
                  setNewPersonName('');
                  setShowAddPerson(false);
                }
              }}
              placeholder={t.wirdNewPersonPlaceholder}
              className="flex-1 min-h-[40px] px-3 rounded-full bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-xs sm:text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
            />
            <button
              onClick={() => {
                if (!newPersonName.trim()) return;
                addWirdProfile(newPersonName);
                setNewPersonName('');
                setShowAddPerson(false);
              }}
              className="min-h-[40px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
            >
              {t.wirdAddConfirmBtn}
            </button>
          </div>
        )}

        {/* Shared Device Overview when 2+ profiles exist */}
        {wirdProfiles.length > 1 && (
          <div className="pt-2 border-t border-[var(--color-surface-variant)]">
            <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)] block mb-2">
              {t.wirdPeopleSummaryTitle}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {wirdProfiles.map((p) => {
                const pUnits =
                  p.wird.unit === 'pages' ? p.wird.todayPagesDone : p.wird.todayAyahsDone;
                const pTargetsText =
                  p.wird.targets.length > 0
                    ? p.wird.targets
                        .map((tg) => `${tg.surahName} (${tg.startAyah}-${tg.endAyah})`)
                        .join(' · ')
                    : `${pUnits}/${p.wird.dailyTarget}`;
                return (
                  <button
                    key={p.id}
                    onClick={() => switchWirdProfile(p.id)}
                    className={cn(
                      'p-3 rounded-3xl border text-start flex items-center justify-between gap-2 cursor-pointer',
                      p.id === activeProfileId
                        ? 'border-[var(--color-primary)]/70 bg-[var(--color-primary-dim)]/20'
                        : 'border-[var(--color-surface-variant)] bg-[var(--color-surface)]'
                    )}
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[var(--color-on-surface)] block">
                        {p.name}
                      </span>
                      <span className="text-[11px] text-[var(--color-on-surface-variant)] truncate block">
                        {pTargetsText}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0',
                        p.wird.todayCompleted
                          ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                          : 'bg-[var(--color-surface-container)] text-[var(--color-secondary)]'
                      )}
                    >
                      {p.wird.todayCompleted ? t.wirdTargetDoneBadge : `${pUnits}/${p.wird.dailyTarget}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Plan vs Free Study Switcher */}
      <div data-coach-id="wird-mode-switch" className="mb-6 flex items-center liquid-glass-pill rounded-2xl p-1.5 gap-1.5">
        <button
          onClick={() => updateDailyWird({ planActive: true })}
          className={cn(
            'flex-1 min-h-[44px] px-4 py-2 rounded-full text-sm font-bold transition-colors cursor-pointer',
            dailyWird.planActive
              ? 'bg-[var(--color-primary-dim)] text-[var(--color-primary)]'
              : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
          )}
        >
          {t.wirdModePlan}
        </button>
        <button
          onClick={() => updateDailyWird({ planActive: false })}
          className={cn(
            'flex-1 min-h-[44px] px-4 py-2 rounded-full text-sm font-bold transition-colors cursor-pointer',
            !dailyWird.planActive
              ? 'bg-[var(--color-primary-dim)] text-[var(--color-primary)]'
              : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
          )}
        >
          {t.wirdModeFree}
        </button>
        <HelpTrigger id="wird-mode-switch" className="mx-1" />
      </div>

      {!dailyWird.planActive ? (
        <div className="ui-panel p-6 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-sm text-[var(--color-on-surface-variant)]">{t.wirdFreeNotice}</p>
          <button
            onClick={() => onOpenMushafAt(dailyWird.lastSurah || 1, dailyWird.lastPageOffset || 0)}
            className="min-h-[44px] px-5 py-2.5 ui-button bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <BookOpen size={17} />
            <span>{t.wirdContinueBtn}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Daily Progress Card */}
          <section className="ui-panel p-5 sm:p-6 mb-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--color-on-surface-variant)]">
                    {t.wirdCompletedToday}
                  </span>
                  {dailyWird.autoComplete && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-dim)] text-[var(--color-primary)]">
                      {t.wirdAutoBadge}
                    </span>
                  )}
                </div>
                <div className="text-3xl font-bold text-[var(--color-primary)] tabular-nums mt-0.5">
                  {doneToday} / {dailyWird.dailyTarget}{' '}
                  <span className="text-sm font-normal text-[var(--color-on-surface-variant)]">
                    {dailyWird.unit === 'pages' ? t.wirdUnitPages : t.wirdUnitAyahs}
                  </span>
                </div>
              </div>

              <div className="text-end">
                <span className="text-xs font-semibold text-[var(--color-on-surface-variant)]">
                  {t.wirdRemainingToday}
                </span>
                <div className="text-2xl font-bold text-[var(--color-secondary)] tabular-nums mt-0.5">
                  {isCompletedToday ? t.wirdDoneBadge : remainingToday}
                </div>
              </div>
            </div>

            <div className="w-full h-3 rounded-full bg-[var(--color-surface)] overflow-hidden border border-[var(--color-surface-variant)]">
              <div
                className="h-full bg-[var(--color-primary)] transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>

            {/* Auto-Complete Toggle */}
            <label
              data-coach-id="wird-autocomplete"
              className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] cursor-pointer"
            >
              <div>
                <span className="text-sm font-bold text-[var(--color-on-surface)] flex items-center gap-1.5">
                  <Sparkles size={15} className="text-[var(--color-primary)]" />
                  <span>{t.wirdAutoCompleteLabel}</span>
                  <HelpTrigger id="wird-autocomplete" />
                </span>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                  {dailyWird.autoComplete ? t.wirdAutoCompleteDesc : t.wirdManualModeHint}
                </p>
              </div>
              <input
                type="checkbox"
                checked={dailyWird.autoComplete}
                onChange={(e) => updateDailyWird({ autoComplete: e.target.checked })}
                className="accent-[var(--color-primary)] w-5 h-5 mt-1 shrink-0 cursor-pointer"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1">
                <button
                  data-coach-id="wird-continue"
                  onClick={() =>
                    onOpenMushafAt(dailyWird.lastSurah || 1, dailyWird.lastPageOffset || 0)
                  }
                  className="min-h-[44px] px-4 py-2 ui-button bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen size={16} />
                  <span>{t.wirdContinueBtn}</span>
                </button>
                <HelpTrigger id="wird-continue" />
              </div>

              {(!dailyWird.autoComplete || doneToday > 0 || isCompletedToday) && (
                <div data-coach-id="wird-manual-btns" className="inline-flex flex-wrap items-center gap-2">
                  {!dailyWird.autoComplete && (
                    <>
                      <button
                        onClick={handleAddUnit}
                        className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--color-surface-variant)] hover:border-[var(--color-primary)] text-sm font-semibold text-[var(--color-on-surface)] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus size={16} />
                        <span>
                          {dailyWird.unit === 'pages' ? t.wirdAddPageBtn : `+5 ${t.wirdUnitAyahs}`}
                        </span>
                      </button>

                      {!isCompletedToday && (
                        <button
                          onClick={handleCompleteToday}
                          className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--color-secondary)]/50 text-[var(--color-secondary)] hover:bg-[var(--color-secondary)]/10 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 size={16} />
                          <span>{t.wirdCompleteTodayBtn}</span>
                        </button>
                      )}
                    </>
                  )}

                  {(doneToday > 0 || isCompletedToday) && (
                    <button
                      onClick={handleResetToday}
                      className="min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={14} />
                      <span>{t.wirdResetTodayBtn}</span>
                    </button>
                  )}
                  <HelpTrigger id="wird-manual-btns" />
                </div>
              )}
            </div>
          </section>

          {/* Custom Surah & Ayah-Range Wird Targets (configured directly inside WirdView!) */}
          <section className="ui-panel p-5 sm:p-6 mb-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[var(--color-on-surface)] text-base sm:text-lg">
                  {t.wirdTargetsTitle}
                </h2>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5 max-w-xl">
                  {t.wirdTargetsDesc}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  data-coach-id="wird-add-target"
                  onClick={() => {
                    setPickerSurah(null);
                    setPickRange(null);
                    setShowInPagePicker(true);
                  }}
                  className="min-h-[44px] px-4 py-2 ui-button bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Plus size={16} />
                  <span>{t.wirdAddTargetBtn}</span>
                </button>
                <HelpTrigger id="wird-add-target" />
              </div>
            </div>

            {dailyWird.targets.length === 0 ? (
              <p className="text-xs text-[var(--color-on-surface-variant)] p-4 rounded-3xl bg-[var(--color-surface)] border border-dashed border-[var(--color-surface-variant)]">
                {t.wirdNoTargetsHint}
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {dailyWird.targets.map((tg) => {
                  const totalCount = Math.max(1, tg.endAyah - tg.startAyah + 1);
                  const readCount = tg.completed ? totalCount : tg.completedAyahs.length;
                  const tgPct = Math.min(100, Math.round((readCount / totalCount) * 100));

                  return (
                    <div
                      key={tg.id}
                      className={cn(
                        'p-4 rounded-2xl border flex flex-col gap-3 transition-colors',
                        tg.completed
                          ? 'bg-[var(--color-primary-dim)]/25 border-[var(--color-primary)]/60'
                          : 'bg-[var(--color-surface)] border-[var(--color-surface-variant)]'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-quran text-xl text-[var(--color-on-surface)]"
                              lang="ar"
                              dir="rtl"
                            >
                              {tg.surahName}
                            </span>
                            {tg.completed && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--color-primary)] text-[var(--color-surface)]">
                                {t.wirdTargetDoneBadge}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--color-on-surface-variant)] tabular-nums">
                            {t.wirdTargetFromTo} {tg.startAyah} {t.wirdTargetTo} {tg.endAyah} (
                            {readCount}/{totalCount})
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onOpenMushafAt(tg.surahNumber, 0, tg.startAyah)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <BookOpen size={14} />
                            <span>{t.wirdTargetStartBtn}</span>
                          </button>

                          {!dailyWird.autoComplete && (
                            <button
                              onClick={() => toggleWirdTargetComplete(tg.id)}
                              className={cn(
                                'min-h-[38px] px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer',
                                tg.completed
                                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                                  : 'border-[var(--color-surface-variant)] text-[var(--color-on-surface)]'
                              )}
                            >
                              {t.wirdTargetMarkDone}
                            </button>
                          )}

                          <button
                            onClick={() => removeWirdSurahTarget(tg.id)}
                            aria-label="Delete target"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full border border-[var(--color-error)]/30 text-[var(--color-error)] hover:bg-[var(--color-error-dim)]/30 cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-container)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--color-primary)] transition-all duration-300"
                          style={{ width: `${tgPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* IN-PAGE Surah & Ayah Range Picker Modal (keeps Mushaf completely pure!) */}
      {showInPagePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-3.5 sm:p-6 w-full max-w-2xl max-h-[88dvh] flex flex-col gap-3 sm:gap-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-lg font-bold text-[var(--color-on-surface)] truncate">
                  {pickerSurah ? pickerSurah.name : t.wirdPickSurahTitle}
                </h3>
                {pickerSurah && (
                  <button
                    onClick={() => {
                      setPickerSurah(null);
                      setPickRange(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-xs font-semibold text-[var(--color-primary)] cursor-pointer shrink-0"
                  >
                    {t.wirdChangeSurahBtn}
                  </button>
                )}
              </div>
              <button
                onClick={() => setShowInPagePicker(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {!pickerSurah ? (
              <>
                <input
                  type="text"
                  placeholder={t.wirdSearchSurahPlaceholder}
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  className="min-h-[44px] px-4 rounded-full bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                />

                {loadingPickerSurah ? (
                  <div className="p-8 text-center text-sm text-[var(--color-on-surface-variant)]">
                    {t.loading}
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-1">
                    {filteredSurahs.map((s) => (
                      <button
                        key={s.number}
                        onClick={() => handleOpenPickerForSurah(s.number)}
                        className="min-h-[56px] px-4 py-2.5 rounded-3xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] hover:border-[var(--color-primary)] flex items-center justify-between gap-2 text-start cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span
                            className="font-quran text-lg text-[var(--color-on-surface)] block truncate"
                            lang="ar"
                            dir="rtl"
                          >
                            {s.name}
                          </span>
                          <span className="text-[11px] text-[var(--color-on-surface-variant)] tabular-nums">
                            {s.numberOfAyahs} {t.ayahsCount}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[var(--color-primary)] tabular-nums">
                          {s.number}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)]">
                  <span className="text-xs text-[var(--color-on-surface-variant)]">
                    {pickRange
                      ? `${t.wirdTargetFromTo} ${pickRange.start} ${t.wirdTargetTo} ${
                          pickRange.end
                        } (${pickRange.end - pickRange.start + 1} ${t.ayahsCount})`
                      : t.wirdTapAyahHint}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        setPickRange({ start: 1, end: pickerSurah.ayahs.length })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)] text-xs font-bold text-[var(--color-on-surface)] cursor-pointer"
                    >
                      {t.wirdPickerWholeSurah}
                    </button>
                    {pickRange && (
                      <button
                        onClick={() => setPickRange(null)}
                        className="px-2.5 py-1 rounded-lg border border-[var(--color-surface-variant)] text-xs font-bold text-[var(--color-on-surface-variant)] cursor-pointer"
                      >
                        {t.wirdPickerClear}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Interactive Ayahs List inside WirdView */}
                <div
                  className="flex-1 overflow-y-auto rounded-2xl border border-[var(--color-surface-variant)] bg-[var(--color-surface)] p-4 flex flex-col gap-2"
                  dir="rtl"
                  lang="ar"
                >
                  {pickerSurah.ayahs.map((a) => {
                    const isSelected =
                      pickRange !== null &&
                      a.numberInSurah >= pickRange.start &&
                      a.numberInSurah <= pickRange.end;
                    return (
                      <button
                        key={a.number}
                        type="button"
                        onClick={() => handleTapAyahInPicker(a.numberInSurah)}
                        className={cn(
                          'w-full text-right p-3.5 rounded-3xl border transition-colors flex items-start gap-3 cursor-pointer',
                          isSelected
                            ? 'bg-[var(--color-primary-dim)]/45 border-[var(--color-primary)] text-[var(--color-on-surface)]'
                            : 'bg-transparent border-[var(--color-surface-variant)]/50 hover:border-[var(--color-primary)]/50 text-[var(--color-on-surface)]'
                        )}
                      >
                        <span
                          className={cn(
                            'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-1 tabular-nums',
                            isSelected
                              ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                              : 'border border-[var(--color-secondary)]/50 text-[var(--color-secondary)]'
                          )}
                        >
                          {a.numberInSurah}
                        </span>
                        <span className="font-quran text-xl leading-loose">{a.text}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-stretch sm:justify-end gap-2 pt-1">
                  <button
                    onClick={() => setShowInPagePicker(false)}
                    className="flex-1 sm:flex-initial min-h-[42px] px-3.5 sm:px-4 rounded-full border border-[var(--color-surface-variant)] text-xs sm:text-sm font-bold text-[var(--color-on-surface-variant)] cursor-pointer"
                  >
                    {t.wirdPickerCancel}
                  </button>
                  <button
                    onClick={() => saveInPageSelection(false)}
                    className="flex-1 sm:flex-initial min-h-[42px] px-3.5 sm:px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    {t.wirdPickerSave}
                  </button>
                  <button
                    onClick={() => saveInPageSelection(true)}
                    className="w-full sm:w-auto min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen size={15} />
                    <span>{t.wirdPickerSaveAndOpen}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Split Surah Wird Among Multiple People Modal */}
      {showSplitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-2.5 sm:p-4">
          <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-lg max-h-[88dvh] overflow-y-auto flex flex-col gap-3.5 sm:gap-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[var(--color-on-surface)]">
                  {t.wirdSplitTitle}
                </h3>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                  {t.wirdSplitDesc}
                </p>
              </div>
              <button
                onClick={() => setShowSplitModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-[var(--color-on-surface-variant)]">
              <span>{t.wirdSplitSurahLabel}</span>
              <select
                value={splitSurahNum}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  setSplitSurahNum(num);
                  const found = surahsList.find((s) => s.number === num);
                  setSplitFromAyah(1);
                  setSplitToAyah(found ? found.numberOfAyahs : 10);
                }}
                className="min-h-[44px] bg-[var(--color-surface)] border border-[var(--color-surface-variant)] rounded-full px-3 text-sm text-[var(--color-on-surface)]"
              >
                {surahsList.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.name} ({s.numberOfAyahs})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-[var(--color-on-surface-variant)]">
                <span>{t.wirdTargetFromTo}</span>
                <input
                  type="number"
                  min={1}
                  max={splitSurahMeta?.numberOfAyahs || 286}
                  value={splitFromAyah}
                  onChange={(e) => setSplitFromAyah(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="min-h-[42px] px-3 rounded-full bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-sm text-[var(--color-on-surface)] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-[var(--color-on-surface-variant)]">
                <span>{t.wirdTargetTo}</span>
                <input
                  type="number"
                  min={splitFromAyah}
                  max={splitSurahMeta?.numberOfAyahs || 286}
                  value={splitToAyah}
                  onChange={(e) =>
                    setSplitToAyah(
                      Math.max(splitFromAyah, parseInt(e.target.value, 10) || splitFromAyah)
                    )
                  }
                  className="min-h-[42px] px-3 rounded-full bg-[var(--color-surface)] border border-[var(--color-surface-variant)] text-sm text-[var(--color-on-surface)] tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)]">
                {t.wirdSplitPeopleLabel}
              </span>
              <div className="flex flex-wrap gap-2">
                {wirdProfiles.map((p) => {
                  const checked = selectedSplitIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSelectedSplitIds((prev) =>
                          prev.includes(p.id)
                            ? prev.filter((id) => id !== p.id)
                            : [...prev, p.id]
                        )
                      }
                      className={cn(
                        'min-h-[38px] px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer flex items-center gap-1.5',
                        checked
                          ? 'bg-[var(--color-primary-dim)] border-[var(--color-primary)] text-[var(--color-primary)]'
                          : 'bg-[var(--color-surface)] border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {checked && <Check size={13} />}
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {computedSplitAssignments.length > 0 && (
              <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] flex flex-col gap-1.5">
                {computedSplitAssignments.map((a) => (
                  <div
                    key={a.profileId}
                    className="flex items-center justify-between text-xs tabular-nums"
                  >
                    <strong className="text-[var(--color-on-surface)]">{a.profileName}</strong>
                    <span className="text-[var(--color-primary)] font-semibold">
                      {a.surahName} · {t.wirdTargetFromTo} {a.startAyah} {t.wirdTargetTo} {a.endAyah}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                if (computedSplitAssignments.length < 2) {
                  showNotice(t.wirdSplitNeedTwoWarn);
                  return;
                }
                distributeWirdAcrossProfiles(computedSplitAssignments);
                setShowSplitModal(false);
                showNotice(t.wirdSplitAppliedToast);
              }}
              className="w-full min-h-[44px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold cursor-pointer"
            >
              {t.wirdSplitApplyBtn}
            </button>
          </div>
        </div>
      )}

      {/* Achievements Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="ui-panel p-5 flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-[var(--color-secondary)]/15 text-[var(--color-secondary)]">
            <Flame size={24} />
          </div>
          <div>
            <span className="text-xs text-[var(--color-on-surface-variant)] block">
              {t.wirdStatsStreak}
            </span>
            <span className="text-2xl font-bold text-[var(--color-on-surface)] tabular-nums">
              {dailyWird.streak}
            </span>
          </div>
        </div>

        <div className="ui-panel p-5 flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
            <BookOpenCheck size={24} />
          </div>
          <div>
            <span className="text-xs text-[var(--color-on-surface-variant)] block">
              {t.wirdStatsTotalPages}
            </span>
            <span className="text-2xl font-bold text-[var(--color-on-surface)] tabular-nums">
              {dailyWird.totalPages}
            </span>
          </div>
        </div>

        <div className="ui-panel p-5 flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <span className="text-xs text-[var(--color-on-surface-variant)] block">
              {t.wirdStatsTotalAyahs}
            </span>
            <span className="text-2xl font-bold text-[var(--color-on-surface)] tabular-nums">
              {dailyWird.totalAyahs}
            </span>
          </div>
        </div>
      </section>

      {/* 7-Day Consistency */}
      <section className="ui-panel p-3.5 sm:p-6 mb-6">
        <h2 className="text-sm font-bold text-[var(--color-on-surface)] mb-3 sm:mb-4">
          {t.wirdStatsWeekly}
        </h2>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {last7Days.map((d) => {
            const met = d.val >= (dailyWird.planActive ? dailyWird.dailyTarget : 1);
            const partial = d.val > 0 && !met;
            return (
              <div key={d.key} className="flex flex-col items-center gap-1 sm:gap-1.5 min-w-0">
                <div
                  className={cn(
                    'w-full h-9 sm:h-12 rounded-2xl border flex items-center justify-center text-[10px] sm:text-xs font-bold tabular-nums',
                    met
                      ? 'bg-[var(--color-primary-dim)] border-[var(--color-primary)] text-[var(--color-primary)]'
                      : partial
                      ? 'bg-[var(--color-secondary)]/15 border-[var(--color-secondary)] text-[var(--color-secondary)]'
                      : 'bg-[var(--color-surface)] border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {d.val}
                </div>
                <span className="text-[9px] sm:text-[11px] text-[var(--color-on-surface-variant)] truncate max-w-full text-center">
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Notifications, Overdue & Islamic Reminders Settings */}
      <section className="ui-panel p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-[var(--color-on-surface)] flex items-center gap-2">
              <Bell size={18} className="text-[var(--color-secondary)]" />
              <span>{t.wirdTitle}</span>
            </h2>
            <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">{t.wirdDesc}</p>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <button
              data-coach-id="wird-reminder-toggle"
              onClick={handleToggleReminder}
              className={cn(
                'min-h-[44px] px-4 py-2 rounded-full text-sm font-bold transition-colors cursor-pointer',
                dailyWird.reminderEnabled
                  ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                  : 'bg-[var(--color-surface-variant)] text-[var(--color-on-surface)]'
              )}
            >
              {dailyWird.reminderEnabled ? t.wirdDisable : t.wirdEnable}
            </button>
            <HelpTrigger id="wird-reminder-toggle" />
          </div>
        </div>

        <div data-coach-id="wird-config-fields" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--color-on-surface-variant)]">
            <span className="flex items-center justify-between gap-1">
              <span>{t.wirdUnitLabel}</span>
              <HelpTrigger id="wird-config-fields" />
            </span>
            <select
              value={dailyWird.unit}
              onChange={(e) =>
                updateDailyWird({
                  unit: e.target.value as 'pages' | 'ayahs',
                  dailyTarget: e.target.value === 'pages' ? 4 : 20,
                })
              }
              className="min-h-[44px] bg-[var(--color-surface)] border border-[var(--color-surface-variant)] rounded-full px-3 text-sm text-[var(--color-on-surface)]"
            >
              <option value="pages">{t.wirdUnitPages}</option>
              <option value="ayahs">{t.wirdUnitAyahs}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--color-on-surface-variant)]">
            <span>{t.wirdTargetLabel}</span>
            <input
              type="number"
              min={1}
              max={600}
              value={dailyWird.dailyTarget}
              onChange={(e) =>
                updateDailyWird({ dailyTarget: Math.max(1, parseInt(e.target.value, 10) || 1) })
              }
              className="min-h-[44px] bg-[var(--color-surface)] border border-[var(--color-surface-variant)] rounded-full px-3 text-sm text-[var(--color-on-surface)] tabular-nums"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--color-on-surface-variant)]">
            <span>{t.wirdTimeLabel}</span>
            <input
              type="time"
              value={dailyWird.time}
              onChange={(e) => updateDailyWird({ time: e.target.value, reminderEnabled: true })}
              className="min-h-[44px] bg-[var(--color-surface)] border border-[var(--color-surface-variant)] rounded-full px-3 text-sm text-[var(--color-on-surface)] tabular-nums"
            />
          </label>
        </div>

        {/* Islamic Motivation & Inactivity Reminder Toggle */}
        <label
          data-coach-id="wird-islamic-toggle"
          className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] cursor-pointer"
        >
          <div>
            <span className="text-sm font-bold text-[var(--color-on-surface)] flex items-center gap-1.5">
              <HeartHandshake size={16} className="text-[var(--color-secondary)]" />
              <span>{t.wirdIslamicToggleLabel}</span>
              <HelpTrigger id="wird-islamic-toggle" />
            </span>
            <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
              {t.wirdIslamicToggleDesc}
            </p>
          </div>
          <input
            type="checkbox"
            checked={dailyWird.islamicRemindersEnabled}
            onChange={handleToggleIslamicReminders}
            className="accent-[var(--color-primary)] w-5 h-5 mt-1 shrink-0 cursor-pointer"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--color-on-surface-variant)]">{getPermMessage()}</p>
          <div data-coach-id="wird-test-btns" className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleTestNotification}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[var(--color-secondary)]/50 text-[var(--color-secondary)] hover:bg-[var(--color-secondary)]/10 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.wirdTest}
            </button>
            <button
              onClick={handleTestIslamicNotification}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[var(--color-primary)]/50 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.wirdTestIslamicBtn}
            </button>
            <HelpTrigger id="wird-test-btns" />
          </div>
        </div>
      </section>
    </div>
  );
}
