import { useState, useEffect, useRef } from 'react';
import {
  Session,
  Level,
  RecordedRecitationSession,
  RecordedAyahEntry,
  Reciter,
} from '../types';
import { getHistory, getAudioBlob, clearHistory, deleteSession } from '../lib/quranUtils';
import {
  Calendar,
  AlertCircle,
  Headphones,
  Mic,
  Trash2,
  Play,
  Pause,
  Square,
  AudioWaveform,
  Scissors,
  Share2,
  Download,
  CheckCircle2,
  Circle,
  UserCheck,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { getAllReciters, getReciterById, getAyahAudioUrl } from '../data/reciters';
import { getCachedAyahBlob, USER_SELF_RECITER_ID } from '../lib/reciterAudioCache';
import {
  getRecordedSessions,
  deleteRecordedSession,
  getRecordedClipBlob,
  mergeRecordedSessionRange,
  evaluateUserReciterCriteria,
  isUserSelfReciterRegistered,
  syncAndRegisterUserSelfReciter,
} from '../lib/recitationArchive';
import {
  type MergedStudioRecording,
  shareOrDownloadRecording,
  downloadStudioRecording,
} from '../lib/audioMerge';
import { AyahRangePickerModal } from '../components/AyahRangePickerModal';
import { useSettings } from '../SettingsContext';
import { HelpTrigger } from '../components/SpotlightGuide';

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function HistoryView() {
  const { language, t } = useSettings();
  const [activeTab, setActiveTab] = useState<'mistakes' | 'recordings'>('mistakes');

  // Mistakes & Legacy Sessions State
  const [sessions, setSessions] = useState<Session[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);

  const [ayahReciters, setAyahReciters] = useState<Reciter[]>(() =>
    getAllReciters().filter((r) => r.audioType === 'ayah' && r.audioFormat !== 'alquran_global')
  );
  const [selectedReciterId, setSelectedReciterId] = useState(
    () => ayahReciters[0]?.id || 'yasser'
  );

  // Saved Recordings Archive State
  const [recordedSessions, setRecordedSessions] = useState<RecordedRecitationSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  // Sequential / Single Ayah Playback in Recordings Tab
  const [recPlayingMode, setRecPlayingMode] = useState<'idle' | 'single' | 'sequence'>('idle');
  const [recPlayingAyahNum, setRecPlayingAyahNum] = useState<number | null>(null);
  const recAudioRef = useRef<HTMLAudioElement | null>(null);
  const recObjectUrlRef = useRef<string | null>(null);
  const recSequenceModeRef = useRef(false);
  const recSequenceSessionRef = useRef<RecordedRecitationSession | null>(null);
  const ayahCardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Crop & Share State
  const [showCropRangeModal, setShowCropRangeModal] = useState(false);
  const [cropFromAyah, setCropFromAyah] = useState<number>(1);
  const [cropToAyah, setCropToAyah] = useState<number>(1);
  const [cropCleanOnly, setCropCleanOnly] = useState<boolean>(true);
  const [isBuildingCrop, setIsBuildingCrop] = useState(false);
  const [croppedRecording, setCroppedRecording] = useState<MergedStudioRecording | null>(null);

  // Register User Self Voice into Reciters State
  const [userVoiceRegistered, setUserVoiceRegistered] = useState<boolean>(() =>
    isUserSelfReciterRegistered()
  );
  const [isSyncingUserReciter, setIsSyncingUserReciter] = useState(false);

  const refreshAllArchiveData = () => {
    setSessions(getHistory());
    const recs = getRecordedSessions();
    setRecordedSessions(recs);
    setSelectedSessionId((prev) => {
      if (prev && recs.some((r) => r.id === prev)) return prev;
      return recs[0]?.id ?? null;
    });
    setAyahReciters(
      getAllReciters().filter((r) => r.audioType === 'ayah' && r.audioFormat !== 'alquran_global')
    );
    setUserVoiceRegistered(isUserSelfReciterRegistered());
  };

  useEffect(() => {
    refreshAllArchiveData();
    window.addEventListener('focus', refreshAllArchiveData);
    return () => {
      window.removeEventListener('focus', refreshAllArchiveData);
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
        activeAudioUrlRef.current = null;
      }
      if (recObjectUrlRef.current) {
        URL.revokeObjectURL(recObjectUrlRef.current);
        recObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (croppedRecording?.url) {
        URL.revokeObjectURL(croppedRecording.url);
      }
    };
  }, [croppedRecording]);

  const selectedRecSession =
    recordedSessions.find((s) => s.id === selectedSessionId) || recordedSessions[0] || null;

  useEffect(() => {
    if (!selectedRecSession) return;
    if (selectedRecSession.ayahs.length > 0) {
      setCropFromAyah(selectedRecSession.ayahs[0].ayahNumberInSurah);
      setCropToAyah(
        selectedRecSession.ayahs[selectedRecSession.ayahs.length - 1].ayahNumberInSurah
      );
    } else {
      setCropFromAyah(selectedRecSession.startAyah);
      setCropToAyah(selectedRecSession.endAyah);
    }
    setCroppedRecording((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    stopRecordedPlayback();
  }, [selectedRecSession?.id]);

  const stopRecordedPlayback = () => {
    recSequenceModeRef.current = false;
    recSequenceSessionRef.current = null;
    setRecPlayingMode('idle');
    setRecPlayingAyahNum(null);
    if (recAudioRef.current) {
      recAudioRef.current.pause();
      recAudioRef.current.currentTime = 0;
    }
  };

  const playReciterCorrection = async (
    surahNumber: number,
    ayahNumberInSurah: number,
    itemKey: string
  ) => {
    setStatusMessage(null);
    const reciter = getReciterById(selectedReciterId, ayahReciters);
    let playSrc: string | null = null;

    if (reciter.isUserVoice || reciter.id === USER_SELF_RECITER_ID) {
      const userBlob = await getCachedAyahBlob(reciter.id, surahNumber, ayahNumberInSurah);
      if (!userBlob) {
        setStatusMessage({ text: t.userVoiceAyahNotRecorded, tone: 'error' });
        return;
      }
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      }
      playSrc = URL.createObjectURL(userBlob);
      activeAudioUrlRef.current = playSrc;
    } else {
      const cached = await getCachedAyahBlob(reciter.id, surahNumber, ayahNumberInSurah);
      if (cached) {
        if (activeAudioUrlRef.current) {
          URL.revokeObjectURL(activeAudioUrlRef.current);
        }
        playSrc = URL.createObjectURL(cached);
        activeAudioUrlRef.current = playSrc;
      } else {
        playSrc = getAyahAudioUrl(reciter, surahNumber, ayahNumberInSurah);
      }
    }

    if (audioRef.current && playSrc) {
      audioRef.current.src = playSrc;
      audioRef.current
        .play()
        .then(() => setPlayingId(itemKey))
        .catch(() => setStatusMessage({ text: t.audioLoadError, tone: 'error' }));
    }
  };

  const playUserRecording = async (key: string, itemKey: string) => {
    setStatusMessage(null);
    const blob = await getAudioBlob(key);
    if (blob && audioRef.current) {
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      activeAudioUrlRef.current = url;
      audioRef.current.src = url;
      audioRef.current
        .play()
        .then(() => setPlayingId(itemKey))
        .catch(() => setStatusMessage({ text: t.audioLoadError, tone: 'error' }));
    } else {
      setStatusMessage({ text: t.recordingNotFound, tone: 'error' });
    }
  };

  const handleDeleteOne = (sessionId: string) => {
    setSessions(deleteSession(sessionId));
  };

  const handleClearAll = () => {
    clearHistory();
    setSessions([]);
    setConfirmClear(false);
  };

  const playRecordedAyahEntry = async (
    sess: RecordedRecitationSession,
    entry: RecordedAyahEntry,
    asSequence: boolean
  ) => {
    setStatusMessage(null);
    const blob = await getRecordedClipBlob(entry.audioKey);
    if (!blob || !recAudioRef.current) {
      if (asSequence) {
        const idx = sess.ayahs.findIndex(
          (a) => a.ayahNumberInSurah === entry.ayahNumberInSurah
        );
        const nextEntry = idx >= 0 && idx + 1 < sess.ayahs.length ? sess.ayahs[idx + 1] : null;
        if (nextEntry) {
          void playRecordedAyahEntry(sess, nextEntry, true);
          return;
        }
      }
      stopRecordedPlayback();
      setStatusMessage({ text: t.recordingNotFound, tone: 'error' });
      return;
    }

    if (recObjectUrlRef.current) {
      URL.revokeObjectURL(recObjectUrlRef.current);
    }
    const url = URL.createObjectURL(blob);
    recObjectUrlRef.current = url;

    recSequenceModeRef.current = asSequence;
    recSequenceSessionRef.current = asSequence ? sess : null;
    setRecPlayingMode(asSequence ? 'sequence' : 'single');
    setRecPlayingAyahNum(entry.ayahNumberInSurah);

    window.setTimeout(() => {
      const cardEl = ayahCardRefs.current[entry.ayahNumberInSurah];
      if (cardEl && typeof cardEl.scrollIntoView === 'function') {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);

    recAudioRef.current.src = url;
    recAudioRef.current
      .play()
      .catch(() => {
        stopRecordedPlayback();
        setStatusMessage({ text: t.audioLoadError, tone: 'error' });
      });
  };

  const handleRecAudioEnded = () => {
    if (
      !recSequenceModeRef.current ||
      !recSequenceSessionRef.current ||
      recPlayingAyahNum === null
    ) {
      stopRecordedPlayback();
      return;
    }
    const sess = recSequenceSessionRef.current;
    const idx = sess.ayahs.findIndex((a) => a.ayahNumberInSurah === recPlayingAyahNum);
    const nextEntry = idx >= 0 && idx + 1 < sess.ayahs.length ? sess.ayahs[idx + 1] : null;
    if (nextEntry) {
      void playRecordedAyahEntry(sess, nextEntry, true);
    } else {
      stopRecordedPlayback();
    }
  };

  const handleDeleteRecordedSession = async (sessionId: string) => {
    if (selectedRecSession?.id === sessionId) {
      stopRecordedPlayback();
    }
    const next = await deleteRecordedSession(sessionId);
    setRecordedSessions(next);
    if (selectedSessionId === sessionId) {
      setSelectedSessionId(next[0]?.id ?? null);
    }
  };

  const handleBuildCroppedRecording = async () => {
    if (!selectedRecSession || isBuildingCrop) return;
    setStatusMessage(null);
    setIsBuildingCrop(true);
    try {
      const merged = await mergeRecordedSessionRange({
        session: selectedRecSession,
        fromAyah: cropFromAyah,
        toAyah: cropToAyah,
        cleanOnly: cropCleanOnly,
      });
      if (!merged) {
        setStatusMessage({ text: t.cropEmptyError, tone: 'error' });
      } else {
        setCroppedRecording((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return merged;
        });
      }
    } finally {
      setIsBuildingCrop(false);
    }
  };

  const handleAddUserVoiceToReciters = async () => {
    if (isSyncingUserReciter || recordedSessions.length === 0) return;
    setStatusMessage(null);
    setIsSyncingUserReciter(true);
    try {
      await syncAndRegisterUserSelfReciter(recordedSessions);
      const updated = getAllReciters().filter(
        (r) => r.audioType === 'ayah' && r.audioFormat !== 'alquran_global'
      );
      setAyahReciters(updated);
      setUserVoiceRegistered(true);
      setStatusMessage({ text: t.userReciterAddedSuccess, tone: 'success' });
    } finally {
      setIsSyncingUserReciter(false);
    }
  };

  const getLevelLabel = (level: Level) => {
    switch (level) {
      case 'reading':
        return t.lvlReading;
      case 'tashkeel':
        return t.lvlTashkeel;
      case 'tajweed':
        return t.lvlTajweed;
      default:
        return t.lvlReading;
    }
  };

  const getSourceLabel = (src: RecordedRecitationSession['sourceMode']) => {
    if (src === 'memorize') return t.recordedSourceMemorize;
    if (src === 'imitate') return t.recordedSourceImitate;
    return t.recordedSourceRead;
  };

  const dir = language === 'ar' ? 'rtl' : 'ltr';

  return (
    <div
      className="w-full pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6 max-w-5xl mx-auto"
      dir={dir}
    >
      <audio ref={audioRef} onEnded={() => setPlayingId(null)} />
      <audio ref={recAudioRef} onEnded={handleRecAudioEnded} />

      <header className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-on-surface)] mb-1">
              {t.historyTitle}
            </h1>
            <p className="text-sm text-[var(--color-on-surface-variant)]">{t.historySubtitle}</p>
          </div>

          {userVoiceRegistered && (
            <span className="self-start md:self-auto px-3.5 py-1.5 rounded-full bg-[var(--color-primary-dim)]/40 border border-[var(--color-primary)]/40 text-[var(--color-primary)] text-xs font-bold flex items-center gap-1.5">
              <UserCheck size={15} className="shrink-0" />
              <span>{t.userReciterActiveBadge}</span>
            </span>
          )}
        </div>

        {/* Always-Visible Segmented Switch Tabs (Mistakes vs Voice Recordings) */}
        <div className="liquid-glass-pill p-1 grid grid-cols-2 gap-1 max-w-lg">
          <button
            type="button"
            data-coach-id="hist-tab-mistakes"
            onClick={() => {
              stopRecordedPlayback();
              setStatusMessage(null);
              setActiveTab('mistakes');
            }}
            className={cn(
              'min-h-[44px] px-3 sm:px-4 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              activeTab === 'mistakes'
                ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
            )}
          >
            <Headphones size={16} className="shrink-0" />
            <span className="truncate">{t.historyTabMistakes}</span>
            {sessions.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-black/15 text-[11px] tabular-nums shrink-0">
                {sessions.length}
              </span>
            )}
            <HelpTrigger id="hist-tab-mistakes" onPrimary={activeTab === 'mistakes'} />
          </button>

          <button
            type="button"
            data-coach-id="hist-tab-recordings"
            onClick={() => {
              audioRef.current?.pause();
              setPlayingId(null);
              setStatusMessage(null);
              setActiveTab('recordings');
            }}
            className={cn(
              'min-h-[44px] px-3 sm:px-4 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              activeTab === 'recordings'
                ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
            )}
          >
            <AudioWaveform size={16} className="shrink-0" />
            <span className="truncate">{t.historyTabRecordings}</span>
            {recordedSessions.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-black/15 text-[11px] tabular-nums shrink-0">
                {recordedSessions.length}
              </span>
            )}
            <HelpTrigger id="hist-tab-recordings" onPrimary={activeTab === 'recordings'} />
          </button>
        </div>
      </header>

      {statusMessage && (
        <div
          className={cn(
            'mb-4 p-3.5 rounded-3xl border text-sm font-medium',
            statusMessage.tone === 'success'
              ? 'border-[var(--color-primary)]/40 bg-[var(--color-primary-dim)]/25 text-[var(--color-primary)]'
              : 'border-[var(--color-error)]/40 bg-[var(--color-error-dim)]/20 text-[var(--color-error)]'
          )}
        >
          {statusMessage.text}
        </div>
      )}

      {activeTab === 'mistakes' ? (
        sessions.length === 0 ? (
          <div className="ui-panel p-8 sm:p-12 flex flex-col items-center justify-center text-center min-h-[45dvh]">
            <AlertCircle size={46} className="text-[var(--color-surface-variant)] mb-4" />
            <h2 className="text-xl font-bold text-[var(--color-on-surface)] mb-2">
              {t.historyEmptyTitle}
            </h2>
            <p className="text-sm text-[var(--color-on-surface-variant)] max-w-md">
              {t.historyEmptyDesc}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                data-coach-id="hist-reciter-select"
                className="liquid-glass-pill w-full sm:w-auto max-w-full flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-full"
              >
                <span className="text-xs text-[var(--color-on-surface-variant)] px-2 font-bold whitespace-nowrap">
                  {t.reciterForCorrection}
                </span>
                <select
                  value={selectedReciterId}
                  onChange={(e) => setSelectedReciterId(e.target.value)}
                  className="liquid-inner-card min-h-[38px] min-w-0 flex-1 max-w-full text-[var(--color-on-surface)] text-xs sm:text-sm rounded-full px-3.5 py-1 outline-none focus:border-[var(--color-primary)]"
                >
                  {ayahReciters.map((r) => (
                    <option key={r.id} value={r.id}>
                      {language === 'ar' ? r.nameAr : r.nameEn}
                    </option>
                  ))}
                </select>
                <HelpTrigger id="hist-reciter-select" />
              </div>

              {!confirmClear ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    data-coach-id="hist-clear-all"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--color-error)]/40 text-[var(--color-error)] hover:bg-[var(--color-error-dim)]/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>{t.historyClearAll}</span>
                  </button>
                  <HelpTrigger id="hist-clear-all" />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleClearAll}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--color-error)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
                  >
                    {t.historyClearAll}
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--color-surface-variant)] text-xs font-bold cursor-pointer"
                  >
                    {t.stayHereBtn}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6">
              {sessions.map((session) => (
                <div key={session.id} className="ui-panel p-5 sm:p-6">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-5 pb-4 border-b border-[var(--color-surface-variant)]/60 gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'p-3 rounded-full',
                          session.type === 'memorize'
                            ? 'bg-[var(--color-secondary)]/12'
                            : 'bg-[var(--color-primary)]/12'
                        )}
                      >
                        <Calendar
                          className={cn(
                            session.type === 'memorize'
                              ? 'text-[var(--color-secondary)]'
                              : 'text-[var(--color-primary)]'
                          )}
                          size={20}
                        />
                      </div>
                      <div>
                        <h3 className="font-bold text-[var(--color-on-surface)] text-lg">
                          <span lang="ar" dir="rtl" className="font-quran">
                            {session.surahName}
                          </span>{' '}
                          <span className="text-sm font-normal text-[var(--color-on-surface-variant)]">
                            (
                            {session.type === 'memorize'
                              ? t.sessionTypeMemorize
                              : t.sessionTypeRead}
                            )
                          </span>
                        </h3>
                        <span className="text-xs text-[var(--color-on-surface-variant)] tabular-nums">
                          {new Date(session.date).toLocaleString(
                            language === 'ar' ? 'ar-SA' : 'en-US'
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold tabular-nums">
                      <span className="text-[var(--color-on-surface-variant)]">
                        {t.levelPrefix} {getLevelLabel(session.level)}
                      </span>
                      <span aria-hidden="true" className="text-[var(--color-surface-variant)]">
                        ·
                      </span>
                      <span className="text-[var(--color-error)]">
                        {session.mistakes.length} {t.mistakesCountLabel}
                      </span>
                      <button
                        onClick={() => handleDeleteOne(session.id)}
                        aria-label={t.deleteSession}
                        title={t.deleteSession}
                        className="min-h-[38px] min-w-[38px] px-3 rounded-full border border-[var(--color-surface-variant)] hover:border-[var(--color-error)] text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] flex items-center gap-1 text-xs cursor-pointer transition-colors"
                      >
                        <Trash2 size={14} />
                        <span>{t.deleteSession}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {session.mistakes.length === 0 ? (
                      <p className="text-[var(--color-primary)] text-center font-bold py-2">
                        {t.noMistakesPraise}
                      </p>
                    ) : (
                      session.mistakes.map((mistake, idx) => {
                        const userKey = `user_${session.id}_${idx}`;
                        const reciterKey = `reciter_${session.id}_${idx}`;
                        return (
                          <div
                            key={idx}
                            className="liquid-inner-card flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-2xl gap-3"
                          >
                            <div>
                              <span className="text-[var(--color-on-surface-variant)] text-xs block mb-1 tabular-nums">
                                {t.ayahNumberLabel} {mistake.ayahNumberInSurah}
                              </span>
                              <p className="text-sm text-[var(--color-on-surface)] flex items-center gap-2 flex-wrap">
                                <span>{t.correctWordLabel}</span>
                                <span
                                  className="font-quran text-2xl text-[var(--color-secondary)]"
                                  lang="ar"
                                  dir="rtl"
                                >
                                  {mistake.correctWord}
                                </span>
                              </p>
                            </div>

                            <div
                              data-coach-id={idx === 0 ? 'hist-mistake-actions' : undefined}
                              className="flex flex-wrap items-center gap-2 self-end sm:self-auto"
                            >
                              {mistake.userAudioKey && (
                                <button
                                  onClick={() => playUserRecording(mistake.userAudioKey!, userKey)}
                                  className={cn(
                                    'min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-full transition-colors text-xs sm:text-sm font-semibold cursor-pointer',
                                    playingId === userKey
                                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                                      : 'bg-[var(--color-surface-variant)]/60 hover:bg-[var(--color-surface-variant)] text-[var(--color-on-surface)]'
                                  )}
                                >
                                  <Mic size={16} />
                                  <span>{t.yourRecording}</span>
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  void playReciterCorrection(
                                    session.surahNumber,
                                    mistake.ayahNumberInSurah,
                                    reciterKey
                                  )
                                }
                                className={cn(
                                  'min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-full transition-colors text-xs sm:text-sm font-bold cursor-pointer',
                                  playingId === reciterKey
                                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                                    : 'bg-[var(--color-primary-dim)] hover:brightness-110 text-[var(--color-primary)]'
                                )}
                              >
                                <Headphones size={16} />
                                <span>{t.reciterCorrection}</span>
                              </button>
                              {idx === 0 && <HelpTrigger id="hist-mistake-actions" />}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : recordedSessions.length === 0 ? (
        <div className="ui-panel p-8 sm:p-12 flex flex-col items-center justify-center text-center min-h-[45dvh]">
          <AudioWaveform size={46} className="text-[var(--color-surface-variant)] mb-4" />
          <h2 className="text-xl font-bold text-[var(--color-on-surface)] mb-2">
            {t.recordingsEmptyTitle}
          </h2>
          <p className="text-sm text-[var(--color-on-surface-variant)] max-w-md">
            {t.recordingsEmptyDesc}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left / Top Sessions Selector Column */}
          <div className="lg:col-span-4 flex flex-col gap-2.5">
            {recordedSessions.map((sess) => {
              const isSelected = selectedRecSession?.id === sess.id;
              return (
                <div
                  key={sess.id}
                  onClick={() => setSelectedSessionId(sess.id)}
                  className={cn(
                    'ui-panel p-4 cursor-pointer transition-all flex flex-col gap-2',
                    isSelected
                      ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/[0.08] shadow-md'
                      : 'hover:border-[var(--color-primary)]/45'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-quran text-lg font-bold text-[var(--color-on-surface)]" dir="rtl">
                          {sess.surahName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] text-[10px] font-bold">
                          {getSourceLabel(sess.sourceMode)}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--color-on-surface-variant)] tabular-nums block mt-0.5">
                        {new Date(sess.createdAt).toLocaleString(
                          language === 'ar' ? 'ar-SA' : 'en-US'
                        )}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteRecordedSession(sess.id);
                      }}
                      aria-label={t.deleteSession}
                      className="min-h-[34px] min-w-[34px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tabular-nums text-[var(--color-on-surface-variant)]">
                    <span>
                      {sess.startAyah}–{sess.endAyah}
                    </span>
                    <span>·</span>
                    <span>{formatDuration(sess.durationSec)}</span>
                    <span>·</span>
                    <span className="text-[var(--color-primary)] font-bold">
                      {sess.accuracyPercent}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right / Main Active Recording Workspace */}
          {selectedRecSession && (() => {
            const criteria = evaluateUserReciterCriteria(selectedRecSession);
            const isSeqPlaying = recPlayingMode === 'sequence';
            return (
              <div className="lg:col-span-8 flex flex-col gap-5">
                {/* Summary + Sequential Playback Bar */}
                <div className="ui-panel p-5 flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--glass-border)]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-quran text-2xl font-bold text-[var(--color-secondary)]" dir="rtl">
                          {selectedRecSession.surahName}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] text-xs font-bold">
                          {getSourceLabel(selectedRecSession.sourceMode)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-on-surface-variant)] mt-1 tabular-nums">
                        <span>
                          {t.recStudioModalAyahsRange
                            .replace('{start}', String(selectedRecSession.startAyah))
                            .replace('{end}', String(selectedRecSession.endAyah))}
                        </span>
                        <span>·</span>
                        <span>
                          {t.recStudioModalDuration}:{' '}
                          <strong>{formatDuration(selectedRecSession.durationSec)}</strong>
                        </span>
                        <span>·</span>
                        <span>
                          {t.recordedAccuracyLabel}{' '}
                          <strong className="text-[var(--color-primary)]">
                            {selectedRecSession.accuracyPercent}%
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          {t.recordedCleanAyahsLabel}{' '}
                          <strong className="text-[var(--color-primary)]">
                            {selectedRecSession.cleanAyahsCount}
                          </strong>
                        </span>
                        {selectedRecSession.mistakeAyahsCount > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {t.recordedMistakeAyahsLabel}{' '}
                              <strong className="text-[var(--color-error)]">
                                {selectedRecSession.mistakeAyahsCount}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-coach-id="hist-play-all"
                        onClick={() => {
                          if (isSeqPlaying) {
                            stopRecordedPlayback();
                          } else if (selectedRecSession.ayahs[0]) {
                            void playRecordedAyahEntry(
                              selectedRecSession,
                              selectedRecSession.ayahs[0],
                              true
                            );
                          }
                        }}
                        disabled={selectedRecSession.ayahs.length === 0}
                        className={cn(
                          'min-h-[44px] px-4 py-2 rounded-full font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all shrink-0',
                          isSeqPlaying
                            ? 'bg-[var(--color-error)] text-[var(--color-surface)]'
                            : 'bg-[var(--color-primary)] text-[var(--color-surface)] hover:brightness-110'
                        )}
                      >
                        {isSeqPlaying ? <Square size={15} /> : <Play size={16} fill="currentColor" />}
                        <span>
                          {isSeqPlaying ? t.stopYourVoiceBtn : t.playYourVoiceAllBtn}
                        </span>
                      </button>
                      <HelpTrigger id="hist-play-all" />
                    </div>
                  </div>

                  {/* Word Color Legend */}
                  <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-[var(--color-primary)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />
                      <span>{t.recordedWordsLegendOk}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[var(--color-error)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-error)]" />
                      <span>{t.recordedWordsLegendErr}</span>
                    </span>
                  </div>

                  {/* Interactive Ayah-by-Ayah Cards with Auto-Scroll & Word Breakdown */}
                  <div className="flex flex-col gap-3">
                    {selectedRecSession.ayahs.map((entry) => {
                      const isThisPlaying =
                        recPlayingAyahNum === entry.ayahNumberInSurah &&
                        recPlayingMode !== 'idle';
                      const entryMistakesCount = entry.wordsEval
                        ? entry.wordsEval.filter((w) => !w.isCorrect).length
                        : entry.isCorrect
                        ? 0
                        : 1;
                      return (
                        <div
                          key={entry.ayahNumberInSurah}
                          ref={(el) => {
                            ayahCardRefs.current[entry.ayahNumberInSurah] = el;
                          }}
                          className={cn(
                            'p-4 rounded-3xl border transition-all flex flex-col gap-2.5',
                            isThisPlaying
                              ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/[0.10] shadow-md'
                              : entry.isCorrect
                              ? 'liquid-inner-card border-[var(--color-primary)]/25'
                              : 'liquid-inner-card border-[var(--color-error)]/35'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="w-7 h-7 rounded-full border border-[var(--color-secondary)]/60 flex items-center justify-center text-xs font-bold text-[var(--color-secondary)]">
                                {entry.ayahNumberInSurah}
                              </span>
                              <span
                                className={cn(
                                  'px-2.5 py-0.5 rounded-full text-[11px] font-bold',
                                  entry.isCorrect
                                    ? 'bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)]'
                                    : 'bg-[var(--color-error-dim)]/35 text-[var(--color-error)]'
                                )}
                              >
                                {entry.isCorrect
                                  ? t.recordedCleanAyahsLabel.replace(':', '')
                                  : `${entryMistakesCount} ${t.mistakesCountLabel}`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (isThisPlaying) {
                                  stopRecordedPlayback();
                                } else {
                                  void playRecordedAyahEntry(selectedRecSession, entry, false);
                                }
                              }}
                              className={cn(
                                'min-h-[38px] min-w-[38px] px-3 rounded-full flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors',
                                isThisPlaying
                                  ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                                  : 'bg-[var(--color-primary-dim)]/45 text-[var(--color-primary)] hover:brightness-110'
                              )}
                            >
                              {isThisPlaying ? (
                                <Pause size={14} fill="currentColor" />
                              ) : (
                                <Play size={14} fill="currentColor" />
                              )}
                              <span>{t.yourRecording}</span>
                            </button>
                          </div>

                          <div
                            dir="rtl"
                            lang="ar"
                            className="font-quran text-xl sm:text-2xl leading-[2.2] flex flex-wrap gap-x-2 gap-y-1"
                          >
                            {entry.wordsEval && entry.wordsEval.length > 0 ? (
                              entry.wordsEval.map((w, wIdx) => (
                                <span
                                  key={wIdx}
                                  className={cn(
                                    'px-1 rounded-lg',
                                    w.isCorrect
                                      ? 'text-[var(--color-primary)]'
                                      : 'text-[var(--color-error)] bg-[var(--color-error-dim)]/25 border-b-2 border-[var(--color-error)]'
                                  )}
                                  title={w.spokenWord ? `${w.spokenWord}` : undefined}
                                >
                                  {w.raw}
                                </span>
                              ))
                            ) : (
                              <span
                                className={
                                  entry.isCorrect
                                    ? 'text-[var(--color-primary)]'
                                    : 'text-[var(--color-on-surface)]'
                                }
                              >
                                {entry.text}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Crop & Share Specific Range Section */}
                <div data-coach-id="hist-crop-box" className="ui-panel p-5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[var(--color-secondary)]">
                      <Scissors size={18} className="shrink-0" />
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
                        {t.cropShareSectionTitle}
                      </h3>
                    </div>
                    <HelpTrigger id="hist-crop-box" />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 liquid-inner-card rounded-3xl p-3.5">
                    <span className="text-xs font-bold text-[var(--color-on-surface)] tabular-nums">
                      {t.recStudioModalAyahsRange
                        .replace('{start}', String(cropFromAyah))
                        .replace('{end}', String(cropToAyah))}
                    </span>

                    <button
                      type="button"
                      onClick={() => setShowCropRangeModal(true)}
                      className="min-h-[40px] px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer hover:brightness-110"
                    >
                      {t.cropPickRangeBtn}
                    </button>
                  </div>

                  <label className="flex items-center justify-between gap-2 cursor-pointer min-h-[38px] px-1">
                    <span className="text-xs font-semibold text-[var(--color-on-surface)]">
                      {t.cropCleanOnlyToggle}
                    </span>
                    <input
                      type="checkbox"
                      checked={cropCleanOnly}
                      onChange={(e) => setCropCleanOnly(e.target.checked)}
                      className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isBuildingCrop}
                    onClick={() => void handleBuildCroppedRecording()}
                    className="w-full min-h-[44px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] disabled:opacity-50 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110"
                  >
                    {isBuildingCrop ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>{t.cropBuildingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} />
                        <span>{t.cropBuildBtn}</span>
                      </>
                    )}
                  </button>

                  {croppedRecording && (
                    <div className="liquid-inner-card rounded-3xl p-3.5 space-y-3">
                      <audio controls src={croppedRecording.url} className="w-full h-10" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await shareOrDownloadRecording(
                              croppedRecording,
                              language
                            );
                            if (res === 'shared') {
                              setStatusMessage({
                                text: t.recStudioSharedSuccess,
                                tone: 'success',
                              });
                            } else if (res === 'downloaded') {
                              setStatusMessage({
                                text: t.recStudioDownloadedSuccess,
                                tone: 'success',
                              });
                            }
                          }}
                          className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Share2 size={15} />
                          <span>{t.recStudioShareBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadStudioRecording(croppedRecording);
                            setStatusMessage({
                              text: t.recStudioDownloadedSuccess,
                              tone: 'success',
                            });
                          }}
                          className="min-h-[42px] px-4 rounded-full liquid-inner-card border-[var(--color-secondary)]/45 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download size={15} />
                          <span>{t.recStudioDownloadBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quality Standards Check & Add User Voice into Reciters List */}
                <div data-coach-id="hist-user-reciter" className="ui-panel p-5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[var(--color-primary)]">
                      <UserCheck size={18} className="shrink-0" />
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
                        {t.userReciterCardTitle}
                      </h3>
                    </div>
                    <HelpTrigger id="hist-user-reciter" />
                  </div>

                  <div className="space-y-2 tabular-nums">
                    {[
                      {
                        passed: criteria.accuracyPassed,
                        label: t.userReciterCritAccuracy,
                        val: `${criteria.wordAccuracyPercent}%`,
                      },
                      {
                        passed: criteria.cleanCountPassed,
                        label: t.userReciterCritClean,
                        val: `${criteria.cleanAyahsCount} (${criteria.cleanRatioPercent}%)`,
                      },
                      {
                        passed: criteria.durationPassed,
                        label: t.userReciterCritDuration,
                        val: `${criteria.totalDurationSec}s`,
                      },
                    ].map((row, idx) => (
                      <div
                        key={idx}
                        className="liquid-inner-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {row.passed ? (
                            <CheckCircle2
                              size={16}
                              className="text-[var(--color-primary)] shrink-0"
                            />
                          ) : (
                            <Circle
                              size={16}
                              className="text-[var(--color-on-surface-variant)]/50 shrink-0"
                            />
                          )}
                          <span className="text-[var(--color-on-surface)] font-medium">
                            {row.label}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'font-bold shrink-0',
                            row.passed
                              ? 'text-[var(--color-primary)]'
                              : 'text-[var(--color-on-surface-variant)]'
                          )}
                        >
                          {row.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!criteria.eligible || isSyncingUserReciter}
                    onClick={() => void handleAddUserVoiceToReciters()}
                    className="w-full min-h-[44px] px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] disabled:opacity-40 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed hover:brightness-110"
                  >
                    {isSyncingUserReciter ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <UserCheck size={16} />
                    )}
                    <span>
                      {userVoiceRegistered ? t.userReciterUpdateBtn : t.userReciterAddBtn}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Wird-Style Crop Range Modal for Selected Recording Session */}
      {showCropRangeModal && selectedRecSession && (
        <AyahRangePickerModal
          isOpen={showCropRangeModal}
          title={t.cropPickRangeBtn}
          surahName={selectedRecSession.surahName}
          ayahs={selectedRecSession.ayahs.map((a) => {
            const errCnt = a.wordsEval
              ? a.wordsEval.filter((w) => !w.isCorrect).length
              : a.isCorrect
              ? 0
              : 1;
            return {
              numberInSurah: a.ayahNumberInSurah,
              text: a.text,
              badgeText: a.isCorrect
                ? t.recordedCleanAyahsLabel.replace(':', '')
                : `${errCnt} ${t.mistakesCountLabel}`,
              badgeTone: a.isCorrect ? 'ok' : 'err',
            };
          })}
          initialStart={cropFromAyah}
          initialEnd={cropToAyah}
          onClose={() => setShowCropRangeModal(false)}
          onConfirm={(s, e) => {
            setCropFromAyah(s);
            setCropToAyah(e);
          }}
        />
      )}
    </div>
  );
}
