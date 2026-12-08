import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Frown,
  Globe,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { safeStorage } from '../lib/safeStorage';
import { playGuideMaleVoice, preloadGuideMaleVoice, stopGuideVoice } from '../lib/guideNarrator';
import { HelpTrigger } from '../components/SpotlightGuide';
import { useFirebase } from '../contexts/FirebaseContext';
import { sendNativeNotification } from '../lib/nativeNotifications';
import { fetchSurah, fetchSurahsList, normalizeUthmaniForSpeech, stripTashkeel, type SurahMeta } from '../lib/quranUtils';
import { DISALLOWED_TUBE_PATTERNS, QURAN_ISLAMIC_ALLOW_PATTERNS } from '../data/islamicTubeCatalog';
import { cn } from '../lib/utils';
import type { RadioStation, RadioStationKind, SimulatedRadioNow } from '../types';

export interface RadioBackgroundPlaybackInfo {
  playing: boolean;
  stationName: string;
  modeLabel: string;
}

interface RadioViewProps {
  onHiddenExit: () => void;
  isViewActive?: boolean;
  externalPauseSignal?: number;
  onPlaybackChange?: (info: RadioBackgroundPlaybackInfo | null) => void;
}

type RadioSubTab = 'countries' | 'simulated' | 'community';
type SimChannel = 'unified' | 'khatma' | 'morning' | 'tadabbur';
type StationKindFilter = 'ALL' | RadioStationKind;
type CommunityRoom = 'quran_live' | 'podcast_duet';

interface QuranQueueEntry {
  clientId: string;
  displayName: string;
  verifiedAyah?: string;
}

interface DuetScriptLine {
  role: 'host' | 'guest';
  ar: string;
  en: string;
}

interface DuetSessionState {
  sessionId: string;
  myRole: 'host' | 'guest';
  partnerName: string;
  topicAr: string;
  topicEn: string;
  lines: DuetScriptLine[];
  turnIndex: number;
}

const RADIO_NAME_KEY = 'rattil_radio_display_name';

export function RadioView({
  onHiddenExit,
  externalPauseSignal = 0,
  onPlaybackChange,
}: RadioViewProps) {
  const { language, t, updateSettings } = useSettings();
  const { user, radioSyncState, syncRadioStateToCloud } = useFirebase();
  const isRtl = language === 'ar';

  const [subTab, setSubTab] = useState<RadioSubTab>('countries');

  // Shared audio element for Countries Live Streams & 24/7 Simulated Radio
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastPauseSignalRef = useRef<number>(externalPauseSignal);

  // Tab 1: Live Country Stations + All Reciters + Podcasts
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [stationsLoading, setStationsLoading] = useState(false);
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [kindFilter, setKindFilter] = useState<StationKindFilter>('ALL');
  const [stationSearch, setStationSearch] = useState('');
  const [activeStation, setActiveStation] = useState<RadioStation | null>(null);
  const [activeReciterSurah, setActiveReciterSurah] = useState<number>(1);
  const [isStreamPlaying, setIsStreamPlaying] = useState(false);
  const [streamSourceMode, setStreamSourceMode] = useState<'station' | 'simulated' | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);

  // Tab 2: 24/7 Unified & Synchronized Broadcast
  const [simChannel, setSimChannel] = useState<SimChannel>('unified');
  const [simNow, setSimNow] = useState<SimulatedRadioNow | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [announcerSpeaking, setAnnouncerSpeaking] = useState(false);
  const [turnReadyNotice, setTurnReadyNotice] = useState<string | null>(null);
  const simOffsetPendingRef = useRef<number | null>(null);

  // Tab 3: Real WebSocket Community Rooms
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'online'>('disconnected');
  const [myClientId, setMyClientId] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>(
    () => safeStorage.getItem(RADIO_NAME_KEY) || (language === 'ar' ? 'قارئ رتِّل' : 'Rattil Reader')
  );
  const [communityRoom, setCommunityRoom] = useState<CommunityRoom>('quran_live');

  // Room 1: Live Quran Admission + Queue
  const [listenersCount, setListenersCount] = useState(0);
  const [currentSpeaker, setCurrentSpeaker] = useState<QuranQueueEntry | null>(null);
  const [quranQueue, setQuranQueue] = useState<QuranQueueEntry[]>([]);
  const [roomAnnouncement, setRoomAnnouncement] = useState<string>('');
  const [liveCaptions, setLiveCaptions] = useState<Array<{ name: string; text: string }>>([]);

  const [admissionPrompt, setAdmissionPrompt] = useState<{
    id: string;
    surahNameAr: string;
    ayahNum: number;
    text: string;
  } | null>(null);
  const [spokenAdmission, setSpokenAdmission] = useState('');
  const [isAdmissionListening, setIsAdmissionListening] = useState(false);
  const [admissionResult, setAdmissionResult] = useState<{
    passed: boolean;
    score: number;
  } | null>(null);
  const [verifyingAdmission, setVerifyingAdmission] = useState(false);
  const [inQuranQueue, setInQuranQueue] = useState(false);

  // Room 2: Live Podcast Duet
  const [podcastAuditionOk, setPodcastAuditionOk] = useState(false);
  const [duetStatus, setDuetStatus] = useState<'idle' | 'waiting' | 'matched'>('idle');
  const [duetSession, setDuetSession] = useState<DuetSessionState | null>(null);
  const [duetEndedNotice, setDuetEndedNotice] = useState<string | null>(null);

  // Mic broadcast (MediaRecorder -> buffered moderation hold -> base64 audio_chunk over WS) & Incoming playback queue
  const [isMicBroadcasting, setIsMicBroadcasting] = useState(false);
  const isMicBroadcastingRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<any>(null);
  const moderationRecognitionRef = useRef<any>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunkQueueRef = useRef<Array<{ url: string }>>([]);
  const activeChunkAudioRef = useRef<HTMLAudioElement | null>(null);
  const seenChunkKeysRef = useRef<Set<string>>(new Set());
  const chunkSeqRef = useRef<number>(0);
  const isPlayingChunkRef = useRef(false);
  const triedStationFallbackRef = useRef(false);

  // Real-Time Self Voice Monitor & Mic Level Meter
  const [isSelfMonitorOn, setIsSelfMonitorOn] = useState(false);
  const [monitorVolume, setMonitorVolume] = useState(0.75);
  const [micMeterLevel, setMicMeterLevel] = useState(0);
  const monitorCtxRef = useRef<AudioContext | null>(null);
  const monitorGainRef = useRef<GainNode | null>(null);
  const monitorStreamRef = useRef<MediaStream | null>(null);
  const monitorRafRef = useRef<number | null>(null);

  // Custom Broadcast Surah/Topic + Real-Time Buffered Moderation & Sad Board
  const [surahsList, setSurahsList] = useState<SurahMeta[]>([]);
  const [selectedLiveSurah, setSelectedLiveSurah] = useState<number>(1);
  const surahWordsSetRef = useRef<Set<string>>(new Set());
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [activeBroadcastTopic, setActiveBroadcastTopic] = useState('');
  const [topicStatusMsg, setTopicStatusMsg] = useState<string | null>(null);
  const [moderationSadState, setModerationSadState] = useState<{
    detectedText: string;
    reason: string;
  } | null>(null);
  const [partnerModerationMsg, setPartnerModerationMsg] = useState<string | null>(null);
  const pendingChunkTimersRef = useRef<Set<number>>(new Set());
  const lastEvaluatedTranscriptLenRef = useRef<number>(0);

  useEffect(() => {
    safeStorage.setItem(RADIO_NAME_KEY, displayName);
  }, [displayName]);

  // Load Country Radio Stations
  const fetchStations = useCallback(async () => {
    setStationsLoading(true);
    try {
      const res = await fetch(`/api/radio/stations?lang=${language}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.stations)) {
        setStations(data.stations);
      }
    } catch {
      // keep existing stations if offline
    } finally {
      setStationsLoading(false);
    }
  }, [language]);

  useEffect(() => {
    void fetchStations();
  }, [fetchStations]);

  // Country Filter Pills derived from loaded stations
  const countryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of stations) {
      const key = st.countryAr;
      const label = language === 'ar' ? st.countryAr : st.countryEn;
      if (key && !map.has(key)) map.set(key, label);
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [stations, language]);

  const filteredStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    return stations.filter((st) => {
      if (countryFilter !== 'ALL' && st.countryAr !== countryFilter) return false;
      if (kindFilter !== 'ALL' && (st.stationKind || 'live_radio') !== kindFilter) return false;
      if (!q) return true;
      return (
        st.nameAr.toLowerCase().includes(q) ||
        st.nameEn.toLowerCase().includes(q) ||
        st.countryAr.toLowerCase().includes(q) ||
        st.countryEn.toLowerCase().includes(q)
      );
    });
  }, [stations, countryFilter, kindFilter, stationSearch]);

  const pauseAllRadioAudio = useCallback(() => {
    stopGuideVoice();
    setAnnouncerSpeaking(false);
    const el = radioAudioRef.current;
    if (el) {
      el.pause();
    }
    setIsStreamPlaying(false);
  }, []);

  // Respond to external pause signal from App.tsx (background bar or starting Mushaf/Tube)
  useEffect(() => {
    if (externalPauseSignal !== lastPauseSignalRef.current) {
      lastPauseSignalRef.current = externalPauseSignal;
      pauseAllRadioAudio();
    }
  }, [externalPauseSignal, pauseAllRadioAudio]);

  // Play or toggle Country Live Radio Station / Reciter / Podcast Stream
  const handleToggleStation = async (station: RadioStation) => {
    setStreamError(null);
    const audio = radioAudioRef.current;
    if (!audio) return;

    if (activeStation?.id === station.id && streamSourceMode === 'station' && isStreamPlaying) {
      pauseAllRadioAudio();
      return;
    }

    stopGuideVoice();
    setAnnouncerSpeaking(false);
    setActiveStation(station);
    setActiveReciterSurah(1);
    setStreamSourceMode('station');
    simOffsetPendingRef.current = null;
    triedStationFallbackRef.current = false;

    const tryPlayUrl = async (targetUrl: string) => {
      audio.src = targetUrl;
      audio.load();
      await audio.play();
    };

    try {
      await tryPlayUrl(station.url);
      setIsStreamPlaying(true);
      if (user) {
        void syncRadioStateToCloud({
          roomId: 'main_unified',
          activeChannel: station.id,
          speakerName: language === 'ar' ? station.nameAr : station.nameEn,
          queueCount: quranQueue.length,
          listenersCount,
          announcementAr: station.countryAr,
          announcementEn: station.countryEn,
        });
      }
    } catch {
      if (station.fallbackUrl && !triedStationFallbackRef.current) {
        triedStationFallbackRef.current = true;
        try {
          await tryPlayUrl(station.fallbackUrl);
          setIsStreamPlaying(true);
          return;
        } catch {
          // fall through to streamError below
        }
      }
      setIsStreamPlaying(false);
      setStreamError(
        isRtl
          ? 'تعذر تشغيل البث المباشر لهذه الإذاعة حالياً. جرّب إذاعة أخرى.'
          : 'Could not start this live stream right now. Please try another station.'
      );
    }
  };

  // Load 24/7 Simulated Broadcast Snapshot
  const fetchSimulatedNow = useCallback(async (ch: SimChannel) => {
    setSimLoading(true);
    try {
      const res = await fetch(`/api/radio/simulated-now?channel=${ch}`);
      if (!res.ok) return null;
      const data: SimulatedRadioNow = await res.json();
      setSimNow(data);
      const intro = language === 'ar' ? data.announcerScriptAr : data.announcerScriptEn;
      if (intro) preloadGuideMaleVoice(intro, language);
      return data;
    } catch {
      return null;
    } finally {
      setSimLoading(false);
    }
  }, [language]);

  useEffect(() => {
    if (subTab === 'simulated') {
      void fetchSimulatedNow(simChannel);
    }
  }, [subTab, simChannel, fetchSimulatedNow]);

  const startSimulatedBroadcast = async (channelOverride?: SimChannel) => {
    const ch = channelOverride || simChannel;
    setStreamError(null);
    stopGuideVoice();
    const snapshot = (await fetchSimulatedNow(ch)) || simNow;
    const audio = radioAudioRef.current;
    if (!snapshot || !audio) return;

    setStreamSourceMode('simulated');
    setActiveStation(null);
    simOffsetPendingRef.current = snapshot.offsetSeconds || 0;

    // Speak announcer intro cleanly with male voice, then start aligned Ayah audio
    const introText = language === 'ar' ? snapshot.announcerScriptAr : snapshot.announcerScriptEn;
    if (introText) {
      setAnnouncerSpeaking(true);
      await playGuideMaleVoice(introText, language).catch(() => {});
      setAnnouncerSpeaking(false);
    }

    try {
      audio.src = snapshot.audioUrl;
      audio.load();
      await audio.play();
      setIsStreamPlaying(true);
      if (user) {
        void syncRadioStateToCloud({
          roomId: 'main_unified',
          activeChannel: ch,
          speakerName: language === 'ar' ? snapshot.reciterNameAr : snapshot.reciterNameEn,
          queueCount: quranQueue.length,
          listenersCount,
          announcementAr: snapshot.surahNameAr,
          announcementEn: snapshot.channelTitleEn,
        });
      }
    } catch {
      setIsStreamPlaying(false);
      setStreamError(
        isRtl
          ? 'اضغط تشغيل مرة أخرى للسماح ببدء الصوت في المتصفح.'
          : 'Tap Play again to allow audio playback in your browser.'
      );
    }
  };

  // Handle shared <audio> element metadata seek & auto-advance for simulated & reciter stations
  const handleRadioLoadedMetadata = () => {
    const audio = radioAudioRef.current;
    if (!audio || simOffsetPendingRef.current === null) return;
    const targetSec = simOffsetPendingRef.current;
    simOffsetPendingRef.current = null;
    if (Number.isFinite(audio.duration) && audio.duration > 3) {
      audio.currentTime = Math.min(targetSec % Math.max(2, audio.duration - 2), audio.duration - 1.5);
    }
  };

  const handleRadioEnded = async () => {
    const audio = radioAudioRef.current;
    if (streamSourceMode === 'station' && activeStation?.stationKind === 'reciter_radio' && activeStation.reciterBaseUrl && audio) {
      const nextSurah = activeReciterSurah >= 114 ? 1 : activeReciterSurah + 1;
      setActiveReciterSurah(nextSurah);
      const nextUrl = `${activeStation.reciterBaseUrl}${String(nextSurah).padStart(3, '0')}.mp3`;
      try {
        audio.src = nextUrl;
        audio.load();
        await audio.play();
        setIsStreamPlaying(true);
        return;
      } catch {
        setIsStreamPlaying(false);
        return;
      }
    }

    if (streamSourceMode !== 'simulated') {
      setIsStreamPlaying(false);
      return;
    }
    const nextSnap = await fetchSimulatedNow(simChannel);
    if (!nextSnap || !audio) {
      setIsStreamPlaying(false);
      return;
    }
    simOffsetPendingRef.current = 0;
    const intro = language === 'ar' ? nextSnap.announcerScriptAr : nextSnap.announcerScriptEn;
    if (intro) {
      setAnnouncerSpeaking(true);
      await playGuideMaleVoice(intro, language).catch(() => {});
      setAnnouncerSpeaking(false);
    }
    try {
      audio.src = nextSnap.audioUrl;
      audio.load();
      await audio.play();
      setIsStreamPlaying(true);
    } catch {
      setIsStreamPlaying(false);
    }
  };

  // Report background playback info to App.tsx & MediaSession
  const activeBgInfo: RadioBackgroundPlaybackInfo | null = useMemo(() => {
    if (!isStreamPlaying) return null;
    if (streamSourceMode === 'station' && activeStation) {
      return {
        playing: true,
        stationName: language === 'ar' ? activeStation.nameAr : activeStation.nameEn,
        modeLabel: t.radioTabCountries,
      };
    }
    if (streamSourceMode === 'simulated' && simNow) {
      return {
        playing: true,
        stationName: language === 'ar' ? simNow.channelTitleAr : simNow.channelTitleEn,
        modeLabel: language === 'ar' ? simNow.surahNameAr : simNow.reciterNameEn,
      };
    }
    return null;
  }, [isStreamPlaying, streamSourceMode, activeStation, simNow, language, t.radioTabCountries]);

  useEffect(() => {
    onPlaybackChange?.(activeBgInfo);
  }, [activeBgInfo, onPlaybackChange]);

  useEffect(() => {
    if (!activeBgInfo || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: activeBgInfo.stationName,
          artist: activeBgInfo.modeLabel,
          album: t.radioTitle,
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => {
        pauseAllRadioAudio();
      });
      navigator.mediaSession.setActionHandler('play', () => {
        void radioAudioRef.current?.play().catch(() => {});
      });
    } catch {
      // ignore unsupported handlers
    }
  }, [activeBgInfo, pauseAllRadioAudio, t.radioTitle]);

  // =============================================
  // Tab 3: Echo-Free Audio Queue, Self Voice Monitor & Topic Moderation Gate
  // =============================================
  useEffect(() => {
    isMicBroadcastingRef.current = isMicBroadcasting;
  }, [isMicBroadcasting]);

  useEffect(() => {
    if (subTab !== 'community') return;
    let cancelled = false;
    void fetchSurahsList()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setSurahsList(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [subTab]);

  useEffect(() => {
    let cancelled = false;
    void fetchSurah(selectedLiveSurah)
      .then((surah) => {
        if (cancelled) return;
        const words = new Set<string>();
        for (const ayah of surah.ayahs || []) {
          for (const variant of normalizeUthmaniForSpeech(ayah.text)) {
            for (const w of variant.split(/\s+/)) {
              if (w.length >= 2) words.add(w);
            }
          }
        }
        surahWordsSetRef.current = words;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedLiveSurah]);

  useEffect(() => {
    if (monitorGainRef.current) {
      monitorGainRef.current.gain.value = monitorVolume;
    }
  }, [monitorVolume]);

  const stopSelfMonitor = useCallback(() => {
    if (monitorRafRef.current !== null) {
      cancelAnimationFrame(monitorRafRef.current);
      monitorRafRef.current = null;
    }
    if (monitorCtxRef.current) {
      try {
        void monitorCtxRef.current.close();
      } catch {
        // ignore
      }
      monitorCtxRef.current = null;
      monitorGainRef.current = null;
    }
    if (monitorStreamRef.current && monitorStreamRef.current !== micStreamRef.current) {
      for (const tr of monitorStreamRef.current.getTracks()) tr.stop();
    }
    monitorStreamRef.current = null;
    setMicMeterLevel(0);
    setIsSelfMonitorOn(false);
  }, []);

  const toggleSelfMonitor = async () => {
    if (isSelfMonitorOn) {
      stopSelfMonitor();
      return;
    }
    try {
      const stream =
        micStreamRef.current ||
        (await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        }));
      monitorStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 85;
      const gainNode = ctx.createGain();
      gainNode.gain.value = monitorVolume;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      source.connect(highpass);
      highpass.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(ctx.destination);

      monitorCtxRef.current = ctx;
      monitorGainRef.current = gainNode;
      setIsSelfMonitorOn(true);

      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        if (!monitorCtxRef.current) return;
        analyser.getByteFrequencyData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
        const avg = sum / Math.max(1, dataArr.length);
        setMicMeterLevel(Math.min(100, Math.round(avg * 1.45)));
        monitorRafRef.current = requestAnimationFrame(tickMeter);
      };
      monitorRafRef.current = requestAnimationFrame(tickMeter);
    } catch {
      setStreamError(
        isRtl
          ? 'تعذر فتح مراقب الصوت المباشر. تأكد من السماح بالميكروفون.'
          : 'Could not start live voice monitor. Please check microphone permissions.'
      );
    }
  };

  const clearPendingChunks = useCallback(() => {
    for (const timerId of pendingChunkTimersRef.current) {
      window.clearTimeout(timerId);
    }
    pendingChunkTimersRef.current.clear();
  }, []);

  const pumpIncomingAudioQueue = useCallback(() => {
    if (isPlayingChunkRef.current) return;
    // Drop stale queued chunks to prevent overlap or delayed echo
    if (audioChunkQueueRef.current.length > 3) {
      const dropped = audioChunkQueueRef.current.splice(0, audioChunkQueueRef.current.length - 2);
      for (const item of dropped) URL.revokeObjectURL(item.url);
    }
    const next = audioChunkQueueRef.current.shift();
    if (!next) return;
    isPlayingChunkRef.current = true;
    if (activeChunkAudioRef.current) {
      try {
        activeChunkAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
    const audio = new Audio(next.url);
    activeChunkAudioRef.current = audio;
    const finish = () => {
      if (activeChunkAudioRef.current === audio) {
        activeChunkAudioRef.current = null;
      }
      URL.revokeObjectURL(next.url);
      isPlayingChunkRef.current = false;
      pumpIncomingAudioQueue();
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  }, []);

  const stopModerationRecognition = useCallback(() => {
    if (moderationRecognitionRef.current) {
      try {
        moderationRecognitionRef.current.onend = null;
        moderationRecognitionRef.current.stop();
      } catch {
        // ignore
      }
      moderationRecognitionRef.current = null;
    }
  }, []);

  const stopMicBroadcast = useCallback(() => {
    clearPendingChunks();
    stopModerationRecognition();
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      try {
        micRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    micRecorderRef.current = null;
    if (micStreamRef.current) {
      if (monitorStreamRef.current !== micStreamRef.current) {
        for (const tr of micStreamRef.current.getTracks()) tr.stop();
      }
      micStreamRef.current = null;
    }
    setIsMicBroadcasting(false);
    isMicBroadcastingRef.current = false;
  }, [clearPendingChunks, stopModerationRecognition]);

  const triggerSadModerationPause = useCallback(
    (detectedText: string, reason: string) => {
      // Immediately clear held audio chunks BEFORE they are transmitted so listeners never hear them
      clearPendingChunks();
      stopMicBroadcast();
      if (isSelfMonitorOn) {
        stopSelfMonitor();
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'moderation_pause' }));
      }
      setModerationSadState({ detectedText, reason });
    },
    [clearPendingChunks, isSelfMonitorOn, stopMicBroadcast, stopSelfMonitor]
  );

  const evaluateLiveSpeechOnTopic = useCallback(
    (recentTranscript: string): { ok: boolean; reason?: string } => {
      const clean = recentTranscript.trim();
      if (!clean) return { ok: true };

      // 1. Instant block for explicitly disallowed or casual conversational off-topic chatter
      const casualOffTopicPattern =
        /(^|\s)(ألو|الو|مرحبا|هلا|كيف حالك|كيفك|شو أخبارك|ايش أخبارك|يا شباب|يا صاحبي|تلفون|موبايل|انستغرام|تيك توك|سناب|كورة|مباراة|ببجي|فورتنايت|أغنية|اغنية|موسيقى|فيلم|مسلسل|سياسة|انتخابات|فلوس|بيتكوين|سيارة|لعبة|نكتة|ضحك|hello|hey guys|how are you|football|soccer|music|movie|game|politics)(\s|$)/i;
      if (DISALLOWED_TUBE_PATTERNS.some((rx) => rx.test(clean)) || casualOffTopicPattern.test(clean)) {
        return {
          ok: false,
          reason: isRtl
            ? 'تم رصد حديث خارج موضوع التلاوة أو البث الإسلامي المطلوب.'
            : 'Detected off-topic or non-Islamic speech unrelated to the broadcast.',
        };
      }

      // 2. Always allow universal Islamic opening/closing phrases
      const normalized = stripTashkeel(clean).trim();
      const allowedOpeningRx =
        /(اعوذ بالله|بسم الله|الرحمن الرحيم|صدق الله العظيم|السلام عليكم|وعليكم السلام|الحمد لله|سبحان الله|لا اله الا الله|الله اكبر|جزاكم الله|بارك الله|اللهم صل)/;
      if (allowedOpeningRx.test(normalized)) {
        return { ok: true };
      }

      const spokenWords = normalized.split(/\s+/).filter((w) => w.length >= 2);
      if (spokenWords.length < 3) {
        return { ok: true }; // wait until at least 3 meaningful words before strict mismatch check
      }

      if (communityRoom === 'quran_live') {
        const expectedWords = new Set<string>(surahWordsSetRef.current);
        if (admissionPrompt?.text) {
          for (const variant of normalizeUthmaniForSpeech(admissionPrompt.text)) {
            for (const w of variant.split(/\s+/)) {
              if (w.length >= 2) expectedWords.add(w);
            }
          }
        }
        if (activeBroadcastTopic) {
          for (const w of stripTashkeel(activeBroadcastTopic).split(/\s+/)) {
            if (w.length >= 2) expectedWords.add(w);
          }
        }
        if (expectedWords.size > 0) {
          let matchCount = 0;
          for (const sw of spokenWords) {
            if (expectedWords.has(sw)) {
              matchCount += 1;
              continue;
            }
            const stem = sw.slice(0, Math.min(3, sw.length));
            for (const ew of expectedWords) {
              if (ew.includes(stem) || sw.includes(ew.slice(0, Math.min(3, ew.length)))) {
                matchCount += 1;
                break;
              }
            }
          }
          if (matchCount === 0) {
            return {
              ok: false,
              reason: isRtl
                ? 'الكلمات المنطوقة لا تطابق آيات السورة المحددة لهذا البث.'
                : 'Spoken words do not match the selected Surah verses for this broadcast.',
            };
          }
        }
      } else {
        // Podcast Duet / Custom Islamic Topic check
        const topicWords = new Set<string>();
        const activeLine = duetSession ? duetSession.lines[duetSession.turnIndex] : null;
        const topicCorpus = `${duetSession?.topicAr || ''} ${activeLine?.ar || ''} ${activeBroadcastTopic || ''}`;
        for (const w of stripTashkeel(topicCorpus).split(/\s+/)) {
          if (w.length >= 2) topicWords.add(w);
        }
        const isIslamicTerm = QURAN_ISLAMIC_ALLOW_PATTERNS.some((rx) => rx.test(clean));
        const hasTopicWord = spokenWords.some((w) => topicWords.has(w));
        if (!isIslamicTerm && !hasTopicWord && spokenWords.length >= 4) {
          return {
            ok: false,
            reason: isRtl
              ? 'الحديث خارج موضوع الحوار الإسلامي أو النص المحدد حالياً.'
              : 'Speech is outside the active Islamic podcast topic.',
          };
        }
      }
      return { ok: true };
    },
    [activeBroadcastTopic, admissionPrompt, communityRoom, duetSession, isRtl]
  );

  const startLiveModerationRecognition = useCallback(() => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;
    stopModerationRecognition();
    lastEvaluatedTranscriptLenRef.current = 0;
    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event: any) => {
        let fullTxt = '';
        for (let i = 0; i < event.results.length; i++) {
          fullTxt += ` ${event.results[i][0]?.transcript || ''}`;
        }
        const trimmed = fullTxt.trim();
        const delta = trimmed.slice(lastEvaluatedTranscriptLenRef.current).trim();
        if (!delta) return;

        const check = evaluateLiveSpeechOnTopic(delta);
        if (!check.ok) {
          triggerSadModerationPause(
            delta.slice(0, 90),
            check.reason ||
              (isRtl
                ? 'تم رصد كلام خارج الموضوع المطلوب.'
                : 'Off-topic speech detected.')
          );
          return;
        }
        // Advance window every ~40 chars once verified clean
        if (delta.length > 45 && event.results[event.results.length - 1]?.isFinal) {
          lastEvaluatedTranscriptLenRef.current = trimmed.length;
        }
      };
      rec.onend = () => {
        if (isMicBroadcastingRef.current && moderationRecognitionRef.current === rec) {
          try {
            rec.start();
          } catch {
            // ignore restart error
          }
        }
      };
      moderationRecognitionRef.current = rec;
      rec.start();
    } catch {
      // ignore SpeechRecognition unavailability
    }
  }, [evaluateLiveSpeechOnTopic, isRtl, stopModerationRecognition, triggerSadModerationPause]);

  const startMicBroadcast = async () => {
    if (isMicBroadcasting) {
      stopMicBroadcast();
      return;
    }
    setModerationSadState(null);
    setStreamError(null);
    try {
      const stream =
        monitorStreamRef.current ||
        (await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        }));
      micStreamRef.current = stream;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'moderation_resume' }));
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (!ev.data || ev.data.size === 0) return;
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const b64 = result.includes(',') ? result.split(',')[1] : result;
          if (!b64) return;
          // Hold chunk for 1250ms while real-time speech moderation checks for off-topic speech
          const seq = ++chunkSeqRef.current;
          const timerId = window.setTimeout(() => {
            pendingChunkTimersRef.current.delete(timerId);
            const ws = wsRef.current;
            if (!isMicBroadcastingRef.current || !ws || ws.readyState !== WebSocket.OPEN) return;
            ws.send(
              JSON.stringify({
                type: 'audio_chunk',
                mimeType: recorder.mimeType || 'audio/webm',
                seq,
                base64: b64,
              })
            );
          }, 1250);
          pendingChunkTimersRef.current.add(timerId);
        };
        reader.readAsDataURL(ev.data);
      };
      micRecorderRef.current = recorder;
      recorder.start(1100);
      setIsMicBroadcasting(true);
      isMicBroadcastingRef.current = true;
      startLiveModerationRecognition();
    } catch {
      setStreamError(
        isRtl
          ? 'تعذر تشغيل الميكروفون للبث المباشر. تحقق من صلاحية المايك.'
          : 'Could not open microphone for live broadcast. Please check mic permissions.'
      );
    }
  };

  const handleApplyBroadcastTopic = async () => {
    const clean = customTopicInput.trim();
    if (!clean) return;
    setTopicStatusMsg(null);
    try {
      const res = await fetch('/api/radio/validate-topic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: clean }),
      });
      const data = await res.json();
      if (!data?.allowed) {
        setModerationSadState({
          detectedText: clean,
          reason: isRtl
            ? 'عذراً، هذا الموضوع غير إسلامي. لا يُسمح إلا بمواضيع القرآن والتفسير والسيرة والأذكار.'
            : 'Sorry, only Islamic, Quranic, Tafsir, or Dhikr broadcast topics are permitted.',
        });
        return;
      }
      setActiveBroadcastTopic(clean);
      setTopicStatusMsg(
        isRtl ? `تم اعتماد موضوع البث: ${clean}` : `Broadcast topic active: ${clean}`
      );
      wsRef.current?.send(JSON.stringify({ type: 'set_room_topic', topic: clean }));
      if (user) {
        void syncRadioStateToCloud({
          roomId: 'main_unified',
          activeChannel: communityRoom,
          speakerName: displayName,
          queueCount: quranQueue.length,
          listenersCount,
          announcementAr: clean,
          announcementEn: clean,
        });
      }
    } catch {
      // ignore network error
    }
  };

  const connectRadioWs = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    setWsStatus('connecting');
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/radio`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsStatus('online');
      ws.send(
        JSON.stringify({
          type: 'switch_room',
          room: communityRoom,
          displayName,
        })
      );
    };

    ws.onclose = () => {
      setWsStatus('disconnected');
      stopMicBroadcast();
    };

    ws.onerror = () => {
      setWsStatus('disconnected');
    };

    ws.onmessage = (ev) => {
      let msg: any;
      try {
        msg = JSON.parse(String(ev.data || ''));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'welcome') {
        setMyClientId(String(msg.clientId || ''));
      } else if (msg.type === 'turn_started') {
        const readyTitle = isRtl ? 'جاء دورك الآن على البث المباشر!' : 'It is your turn live on air!';
        const readyBody = isRtl
          ? `أهلاً بك يا ${msg.displayName || displayName}، الميكروفون متاح لك الآن للتلاوة أمام المستمعين.`
          : `Welcome ${msg.displayName || displayName}, the live broadcast microphone is ready for you.`;
        setTurnReadyNotice(readyTitle);
        void playGuideMaleVoice(readyTitle, language).catch(() => {});
        void sendNativeNotification(readyTitle, readyBody, {
          urgent: true,
          tag: 'rattil-radio-turn',
          tab: 'radio',
        });
      } else if (msg.type === 'room_state') {
        setListenersCount(Number(msg.listenersCount || 0));
        setCurrentSpeaker(msg.currentSpeaker || null);
        setQuranQueue(Array.isArray(msg.queue) ? msg.queue : []);
        const ann = language === 'ar' ? msg.announceAr : msg.announceEn;
        if (ann) setRoomAnnouncement(String(ann));
      } else if (msg.type === 'partner_moderation_pause') {
        setPartnerModerationMsg(
          isRtl
            ? `تم كتم صوت (${msg.displayName || ''}) مؤقتاً لقول كلام خارج الموضوع.`
            : `(${msg.displayName || ''}) was temporarily muted for off-topic speech.`
        );
      } else if (msg.type === 'live_caption') {
        setLiveCaptions((prev) =>
          [{ name: String(msg.displayName || ''), text: String(msg.text || '') }, ...prev].slice(0, 6)
        );
      } else if (msg.type === 'audio_chunk' && typeof msg.base64 === 'string') {
        // Strict echo/duplicate block: never play back sender's own audio or duplicate chunks
        if (msg.fromClientId && msg.fromClientId === myClientId) return;
        if (msg.room === 'quran_live' && isMicBroadcastingRef.current) return;
        const dedupeKey = `${msg.fromClientId || 'peer'}:${msg.seq || 0}:${msg.base64.slice(0, 24)}`;
        if (seenChunkKeysRef.current.has(dedupeKey)) return;
        seenChunkKeysRef.current.add(dedupeKey);
        if (seenChunkKeysRef.current.size > 80) {
          const first = seenChunkKeysRef.current.values().next().value;
          if (first) seenChunkKeysRef.current.delete(first);
        }

        try {
          const bin = atob(msg.base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: msg.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          audioChunkQueueRef.current.push({ url });
          pumpIncomingAudioQueue();
        } catch {
          // ignore malformed audio chunk
        }
      } else if (msg.type === 'duet_waiting') {
        setDuetStatus('waiting');
        setDuetEndedNotice(null);
      } else if (msg.type === 'duet_matched') {
        setDuetStatus('matched');
        setDuetEndedNotice(null);
        setPartnerModerationMsg(null);
        setDuetSession({
          sessionId: String(msg.sessionId || ''),
          myRole: msg.role === 'host' ? 'host' : 'guest',
          partnerName: String(msg.partnerName || ''),
          topicAr: String(msg.script?.topicAr || ''),
          topicEn: String(msg.script?.topicEn || ''),
          lines: Array.isArray(msg.script?.lines) ? msg.script.lines : [],
          turnIndex: Number(msg.turnIndex || 0),
        });
      } else if (msg.type === 'duet_turn') {
        setDuetSession((prev) => (prev ? { ...prev, turnIndex: Number(msg.turnIndex || 0) } : prev));
      } else if (msg.type === 'duet_ended') {
        stopMicBroadcast();
        setDuetStatus('idle');
        setDuetSession(null);
        setDuetEndedNotice(
          isRtl
            ? `غادر الشريك (${msg.partnerName || ''}) جلسة الحوار المباشر.`
            : `Partner (${msg.partnerName || ''}) left the live dialogue.`
        );
      }
    };
  }, [communityRoom, displayName, isRtl, language, myClientId, pumpIncomingAudioQueue, stopMicBroadcast]);

  const fetchNewAdmissionPrompt = useCallback(async () => {
    try {
      const res = await fetch('/api/radio/admission-test');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.prompt) {
        setAdmissionPrompt(data.prompt);
        setSpokenAdmission('');
        setAdmissionResult(null);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (subTab === 'community') {
      connectRadioWs();
      if (!admissionPrompt) {
        void fetchNewAdmissionPrompt();
      }
    }
  }, [subTab, connectRadioWs, admissionPrompt, fetchNewAdmissionPrompt]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && subTab === 'community') {
      ws.send(JSON.stringify({ type: 'switch_room', room: communityRoom, displayName }));
    }
  }, [communityRoom, displayName, subTab]);

  useEffect(() => {
    return () => {
      stopMicBroadcast();
      stopSelfMonitor();
      stopGuideVoice();
      if (activeChunkAudioRef.current) {
        try {
          activeChunkAudioRef.current.pause();
        } catch {
          // ignore
        }
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [stopMicBroadcast, stopSelfMonitor]);

  const toggleAdmissionMic = () => {
    if (isAdmissionListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsAdmissionListening(false);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setStreamError(
        isRtl
          ? 'المتصفح لا يدعم التعرف المباشر على الصوت هنا. تأكد من فتح التطبيق في Chrome أو Safari المحدث.'
          : 'Direct SpeechRecognition is unavailable in this browser.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event: any) => {
        let txt = '';
        for (let i = 0; i < event.results.length; i++) {
          txt += ` ${event.results[i][0]?.transcript || ''}`;
        }
        setSpokenAdmission(txt.trim());
      };
      rec.onend = () => setIsAdmissionListening(false);
      rec.onerror = () => setIsAdmissionListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsAdmissionListening(true);
    } catch {
      setIsAdmissionListening(false);
    }
  };

  const handleVerifyAdmission = async () => {
    if (!admissionPrompt || !spokenAdmission.trim()) return;
    setVerifyingAdmission(true);
    try {
      const res = await fetch('/api/radio/verify-recitation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedText: admissionPrompt.text,
          spokenText: spokenAdmission,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setAdmissionResult({
        passed: Boolean(data?.passed),
        score: Number(data?.score || 0),
      });
    } finally {
      setVerifyingAdmission(false);
    }
  };

  const handleJoinQuranQueue = () => {
    if (!admissionResult?.passed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    wsRef.current.send(
      JSON.stringify({
        type: 'join_queue',
        displayName,
        admissionScore: admissionResult.score,
        verifiedAyah: admissionPrompt?.surahNameAr || '',
      })
    );
    setInQuranQueue(true);
  };

  const handleLeaveQuranQueue = () => {
    stopMicBroadcast();
    setInQuranQueue(false);
    wsRef.current?.send(JSON.stringify({ type: 'leave_queue' }));
  };

  const isMyQuranTurn = Boolean(myClientId && currentSpeaker?.clientId === myClientId);
  const currentDuetLine = duetSession ? duetSession.lines[duetSession.turnIndex] : null;
  const isMyDuetTurn = Boolean(duetSession && currentDuetLine && currentDuetLine.role === duetSession.myRole);

  return (
    <div
      className="w-full max-w-6xl mx-auto pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6 lg:px-8 space-y-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Hidden Shared Audio Player for Country Streams & Simulated Broadcast */}
      <audio
        ref={radioAudioRef}
        onLoadedMetadata={handleRadioLoadedMetadata}
        onPlay={() => setIsStreamPlaying(true)}
        onPause={() => setIsStreamPlaying(false)}
        onEnded={() => void handleRadioEnded()}
        onError={() => {
          const audio = radioAudioRef.current;
          if (
            audio &&
            streamSourceMode === 'station' &&
            activeStation?.fallbackUrl &&
            !triedStationFallbackRef.current
          ) {
            triedStationFallbackRef.current = true;
            audio.src = activeStation.fallbackUrl;
            audio.load();
            void audio.play().catch(() => {
              setIsStreamPlaying(false);
              setStreamError(
                isRtl
                  ? 'تعذر الاتصال بمصدر البث الصوتي حالياً.'
                  : 'Could not reach audio stream source right now.'
              );
            });
            return;
          }
          setIsStreamPlaying(false);
          setStreamError(
            isRtl
              ? 'تعذر الاتصال بمصدر البث الصوتي حالياً.'
              : 'Could not reach audio stream source right now.'
          );
        }}
      />

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] flex items-center justify-center shadow-md shrink-0">
            <Radio size={20} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-[var(--color-secondary)] font-quran truncate">
              {t.radioTitle}
            </h1>
            <p className="text-[11px] sm:text-xs text-[var(--color-on-surface-variant)] truncate">
              {t.radioSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            updateSettings({ showRadioTab: false });
            onHiddenExit();
          }}
          className="min-h-[40px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] flex items-center gap-1.5 cursor-pointer"
        >
          <EyeOff size={14} className="shrink-0" />
          <span>{t.radioHideSectionBtn}</span>
        </button>
      </header>

      {/* Active Playing Mini Banner inside RadioView */}
      {isStreamPlaying && activeBgInfo && (
        <div className="ui-panel rounded-3xl p-3.5 border border-[var(--color-primary)]/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[var(--color-primary)]/18 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Volume2 size={17} className="animate-pulse" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] truncate">
                {activeBgInfo.stationName}
              </p>
              <p className="text-[11px] text-[var(--color-primary)] truncate">
                {activeBgInfo.modeLabel} · {t.radioBgPlayingLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={pauseAllRadioAudio}
            className="min-h-[38px] px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Pause size={14} fill="currentColor" />
            <span>{t.radioPauseBtn}</span>
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <nav className="ui-panel rounded-3xl p-2 flex flex-wrap items-center gap-2">
        {(
          [
            ['countries', t.radioTabCountries, Globe, 'radio-countries'],
            ['simulated', t.radioTabSimulated, Sparkles, 'radio-simulated'],
            ['community', t.radioTabCommunity, Users, 'radio-community'],
          ] as const
        ).map(([key, label, Icon, coachId]) => (
          <div key={key} className="inline-flex items-center gap-1 flex-1 min-w-[140px]">
            <button
              type="button"
              data-coach-id={coachId}
              onClick={() => {
                setStreamError(null);
                setSubTab(key);
              }}
              className={cn(
                'w-full min-h-[42px] px-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors border',
                subTab === key
                  ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
              )}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
            <HelpTrigger id={coachId} />
          </div>
        ))}
      </nav>

      {streamError && (
        <div className="p-3 rounded-2xl bg-[var(--color-error-dim)]/30 border border-[var(--color-error)]/45 text-xs text-[var(--color-error)] font-semibold flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{streamError}</span>
        </div>
      )}

      {/* TAB 1: COUNTRIES QURAN RADIO */}
      {subTab === 'countries' && (
        <section className="space-y-4">
          <div className="ui-panel rounded-3xl p-4 space-y-3">
            <div className="flex items-center gap-2 liquid-inner-card rounded-full px-4 min-h-[44px]">
              <Search size={16} className="text-[var(--color-on-surface-variant)] shrink-0" />
              <input
                type="text"
                value={stationSearch}
                onChange={(e) => setStationSearch(e.target.value)}
                placeholder={t.radioSearchPlaceholder}
                className="w-full bg-transparent text-xs sm:text-sm text-[var(--color-on-surface)] outline-none placeholder:text-[var(--color-on-surface-variant)]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              {(
                [
                  ['ALL', isRtl ? 'الكل' : 'All'],
                  ['live_radio', isRtl ? 'حقيقي · مباشر الآن' : 'Real · Live Now'],
                  ['reciter_radio', isRtl ? 'كل القراء' : 'All Reciters'],
                  ['podcast_radio', isRtl ? 'بودكاست الدول' : 'Country Podcasts'],
                ] as const
              ).map(([kKey, kLabel]) => (
                <button
                  key={kKey}
                  type="button"
                  onClick={() => setKindFilter(kKey)}
                  className={cn(
                    'shrink-0 min-h-[32px] px-3.5 rounded-full text-xs font-bold cursor-pointer border transition-colors',
                    kindFilter === kKey
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {kLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              <button
                type="button"
                onClick={() => setCountryFilter('ALL')}
                className={cn(
                  'shrink-0 min-h-[34px] px-3.5 rounded-full text-xs font-bold cursor-pointer border',
                  countryFilter === 'ALL'
                    ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] border-[var(--color-secondary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                )}
              >
                {t.radioAllCountries} ({stations.length})
              </button>
              {countryOptions.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCountryFilter(c.key)}
                  className={cn(
                    'shrink-0 min-h-[34px] px-3.5 rounded-full text-xs font-bold cursor-pointer border',
                    countryFilter === c.key
                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] border-[var(--color-secondary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {stationsLoading && stations.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="ui-panel rounded-3xl h-28 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredStations.slice(0, 80).map((st) => {
                const isThisPlaying =
                  activeStation?.id === st.id && streamSourceMode === 'station' && isStreamPlaying;
                return (
                  <article
                    key={st.id}
                    className={cn(
                      'ui-panel rounded-3xl p-4 flex items-center justify-between gap-3 transition-all',
                      isThisPlaying
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20'
                        : 'hover:border-[var(--color-primary)]/50'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] text-[10px] font-bold">
                          {language === 'ar' ? st.countryAr : st.countryEn}
                        </span>
                        {st.isRealLive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[9px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            {t.radioRealLiveBadge}
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] text-[9px] font-bold">
                            {st.stationKind === 'podcast_radio'
                              ? isRtl
                                ? 'بودكاست إذاعي'
                                : 'Podcast Stream'
                              : isRtl
                              ? 'متزامن ٢٤/٧'
                              : 'Synced 24/7'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] line-clamp-2 leading-snug">
                        {language === 'ar' ? st.nameAr : st.nameEn}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleStation(st)}
                      className={cn(
                        'min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors',
                        isThisPlaying
                          ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                          : 'bg-[var(--color-primary)] text-[var(--color-surface)] hover:brightness-110'
                      )}
                    >
                      {isThisPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                      <span>{isThisPlaying ? t.radioPauseBtn : t.radioPlayBtn}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: 24/7 UNIFIED & SYNCHRONIZED ISLAMIC BROADCAST WITH CLOUD SYNC */}
      {subTab === 'simulated' && (
        <section className="space-y-4">
          {radioSyncState?.speakerName && (
            <div className="px-4 py-2.5 rounded-2xl bg-[var(--color-primary-dim)]/25 border border-[var(--color-primary)]/35 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--color-on-surface)]">
                {isRtl ? 'المتزامن سحابياً عبر الأجهزة الآن:' : 'Cloud-Synced Now Across Devices:'}{' '}
                <strong className="text-[var(--color-primary)]">
                  {radioSyncState.speakerName}
                </strong>
              </span>
              <span className="text-[11px] text-[var(--color-on-surface-variant)]">
                {isRtl ? 'مزامنة سحابية نشطة' : 'Cloud Sync Active'}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                ['unified', t.radioSimChannelUnified],
                ['khatma', t.radioSimChannelKhatma],
                ['morning', t.radioSimChannelMorning],
                ['tadabbur', t.radioSimChannelTadabbur],
              ] as const
            ).map(([chKey, chLabel]) => (
              <button
                key={chKey}
                type="button"
                onClick={() => {
                  setSimChannel(chKey);
                  if (streamSourceMode === 'simulated' && isStreamPlaying) {
                    void startSimulatedBroadcast(chKey);
                  }
                }}
                className={cn(
                  'min-h-[48px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border cursor-pointer transition-all text-start',
                  simChannel === chKey
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/30 text-[var(--color-primary)]'
                    : 'ui-panel text-[var(--color-on-surface-variant)]'
                )}
              >
                {chLabel}
              </button>
            ))}
          </div>

          <div className="ui-panel rounded-3xl p-5 sm:p-6 space-y-4 border border-[var(--color-secondary)]/45">
            {simLoading && !simNow ? (
              <div className="flex items-center gap-2 py-8 justify-center text-xs text-[var(--color-on-surface-variant)]">
                <Loader2 size={18} className="animate-spin text-[var(--color-primary)]" />
                <span>{t.loading}</span>
              </div>
            ) : simNow ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-red-600/90 text-white text-[10px] font-bold inline-flex items-center gap-1 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      SYNCED LIVE 24/7
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-[var(--color-on-surface)]">
                      {language === 'ar' ? simNow.channelTitleAr : simNow.channelTitleEn}
                    </h2>
                    <p className="text-xs text-[var(--color-primary)] font-semibold">
                      {simNow.surahNameAr} ·{' '}
                      {language === 'ar' ? simNow.reciterNameAr : simNow.reciterNameEn}
                      {simNow.countryLabelAr ? ` · ${isRtl ? simNow.countryLabelAr : simNow.countryLabelEn}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void fetchSimulatedNow(simChannel)}
                      className="min-h-[40px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      <span>{t.radioSimSyncBtn}</span>
                    </button>

                    {streamSourceMode === 'simulated' && isStreamPlaying ? (
                      <button
                        type="button"
                        onClick={pauseAllRadioAudio}
                        className="min-h-[42px] px-5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <Pause size={15} fill="currentColor" />
                        <span>{t.radioPauseBtn}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void startSimulatedBroadcast()}
                        className="min-h-[42px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer hover:brightness-110"
                      >
                        <Play size={15} fill="currentColor" />
                        <span>{t.radioPlayBtn}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--color-primary-dim)]/15 border border-[var(--color-primary)]/35 text-center space-y-2">
                  <p className="font-quran text-xl sm:text-2xl text-[var(--color-on-surface)] leading-loose" dir="rtl">
                    {simNow.ayahTextAr}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl liquid-inner-card space-y-1">
                    <span className="text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
                      <Headphones size={14} />
                      <span>
                        {t.radioSimAnnouncerLabel}
                        {announcerSpeaking ? ' · ●' : ''}
                      </span>
                    </span>
                    <p className="text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
                      {language === 'ar' ? simNow.announcerScriptAr : simNow.announcerScriptEn}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl liquid-inner-card space-y-1">
                    <span className="text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1.5">
                      <Sparkles size={14} />
                      <span>{t.radioSimZikrLabel}</span>
                    </span>
                    <p className="text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
                      {language === 'ar' ? simNow.zikrTextAr : simNow.zikrTextEn}
                    </p>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </section>
      )}

      {/* TAB 3: LIVE COMMUNITY RECITATION & PODCAST DUET ROOMS (REAL WEBSOCKET) */}
      {subTab === 'community' && (
        <section className="space-y-4">
          {/* Connection Status + Display Name + Room Switch */}
          <div className="ui-panel rounded-3xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5',
                    wsStatus === 'online'
                      ? 'bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                      : wsStatus === 'connecting'
                      ? 'bg-[var(--color-secondary)]/20 text-[var(--color-secondary)]'
                      : 'bg-[var(--color-error-dim)]/30 text-[var(--color-error)]'
                  )}
                >
                  {wsStatus === 'online' ? <Wifi size={13} /> : <WifiOff size={13} />}
                  <span>
                    {wsStatus === 'online'
                      ? t.radioOnlineStatus
                      : wsStatus === 'connecting'
                      ? t.radioConnectingStatus
                      : t.radioDisconnectedStatus}
                  </span>
                </span>
                {wsStatus === 'disconnected' && (
                  <button
                    type="button"
                    onClick={connectRadioWs}
                    className="min-h-[30px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] cursor-pointer"
                  >
                    <RefreshCw size={12} />
                  </button>
                )}
              </div>

              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value.slice(0, 32))}
                placeholder={isRtl ? 'اسمك المستعار في الإذاعة' : 'Your display name'}
                className="min-h-[38px] liquid-inner-card rounded-full px-3.5 text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCommunityRoom('quran_live')}
                className={cn(
                  'p-3.5 rounded-2xl border text-start cursor-pointer transition-all space-y-1',
                  communityRoom === 'quran_live'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/25'
                    : 'liquid-inner-card'
                )}
              >
                <div className="text-xs sm:text-sm font-bold text-[var(--color-primary)]">
                  {t.radioCommQuranRoomTitle}
                </div>
                <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                  {t.radioCommQuranRoomDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setCommunityRoom('podcast_duet')}
                className={cn(
                  'p-3.5 rounded-2xl border text-start cursor-pointer transition-all space-y-1',
                  communityRoom === 'podcast_duet'
                    ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18'
                    : 'liquid-inner-card'
                )}
              >
                <div className="text-xs sm:text-sm font-bold text-[var(--color-secondary)]">
                  {t.radioCommPodcastRoomTitle}
                </div>
                <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
                  {t.radioCommPodcastRoomDesc}
                </p>
              </button>
            </div>
          </div>

          {/* LIVE SELF VOICE MONITOR & TOPIC CREATOR STUDIO */}
          <div className="ui-panel rounded-3xl p-4 sm:p-5 space-y-4 border border-[var(--color-primary)]/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[var(--color-primary-dim)]/45 text-[var(--color-primary)] flex items-center justify-center shrink-0">
                  <Headphones size={18} />
                </span>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)]">
                    {isRtl
                      ? 'استوديو تجربة الصوت والمراقبة الفورية (بدون صدى أو تكرار)'
                      : 'Live Voice Self-Monitor Studio (Zero Echo or Duplicate Audio)'}
                  </h3>
                  <p className="text-[11px] text-[var(--color-on-surface-variant)]">
                    {isRtl
                      ? 'جرّب صوتك واسمع نفسك في نفس اللحظة مع حماية تلقائية تمنع تكرار الصوت للمستمعين.'
                      : 'Hear your own voice in real time while reciting with hardware echo cancellation and zero duplicate audio.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void toggleSelfMonitor()}
                className={cn(
                  'min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors',
                  isSelfMonitorOn
                    ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                    : 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                )}
              >
                <Headphones size={14} />
                <span>
                  {isSelfMonitorOn
                    ? isRtl
                      ? 'إيقاف سماع صوتي'
                      : 'Stop Self-Monitor'
                    : isRtl
                    ? 'تجربة وسماع صوتي الآن'
                    : 'Hear My Voice Live'}
                </span>
              </button>
            </div>

            {isSelfMonitorOn && (
              <div className="p-3 rounded-2xl liquid-inner-card space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[var(--color-primary)]">
                    {isRtl ? 'مستوى سماع صوتك الآن (سماعات الرأس مفضلة):' : 'Live Voice Level (headphones recommended):'}
                  </span>
                  <span className="font-mono text-[var(--color-secondary)]">{Math.round(monitorVolume * 100)}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--color-surface)] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)] transition-all duration-75"
                    style={{ width: `${micMeterLevel}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={monitorVolume}
                  onChange={(e) => setMonitorVolume(Number(e.target.value))}
                  aria-label="Monitor volume"
                  className="w-full accent-[var(--color-primary)]"
                />
              </div>
            )}

            {/* Broadcast Topic / Surah Selector */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                  {isRtl ? 'السورة المحددة للتلاوة المباشرة (للتحقق من عدم الخروج عنها):' : 'Active Surah for Live Recitation Guard:'}
                </label>
                <select
                  value={selectedLiveSurah}
                  onChange={(e) => setSelectedLiveSurah(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl liquid-inner-card text-xs text-[var(--color-on-surface)] outline-none"
                >
                  {surahsList.length > 0
                    ? surahsList.map((s) => (
                        <option key={s.number} value={s.number}>
                          {s.number}. {s.name} ({s.englishName})
                        </option>
                      ))
                    : [
                        <option key={1} value={1}>
                          1. سورة الفاتحة
                        </option>,
                      ]}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                  {isRtl ? 'أو أنشئ موضوع بث إسلامي مخصص:' : 'Or create a custom Islamic broadcast topic:'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customTopicInput}
                    onChange={(e) => setCustomTopicInput(e.target.value)}
                    placeholder={isRtl ? 'مثال: تدبر سورة الكهف أو فضل الأذكار' : 'e.g., Reflecting on Surah Al-Kahf'}
                    className="flex-1 min-h-[40px] px-3 rounded-xl liquid-inner-card text-xs text-[var(--color-on-surface)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleApplyBroadcastTopic()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer shrink-0"
                  >
                    {isRtl ? 'تثبيت' : 'Set'}
                  </button>
                </div>
              </div>
            </div>

            {topicStatusMsg && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)]">
                <ShieldCheck size={14} />
                <span>{topicStatusMsg}</span>
              </div>
            )}

            {partnerModerationMsg && (
              <div className="p-2.5 rounded-xl bg-[var(--color-secondary)]/15 text-xs font-semibold text-[var(--color-secondary)]">
                {partnerModerationMsg}
              </div>
            )}

            {/* SAD MODERATION BOARD ("لوح حزين") WHEN OFF-TOPIC SPEECH PAUSES THE MIC */}
            {moderationSadState && (
              <div className="p-5 rounded-3xl bg-gradient-to-br from-rose-950/60 via-amber-950/40 to-transparent border-2 border-rose-500/70 space-y-3 shadow-lg">
                <div className="flex items-start gap-3.5">
                  <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/50 text-rose-300 flex items-center justify-center shrink-0">
                    <Frown size={32} />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h4 className="text-sm sm:text-base font-bold text-rose-200">
                      {isRtl
                        ? 'لوح التنبيه: تم إيقاف الميكروفون مؤقتاً!'
                        : 'Sad Notice: Microphone Temporarily Paused!'}
                    </h4>
                    <p className="text-xs text-rose-100/90 leading-relaxed">
                      {moderationSadState.reason}{' '}
                      {isRtl
                        ? 'تم حجب الصوت فوراً حتى لا يسمع المستمعون أي كلام لا علاقة له بالموضوع.'
                        : 'Audio was held and discarded immediately so listeners heard no off-topic speech.'}
                    </p>
                    {moderationSadState.detectedText && (
                      <p className="text-[11px] text-amber-200/90 bg-black/25 px-3 py-1.5 rounded-xl inline-block">
                        {isRtl ? 'العبارة المرصودة: ' : 'Detected phrase: '}
                        <strong>«{moderationSadState.detectedText}»</strong>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setModerationSadState(null);
                      wsRef.current?.send(JSON.stringify({ type: 'moderation_resume' }));
                    }}
                    className="min-h-[40px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
                  >
                    {isRtl
                      ? 'أنا ملتزم بالموضوع المطلوب — إعادة فتح الميكروفون'
                      : 'Back on Topic — Re-enable Microphone'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ROOM 1: LIVE QURAN STATION WITH ADMISSION TEST */}
          {communityRoom === 'quran_live' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Live Stage */}
              <div className="lg:col-span-7 ui-panel rounded-3xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-primary)]">
                    <Users size={15} />
                    <span>
                      {t.radioLiveListenersLabel}: {listenersCount}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--color-on-surface-variant)]">
                    {t.radioLiveQueueLabel}: {quranQueue.length}
                  </span>
                </div>

                {turnReadyNotice && (
                  <div className="p-3.5 rounded-2xl bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-between gap-2 shadow-md">
                    <span>{turnReadyNotice}</span>
                    <button
                      type="button"
                      onClick={() => setTurnReadyNotice(null)}
                      className="px-2.5 py-1 rounded-full bg-black/20 text-[11px] cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                )}

                {roomAnnouncement && (
                  <div className="p-3 rounded-2xl bg-[var(--color-secondary)]/14 border border-[var(--color-secondary)]/35 text-xs text-[var(--color-secondary)] font-semibold">
                    {roomAnnouncement}
                  </div>
                )}

                <div className="p-4 rounded-2xl liquid-inner-card space-y-2">
                  <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                    {t.radioLiveSpeakerNow}
                  </span>
                  <div className="text-sm sm:text-base font-bold text-[var(--color-on-surface)] flex items-center gap-2">
                    <Volume2 size={17} className="text-[var(--color-primary)]" />
                    <span>
                      {currentSpeaker
                        ? `${currentSpeaker.displayName} ${
                            currentSpeaker.verifiedAyah ? `(${currentSpeaker.verifiedAyah})` : ''
                          }`
                        : isRtl
                        ? 'بانتظار صعود قارئ مجاز على الهواء...'
                        : 'Waiting for an admitted reciter to go live...'}
                    </span>
                  </div>
                </div>

                {isMyQuranTurn && (
                  <div className="p-4 rounded-2xl bg-[var(--color-primary-dim)]/25 border border-[var(--color-primary)] space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void startMicBroadcast()}
                        className={cn(
                          'min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer',
                          isMicBroadcasting
                            ? 'bg-red-600 text-white'
                            : 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                        )}
                      >
                        {isMicBroadcasting ? <MicOff size={15} /> : <Mic size={15} />}
                        <span>
                          {isMicBroadcasting ? t.radioStopLiveMicBtn : t.radioGoLiveMicBtn}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          stopMicBroadcast();
                          setInQuranQueue(false);
                          wsRef.current?.send(JSON.stringify({ type: 'finish_turn' }));
                        }}
                        className="min-h-[42px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] cursor-pointer"
                      >
                        {t.radioLeaveRoomBtn}
                      </button>
                    </div>
                  </div>
                )}

                {quranQueue.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-bold text-[var(--color-secondary)]">
                      {t.radioLiveQueueLabel}
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {quranQueue.map((q, idx) => (
                        <span
                          key={q.clientId}
                          className="px-3 py-1 rounded-full liquid-inner-card text-[11px] font-semibold text-[var(--color-on-surface)]"
                        >
                          {idx + 1}. {q.displayName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {liveCaptions.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[var(--glass-border)]/45">
                    {liveCaptions.map((c, idx) => (
                      <p key={idx} className="text-xs text-[var(--color-on-surface-variant)]">
                        <strong className="text-[var(--color-primary)]">{c.name}:</strong> {c.text}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Admission Recitation Exam Panel */}
              <div className="lg:col-span-5 ui-panel rounded-3xl p-4 sm:p-5 space-y-3 border border-[var(--color-secondary)]/45">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--color-secondary)]">
                    {t.radioAdmissionTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() => void fetchNewAdmissionPrompt()}
                    className="p-2 rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] cursor-pointer"
                    aria-label="New verse"
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
                <p className="text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
                  {t.radioAdmissionDesc}
                </p>

                {admissionPrompt && (
                  <div className="p-3.5 rounded-2xl bg-[var(--color-primary-dim)]/18 border border-[var(--color-primary)]/40 text-center space-y-1">
                    <span className="text-[11px] font-bold text-[var(--color-primary)]">
                      {admissionPrompt.surahNameAr}
                    </span>
                    <p className="font-quran text-lg text-[var(--color-on-surface)] leading-loose" dir="rtl">
                      {admissionPrompt.text}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleAdmissionMic}
                    className={cn(
                      'flex-1 min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer',
                      isAdmissionListening
                        ? 'bg-red-600 text-white'
                        : 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                    )}
                  >
                    {isAdmissionListening ? <MicOff size={15} /> : <Mic size={15} />}
                    <span>
                      {isAdmissionListening ? t.radioAdmissionStopMicBtn : t.radioAdmissionMicBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!spokenAdmission.trim() || verifyingAdmission}
                    onClick={() => void handleVerifyAdmission()}
                    className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {verifyingAdmission && <Loader2 size={14} className="animate-spin" />}
                    <span>{t.radioAdmissionVerifyBtn}</span>
                  </button>
                </div>

                {spokenAdmission && (
                  <div className="p-2.5 rounded-xl liquid-inner-card text-xs text-[var(--color-on-surface)]" dir="rtl">
                    {spokenAdmission}
                  </div>
                )}

                {admissionResult && (
                  <div
                    className={cn(
                      'p-3 rounded-2xl text-xs font-bold flex items-start gap-2',
                      admissionResult.passed
                        ? 'bg-[var(--color-primary-dim)]/30 text-[var(--color-primary)] border border-[var(--color-primary)]/45'
                        : 'bg-[var(--color-error-dim)]/30 text-[var(--color-error)] border border-[var(--color-error)]/45'
                    )}
                  >
                    {admissionResult.passed ? (
                      <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    )}
                    <span>
                      {admissionResult.passed ? t.radioAdmissionPassed : t.radioAdmissionFailed} (
                      {Math.round(admissionResult.score * 100)}%)
                    </span>
                  </div>
                )}

                {admissionResult?.passed && !isMyQuranTurn && (
                  <button
                    type="button"
                    onClick={inQuranQueue ? handleLeaveQuranQueue : handleJoinQuranQueue}
                    className={cn(
                      'w-full min-h-[44px] rounded-full text-xs sm:text-sm font-bold cursor-pointer',
                      inQuranQueue
                        ? 'bg-[var(--color-error-dim)]/40 text-[var(--color-error)] border border-[var(--color-error)]/45'
                        : 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                    )}
                  >
                    {inQuranQueue ? t.radioLeaveRoomBtn : t.radioJoinLiveQueueBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ROOM 2: REAL MULTI-USER PODCAST DUET MATCHING */}
          {communityRoom === 'podcast_duet' && (
            <div className="ui-panel rounded-3xl p-5 space-y-4 border border-[var(--color-secondary)]/45">
              {duetEndedNotice && (
                <div className="p-3 rounded-2xl bg-[var(--color-secondary)]/18 text-xs font-bold text-[var(--color-secondary)]">
                  {duetEndedNotice}
                </div>
              )}

              {duetStatus === 'idle' && (
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                    {t.radioPodcastAuditionDesc}
                  </p>
                  <div className="p-3.5 rounded-2xl liquid-inner-card font-quran text-base text-[var(--color-primary)]" dir="rtl">
                    السلام عليكم ورحمة الله وبركاته، أنا مستعد للمشاركة في البودكاست القرآني المباشر.
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
                          for (const tr of s.getTracks()) tr.stop();
                          setPodcastAuditionOk(true);
                        } catch {
                          setStreamError(
                            isRtl
                              ? 'يرجى السماح بصلاحية الميكروفون لدخول البودكاست الثنائي.'
                              : 'Microphone permission is required for the live Podcast Duet.'
                          );
                        }
                      }}
                      className={cn(
                        'min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer',
                        podcastAuditionOk
                          ? 'bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] border border-[var(--color-primary)]'
                          : 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                      )}
                    >
                      {podcastAuditionOk ? <CheckCircle2 size={15} /> : <Mic size={15} />}
                      <span>
                        {podcastAuditionOk
                          ? isRtl
                            ? 'تم التأكد من الميكروفون'
                            : 'Mic Ready'
                          : isRtl
                          ? 'فحص الميكروفون'
                          : 'Check Mic'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!podcastAuditionOk || wsStatus !== 'online'}
                      onClick={() =>
                        wsRef.current?.send(
                          JSON.stringify({ type: 'find_duet_partner', displayName })
                        )
                      }
                      className="min-h-[42px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      {t.radioPodcastStartMatchBtn}
                    </button>
                  </div>
                </div>
              )}

              {duetStatus === 'waiting' && (
                <div className="py-6 text-center space-y-3">
                  <Loader2 size={28} className="animate-spin text-[var(--color-secondary)] mx-auto" />
                  <p className="text-sm font-bold text-[var(--color-on-surface)]">
                    {t.radioPodcastFindingPartner}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDuetStatus('idle');
                      wsRef.current?.send(JSON.stringify({ type: 'leave_duet' }));
                    }}
                    className="min-h-[40px] px-5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-error)] cursor-pointer"
                  >
                    {t.radioLeaveRoomBtn}
                  </button>
                </div>
              )}

              {duetStatus === 'matched' && duetSession && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-[var(--color-primary)]">
                        {t.radioPodcastPartnerMatched}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
                        {language === 'ar' ? duetSession.topicAr : duetSession.topicEn} ·{' '}
                        <span className="text-[var(--color-secondary)]">
                          {duetSession.partnerName}
                        </span>
                      </h3>
                    </div>
                    <span
                      className={cn(
                        'px-3 py-1 rounded-full text-xs font-bold',
                        isMyDuetTurn
                          ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                          : 'liquid-inner-card text-[var(--color-secondary)]'
                      )}
                    >
                      {isMyDuetTurn ? t.radioPodcastYourTurn : t.radioPodcastPartnerTurn}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {duetSession.lines.map((line, idx) => {
                      const active = idx === duetSession.turnIndex;
                      const mine = line.role === duetSession.myRole;
                      return (
                        <div
                          key={idx}
                          className={cn(
                            'p-3.5 rounded-2xl border transition-all space-y-1',
                            active
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/25 shadow'
                              : 'liquid-inner-card opacity-70'
                          )}
                        >
                          <div className="text-[10px] font-bold text-[var(--color-secondary)]">
                            {mine
                              ? displayName
                              : duetSession.partnerName}
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--color-on-surface)] leading-relaxed">
                            {language === 'ar' ? line.ar : line.en}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void startMicBroadcast()}
                        className={cn(
                          'min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer',
                          isMicBroadcasting
                            ? 'bg-red-600 text-white'
                            : 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                        )}
                      >
                        {isMicBroadcasting ? <MicOff size={15} /> : <Mic size={15} />}
                        <span>
                          {isMicBroadcasting ? t.radioStopLiveMicBtn : t.radioGoLiveMicBtn}
                        </span>
                      </button>

                      {isMyDuetTurn && (
                        <button
                          type="button"
                          onClick={() =>
                            wsRef.current?.send(JSON.stringify({ type: 'next_turn' }))
                          }
                          className="min-h-[42px] px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer"
                        >
                          {t.radioPodcastNextLineBtn}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        stopMicBroadcast();
                        setDuetStatus('idle');
                        setDuetSession(null);
                        wsRef.current?.send(JSON.stringify({ type: 'leave_duet' }));
                      }}
                      className="min-h-[42px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-error)] cursor-pointer"
                    >
                      {t.radioLeaveRoomBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
