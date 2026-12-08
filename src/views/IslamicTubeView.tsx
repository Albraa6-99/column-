import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent,
  type WheelEvent,
} from 'react';
import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BellOff,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  EyeOff,
  FileText,
  Film,
  Heart,
  Home,
  ListVideo,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Play,
  PlusCircle,
  Radio,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Tv,
  Upload,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { safeStorage } from '../lib/safeStorage';
import {
  IslamicTubeFeedTab,
  IslamicTubePlaylist,
  IslamicTubePost,
  IslamicTubeSubscription,
  IslamicTubeVideo,
  IslamicTubeWatchEntry,
  TubeGenderFilter,
} from '../types';
import {
  CURATED_ISLAMIC_TUBE_VIDEOS,
  buildYouTubeEmbedUrl,
  isPlayableTubeVideo,
  isQueryClearlyDisallowed,
  isSafeUploadPath,
  isSafeYouTubeId,
  parseDurationSeconds,
  sanitizeYouTubeImageUrl,
} from '../data/islamicTubeCatalog';
import { HelpTrigger } from '../components/SpotlightGuide';
import { useFirebase } from '../contexts/FirebaseContext';
import { sendNativeNotification } from '../lib/nativeNotifications';
import { cn } from '../lib/utils';

const SUBS_STORAGE_KEY = 'rattil_tube_subscriptions';
const SEEN_NOTIFS_STORAGE_KEY = 'rattil_tube_seen_notifs_v1';
const AFFINITY_STORAGE_KEY = 'rattil_tube_affinity';
const WATCH_HISTORY_STORAGE_KEY = 'rattil_tube_watch_history_v1';
const HISTORY_VIDEOS_STORAGE_KEY = 'rattil_tube_history_videos_v1';
const LIKED_VIDEOS_STORAGE_KEY = 'rattil_tube_liked_videos_v1';
const REACTIONS_STORAGE_KEY = 'rattil_tube_reactions_v1';
const AUTO_FLIP_STORAGE_KEY = 'rattil_tube_shorts_autoflip';
const OFFLINE_INDEX_IDB_KEY = 'rattil_tube_offline_index_v1';
const OFFLINE_META_LS_KEY = 'rattil_tube_offline_meta_ls_v1';
const OFFLINE_BLOB_IDB_PREFIX = 'rattil_tube_offline_blob_v1:';

type ReactionChoice = 'like' | 'dislike';

interface MatchedSearchChannel {
  channelId: string;
  channelTitle: string;
  channelAvatar?: string;
  subscriberCount?: string;
  speakerGender: 'male' | 'female';
  islamicCount?: number;
  hasMixedFiltered?: boolean;
}

interface OfflineSavedTubeEntry {
  video: IslamicTubeVideo;
  mediaKind: 'video' | 'audio' | 'metadata_only';
  mimeType?: string;
  sizeBytes?: number;
  thumbDataUrl?: string;
  savedAt: string;
}

export interface TubeBackgroundPlaybackInfo {
  playing: boolean;
  title: string;
  channelTitle: string;
  isShort: boolean;
}

interface IslamicTubeViewProps {
  onHiddenExit: () => void;
  isViewActive?: boolean;
  externalPauseSignal?: number;
  onPlaybackChange?: (info: TubeBackgroundPlaybackInfo | null) => void;
}

const formatCompactLikes = (n: number): string => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.max(0, n));
};

const getChannelInitial = (title: string): string => {
  const clean = title.replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  return clean.slice(0, 2) || 'ق';
};

export function IslamicTubeView({
  onHiddenExit,
  externalPauseSignal = 0,
  onPlaybackChange,
}: IslamicTubeViewProps) {
  const { language, t, tubeGenderFilter, tubeIncludeNasheeds, updateSettings } = useSettings();
  const {
    user,
    cloudChannels,
    cloudVideos,
    cloudPosts,
    signInWithGoogle,
    getMyChannel,
    upsertMyChannel,
    incrementCloudChannelSubscriber,
    publishCloudCommunityItem,
    toggleCloudItemLike,
    savePrivateCloudProfile,
  } = useFirebase();
  const isRtl = language === 'ar';

  const [feedTab, setFeedTab] = useState<IslamicTubeFeedTab>('quran');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [videos, setVideos] = useState<IslamicTubeVideo[]>(() =>
    CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => !v.isShort)
  );
  const [shortsList, setShortsList] = useState<IslamicTubeVideo[]>(() =>
    CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort)
  );
  const [posts, setPosts] = useState<IslamicTubePost[]>([]);
  const [searchChannels, setSearchChannels] = useState<MatchedSearchChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedPage, setFeedPage] = useState(0);
  const [hasMoreFeed, setHasMoreFeed] = useState(true);
  const [loadingMoreFeed, setLoadingMoreFeed] = useState(false);
  const [shortsPage, setShortsPage] = useState(0);
  const [loadingMoreShorts, setLoadingMoreShorts] = useState(false);
  const [swipeDragY, setSwipeDragY] = useState(0);
  const [rejectedReason, setRejectedReason] = useState<string | null>(null);
  const [femaleFallbackNotice, setFemaleFallbackNotice] = useState(false);

  const [selectedVideo, setSelectedVideo] = useState<IslamicTubeVideo | null>(null);
  const [relatedVideos, setRelatedVideos] = useState<IslamicTubeVideo[]>([]);
  const [isTheaterExpanded, setIsTheaterExpanded] = useState(false);
  const [isWatchPaused, setIsWatchPaused] = useState(false);
  const [isShortPaused, setIsShortPaused] = useState(false);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeChannelTitleHint, setActiveChannelTitleHint] = useState<string>('');
  const [remoteChannelProfile, setRemoteChannelProfile] = useState<{
    channelId: string;
    channelTitle: string;
    channelAvatar?: string;
    speakerGender: 'male' | 'female';
    longVideos: IslamicTubeVideo[];
    shorts: IslamicTubeVideo[];
    liveStreams: IslamicTubeVideo[];
    podcasts: IslamicTubeVideo[];
    playlists: IslamicTubePlaylist[];
    posts: IslamicTubePost[];
    nextVideosToken?: string | null;
    hasHiddenNonIslamic?: boolean;
  } | null>(null);
  const [channelLoading, setChannelLoading] = useState(false);
  const [loadingMoreChannelVideos, setLoadingMoreChannelVideos] = useState(false);
  const [channelTab, setChannelTab] = useState<
    'videos' | 'shorts' | 'live' | 'playlists' | 'podcasts' | 'posts'
  >('videos');
  const [activePlaylist, setActivePlaylist] = useState<{
    playlist: IslamicTubePlaylist;
    items: IslamicTubeVideo[];
    loading: boolean;
  } | null>(null);

  const [shortIndex, setShortIndex] = useState(0);
  const [shortsAutoFlip, setShortsAutoFlip] = useState<boolean>(
    () => safeStorage.getItem(AUTO_FLIP_STORAGE_KEY) !== 'false'
  );
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Community Publish Modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [pubType, setPubType] = useState<'long' | 'short' | 'post'>('long');
  const [pubTitle, setPubTitle] = useState('');
  const [pubBody, setPubBody] = useState('');
  const [pubAuthor, setPubAuthor] = useState('');
  const [pubGender, setPubGender] = useState<'male' | 'female'>('male');
  const [pubMediaBase64, setPubMediaBase64] = useState('');
  const [pubMediaMime, setPubMediaMime] = useState('');
  const [pubPreviewUrl, setPubPreviewUrl] = useState<string | null>(null);
  const [pubSubmitting, setPubSubmitting] = useState(false);
  const [pubError, setPubError] = useState<string | null>(null);
  const [pubSuccess, setPubSuccess] = useState<string | null>(null);
  const [isRecordingMedia, setIsRecordingMedia] = useState(false);

  // Cloud Creator Channel Studio Modal
  const myCloudChannel = getMyChannel();
  const [showChannelStudio, setShowChannelStudio] = useState(false);
  const [chTitle, setChTitle] = useState('');
  const [chHandle, setChHandle] = useState('');
  const [chCountry, setChCountry] = useState('');
  const [chBio, setChBio] = useState('');
  const [chGender, setChGender] = useState<'male' | 'female'>('male');
  const [chCategory, setChCategory] = useState<
    'quran' | 'tafsir' | 'tajweed' | 'podcast' | 'islamic' | 'live'
  >('quran');
  const [chSaving, setChSaving] = useState(false);
  const [chFeedback, setChFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (myCloudChannel) {
      setChTitle(myCloudChannel.channelTitle || '');
      setChHandle(myCloudChannel.handle || '');
      setChCountry(myCloudChannel.country || '');
      setChBio(myCloudChannel.bio || '');
      setChGender(myCloudChannel.speakerGender || 'male');
      setChCategory(myCloudChannel.defaultCategory || 'quran');
      setPubAuthor((prev) => prev || myCloudChannel.channelTitle);
    } else if (user?.displayName) {
      setChTitle((prev) => prev || `${isRtl ? 'قناة' : ''} ${user.displayName}`.trim());
      setPubAuthor((prev) => prev || user.displayName || '');
    }
  }, [myCloudChannel, user, isRtl]);

  const playerStageRef = useRef<HTMLDivElement | null>(null);
  const watchIframeRef = useRef<HTMLIFrameElement | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const shortsIframeRef = useRef<HTMLIFrameElement | null>(null);
  const shortsHtmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const shortTouchStartYRef = useRef<number | null>(null);
  const shortPointerStartYRef = useRef<number | null>(null);
  const shortWheelLockRef = useRef<number>(0);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const skipNextFeedReloadRef = useRef<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveCameraPreviewRef = useRef<HTMLVideoElement | null>(null);
  const lastPauseSignalRef = useRef<number>(externalPauseSignal);

  // Local Subscriptions (Zero Google Login)
  const [subscriptions, setSubscriptions] = useState<IslamicTubeSubscription[]>(() => {
    const raw = safeStorage.getItem(SUBS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [seenNotificationIds, setSeenNotificationIds] = useState<string[]>(() => {
    const raw = safeStorage.getItem(SEEN_NOTIFS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [liveNotifications, setLiveNotifications] = useState<IslamicTubeVideo[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  // Local Watch History for true personalization
  const [watchHistory, setWatchHistory] = useState<IslamicTubeWatchEntry[]>(() => {
    const raw = safeStorage.getItem(WATCH_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Local Algorithmic Category Affinity
  const [affinityScores, setAffinityScores] = useState<Record<string, number>>(() => {
    const raw = safeStorage.getItem(AFFINITY_STORAGE_KEY);
    if (!raw) return { quran: 4, tajweed: 2, podcast: 1 };
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : { quran: 4 };
    } catch {
      return { quran: 4 };
    }
  });

  // Local Like / Dislike Reactions (Dislike counts are NEVER displayed)
  const [reactions, setReactions] = useState<Record<string, ReactionChoice>>(() => {
    const raw = safeStorage.getItem(REACTIONS_STORAGE_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  // Full playable History & Liked Videos + In-App Offline Downloads (IndexedDB)
  const [historyVideos, setHistoryVideos] = useState<IslamicTubeVideo[]>(() => {
    const raw = safeStorage.getItem(HISTORY_VIDEOS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [likedVideos, setLikedVideos] = useState<IslamicTubeVideo[]>(() => {
    const raw = safeStorage.getItem(LIKED_VIDEOS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [offlineEntries, setOfflineEntries] = useState<OfflineSavedTubeEntry[]>(() => {
    const raw = safeStorage.getItem(OFFLINE_META_LS_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [savingOfflineIds, setSavingOfflineIds] = useState<Record<string, boolean>>({});
  const [playingOfflineId, setPlayingOfflineId] = useState<string | null>(null);
  const [playingOfflineUrl, setPlayingOfflineUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    idbGet<OfflineSavedTubeEntry[]>(OFFLINE_INDEX_IDB_KEY)
      .then((entries) => {
        if (cancelled || !Array.isArray(entries)) return;
        setOfflineEntries(entries);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    safeStorage.setItem(SUBS_STORAGE_KEY, JSON.stringify(subscriptions));
  }, [subscriptions]);

  useEffect(() => {
    safeStorage.setItem(SEEN_NOTIFS_STORAGE_KEY, JSON.stringify(seenNotificationIds.slice(0, 200)));
  }, [seenNotificationIds]);

  useEffect(() => {
    safeStorage.setItem(WATCH_HISTORY_STORAGE_KEY, JSON.stringify(watchHistory));
  }, [watchHistory]);

  useEffect(() => {
    safeStorage.setItem(HISTORY_VIDEOS_STORAGE_KEY, JSON.stringify(historyVideos.slice(0, 80)));
  }, [historyVideos]);

  useEffect(() => {
    safeStorage.setItem(LIKED_VIDEOS_STORAGE_KEY, JSON.stringify(likedVideos.slice(0, 80)));
  }, [likedVideos]);

  useEffect(() => {
    const compactMeta = offlineEntries.slice(0, 50).map(({ thumbDataUrl: _t, ...rest }) => rest);
    safeStorage.setItem(OFFLINE_META_LS_KEY, JSON.stringify(compactMeta));
  }, [offlineEntries]);

  useEffect(() => {
    safeStorage.setItem(AFFINITY_STORAGE_KEY, JSON.stringify(affinityScores));
  }, [affinityScores]);

  useEffect(() => {
    safeStorage.setItem(REACTIONS_STORAGE_KEY, JSON.stringify(reactions));
  }, [reactions]);

  useEffect(() => {
    safeStorage.setItem(AUTO_FLIP_STORAGE_KEY, String(shortsAutoFlip));
  }, [shortsAutoFlip]);

  useEffect(() => {
    return () => {
      if (playingOfflineUrl) {
        URL.revokeObjectURL(playingOfflineUrl);
      }
    };
  }, [playingOfflineUrl]);

  const notifyShare = (msg: string) => {
    setShareToast(msg);
    window.setTimeout(() => {
      setShareToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const toggleReaction = (
    itemId: string,
    choice: ReactionChoice,
    videoObj?: IslamicTubeVideo
  ) => {
    const wasLiked = reactions[itemId] === 'like';
    const nextIsLike = !wasLiked && choice === 'like';
    setReactions((prev) => {
      const next = { ...prev };
      if (next[itemId] === choice) {
        delete next[itemId];
      } else {
        next[itemId] = choice;
      }
      return next;
    });

    if (choice === 'like' && nextIsLike) {
      const resolvedVideo =
        videoObj ||
        videos.find((v) => v.id === itemId) ||
        shortsList.find((s) => s.id === itemId) ||
        historyVideos.find((h) => h.id === itemId) ||
        relatedVideos.find((r) => r.id === itemId);
      if (resolvedVideo && isPlayableTubeVideo(resolvedVideo)) {
        setLikedVideos((prev) => [
          resolvedVideo,
          ...prev.filter((v) => v.id !== resolvedVideo.id),
        ].slice(0, 80));
        setAffinityScores((prev) => ({
          ...prev,
          [resolvedVideo.category]: (prev[resolvedVideo.category] || 0) + 2,
        }));
      }
    } else if (wasLiked) {
      setLikedVideos((prev) => prev.filter((v) => v.id !== itemId));
    }

    const isCloud =
      cloudVideos.some((v) => v.id === itemId) || cloudPosts.some((p) => p.id === itemId);
    if (isCloud && user) {
      if (choice === 'like') {
        void toggleCloudItemLike(itemId, wasLiked ? -1 : 1).catch(() => {});
      } else if (wasLiked) {
        void toggleCloudItemLike(itemId, -1).catch(() => {});
      }
    }
  };

  const isSavedOffline = useCallback(
    (videoId: string) => offlineEntries.some((e) => e.video.id === videoId),
    [offlineEntries]
  );

  const handleRemoveOffline = async (videoId: string) => {
    if (playingOfflineId === videoId) {
      setPlayingOfflineId(null);
      if (playingOfflineUrl) {
        URL.revokeObjectURL(playingOfflineUrl);
        setPlayingOfflineUrl(null);
      }
    }
    try {
      await idbDel(`${OFFLINE_BLOB_IDB_PREFIX}${videoId}`);
    } catch {
      // ignore idb cleanup failure
    }
    setOfflineEntries((prev) => {
      const next = prev.filter((e) => e.video.id !== videoId);
      void idbSet(OFFLINE_INDEX_IDB_KEY, next).catch(() => {});
      return next;
    });
  };

  const handleSaveOffline = async (video: IslamicTubeVideo) => {
    if (savingOfflineIds[video.id]) return;
    if (isSavedOffline(video.id)) {
      await handleRemoveOffline(video.id);
      return;
    }

    setSavingOfflineIds((prev) => ({ ...prev, [video.id]: true }));
    try {
      let mediaKind: OfflineSavedTubeEntry['mediaKind'] = 'metadata_only';
      let mimeType: string | undefined;
      let sizeBytes: number | undefined;

      // 1. Try downloading real playable media stream into IndexedDB inside app
      if (video.isCommunityUpload && isSafeUploadPath(video.mediaUrl)) {
        const resp = await fetch(video.mediaUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob.size > 0) {
            await idbSet(`${OFFLINE_BLOB_IDB_PREFIX}${video.id}`, blob);
            mediaKind = blob.type.startsWith('audio/') ? 'audio' : 'video';
            mimeType = blob.type || 'video/mp4';
            sizeBytes = blob.size;
          }
        }
      } else if (isSafeYouTubeId(video.id)) {
        const resp = await fetch(`/api/islamic-tube/offline-media/${encodeURIComponent(video.id)}`);
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob.size > 0) {
            await idbSet(`${OFFLINE_BLOB_IDB_PREFIX}${video.id}`, blob);
            const hdrKind = resp.headers.get('X-Offline-Media-Kind');
            mediaKind =
              hdrKind === 'audio' || blob.type.startsWith('audio/') ? 'audio' : 'video';
            mimeType = blob.type || 'video/mp4';
            sizeBytes = blob.size;
          }
        }
      }

      // 2. Cache thumbnail inline if accessible
      let thumbDataUrl: string | undefined;
      if (isSafeYouTubeId(video.id)) {
        try {
          const tResp = await fetch(`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`);
          if (tResp.ok) {
            const tBlob = await tResp.blob();
            thumbDataUrl = await new Promise<string>((resolve) => {
              const r = new FileReader();
              r.onloadend = () => resolve(typeof r.result === 'string' ? r.result : '');
              r.readAsDataURL(tBlob);
            });
          }
        } catch {
          // ignore offline thumbnail fetch failure
        }
      }

      const entry: OfflineSavedTubeEntry = {
        video,
        mediaKind,
        mimeType,
        sizeBytes,
        thumbDataUrl,
        savedAt: new Date().toISOString(),
      };

      setOfflineEntries((prev) => {
        const next = [entry, ...prev.filter((e) => e.video.id !== video.id)].slice(0, 50);
        void idbSet(OFFLINE_INDEX_IDB_KEY, next).catch(() => {});
        return next;
      });

      notifyShare(
        mediaKind === 'metadata_only'
          ? t.tubeOfflineUnavailableNote
          : `${t.tubeSavedOfflineBadge} · ${video.title}`
      );
    } catch {
      notifyShare(t.tubeOfflineUnavailableNote);
    } finally {
      setSavingOfflineIds((prev) => {
        const next = { ...prev };
        delete next[video.id];
        return next;
      });
    }
  };

  const handlePlayOfflineEntry = async (entry: OfflineSavedTubeEntry) => {
    if (playingOfflineId === entry.video.id) {
      setPlayingOfflineId(null);
      if (playingOfflineUrl) {
        URL.revokeObjectURL(playingOfflineUrl);
        setPlayingOfflineUrl(null);
      }
      return;
    }
    try {
      const blob = await idbGet<Blob>(`${OFFLINE_BLOB_IDB_PREFIX}${entry.video.id}`);
      if (playingOfflineUrl) {
        URL.revokeObjectURL(playingOfflineUrl);
      }
      if (blob instanceof Blob && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        setPlayingOfflineUrl(url);
        setPlayingOfflineId(entry.video.id);
        return;
      }
    } catch {
      // fallback to online player if navigator.onLine
    }
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      handlePlayVideo(entry.video);
    } else {
      notifyShare(t.tubeOfflineUnavailableNote);
    }
  };

  const getDisplayLikeCount = (itemId: string, baseCount = 1400): string => {
    const isLiked = reactions[itemId] === 'like';
    return formatCompactLikes(baseCount + (isLiked ? 1 : 0));
  };

  const handleShareItem = async (title: string, videoId?: string) => {
    const url =
      videoId && isSafeYouTubeId(videoId)
        ? `https://www.youtube.com/watch?v=${videoId}`
        : typeof window !== 'undefined'
        ? window.location.href
        : '';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, text: title, url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard && url) {
        await navigator.clipboard.writeText(`${title}\n${url}`);
        notifyShare(t.tubeShareCopiedToast);
        return;
      }
    } catch {
      // User cancelled or clipboard fallback
    }
    notifyShare(t.tubeShareCopiedToast);
  };

  const loadFeed = async (tab: IslamicTubeFeedTab, gender: TubeGenderFilter, queryStr = '') => {
    const cleanQ = queryStr.trim();
    if (cleanQ && isQueryClearlyDisallowed(cleanQ)) {
      setRejectedReason(
        isRtl
          ? 'البحث في هذه الصفحة مخصّص للقرآن الكريم والمحتوى الإسلامي الموثوق فقط.'
          : 'Search here is strictly dedicated to the Holy Quran and authentic Islamic content.'
      );
      setSearchChannels([]);
      return;
    }

    // Local personal tabs do not need a remote network call unless a search query is entered
    if (!cleanQ && (tab === 'history' || tab === 'liked' || tab === 'downloads')) {
      setRejectedReason(null);
      setSearchChannels([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setRejectedReason(null);
    setFemaleFallbackNotice(false);
    setFeedPage(0);

    try {
      if (cleanQ) {
        const res = await fetch('/api/islamic-tube/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleanQ,
            viewerGender: gender,
            tab:
              tab === 'subscriptions' ||
              tab === 'posts' ||
              tab === 'history' ||
              tab === 'liked' ||
              tab === 'downloads'
                ? 'quran'
                : tab,
            lang: language,
            includeNasheeds: tubeIncludeNasheeds,
          }),
        });
        const data = await res.json();
        if (data?.rejected) {
          setRejectedReason(
            data.reason ||
              (isRtl
                ? 'عذراً، يُسمح هنا بالبحث عن القرآن الكريم والمحتوى الإسلامي فقط.'
                : 'Only Holy Quran and authentic Islamic searches are allowed.')
          );
          setVideos([]);
          setShortsList([]);
          setSearchChannels([]);
          setHasMoreFeed(false);
        } else {
          const valid = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
            isPlayableTubeVideo(v)
          );
          const validShorts = (Array.isArray(data?.shorts) ? data.shorts : []).filter((v: any) =>
            isPlayableTubeVideo(v)
          );
          setVideos(valid);
          setSearchChannels(Array.isArray(data?.channels) ? data.channels : []);
          const mergedShorts = [
            ...validShorts,
            ...valid.filter((v: IslamicTubeVideo) => v.isShort),
          ].filter((v, idx, arr) => arr.findIndex((x) => x.id === v.id) === idx);
          if (mergedShorts.length > 0) {
            setShortsList(mergedShorts);
          }
          setFemaleFallbackNotice(Boolean(data?.femaleFallbackToMale));
          setHasMoreFeed(false);
          setShortIndex(0);
        }
      } else {
        setSearchChannels([]);
        const res = await fetch('/api/islamic-tube/feed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tab,
            gender,
            lang: language,
            page: 0,
            includeNasheeds: tubeIncludeNasheeds,
            subscriptions: subscriptions.slice(0, 10),
            recentWatches: watchHistory.slice(0, 10),
            likedItems: likedVideos.slice(0, 12).map((v) => ({
              id: v.id,
              title: v.title,
              category: v.category,
            })),
          }),
        });
        if (!res.ok) throw new Error('feed_failed');
        const data = await res.json();
        if (tab === 'posts') {
          setPosts(Array.isArray(data?.items) ? data.items : []);
          setHasMoreFeed(Boolean(data?.hasMore));
        } else if (tab === 'shorts') {
          const validShorts = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
            isPlayableTubeVideo(v)
          );
          setShortsList(validShorts);
          setShortsPage(0);
          setShortIndex(0);
        } else {
          const valid = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
            isPlayableTubeVideo(v)
          );
          setVideos(valid);
          setHasMoreFeed(Boolean(data?.hasMore));
          if (Array.isArray(data?.shorts) && data.shorts.length > 0) {
            const validShorts = data.shorts.filter((v: any) => isPlayableTubeVideo(v));
            if (validShorts.length > 0) setShortsList(validShorts);
          }
        }
        setFemaleFallbackNotice(Boolean(data?.femaleFallbackToMale));
      }
    } catch {
      // Offline / resilient fallback with strictly verified real IDs (no fabricated posts)
      setSearchChannels([]);
      setHasMoreFeed(false);
      if (tab === 'posts') {
        setPosts([]);
      } else if (tab === 'shorts') {
        let pool = CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort);
        if (gender === 'male') pool = pool.filter((v) => v.speakerGender === 'male');
        else if (gender === 'female') {
          const fem = pool.filter((v) => v.speakerGender === 'female');
          if (fem.length > 0) pool = fem;
          else setFemaleFallbackNotice(pool.length > 0);
        }
        setShortsList(pool);
      } else {
        let pool = [...CURATED_ISLAMIC_TUBE_VIDEOS];
        if (tab === 'live') pool = pool.filter((v) => v.isLive);
        else if (tab === 'podcasts') pool = pool.filter((v) => v.category === 'podcast' && !v.isShort);
        else pool = pool.filter((v) => !v.isShort);

        if (gender === 'male') {
          pool = pool.filter((v) => v.speakerGender === 'male');
        } else if (gender === 'female') {
          const fem = pool.filter((v) => v.speakerGender === 'female');
          if (fem.length > 0) pool = fem;
          else setFemaleFallbackNotice(pool.length > 0);
        }
        setVideos(pool);
        setShortsList(CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort));
      }
    } finally {
      setLoading(false);
    }
  };

  const loadMoreFeed = useCallback(async () => {
    if (loadingMoreFeed || loading || !hasMoreFeed || activeQuery.trim()) return;
    if (feedTab !== 'quran' && feedTab !== 'podcasts' && feedTab !== 'posts') return;

    const nextPage = feedPage + 1;
    setLoadingMoreFeed(true);
    try {
      const res = await fetch('/api/islamic-tube/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tab: feedTab,
          gender: tubeGenderFilter,
          lang: language,
          page: nextPage,
          includeNasheeds: tubeIncludeNasheeds,
          subscriptions: subscriptions.slice(0, 10),
          recentWatches: watchHistory.slice(0, 10),
          likedItems: likedVideos.slice(0, 12).map((v) => ({
            id: v.id,
            title: v.title,
            category: v.category,
          })),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setFeedPage(nextPage);
      if (feedTab === 'posts') {
        const incoming = Array.isArray(data?.items) ? data.items : [];
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((p: IslamicTubePost) => p?.id && !seen.has(p.id))];
        });
      } else {
        const incoming = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
          isPlayableTubeVideo(v)
        );
        setVideos((prev) => {
          const seen = new Set(prev.map((v) => v.id));
          return [...prev, ...incoming.filter((v: IslamicTubeVideo) => !seen.has(v.id))];
        });
        if (Array.isArray(data?.shorts) && data.shorts.length > 0) {
          const incomingShorts = data.shorts.filter((v: any) => isPlayableTubeVideo(v));
          setShortsList((prev) => {
            const seen = new Set(prev.map((s) => s.id));
            return [...prev, ...incomingShorts.filter((s: IslamicTubeVideo) => !seen.has(s.id))];
          });
        }
      }
      setHasMoreFeed(Boolean(data?.hasMore));
    } catch {
      // ignore transient network failure
    } finally {
      setLoadingMoreFeed(false);
    }
  }, [
    loadingMoreFeed,
    loading,
    hasMoreFeed,
    activeQuery,
    feedTab,
    feedPage,
    tubeGenderFilter,
    language,
    tubeIncludeNasheeds,
    subscriptions,
    watchHistory,
    likedVideos,
  ]);

  const loadMoreShorts = useCallback(async () => {
    if (loadingMoreShorts) return;
    const nextPage = shortsPage + 1;
    setLoadingMoreShorts(true);
    try {
      const res = await fetch('/api/islamic-tube/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tab: 'shorts',
          gender: tubeGenderFilter,
          lang: language,
          page: nextPage,
          includeNasheeds: tubeIncludeNasheeds,
          subscriptions: subscriptions.slice(0, 10),
          recentWatches: watchHistory.slice(0, 10),
          likedItems: likedVideos.slice(0, 12).map((v) => ({
            id: v.id,
            title: v.title,
            category: v.category,
          })),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const incoming = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
        isPlayableTubeVideo(v)
      );
      setShortsPage(nextPage);
      if (incoming.length > 0) {
        setShortsList((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          return [...prev, ...incoming.filter((s: IslamicTubeVideo) => !seen.has(s.id))];
        });
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingMoreShorts(false);
    }
  }, [
    loadingMoreShorts,
    shortsPage,
    tubeGenderFilter,
    language,
    tubeIncludeNasheeds,
    subscriptions,
    watchHistory,
    likedVideos,
  ]);

  useEffect(() => {
    if (skipNextFeedReloadRef.current) {
      skipNextFeedReloadRef.current = false;
      return;
    }
    void loadFeed(feedTab, tubeGenderFilter, activeQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedTab, tubeGenderFilter, tubeIncludeNasheeds, activeQuery]);

  // Infinite scroll observer for Home, Podcasts, & Posts feeds
  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (
      !el ||
      !hasMoreFeed ||
      activeQuery.trim() ||
      activeChannelId ||
      selectedVideo ||
      (feedTab !== 'quran' && feedTab !== 'podcasts' && feedTab !== 'posts')
    ) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreFeed();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreFeed, activeQuery, activeChannelId, selectedVideo, feedTab, loadMoreFeed]);

  // Fetch real YouTube Up-Next recommendations when Watch Page opens
  useEffect(() => {
    if (!selectedVideo) {
      setRelatedVideos([]);
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({
      videoId: selectedVideo.id,
      title: selectedVideo.title,
      channelTitle: selectedVideo.channelTitle,
      gender: tubeGenderFilter,
    });
    fetch(`/api/islamic-tube/related?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !Array.isArray(d?.items)) return;
        setRelatedVideos(d.items.filter((v: any) => isPlayableTubeVideo(v)));
      })
      .catch(() => {
        // fallback handled by upNextVideos memo
      });
    return () => {
      cancelled = true;
    };
  }, [selectedVideo, tubeGenderFilter]);

  const isSubscribed = (channelId: string) =>
    subscriptions.some((s) => s.channelId === channelId);

  const toggleSubscribeMeta = (meta: {
    channelId: string;
    channelTitle: string;
    speakerGender: 'male' | 'female';
    category: IslamicTubeVideo['category'];
    sampleVideoId?: string;
    id?: string;
  }) => {
    const resolvedSampleId =
      meta.sampleVideoId || (meta.id && isSafeYouTubeId(meta.id) ? meta.id : undefined);
    const alreadySub = subscriptions.some((s) => s.channelId === meta.channelId);
    let updatedList: IslamicTubeSubscription[] = [];
    setSubscriptions((prev) => {
      if (prev.some((s) => s.channelId === meta.channelId)) {
        updatedList = prev.filter((s) => s.channelId !== meta.channelId);
        return updatedList;
      }
      const nextSub: IslamicTubeSubscription = {
        channelId: meta.channelId,
        channelTitle: meta.channelTitle,
        speakerGender: meta.speakerGender,
        category: meta.category === 'shorts' ? 'quran' : meta.category,
        subscribedAt: new Date().toISOString(),
        lastSeenVideoId: undefined,
        sampleVideoId: resolvedSampleId,
      };
      updatedList = [nextSub, ...prev];
      return updatedList;
    });

    const isCloudChan = cloudChannels.some((c) => c.channelId === meta.channelId);
    if (isCloudChan && user) {
      void incrementCloudChannelSubscriber(meta.channelId, alreadySub ? -1 : 1).catch(() => {});
    }
    if (user) {
      void savePrivateCloudProfile({
        subscriptionsJson: JSON.stringify(updatedList.slice(0, 60)),
      }).catch(() => {});
    }
  };

  const recordWatchedVideo = (video: IslamicTubeVideo) => {
    setWatchHistory((prev) => {
      const entry: IslamicTubeWatchEntry = {
        id: video.id,
        title: video.title,
        channelId: video.channelId,
        channelTitle: video.channelTitle,
        category: video.category,
        watchedAt: new Date().toISOString(),
      };
      return [entry, ...prev.filter((w) => w.id !== video.id)].slice(0, 80);
    });
    setHistoryVideos((prev) => [
      video,
      ...prev.filter((w) => w.id !== video.id),
    ].slice(0, 80));
    setAffinityScores((prev) => ({
      ...prev,
      [video.category]: (prev[video.category] || 0) + 1,
    }));
    setSubscriptions((prev) =>
      prev.map((s) =>
        s.channelId === video.channelId ? { ...s, lastSeenVideoId: video.id } : s
      )
    );
    setSeenNotificationIds((prev) =>
      prev.includes(video.id) ? prev : [video.id, ...prev].slice(0, 200)
    );
  };

  const handlePlayVideo = (video: IslamicTubeVideo) => {
    if (!isPlayableTubeVideo(video)) return;
    setActiveChannelId(null);
    recordWatchedVideo(video);

    if (video.isShort) {
      const existingIdx = shortsList.findIndex((s) => s.id === video.id);
      if (existingIdx >= 0) {
        setShortIndex(existingIdx);
      } else {
        setShortsList((prev) => [video, ...prev.filter((s) => s.id !== video.id)]);
        setShortIndex(0);
      }
      if (feedTab !== 'shorts') {
        skipNextFeedReloadRef.current = true;
        setFeedTab('shorts');
      }
      setIsShortPaused(false);
      setSelectedVideo(null);
      return;
    }
    setIsWatchPaused(false);
    setSelectedVideo(video);
  };

  const openChannelPage = (channelId: string, channelTitleHint = '', sampleVideoId = '') => {
    setSelectedVideo(null);
    setIsTheaterExpanded(false);
    setActiveChannelId(channelId);
    setActiveChannelTitleHint(channelTitleHint);
    setRemoteChannelProfile(null);
    setActivePlaylist(null);
    setLoadingMoreChannelVideos(false);
    setChannelTab('videos');

    // If this is a Firestore Islamic Creator Channel, assemble live profile directly
    const matchedCloud = cloudChannels.find((c) => c.channelId === channelId);
    if (matchedCloud) {
      const chLongs = cloudVideos.filter((v) => v.channelId === channelId && !v.isShort);
      const chShorts = cloudVideos.filter((v) => v.channelId === channelId && v.isShort);
      const chLive = chLongs.filter((v) => v.isLive);
      const chPods = chLongs.filter((v) => v.category === 'podcast');
      const chPosts = cloudPosts.filter((p) => p.channelId === channelId);
      setRemoteChannelProfile({
        channelId: matchedCloud.channelId,
        channelTitle: matchedCloud.channelTitle,
        speakerGender: matchedCloud.speakerGender,
        longVideos: chLongs,
        shorts: chShorts,
        liveStreams: chLive,
        podcasts: chPods,
        playlists: [],
        posts: chPosts,
        nextVideosToken: null,
        hasHiddenNonIslamic: false,
      });
      setChannelLoading(false);
      return;
    }

    setChannelLoading(true);

    const params = new URLSearchParams({ title: channelTitleHint });
    if (sampleVideoId && isSafeYouTubeId(sampleVideoId)) {
      params.set('videoId', sampleVideoId);
    }
    const url = `/api/islamic-tube/channel/${encodeURIComponent(channelId)}?${params.toString()}`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.channelId) {
          setRemoteChannelProfile(d);
          setActiveChannelId(d.channelId);
          if (d.channelId !== channelId) {
            setSubscriptions((prev) =>
              prev.map((s) =>
                s.channelId === channelId
                  ? {
                      ...s,
                      channelId: d.channelId,
                      channelTitle: d.channelTitle || s.channelTitle,
                    }
                  : s
              )
            );
          }
        }
      })
      .catch(() => {
        // Channel failed to load; UI shows empty state without leaking other channels
      })
      .finally(() => {
        setChannelLoading(false);
      });
  };

  const handleLoadMoreChannelVideos = async () => {
    if (
      !remoteChannelProfile ||
      !remoteChannelProfile.nextVideosToken ||
      loadingMoreChannelVideos
    ) {
      return;
    }
    setLoadingMoreChannelVideos(true);
    try {
      const res = await fetch(
        `/api/islamic-tube/channel/${encodeURIComponent(remoteChannelProfile.channelId)}/more`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            continuation: remoteChannelProfile.nextVideosToken,
            title: remoteChannelProfile.channelTitle,
          }),
        }
      );
      if (!res.ok) return;
      const data = await res.json();
      const newItems = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
        isSafeYouTubeId(v?.id)
      );
      setRemoteChannelProfile((prev) => {
        if (!prev) return prev;
        const existingIds = new Set(prev.longVideos.map((v) => v.id));
        const dedupedNew = newItems.filter((v: IslamicTubeVideo) => !existingIds.has(v.id));
        return {
          ...prev,
          longVideos: [...prev.longVideos, ...dedupedNew],
          nextVideosToken: data?.nextVideosToken || null,
        };
      });
    } finally {
      setLoadingMoreChannelVideos(false);
    }
  };

  const handleOpenChannelPlaylist = async (pl: IslamicTubePlaylist) => {
    setActivePlaylist({ playlist: pl, items: [], loading: true });
    try {
      const params = new URLSearchParams({
        channelId: pl.channelId,
        channelTitle: pl.channelTitle,
      });
      const res = await fetch(
        `/api/islamic-tube/playlist/${encodeURIComponent(pl.id)}?${params.toString()}`
      );
      const data = res.ok ? await res.json() : { items: [] };
      const valid = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
        isSafeYouTubeId(v?.id)
      );
      setActivePlaylist({ playlist: pl, items: valid, loading: false });
    } catch {
      setActivePlaylist({ playlist: pl, items: [], loading: false });
    }
  };

  const subsSignature = useMemo(
    () =>
      subscriptions
        .map((s) => `${s.channelId}:${s.sampleVideoId || ''}`)
        .sort()
        .join('|'),
    [subscriptions]
  );

  const fetchSubscriptionNotifications = useCallback(async () => {
    if (subscriptions.length === 0) {
      setLiveNotifications([]);
      return;
    }
    setNotificationsLoading(true);
    try {
      const res = await fetch('/api/islamic-tube/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscriptions: subscriptions.slice(0, 10),
          seenVideoIds: seenNotificationIds.slice(0, 200),
          gender: tubeGenderFilter,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const valid = (Array.isArray(data?.items) ? data.items : []).filter((v: any) =>
        isSafeYouTubeId(v?.id)
      );
      setLiveNotifications(valid);

      if (Array.isArray(data?.resolvedMappings) && data.resolvedMappings.length > 0) {
        setSubscriptions((prev) => {
          let changed = false;
          const next = prev.map((sub) => {
            const match = data.resolvedMappings.find(
              (m: any) => m?.oldChannelId === sub.channelId && m?.newChannelId && m.newChannelId !== sub.channelId
            );
            if (!match) return sub;
            changed = true;
            return {
              ...sub,
              channelId: match.newChannelId,
              channelTitle: match.channelTitle || sub.channelTitle,
            };
          });
          return changed ? next : prev;
        });
      }
    } catch {
      // keep previous notifications on transient network failure
    } finally {
      setNotificationsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subsSignature, tubeGenderFilter]);

  useEffect(() => {
    void fetchSubscriptionNotifications();
  }, [fetchSubscriptionNotifications]);

  // Active Islamic-only subscription notifications (excludes watched / marked-read videos)
  const subscriptionNotifications = useMemo(() => {
    if (subscriptions.length === 0) return [];
    const seenSet = new Set(seenNotificationIds);
    const subByChannel = new Map<string, IslamicTubeSubscription>(
      subscriptions.map((s) => [s.channelId, s])
    );
    return liveNotifications.filter((v) => {
      if (seenSet.has(v.id)) return false;
      const sub = subByChannel.get(v.channelId);
      if (sub?.lastSeenVideoId === v.id) return false;
      return true;
    });
  }, [subscriptions, liveNotifications, seenNotificationIds]);

  const markAllNotificationsRead = () => {
    if (subscriptionNotifications.length === 0) return;
    const idsToMark = subscriptionNotifications.map((v) => v.id);
    setSeenNotificationIds((prev) =>
      Array.from(new Set([...idsToMark, ...prev])).slice(0, 200)
    );
  };

  // Merge global Firestore community items with YouTube/Curated personalized feeds
  const osNotifiedVideoIdsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    if (subscriptionNotifications.length === 0) return;
    for (const vid of subscriptionNotifications.slice(0, 2)) {
      if (osNotifiedVideoIdsRef.current[vid.id]) continue;
      osNotifiedVideoIdsRef.current[vid.id] = true;
      void sendNativeNotification(
        `${vid.channelTitle} · ${isRtl ? 'محتوى إسلامي جديد' : 'New Islamic Upload'}`,
        vid.title,
        { tag: `tube-${vid.id}`, tab: 'tube' }
      );
    }
  }, [subscriptionNotifications, isRtl]);

  // Personalized Diverse Islamic Ranking (Quran + Hadith + Azkar + Tafsir + Podcasts + Likes + History + Subscriptions)
  const personalizedVideos = useMemo(() => {
    const subIds = new Set(subscriptions.map((s) => s.channelId));
    const likedCategories = new Set(likedVideos.map((v) => v.category));
    const recentTitles = watchHistory.slice(0, 10).map((w) => w.title.toLowerCase());
    const matchingCloud = cloudVideos.filter((cv) => {
      if (cv.isShort) return false;
      if (feedTab === 'live') return cv.isLive;
      if (feedTab === 'podcasts') return cv.category === 'podcast';
      if (feedTab === 'subscriptions') return subIds.has(cv.channelId);
      if (activeQuery.trim()) {
        const q = activeQuery.trim().toLowerCase();
        return `${cv.title} ${cv.channelTitle} ${cv.description || ''}`.toLowerCase().includes(q);
      }
      return true;
    });
    const combined = [...matchingCloud, ...videos].filter(
      (v, idx, arr) => isPlayableTubeVideo(v) && arr.findIndex((x) => x.id === v.id) === idx
    );
    const filteredGender =
      tubeGenderFilter === 'male'
        ? combined.filter((v) => v.speakerGender === 'male')
        : combined;
    const filteredNasheed =
      tubeIncludeNasheeds || activeQuery.trim()
        ? filteredGender
        : filteredGender.filter((v) => !v.isNasheed && v.category !== 'nasheed');

    const scored = filteredNasheed.map((v) => {
      let score = affinityScores[v.category] || 0;
      if (v.category === 'quran') score += 6;
      else if (
        v.category === 'hadith' ||
        v.category === 'azkar' ||
        v.category === 'tafsir' ||
        v.category === 'tajweed'
      ) {
        score += 5;
      } else if (v.category === 'podcast' || v.category === 'islamic') {
        score += 4;
      } else if (v.category === 'live' || v.category === 'nasheed') {
        score += 3;
      }
      if (likedCategories.has(v.category)) score += 7;
      if (subIds.has(v.channelId)) score += 14;
      if (v.isCommunityUpload) score += 8;
      const vHay = `${v.title} ${v.channelTitle}`.toLowerCase();
      if (
        recentTitles.some((rt) =>
          rt
            .split(/\s+/)
            .filter((w) => w.length >= 3)
            .some((w) => vHay.includes(w))
        )
      ) {
        score += 6;
      }
      if (v.isNew) score += 3;
      return { v, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.map((x) => x.v);
  }, [
    videos,
    cloudVideos,
    subscriptions,
    likedVideos,
    watchHistory,
    affinityScores,
    feedTab,
    activeQuery,
    tubeGenderFilter,
    tubeIncludeNasheeds,
  ]);

  // Gender- & Nasheed-aware Shorts list (used for Home Shorts Shelf AND Infinite Vertical Shorts Player)
  const homeShortsShelf = useMemo(() => {
    const subIds = new Set(subscriptions.map((s) => s.channelId));
    const rawFromVideos = videos.filter((v) => v.isShort);
    const cloudShorts = cloudVideos.filter((v) => v.isShort);
    const combined = [...cloudShorts, ...shortsList, ...rawFromVideos].filter(
      (v, idx, arr) => isPlayableTubeVideo(v) && arr.findIndex((x) => x.id === v.id) === idx
    );
    let pool =
      combined.length > 0
        ? combined
        : CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort);

    if (tubeGenderFilter === 'male') {
      pool = pool.filter((v) => v.speakerGender === 'male');
    } else if (tubeGenderFilter === 'female') {
      const fem = pool.filter((v) => v.speakerGender === 'female');
      if (fem.length > 0) pool = fem;
    }

    if (!tubeIncludeNasheeds && !activeQuery.trim()) {
      pool = pool.filter((v) => !v.isNasheed && v.category !== 'nasheed');
    }

    return [...pool].sort((a, b) => {
      const aScore = (subIds.has(a.channelId) ? 10 : 0) + (a.isNew ? 4 : 0) + (a.isCommunityUpload ? 5 : 0);
      const bScore = (subIds.has(b.channelId) ? 10 : 0) + (b.isNew ? 4 : 0) + (b.isCommunityUpload ? 5 : 0);
      return bScore - aScore;
    });
  }, [shortsList, videos, cloudVideos, subscriptions, tubeGenderFilter, tubeIncludeNasheeds, activeQuery]);

  const activeShortsList = homeShortsShelf;

  const displayedList = personalizedVideos;

  const activeShort = activeShortsList[shortIndex] || activeShortsList[0] || null;

  const stepShort = useCallback(
    (delta: number) => {
      if (activeShortsList.length === 0) return;
      setIsShortPaused(false);
      setShortIndex((prev) => {
        const next = prev + delta;
        if (next < 0) return 0;
        const clamped = Math.min(next, activeShortsList.length - 1);
        if (delta > 0 && clamped >= activeShortsList.length - 3) {
          void loadMoreShorts();
        }
        return clamped;
      });
    },
    [activeShortsList.length, loadMoreShorts]
  );

  // Preload next Shorts batch proactively if queue gets near end
  useEffect(() => {
    if (feedTab === 'shorts' && activeShortsList.length > 0 && shortIndex >= activeShortsList.length - 3) {
      void loadMoreShorts();
    }
  }, [feedTab, shortIndex, activeShortsList.length, loadMoreShorts]);

  // Sync external pause signal & background playback reporter + MediaSession controls
  useEffect(() => {
    if (externalPauseSignal !== lastPauseSignalRef.current) {
      lastPauseSignalRef.current = externalPauseSignal;
      htmlVideoRef.current?.pause();
      shortsHtmlVideoRef.current?.pause();
      setIsWatchPaused(true);
      setIsShortPaused(true);
      try {
        watchIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
          '*'
        );
        shortsIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
          '*'
        );
      } catch {
        // ignore cross-origin restrictions
      }
    }
  }, [externalPauseSignal]);

  const activePlaybackInfo: TubeBackgroundPlaybackInfo | null = useMemo(() => {
    if (feedTab === 'shorts' && !activeChannelId && !rejectedReason && activeShort && !isShortPaused) {
      return {
        playing: true,
        title: activeShort.title,
        channelTitle: activeShort.channelTitle,
        isShort: true,
      };
    }
    if (selectedVideo && !activeChannelId && feedTab !== 'shorts' && !isWatchPaused) {
      return {
        playing: true,
        title: selectedVideo.title,
        channelTitle: selectedVideo.channelTitle,
        isShort: false,
      };
    }
    return null;
  }, [feedTab, activeChannelId, rejectedReason, activeShort, isShortPaused, selectedVideo, isWatchPaused]);

  useEffect(() => {
    onPlaybackChange?.(activePlaybackInfo);
  }, [activePlaybackInfo, onPlaybackChange]);

  useEffect(() => {
    if (!activePlaybackInfo || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: activePlaybackInfo.title,
          artist: activePlaybackInfo.channelTitle,
          album: t.tubeTitle,
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => {
        htmlVideoRef.current?.pause();
        shortsHtmlVideoRef.current?.pause();
        setIsWatchPaused(true);
        setIsShortPaused(true);
      });
      navigator.mediaSession.setActionHandler('play', () => {
        setIsWatchPaused(false);
        setIsShortPaused(false);
        void htmlVideoRef.current?.play().catch(() => {});
        void shortsHtmlVideoRef.current?.play().catch(() => {});
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [activePlaybackInfo, t.tubeTitle]);

  const stopPublishMediaStream = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    setIsRecordingMedia(false);
  }, []);

  useEffect(() => {
    if (!showPublishModal) {
      stopPublishMediaStream();
    }
  }, [showPublishModal, stopPublishMediaStream]);

  useEffect(() => {
    return () => {
      stopPublishMediaStream();
    };
  }, [stopPublishMediaStream]);

  const handlePublishFileChange = (file: File | null) => {
    setPubError(null);
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setPubError(
        isRtl
          ? 'حجم الملف يتجاوز ١٥ ميجابايت، يرجى اختيار ملف أصغر.'
          : 'Selected file exceeds the 15 MB limit.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPubMediaBase64(result);
      setPubMediaMime(file.type || (pubType === 'post' ? 'image/png' : 'video/mp4'));
      setPubPreviewUrl(URL.createObjectURL(file));
    };
    reader.readAsDataURL(file);
  };

  const handleToggleCameraRecord = async () => {
    if (isRecordingMedia) {
      stopPublishMediaStream();
      return;
    }
    setPubError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaStreamRef.current = stream;
      if (liveCameraPreviewRef.current) {
        liveCameraPreviewRef.current.srcObject = stream;
      }
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined,
      });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          setPubMediaBase64(typeof reader.result === 'string' ? reader.result : '');
          setPubMediaMime('video/webm');
          setPubPreviewUrl(URL.createObjectURL(blob));
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(400);
      setIsRecordingMedia(true);
    } catch {
      setPubError(
        isRtl
          ? 'تعذر الوصول إلى الكاميرا أو الميكروفون. يمكنك رفع ملف جاهز بدلاً من ذلك.'
          : 'Could not access camera/microphone. You can upload a file instead.'
      );
    }
  };

  const handlePublishSubmit = async () => {
    setPubError(null);
    setPubSuccess(null);
    if (!pubTitle.trim()) {
      setPubError(
        isRtl
          ? 'يرجى كتابة عنوان واضح يتعلق بالقرآن أو المحتوى الإسلامي.'
          : 'Please enter a clear Quranic or Islamic title.'
      );
      return;
    }
    if ((pubType === 'long' || pubType === 'short') && !pubMediaBase64) {
      setPubError(
        isRtl
          ? 'يرجى رفع مقطع فيديو (MP4/WebM) أو تسجيل مقطع قبل النشر.'
          : 'Please upload or record a video before publishing.'
      );
      return;
    }
    setPubSubmitting(true);
    try {
      const res = await fetch('/api/islamic-tube/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: pubType,
          title: pubTitle.trim(),
          body: pubBody.trim(),
          authorName: pubAuthor.trim() || (isRtl ? 'مشارك في رتِّل' : 'Rattil Community'),
          speakerGender: pubGender,
          mediaBase64: pubMediaBase64 || undefined,
          mediaMime: pubMediaMime || undefined,
          lang: language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.approved) {
        setPubError(data?.reason || t.tubePublishRejected);
        return;
      }

      // Save to Firestore globally so ALL users see this creator channel upload across devices
      if (user && data.item) {
        try {
          if (!myCloudChannel) {
            await upsertMyChannel({
              channelTitle: pubAuthor.trim() || user.displayName || (isRtl ? 'قناتي الإسلامية' : 'My Islamic Channel'),
              handle: `rattil_${user.uid.slice(0, 6)}`,
              speakerGender: pubGender,
              defaultCategory: 'quran',
            });
          }
          await publishCloudCommunityItem({
            itemType: pubType,
            category: pubType === 'short' ? 'shorts' : 'quran',
            speakerGender: pubGender,
            title: pubTitle.trim(),
            body: pubBody.trim(),
            mediaUrl: data.item.mediaUrl || undefined,
            durationLabel: data.item.durationLabel || (pubType === 'short' ? '0:45' : '5:00'),
            channelTitleOverride: pubAuthor.trim() || myCloudChannel?.channelTitle || undefined,
          });
        } catch {
          // keep local/server publish even if Firestore quota or rules hit transiently
        }
      }

      if (data.type === 'post' && data.item) {
        setPosts((prev) => [data.item, ...prev]);
        setFeedTab('posts');
      } else if (data.type === 'short' && data.item) {
        setShortsList((prev) => [data.item, ...prev]);
        skipNextFeedReloadRef.current = true;
        setFeedTab('shorts');
        setShortIndex(0);
        setIsShortPaused(false);
      } else if (data.item) {
        setVideos((prev) => [data.item, ...prev]);
        setFeedTab('quran');
      }

      setPubSuccess(t.tubePublishApproved);
      setPubTitle('');
      setPubBody('');
      setPubMediaBase64('');
      setPubMediaMime('');
      setPubPreviewUrl(null);
      window.setTimeout(() => {
        setShowPublishModal(false);
        setPubSuccess(null);
      }, 1050);
    } catch {
      setPubError(t.tubePublishRejected);
    } finally {
      setPubSubmitting(false);
    }
  };

  // Keyboard navigation inside Shorts tab
  useEffect(() => {
    if (feedTab !== 'shorts' || activeChannelId || selectedVideo) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        stepShort(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stepShort(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedTab, activeChannelId, selectedVideo, stepShort]);

  // Shorts Auto-Flip (YouTube IFrame postMessage end detection + duration fallback timer)
  useEffect(() => {
    if (feedTab !== 'shorts' || !shortsAutoFlip || !activeShort || activeChannelId || selectedVideo) {
      return;
    }

    const onYouTubeMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube') &&
        !event.origin.includes('youtube-nocookie')
      ) {
        return;
      }
      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (payload?.event === 'onStateChange' && payload?.info === 0) {
          stepShort(1);
        }
      } catch {
        // ignore non-JSON postMessages
      }
    };
    window.addEventListener('message', onYouTubeMessage);

    const registerTimer = window.setTimeout(() => {
      try {
        shortsIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening' }),
          '*'
        );
      } catch {
        // ignore cross-origin restrictions
      }
    }, 800);

    const fallbackSec = parseDurationSeconds(activeShort.durationLabel) + 1.5;
    const autoFlipTimer = window.setTimeout(() => {
      stepShort(1);
    }, fallbackSec * 1000);

    return () => {
      window.removeEventListener('message', onYouTubeMessage);
      window.clearTimeout(registerTimer);
      window.clearTimeout(autoFlipTimer);
    };
  }, [feedTab, shortsAutoFlip, activeShort?.id, activeChannelId, selectedVideo, stepShort]);

  const handleShortTouchStart = (e: TouchEvent) => {
    const y = e.touches[0]?.clientY;
    shortTouchStartYRef.current = typeof y === 'number' ? y : null;
    setSwipeDragY(0);
  };

  const handleShortTouchMove = (e: TouchEvent) => {
    if (shortTouchStartYRef.current === null) return;
    const y = e.touches[0]?.clientY ?? shortTouchStartYRef.current;
    const dy = y - shortTouchStartYRef.current;
    setSwipeDragY(Math.max(-96, Math.min(96, dy)));
  };

  const handleShortTouchEnd = (e: TouchEvent) => {
    if (shortTouchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? shortTouchStartYRef.current;
    const dy = endY - shortTouchStartYRef.current;
    shortTouchStartYRef.current = null;
    setSwipeDragY(0);
    if (Math.abs(dy) < 36) {
      setIsShortPaused((p) => !p);
      return;
    }
    if (dy < 0) stepShort(1);
    else stepShort(-1);
  };

  const handleShortPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    shortPointerStartYRef.current = e.clientY;
    setSwipeDragY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported capture
    }
  };

  const handleShortPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || shortPointerStartYRef.current === null) return;
    const dy = e.clientY - shortPointerStartYRef.current;
    setSwipeDragY(Math.max(-96, Math.min(96, dy)));
  };

  const handleShortPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || shortPointerStartYRef.current === null) return;
    const dy = e.clientY - shortPointerStartYRef.current;
    shortPointerStartYRef.current = null;
    setSwipeDragY(0);
    if (Math.abs(dy) < 34) {
      setIsShortPaused((p) => !p);
      return;
    }
    if (dy < 0) stepShort(1);
    else stepShort(-1);
  };

  const handleShortWheel = (e: WheelEvent) => {
    const now = Date.now();
    if (now - shortWheelLockRef.current < 420) return;
    if (Math.abs(e.deltaY) < 24) return;
    shortWheelLockRef.current = now;
    if (e.deltaY > 0) stepShort(1);
    else stepShort(-1);
  };

  const toggleNativeFullscreen = async () => {
    const el = playerStageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      setIsTheaterExpanded((v) => !v);
    }
  };

  // Up Next list for Watch Page (Real YouTube related + current feed + verified fallback)
  const upNextVideos = useMemo(() => {
    if (!selectedVideo) return [];
    const pool = [...relatedVideos, ...videos, ...CURATED_ISLAMIC_TUBE_VIDEOS].filter(
      (v, idx, arr) =>
        v.id !== selectedVideo.id &&
        !v.isShort &&
        isPlayableTubeVideo(v) &&
        arr.findIndex((x) => x.id === v.id) === idx &&
        (tubeGenderFilter !== 'male' || v.speakerGender === 'male')
    );
    pool.sort((a, b) => {
      const aRank =
        (a.channelId === selectedVideo.channelId ? 5 : 0) +
        (a.category === 'quran' ? 4 : a.category === selectedVideo.category ? 3 : 0);
      const bRank =
        (b.channelId === selectedVideo.channelId ? 5 : 0) +
        (b.category === 'quran' ? 4 : b.category === selectedVideo.category ? 3 : 0);
      return bRank - aRank;
    });
    return pool.slice(0, 12);
  }, [selectedVideo, relatedVideos, videos, tubeGenderFilter]);

  // Active Channel data (strictly isolated to THIS channel — NEVER falls back to other channels)
  const channelProfile = useMemo(() => {
    if (!activeChannelId) return null;
    if (remoteChannelProfile && remoteChannelProfile.channelId === activeChannelId) {
      return {
        ...remoteChannelProfile,
        liveStreams: remoteChannelProfile.liveStreams || [],
        playlists: remoteChannelProfile.playlists || [],
        category: remoteChannelProfile.longVideos[0]?.category || 'quran',
      };
    }
    return {
      channelId: activeChannelId,
      channelTitle: activeChannelTitleHint || 'قناة قرآنية موثوقة',
      channelAvatar: undefined,
      speakerGender: 'male' as const,
      category: 'quran' as const,
      longVideos: [] as IslamicTubeVideo[],
      shorts: [] as IslamicTubeVideo[],
      liveStreams: [] as IslamicTubeVideo[],
      podcasts: [] as IslamicTubeVideo[],
      playlists: [] as IslamicTubePlaylist[],
      posts: [] as IslamicTubePost[],
      nextVideosToken: null as string | null,
      hasHiddenNonIslamic: false,
    };
  }, [activeChannelId, activeChannelTitleHint, remoteChannelProfile]);

  const quickChips = useMemo(() => {
    const chips = [
      { q: 'سورة الكهف', label: t.tubeChipKahf },
      { q: 'أحاديث نبوية', label: t.tubeChipHadith },
      { q: 'أذكار الصباح والمساء', label: t.tubeChipAzkar },
      { q: 'سورة البقرة', label: t.tubeChipBaqarah },
      { q: 'تجويد القرآن', label: t.tubeChipTajweed },
      { q: 'تفسير السعدي', label: t.tubeChipTafsir },
      { q: 'بودكاست تدبر', label: t.tubeChipPodcast },
      { q: 'بث مباشر مكة', label: t.tubeChipMakkah },
    ];
    if (tubeIncludeNasheeds) {
      chips.push({ q: 'أناشيد إسلامية بدون موسيقى', label: t.tubeChipNasheed });
    }
    return chips;
  }, [t, tubeIncludeNasheeds]);

  // Filter posts by gender when on Posts tab (merge Firestore cloudPosts + server posts)
  const displayedPosts = useMemo(() => {
    const subIds = new Set(subscriptions.map((s) => s.channelId));
    let list = [...cloudPosts, ...posts].filter(
      (p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx
    );
    if (tubeGenderFilter === 'male') {
      list = list.filter((p) => p.speakerGender === 'male');
    } else if (tubeGenderFilter === 'female') {
      const fem = list.filter((p) => p.speakerGender === 'female');
      if (fem.length > 0) list = fem;
    }
    return list.sort((a, b) => {
      const aScore = (subIds.has(a.channelId) ? 5 : 0) + (a.isNew ? 2 : 0) + (a.category === 'quran' ? 2 : 0);
      const bScore = (subIds.has(b.channelId) ? 5 : 0) + (b.isNew ? 2 : 0) + (b.category === 'quran' ? 2 : 0);
      return bScore - aScore;
    });
  }, [cloudPosts, posts, subscriptions, tubeGenderFilter]);

  const renderVideoCard = (video: IslamicTubeVideo, idx: number, showCoachOnSubscribe = false) => {
    const thumbFailed = Boolean(failedThumbs[video.id]);
    const subscribed = isSubscribed(video.channelId);
    const subChannelMatch = isSubscribed(video.channelId);
    return (
      <article
        key={video.id}
        className="ui-panel rounded-3xl overflow-hidden flex flex-col justify-between transition-all hover:border-[var(--color-primary)]/60 group"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => handlePlayVideo(video)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handlePlayVideo(video);
            }
          }}
          className="cursor-pointer flex flex-col"
        >
          <div className="relative aspect-video w-full bg-gradient-to-br from-[#0d241b] via-[#133226] to-[#0a1913] overflow-hidden flex items-center justify-center">
            {!thumbFailed && isSafeYouTubeId(video.id) ? (
              <img
                src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                alt={video.title}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedThumbs((prev) => ({ ...prev, [video.id]: true }))
                }
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 text-[var(--color-secondary)] px-4 text-center">
                <BookOpen size={28} />
                <span className="font-quran text-base font-bold line-clamp-1">
                  {video.surahHint || video.channelTitle || t.appName}
                </span>
              </div>
            )}

            {/* Priority / New / Live / Podcast badges */}
            <div className="absolute top-2 start-2 flex flex-wrap items-center gap-1">
              {video.isLive && (
                <span className="px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[10px] font-bold flex items-center gap-1 shadow">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  {video.durationLabel}
                </span>
              )}
              {video.category === 'quran' && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary)]/90 text-[var(--color-surface)] text-[10px] font-bold shadow">
                  {t.tubeQuranPriorityBadge}
                </span>
              )}
              {video.category === 'podcast' && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/90 text-[var(--color-surface)] text-[10px] font-bold shadow">
                  {t.tubePodcastBadge}
                </span>
              )}
              {video.isNew && !video.isLive && (
                <span className="px-2 py-0.5 rounded-full bg-black/75 text-[var(--color-secondary)] border border-[var(--color-secondary)]/45 text-[10px] font-bold">
                  {t.tubeNewBadge}
                </span>
              )}
              {subChannelMatch && (
                <span className="px-2 py-0.5 rounded-full bg-black/75 text-[var(--color-primary)] text-[10px] font-bold">
                  {t.tubeSubBadge}
                </span>
              )}
            </div>

            {!video.isLive && (
              <span className="absolute bottom-2 end-2 px-2.5 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold tabular-nums">
                {video.durationLabel}
              </span>
            )}
          </div>

          <div className="p-3.5 pb-2 flex items-start gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openChannelPage(video.channelId, video.channelTitle, video.id);
              }}
              aria-label={video.channelTitle}
              className="w-9 h-9 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-xs flex items-center justify-center shrink-0 shadow cursor-pointer hover:scale-105 transition-transform overflow-hidden"
            >
              {sanitizeYouTubeImageUrl(video.channelAvatar) ? (
                <img
                  src={sanitizeYouTubeImageUrl(video.channelAvatar)}
                  alt={video.channelTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                getChannelInitial(video.channelTitle)
              )}
            </button>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] line-clamp-2 leading-snug">
                {video.title}
              </h3>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openChannelPage(video.channelId, video.channelTitle, video.id);
                }}
                className="block text-start text-[11px] text-[var(--color-primary)] hover:underline font-semibold truncate max-w-full cursor-pointer"
              >
                {video.channelTitle}
              </button>
              <p className="text-[10px] text-[var(--color-on-surface-variant)] truncate">
                {video.viewsLabel} · {video.publishedLabel}
              </p>
            </div>
          </div>
        </div>

        <div className="px-3.5 pb-3.5 pt-1 flex items-center justify-between gap-1.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePlayVideo(video)}
              className="min-h-[34px] px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:brightness-110"
            >
              <Play size={12} />
              <span>{isRtl ? 'تشغيل' : 'Watch'}</span>
            </button>
            <button
              type="button"
              onClick={() => toggleReaction(video.id, 'like', video)}
              className={cn(
                'min-h-[34px] px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer tabular-nums transition-colors',
                reactions[video.id] === 'like'
                  ? 'bg-[var(--color-primary-dim)]/50 text-[var(--color-primary)] border border-[var(--color-primary)]/45'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
              )}
            >
              <ThumbsUp size={12} />
              <span>{getDisplayLikeCount(video.id, video.likesCount || 1500)}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveOffline(video)}
              disabled={Boolean(savingOfflineIds[video.id])}
              title={isSavedOffline(video.id) ? t.tubeSavedOfflineBadge : t.tubeSaveOfflineBtn}
              aria-label={isSavedOffline(video.id) ? t.tubeSavedOfflineBadge : t.tubeSaveOfflineBtn}
              className={cn(
                'min-h-[34px] px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors',
                isSavedOffline(video.id)
                  ? 'bg-[var(--color-primary-dim)]/45 text-[var(--color-primary)] border border-[var(--color-primary)]/45'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)]'
              )}
            >
              {savingOfflineIds[video.id] ? (
                <Loader2 size={12} className="animate-spin" />
              ) : isSavedOffline(video.id) ? (
                <Check size={12} />
              ) : (
                <Download size={12} />
              )}
            </button>
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id={showCoachOnSubscribe && idx === 0 ? 'tube-subscribe' : undefined}
              onClick={() => toggleSubscribeMeta(video)}
              className={cn(
                'min-h-[34px] px-3 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors',
                subscribed
                  ? 'bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] border border-[var(--color-secondary)]/45'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)]'
              )}
            >
              {subscribed ? <BookmarkCheck size={12} /> : <BookmarkPlus size={12} />}
              <span>{subscribed ? t.tubeSubscribedBtn : t.tubeSubscribeBtn}</span>
            </button>
            {showCoachOnSubscribe && idx === 0 && <HelpTrigger id="tube-subscribe" />}
          </div>
        </div>
      </article>
    );
  };

  const renderPostCard = (post: IslamicTubePost) => {
    const liked = reactions[post.id] === 'like';
    const disliked = reactions[post.id] === 'dislike';
    const subscribed = isSubscribed(post.channelId);
    const safeAvatar = sanitizeYouTubeImageUrl(post.channelAvatar);
    const safePostImage = sanitizeYouTubeImageUrl(post.imageUrl);

    return (
      <article
        key={post.id}
        className="ui-panel rounded-3xl p-4 sm:p-5 space-y-3 border border-[var(--glass-border)]/70 flex flex-col justify-between"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                openChannelPage(post.channelId, post.channelTitle, post.attachedVideo?.id || '')
              }
              className="flex items-center gap-2.5 min-w-0 text-start cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                {safeAvatar ? (
                  <img
                    src={safeAvatar}
                    alt={post.channelTitle}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getChannelInitial(post.channelTitle)
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] group-hover:text-[var(--color-primary)] truncate">
                  {post.channelTitle}
                </div>
                <div className="text-[11px] text-[var(--color-on-surface-variant)] flex flex-wrap items-center gap-1.5">
                  <span>{post.publishedLabel}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-dim)]/25 text-[var(--color-primary)] text-[10px] font-bold">
                    {t.tubePostsRealBadge}
                  </span>
                  {post.isNew && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-[10px] font-bold">
                      {t.tubeNewBadge}
                    </span>
                  )}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                toggleSubscribeMeta({
                  channelId: post.channelId,
                  channelTitle: post.channelTitle,
                  speakerGender: post.speakerGender,
                  category: 'islamic',
                  sampleVideoId: post.attachedVideo?.id,
                })
              }
              className={cn(
                'min-h-[34px] px-3 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0',
                subscribed
                  ? 'bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] border border-[var(--color-secondary)]/45'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)]'
              )}
            >
              {subscribed ? <BookmarkCheck size={13} /> : <BookmarkPlus size={13} />}
              <span>{subscribed ? t.tubeSubscribedBtn : t.tubeSubscribeBtn}</span>
            </button>
          </div>

          {post.title && (
            <h3 dir="auto" className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
              {post.title}
            </h3>
          )}
          {post.body && post.body !== post.title && (
            <p
              dir="auto"
              className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] leading-relaxed whitespace-pre-line"
            >
              {post.body}
            </p>
          )}

          {post.verseRef && (
            <div
              className="p-3 rounded-2xl bg-[var(--color-primary-dim)]/18 border border-[var(--color-primary)]/35 font-quran text-base sm:text-lg text-[var(--color-primary)] leading-loose text-center"
              dir="rtl"
            >
              {post.verseRef}
            </div>
          )}

          {safePostImage && (
            <div className="rounded-2xl overflow-hidden bg-black/25 border border-[var(--glass-border)]/45 max-h-72">
              <img
                src={safePostImage}
                alt={post.title || post.channelTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover max-h-72"
              />
            </div>
          )}

          {Array.isArray(post.pollOptions) && post.pollOptions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {post.pollOptions.map((opt, oIdx) => (
                <div
                  key={oIdx}
                  className="px-3 py-2 rounded-xl liquid-inner-card text-xs font-semibold text-[var(--color-on-surface)]"
                >
                  {opt}
                </div>
              ))}
            </div>
          )}

          {post.attachedVideo && isSafeYouTubeId(post.attachedVideo.id) && (
            <button
              type="button"
              onClick={() => handlePlayVideo(post.attachedVideo!)}
              className="w-full liquid-inner-card rounded-2xl p-2.5 flex items-center gap-3 text-start cursor-pointer hover:border-[var(--color-primary)] transition-colors"
            >
              <div className="w-24 aspect-video rounded-xl overflow-hidden bg-black relative shrink-0">
                <img
                  src={`https://i.ytimg.com/vi/${post.attachedVideo.id}/hqdefault.jpg`}
                  alt={post.attachedVideo.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                  <Play size={16} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--color-on-surface)] line-clamp-2">
                  {post.attachedVideo.title}
                </p>
                <span className="text-[11px] font-bold text-[var(--color-primary)] mt-0.5 inline-block">
                  {t.tubeWatchAttachedVideoBtn}
                </span>
              </div>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border)]/45">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleReaction(post.id, 'like')}
              className={cn(
                'min-h-[36px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer tabular-nums transition-colors',
                liked
                  ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                  : 'liquid-inner-card text-[var(--color-on-surface)]'
              )}
            >
              <ThumbsUp size={14} />
              <span>{getDisplayLikeCount(post.id, post.likesCount)}</span>
            </button>
            <button
              type="button"
              onClick={() => toggleReaction(post.id, 'dislike')}
              aria-label={t.tubeDislikeBtn}
              className={cn(
                'min-h-[36px] px-3 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors',
                disliked
                  ? 'bg-[var(--color-error-dim)]/45 text-[var(--color-error)] border border-[var(--color-error)]/45'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
              )}
            >
              <ThumbsDown size={14} />
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleShareItem(
                `${post.title}\n${post.body}`,
                post.attachedVideo?.id
              )
            }
            className="min-h-[36px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] hover:text-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 size={14} />
            <span>{t.tubeShareBtn}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div
      className="w-full max-w-6xl mx-auto pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6 lg:px-8 space-y-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Share Feedback Toast */}
      {shareToast && (
        <div className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full ui-panel border border-[var(--color-primary)] text-xs font-bold text-[var(--color-primary)] shadow-2xl">
          {shareToast}
        </div>
      )}

      {/* YouTube-Style Islamic Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] flex items-center justify-center shadow-md shrink-0">
            <Tv size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={16} className="text-[var(--color-primary)] shrink-0" />
              <h1 className="text-lg sm:text-xl font-bold text-[var(--color-secondary)] font-quran truncate">
                {t.tubeTitle}
              </h1>
            </div>
            <p className="text-[11px] sm:text-xs text-[var(--color-on-surface-variant)] truncate">
              {t.tubeSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setChFeedback(null);
              setShowChannelStudio(true);
            }}
            className="min-h-[40px] px-3.5 rounded-full liquid-glass-pill text-xs font-bold text-[var(--color-secondary)] hover:border-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <Tv size={15} className="shrink-0" />
            <span>{t.tubeMyChannelBtn}</span>
          </button>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id="tube-publish"
              onClick={() => {
                setPubError(null);
                setPubSuccess(null);
                setShowPublishModal(true);
              }}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-sm"
            >
              <PlusCircle size={15} className="shrink-0" />
              <span>{t.tubePublishBtn}</span>
            </button>
            <HelpTrigger id="tube-publish" />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id="tube-notifications"
              onClick={() => {
                const next = !showNotifDrawer;
                setShowNotifDrawer(next);
                if (next) void fetchSubscriptionNotifications();
              }}
              className="min-h-[40px] px-3.5 rounded-full liquid-glass-pill text-xs font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer relative"
            >
              <Bell size={15} className="text-[var(--color-secondary)] shrink-0" />
              <span>{t.tubeNotificationsBtn}</span>
              {subscriptionNotifications.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] font-bold tabular-nums">
                  {subscriptionNotifications.length}
                </span>
              )}
            </button>
            <HelpTrigger id="tube-notifications" />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-coach-id="tube-visibility"
              onClick={() => {
                updateSettings({ showIslamicTubeTab: false });
                onHiddenExit();
              }}
              className="min-h-[40px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] flex items-center gap-1.5 cursor-pointer"
            >
              <EyeOff size={14} className="shrink-0" />
              <span>{t.tubeHideSectionBtn}</span>
            </button>
            <HelpTrigger id="tube-visibility" />
          </div>
        </div>
      </header>

      {/* MY ISLAMIC CREATOR CHANNEL STUDIO MODAL */}
      {showChannelStudio && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="ui-panel rounded-3xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 border border-[var(--color-primary)]/50 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-primary)] flex items-center gap-2">
                  <Tv size={18} />
                  <span>{t.tubeChannelStudioTitle}</span>
                </h2>
                <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                  {t.tubeChannelStudioSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowChannelStudio(false)}
                className="p-2 rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {!user ? (
              <div className="p-4 rounded-2xl border border-[var(--color-surface-variant)] bg-[var(--color-surface)]/70 space-y-3 text-center">
                <p className="text-xs sm:text-sm text-[var(--color-on-surface)]">
                  {t.tubeChannelSignInPrompt}
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle().catch(() => {})}
                  className="min-h-[42px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {t.googleSignInBtn}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={chTitle}
                    onChange={(e) => setChTitle(e.target.value)}
                    placeholder={isRtl ? 'اسم قناتك الإسلامية' : 'Channel Title'}
                    className="min-h-[42px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm text-[var(--color-on-surface)] outline-none"
                  />
                  <input
                    type="text"
                    value={chHandle}
                    onChange={(e) => setChHandle(e.target.value)}
                    placeholder="@handle"
                    className="min-h-[42px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm text-[var(--color-on-surface)] outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={chCountry}
                    onChange={(e) => setChCountry(e.target.value)}
                    placeholder={isRtl ? 'الدولة (اختياري)' : 'Country (optional)'}
                    className="min-h-[42px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm text-[var(--color-on-surface)] outline-none"
                  />
                  <select
                    value={chGender}
                    onChange={(e) => setChGender(e.target.value === 'female' ? 'female' : 'male')}
                    className="min-h-[42px] px-3 rounded-xl liquid-inner-card text-xs sm:text-sm text-[var(--color-on-surface)] outline-none"
                  >
                    <option value="male">{isRtl ? 'محتوى بصوت رجالي' : 'Male Speaker'}</option>
                    <option value="female">{isRtl ? 'محتوى بصوت نسائي' : 'Female Speaker'}</option>
                  </select>
                </div>

                <textarea
                  value={chBio}
                  onChange={(e) => setChBio(e.target.value)}
                  rows={2}
                  placeholder={isRtl ? 'نبذة عن رسالتك القرآنية والإسلامية...' : 'Describe your Quranic & Islamic channel...'}
                  className="w-full p-3 rounded-xl liquid-inner-card text-xs sm:text-sm text-[var(--color-on-surface)] outline-none"
                />

                {chFeedback && (
                  <p className="text-xs font-bold text-[var(--color-primary)]">{chFeedback}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={chSaving || !chTitle.trim()}
                    onClick={async () => {
                      setChSaving(true);
                      setChFeedback(null);
                      try {
                        const saved = await upsertMyChannel({
                          channelTitle: chTitle.trim(),
                          handle: chHandle.trim() || `rattil_${user.uid.slice(0, 6)}`,
                          bio: chBio.trim(),
                          country: chCountry.trim(),
                          speakerGender: chGender,
                          defaultCategory: chCategory,
                        });
                        setChFeedback(
                          isRtl
                            ? `تم حفظ قناتك (${saved.channelTitle}) سحابياً بنجاح!`
                            : `Channel (${saved.channelTitle}) saved to cloud!`
                        );
                      } catch {
                        setChFeedback(
                          isRtl ? 'تعذر حفظ القناة حالياً.' : 'Failed to save channel right now.'
                        );
                      } finally {
                        setChSaving(false);
                      }
                    }}
                    className="min-h-[42px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {chSaving ? t.loading : t.tubeSaveChannelBtn}
                  </button>

                  {myCloudChannel && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowChannelStudio(false);
                        openChannelPage(myCloudChannel.channelId, myCloudChannel.channelTitle);
                      }}
                      className="min-h-[42px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-secondary)] cursor-pointer"
                    >
                      {isRtl ? 'عرض صفحتي' : 'View My Channel'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ISLAMIC PUBLISHING MODAL (Long Video / Shorts / Community Post with AI Supervisor) */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="ui-panel rounded-3xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 border border-[var(--color-primary)]/50 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-primary)] flex items-center gap-2">
                  <ShieldCheck size={18} />
                  <span>{t.tubePublishTitle}</span>
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
                  {t.tubePublishSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="w-9 h-9 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Type Selector */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['long', t.tubePublishTypeLong, Video],
                  ['short', t.tubePublishTypeShort, Film],
                  ['post', t.tubePublishTypePost, FileText],
                ] as const
              ).map(([k, lbl, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setPubType(k);
                    setPubError(null);
                  }}
                  className={cn(
                    'min-h-[40px] px-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border transition-colors',
                    pubType === k
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  <Icon size={14} />
                  <span>{lbl}</span>
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-[var(--color-on-surface)] mb-1">
                  {t.tubePublishTitleLabel}
                </label>
                <input
                  type="text"
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder={isRtl ? 'مثال: تلاوة سورة الكهف أو فائدة قرآنية' : 'e.g. Surah Al-Kahf recitation or Quranic reflection'}
                  className="w-full min-h-[42px] liquid-inner-card rounded-2xl px-3.5 text-xs sm:text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-on-surface)] mb-1">
                  {t.tubePublishBodyLabel}
                </label>
                <textarea
                  rows={3}
                  value={pubBody}
                  onChange={(e) => setPubBody(e.target.value)}
                  placeholder={isRtl ? 'اكتب الآيات أو التفسير أو الفائدة الشرعية...' : 'Write the verses, Tafsir, or Islamic note...'}
                  className="w-full liquid-inner-card rounded-2xl p-3 text-xs sm:text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)] resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={pubAuthor}
                  onChange={(e) => setPubAuthor(e.target.value)}
                  placeholder={isRtl ? 'اسم القارئ أو الناشر (اختياري)' : 'Speaker / Publisher name (optional)'}
                  className="w-full min-h-[40px] liquid-inner-card rounded-2xl px-3.5 text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['male', isRtl ? 'صوت ذكر' : 'Male'],
                      ['female', isRtl ? 'صوت أنثى' : 'Female'],
                    ] as const
                  ).map(([gKey, gTxt]) => (
                    <button
                      key={gKey}
                      type="button"
                      onClick={() => setPubGender(gKey)}
                      className={cn(
                        'min-h-[40px] rounded-2xl text-xs font-bold cursor-pointer border',
                        pubGender === gKey
                          ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18 text-[var(--color-secondary)]'
                          : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {gTxt}
                    </button>
                  ))}
                </div>
              </div>

              {/* File upload & Live Record controls */}
              <div className="p-3 rounded-2xl liquid-inner-card space-y-2.5">
                <p className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                  {t.tubePublishFileLabel}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[38px] px-3.5 rounded-full bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] border border-[var(--color-secondary)]/45 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload size={14} />
                    <span>{isRtl ? 'اختيار ملف' : 'Choose File'}</span>
                    <input
                      type="file"
                      accept={pubType === 'post' ? 'image/png,image/jpeg,image/webp' : 'video/mp4,video/webm'}
                      onChange={(e) => handlePublishFileChange(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>

                  {(pubType === 'long' || pubType === 'short') && (
                    <button
                      type="button"
                      onClick={() => void handleToggleCameraRecord()}
                      className={cn(
                        'min-h-[38px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer',
                        isRecordingMedia
                          ? 'bg-red-600 text-white'
                          : 'bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)] border border-[var(--color-primary)]/45'
                      )}
                    >
                      {isRecordingMedia ? <Square size={13} /> : <Video size={14} />}
                      <span>{isRecordingMedia ? t.tubePublishStopRecordBtn : t.tubePublishRecordBtn}</span>
                    </button>
                  )}
                </div>

                {isRecordingMedia && (
                  <video
                    ref={liveCameraPreviewRef}
                    muted
                    autoPlay
                    playsInline
                    className="w-full max-h-48 rounded-xl bg-black object-cover"
                  />
                )}

                {!isRecordingMedia && pubPreviewUrl && (
                  pubType === 'post' ? (
                    <img
                      src={pubPreviewUrl}
                      alt="Preview"
                      className="w-full max-h-48 rounded-xl object-cover"
                    />
                  ) : (
                    <video
                      src={pubPreviewUrl}
                      controls
                      playsInline
                      className="w-full max-h-48 rounded-xl bg-black"
                    />
                  )
                )}
              </div>
            </div>

            {pubError && (
              <div className="p-3 rounded-2xl bg-[var(--color-error-dim)]/30 border border-[var(--color-error)]/45 text-xs text-[var(--color-error)] font-semibold flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{pubError}</span>
              </div>
            )}

            {pubSuccess && (
              <div className="p-3 rounded-2xl bg-[var(--color-primary-dim)]/30 border border-[var(--color-primary)]/50 text-xs text-[var(--color-primary)] font-bold flex items-center gap-2">
                <ShieldCheck size={16} className="shrink-0" />
                <span>{pubSuccess}</span>
              </div>
            )}

            <button
              type="button"
              disabled={pubSubmitting || isRecordingMedia}
              onClick={() => void handlePublishSubmit()}
              className="w-full min-h-[44px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {pubSubmitting && <Loader2 size={16} className="animate-spin" />}
              <span>{pubSubmitting ? t.tubePublishCheckingAi : t.tubePublishSubmitBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* Local Islamic-Only Subscription Notification Drawer */}
      {showNotifDrawer && (
        <section className="ui-panel rounded-3xl p-4 space-y-2.5 border border-[var(--color-secondary)]/45">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-[var(--color-secondary)] flex items-center gap-1.5">
              <Bell size={15} />
              <span>{t.tubeNotificationsTitle}</span>
            </span>
            <div className="flex items-center gap-2">
              {subscriptionNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="min-h-[32px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck size={14} />
                  <span>{t.tubeNotificationsMarkReadBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifDrawer(false)}
                className="w-8 h-8 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[var(--color-on-surface-variant)] flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[var(--color-primary)] shrink-0" />
            <span>{t.tubeNotificationsIslamicOnlyHint}</span>
          </p>

          {notificationsLoading && subscriptionNotifications.length === 0 ? (
            <div className="flex items-center gap-2 py-3 text-xs text-[var(--color-on-surface-variant)]">
              <Loader2 size={15} className="animate-spin text-[var(--color-primary)]" />
              <span>{t.tubeLoadingChannel}</span>
            </div>
          ) : subscriptionNotifications.length === 0 ? (
            <p className="text-xs text-[var(--color-on-surface-variant)] flex items-center gap-2 py-2">
              <BellOff size={15} className="shrink-0 opacity-70" />
              <span>{t.tubeNotificationsEmpty}</span>
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {subscriptionNotifications.map((vid) => (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => {
                    setShowNotifDrawer(false);
                    handlePlayVideo(vid);
                  }}
                  className="liquid-inner-card rounded-2xl p-2.5 text-start flex items-center justify-between gap-2.5 hover:border-[var(--color-primary)] cursor-pointer"
                >
                  <div className="w-16 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                    <img
                      src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[var(--color-on-surface)] line-clamp-2 leading-snug">
                      {vid.title}
                    </div>
                    <div className="text-[10px] text-[var(--color-primary)] mt-0.5 truncate">
                      {vid.channelTitle} · {vid.durationLabel}
                    </div>
                  </div>
                  <Play size={16} className="text-[var(--color-primary)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search Bar, Quick Chips, YouTube Navigation Tabs & Speaker Gender Filter */}
      <section className="ui-panel rounded-3xl p-3.5 sm:p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveChannelId(null);
            setSelectedVideo(null);
            setActiveQuery(searchInput.trim());
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <div className="flex-1 min-w-[200px] flex items-center gap-1.5">
            <input
              data-coach-id="tube-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t.tubeSearchPlaceholder}
              className="flex-1 min-w-0 min-h-[44px] liquid-inner-card rounded-full px-4 text-xs sm:text-sm text-[var(--color-on-surface)] placeholder:text-[var(--color-on-surface-variant)] outline-none focus:border-[var(--color-primary)]"
            />
            <HelpTrigger id="tube-search" />
          </div>
          {activeQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setActiveQuery('');
                setRejectedReason(null);
              }}
              className="min-h-[44px] px-3 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110 shrink-0"
          >
            <Search size={15} />
            <span>{t.tubeSearchBtn}</span>
          </button>
        </form>

        {/* Quick Quran-First Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
          {quickChips.map((chip) => (
            <button
              key={chip.q}
              type="button"
              onClick={() => {
                setActiveChannelId(null);
                setSelectedVideo(null);
                setSearchInput(chip.q);
                setActiveQuery(chip.q);
              }}
              className="shrink-0 min-h-[32px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Feed Section Tabs + Gender Filter & Vocal Nasheeds Selector */}
        <div className="flex flex-col gap-3 pt-2 border-t border-[var(--glass-border)]/45">
          <div data-coach-id="tube-tabs" className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
            {(
              [
                { id: 'quran', label: t.tubeTabQuran, icon: Home },
                { id: 'shorts', label: t.tubeTabShorts, icon: Film },
                { id: 'podcasts', label: t.tubeTabPodcasts, icon: Mic },
                { id: 'posts', label: t.tubeTabPosts, icon: FileText },
                { id: 'live', label: t.tubeTabLive, icon: Radio },
                { id: 'subscriptions', label: t.tubeTabSubscriptions, icon: Sparkles },
                { id: 'history', label: t.tubeTabHistory, icon: Clock },
                { id: 'liked', label: t.tubeTabLiked, icon: Heart },
                { id: 'downloads', label: t.tubeTabDownloads, icon: Download },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFeedTab(id);
                  setSelectedVideo(null);
                  setActiveChannelId(null);
                }}
                className={cn(
                  'min-h-[38px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors',
                  feedTab === id && !activeChannelId && !selectedVideo
                    ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                    : 'liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
                )}
              >
                <Icon size={14} />
                <span>{label}</span>
                {id === 'downloads' && offlineEntries.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-black/20 text-[10px] tabular-nums">
                    {offlineEntries.length}
                  </span>
                )}
              </button>
            ))}
            <HelpTrigger id="tube-tabs" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div data-coach-id="tube-gender" className="flex flex-wrap items-center gap-1.5 shrink-0">
              <Users size={14} className="text-[var(--color-secondary)] shrink-0" />
              {(
                [
                  ['male', t.tubeGenderMale],
                  ['female', t.tubeGenderFemale],
                  ['all', t.tubeGenderAll],
                ] as const
              ).map(([gVal, gLabel]) => (
                <button
                  key={gVal}
                  type="button"
                  onClick={() => updateSettings({ tubeGenderFilter: gVal })}
                  className={cn(
                    'min-h-[34px] px-3 rounded-full border text-[11px] font-bold cursor-pointer transition-colors',
                    tubeGenderFilter === gVal
                      ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/18 text-[var(--color-secondary)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {gLabel}
                </button>
              ))}
              <HelpTrigger id="tube-gender" />
            </div>

            <button
              type="button"
              onClick={() => updateSettings({ tubeIncludeNasheeds: !tubeIncludeNasheeds })}
              className={cn(
                'min-h-[34px] px-3.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors',
                tubeIncludeNasheeds
                  ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary-dim)]/28 text-[var(--color-primary)]'
                  : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
              )}
            >
              <Music size={13} />
              <span>{t.tubeIncludeNasheedsLabel}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Rejection Alert for Disallowed / Non-Islamic Search */}
      {rejectedReason && (
        <div className="ui-panel rounded-3xl p-4 border border-[var(--color-error)]/55 flex items-start gap-3">
          <AlertTriangle size={20} className="text-[var(--color-error)] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-[var(--color-error)]">
              {t.tubeSearchRejectedTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] mt-0.5">
              {rejectedReason}
            </p>
          </div>
        </div>
      )}

      {/* Female Preference Fallback Notice */}
      {femaleFallbackNotice && !rejectedReason && (
        <div className="p-3 rounded-3xl bg-[var(--color-secondary)]/14 border border-[var(--color-secondary)]/45 text-xs sm:text-sm text-[var(--color-secondary)] font-semibold">
          {t.tubeFemaleFallbackNotice}
        </div>
      )}

      {/* CHANNEL PAGE VIEW */}
      {activeChannelId && channelProfile && !rejectedReason && (
        <section className="space-y-4">
          <div className="ui-panel rounded-3xl overflow-hidden border border-[var(--color-primary)]/45">
            <div className="h-24 sm:h-32 bg-gradient-to-r from-[var(--color-primary)]/35 via-[var(--color-secondary)]/25 to-[var(--color-primary)]/30 flex items-start justify-between p-4">
              <button
                type="button"
                onClick={() => setActiveChannelId(null)}
                className="min-h-[36px] px-3.5 rounded-full bg-black/55 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-black/75"
              >
                {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                <span>{t.tubeBackFromChannelBtn}</span>
              </button>
            </div>

            <div className="p-4 sm:p-6 -mt-8 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-3.5 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] border-4 border-[var(--color-surface)] flex items-center justify-center text-xl sm:text-2xl font-bold shadow-xl shrink-0 overflow-hidden">
                  {sanitizeYouTubeImageUrl(channelProfile.channelAvatar) ? (
                    <img
                      src={sanitizeYouTubeImageUrl(channelProfile.channelAvatar)}
                      alt={channelProfile.channelTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getChannelInitial(channelProfile.channelTitle)
                  )}
                </div>
                <div className="min-w-0 pb-1">
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--color-on-surface)] truncate">
                    {channelProfile.channelTitle}
                  </h2>
                  <p className="text-xs text-[var(--color-on-surface-variant)]">
                    {channelLoading
                      ? t.tubeLoadingChannel
                      : `${channelProfile.longVideos.length + channelProfile.podcasts.length} ${t.tubeChannelVideosTab} · ${channelProfile.shorts.length} ${t.tubeChannelShortsTab} · ${channelProfile.playlists.length} ${t.tubeChannelPlaylistsTab}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  toggleSubscribeMeta({
                    channelId: channelProfile.channelId,
                    channelTitle: channelProfile.channelTitle,
                    speakerGender: channelProfile.speakerGender,
                    category: channelProfile.category,
                    sampleVideoId:
                      channelProfile.longVideos[0]?.id ||
                      channelProfile.shorts[0]?.id ||
                      channelProfile.podcasts[0]?.id,
                  })
                }
                className={cn(
                  'min-h-[42px] px-5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shrink-0',
                  isSubscribed(channelProfile.channelId)
                    ? 'bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] border border-[var(--color-primary)]'
                    : 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                )}
              >
                {isSubscribed(channelProfile.channelId) ? (
                  <BookmarkCheck size={15} />
                ) : (
                  <BookmarkPlus size={15} />
                )}
                <span>
                  {isSubscribed(channelProfile.channelId)
                    ? t.tubeSubscribedBtn
                    : t.tubeSubscribeBtn}
                </span>
              </button>
            </div>

            <div className="px-4 sm:px-6 pb-4 flex items-center gap-1.5 overflow-x-auto hide-scrollbar border-t border-[var(--glass-border)]/40 pt-3">
              {(
                [
                  ['videos', t.tubeChannelVideosTab],
                  ['shorts', t.tubeChannelShortsTab],
                  ['live', t.tubeChannelLiveTab],
                  ['playlists', t.tubeChannelPlaylistsTab],
                  ['podcasts', t.tubeChannelPodcastsTab],
                  ['posts', t.tubeChannelPostsTab],
                ] as const
              ).map(([tabKey, tabLabel]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => {
                    setChannelTab(tabKey);
                    if (tabKey !== 'playlists') setActivePlaylist(null);
                  }}
                  className={cn(
                    'min-h-[36px] px-4 rounded-full text-xs font-bold cursor-pointer whitespace-nowrap',
                    channelTab === tabKey
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                  )}
                >
                  {tabLabel}
                </button>
              ))}
            </div>
          </div>

          {!channelLoading && channelProfile.hasHiddenNonIslamic && (
            <div className="p-3 rounded-3xl bg-[var(--color-primary-dim)]/18 border border-[var(--color-primary)]/40 text-xs sm:text-sm text-[var(--color-primary)] font-semibold flex items-center gap-2">
              <ShieldCheck size={16} className="shrink-0" />
              <span>{t.tubeChannelNoIslamicVideosNotice}</span>
            </div>
          )}

          {channelLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="ui-panel rounded-3xl h-60 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {channelTab === 'videos' &&
                (channelProfile.longVideos.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {channelProfile.longVideos.map((v, idx) => renderVideoCard(v, idx))}
                    </div>
                    {channelProfile.nextVideosToken && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => void handleLoadMoreChannelVideos()}
                          disabled={loadingMoreChannelVideos}
                          className="min-h-[42px] px-6 rounded-full liquid-glass-pill text-xs sm:text-sm font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] flex items-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {loadingMoreChannelVideos && <Loader2 size={15} className="animate-spin" />}
                          <span>{t.tubeChannelLoadMoreBtn}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}

              {channelTab === 'shorts' &&
                (channelProfile.shorts.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {channelProfile.shorts.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handlePlayVideo(s)}
                        className="ui-panel rounded-3xl overflow-hidden text-start cursor-pointer hover:border-[var(--color-primary)]"
                      >
                        <div className="aspect-[9/16] bg-black relative">
                          <img
                            src={`https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`}
                            alt={s.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold">
                            {s.durationLabel}
                          </span>
                        </div>
                        <div className="p-3">
                          <p className="text-xs font-bold text-[var(--color-on-surface)] line-clamp-2">
                            {s.title}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}

              {channelTab === 'live' &&
                (channelProfile.liveStreams.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {channelProfile.liveStreams.map((v, idx) => renderVideoCard(v, idx))}
                  </div>
                ))}

              {channelTab === 'playlists' &&
                (activePlaylist ? (
                  <div className="space-y-3">
                    <div className="ui-panel rounded-3xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ListVideo size={17} className="text-[var(--color-primary)] shrink-0" />
                        <h3 className="text-sm font-bold text-[var(--color-on-surface)] truncate">
                          {activePlaylist.playlist.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActivePlaylist(null)}
                        className="min-h-[34px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
                      >
                        {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                        <span>{t.tubeBackToPlaylistsBtn}</span>
                      </button>
                    </div>

                    {activePlaylist.loading ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {Array.from({ length: 3 }).map((_, idx) => (
                          <div key={idx} className="ui-panel rounded-3xl h-56 animate-pulse" />
                        ))}
                      </div>
                    ) : activePlaylist.items.length === 0 ? (
                      <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                        {t.tubeChannelEmptyTab}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {activePlaylist.items.map((v, idx) => renderVideoCard(v, idx))}
                      </div>
                    )}
                  </div>
                ) : channelProfile.playlists.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {channelProfile.playlists.map((pl) => {
                      const safeThumb = sanitizeYouTubeImageUrl(pl.thumbnailUrl);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => void handleOpenChannelPlaylist(pl)}
                          className="ui-panel rounded-3xl overflow-hidden text-start cursor-pointer hover:border-[var(--color-primary)]/70 flex flex-col justify-between group"
                        >
                          <div className="relative aspect-video w-full bg-gradient-to-br from-[#0d241b] via-[#133226] to-[#0a1913] overflow-hidden flex items-center justify-center">
                            {safeThumb ? (
                              <img
                                src={safeThumb}
                                alt={pl.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              />
                            ) : (
                              <ListVideo size={32} className="text-[var(--color-secondary)]" />
                            )}
                            {pl.videoCountLabel && (
                              <span className="absolute bottom-2 end-2 px-2.5 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold flex items-center gap-1">
                                <ListVideo size={11} />
                                <span>{pl.videoCountLabel}</span>
                              </span>
                            )}
                          </div>
                          <div className="p-3.5 space-y-1.5">
                            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] line-clamp-2">
                              {pl.title}
                            </h3>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-primary)]">
                              <Play size={12} />
                              <span>{t.tubeOpenPlaylistBtn}</span>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}

              {channelTab === 'podcasts' &&
                (channelProfile.podcasts.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {channelProfile.podcasts.map((v, idx) => renderVideoCard(v, idx))}
                  </div>
                ))}

              {channelTab === 'posts' &&
                (channelProfile.posts.length === 0 ? (
                  <p className="ui-panel rounded-3xl p-6 text-center text-xs text-[var(--color-on-surface-variant)]">
                    {t.tubeChannelEmptyTab}
                  </p>
                ) : (
                  <div className="space-y-3">{channelProfile.posts.map(renderPostCard)}</div>
                ))}
            </>
          )}
        </section>
      )}

      {/* FULL YOUTUBE-STYLE WATCH PAGE (Long Video / Podcast / Live / Community Video) */}
      {selectedVideo && !activeChannelId && feedTab !== 'shorts' && isPlayableTubeVideo(selectedVideo) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div
            className={cn(
              'ui-panel rounded-3xl overflow-hidden border border-[var(--color-primary)]/50',
              isTheaterExpanded ? 'lg:col-span-12' : 'lg:col-span-8'
            )}
          >
            <div
              ref={playerStageRef}
              className={cn(
                'w-full bg-black relative transition-all flex items-center justify-center',
                isTheaterExpanded ? 'h-[62vh] sm:h-[74vh]' : 'aspect-video'
              )}
            >
              {selectedVideo.isCommunityUpload && isSafeUploadPath(selectedVideo.mediaUrl) ? (
                <video
                  ref={htmlVideoRef}
                  key={selectedVideo.id}
                  src={selectedVideo.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  onPlay={() => setIsWatchPaused(false)}
                  onPause={() => setIsWatchPaused(true)}
                  onEnded={() => setIsWatchPaused(true)}
                  className="w-full h-full object-contain bg-black"
                />
              ) : isWatchPaused ? (
                <div className="w-full h-full relative flex flex-col items-center justify-center gap-3 text-white bg-gradient-to-br from-[#0d241b] to-black p-4">
                  {isSafeYouTubeId(selectedVideo.id) && (
                    <img
                      src={`https://i.ytimg.com/vi/${selectedVideo.id}/hqdefault.jpg`}
                      alt={selectedVideo.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setIsWatchPaused(false)}
                    className="relative z-10 min-h-[48px] px-6 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-2xl hover:brightness-110"
                  >
                    <Play size={18} fill="currentColor" />
                    <span>{t.radioPlayBtn}</span>
                  </button>
                </div>
              ) : (
                <iframe
                  ref={watchIframeRef}
                  key={selectedVideo.id}
                  title={selectedVideo.title}
                  src={buildYouTubeEmbedUrl(selectedVideo.id, true, selectedVideo.isShort)}
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  allowFullScreen
                />
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Top Title & Expand Screen Controls */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedVideo.category === 'quran' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[10px] font-bold">
                        {t.tubeQuranPriorityBadge}
                      </span>
                    )}
                    {selectedVideo.surahHint && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-[10px] font-bold">
                        {selectedVideo.surahHint}
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--color-on-surface-variant)]">
                      {selectedVideo.viewsLabel} · {selectedVideo.durationLabel}
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--color-on-surface)]">
                    {selectedVideo.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedVideo.isCommunityUpload) {
                        if (isWatchPaused) void htmlVideoRef.current?.play().catch(() => {});
                        else htmlVideoRef.current?.pause();
                      } else {
                        setIsWatchPaused((p) => !p);
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-[var(--color-secondary)]/18 border border-[var(--color-secondary)]/45 text-[11px] font-bold text-[var(--color-secondary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    {isWatchPaused ? <Play size={13} /> : <Pause size={13} />}
                    <span>{isWatchPaused ? t.radioPlayBtn : t.radioPauseBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTheaterExpanded((v) => !v)}
                    className="min-h-[36px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    {isTheaterExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    <span>
                      {isTheaterExpanded ? t.tubeShrinkScreenBtn : t.tubeExpandScreenBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleNativeFullscreen()}
                    className="min-h-[36px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-secondary)] hover:border-[var(--color-secondary)] flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 size={13} />
                    <span>{t.tubeFullscreenBtn}</span>
                  </button>
                </div>
              </div>

              {/* Channel Strip (Clickable -> Channel Page) + Subscribe */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-[var(--glass-border)]/50">
                <button
                  type="button"
                  onClick={() =>
                    openChannelPage(
                      selectedVideo.channelId,
                      selectedVideo.channelTitle,
                      selectedVideo.id
                    )
                  }
                  className="flex items-center gap-3 text-start cursor-pointer group min-w-0"
                >
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-sm flex items-center justify-center shrink-0 shadow">
                    {getChannelInitial(selectedVideo.channelTitle)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--color-on-surface)] group-hover:text-[var(--color-primary)] truncate">
                      {selectedVideo.channelTitle}
                    </div>
                    <div className="text-[11px] text-[var(--color-primary)] font-semibold">
                      {t.tubeOpenChannelBtn}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSubscribeMeta(selectedVideo)}
                  className={cn(
                    'min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer',
                    isSubscribed(selectedVideo.channelId)
                      ? 'bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] border border-[var(--color-primary)]'
                      : 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                  )}
                >
                  {isSubscribed(selectedVideo.channelId) ? (
                    <BookmarkCheck size={15} />
                  ) : (
                    <BookmarkPlus size={15} />
                  )}
                  <span>
                    {isSubscribed(selectedVideo.channelId)
                      ? t.tubeSubscribedBtn
                      : t.tubeSubscribeBtn}
                  </span>
                </button>
              </div>

              {/* Action Row: Like (Shows Count), Dislike (NO Count Displayed!), Share, Close */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleReaction(selectedVideo.id, 'like', selectedVideo)}
                    className={cn(
                      'min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer tabular-nums transition-colors',
                      reactions[selectedVideo.id] === 'like'
                        ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    <ThumbsUp size={15} />
                    <span>{t.tubeLikeBtn}</span>
                    <span>· {getDisplayLikeCount(selectedVideo.id, selectedVideo.likesCount || 1500)}</span>
                  </button>

                  {/* Dislike button: NEVER renders dislike count per user requirement */}
                  <button
                    type="button"
                    onClick={() => toggleReaction(selectedVideo.id, 'dislike', selectedVideo)}
                    aria-label={t.tubeDislikeBtn}
                    className={cn(
                      'min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors',
                      reactions[selectedVideo.id] === 'dislike'
                        ? 'bg-[var(--color-error-dim)]/45 text-[var(--color-error)] border border-[var(--color-error)]/45'
                        : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    <ThumbsDown size={15} />
                    <span>{t.tubeDislikeBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(savingOfflineIds[selectedVideo.id])}
                    onClick={() => void handleSaveOffline(selectedVideo)}
                    className={cn(
                      'min-h-[40px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors',
                      isSavedOffline(selectedVideo.id)
                        ? 'bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] border border-[var(--color-primary)]/45'
                        : 'liquid-inner-card text-[var(--color-on-surface)] hover:text-[var(--color-primary)]'
                    )}
                  >
                    {savingOfflineIds[selectedVideo.id] ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : isSavedOffline(selectedVideo.id) ? (
                      <Check size={15} />
                    ) : (
                      <Download size={15} />
                    )}
                    <span>
                      {savingOfflineIds[selectedVideo.id]
                        ? t.tubeSavingOfflineBtn
                        : isSavedOffline(selectedVideo.id)
                        ? t.tubeSavedOfflineBadge
                        : t.tubeSaveOfflineBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareItem(selectedVideo.title, selectedVideo.id)}
                    className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] hover:text-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 size={15} />
                    <span>{t.tubeShareBtn}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedVideo(null);
                    setIsTheaterExpanded(false);
                  }}
                  className="min-h-[40px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
                >
                  {t.tubeClosePlayerBtn}
                </button>
              </div>

              {selectedVideo.description && (
                <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] leading-relaxed p-3 rounded-2xl liquid-inner-card">
                  {selectedVideo.description}
                </p>
              )}
            </div>
          </div>

          {/* Up Next Related Quran & Islamic Videos Column */}
          <aside
            className={cn(
              'ui-panel rounded-3xl p-3.5 space-y-2.5',
              isTheaterExpanded ? 'lg:col-span-12' : 'lg:col-span-4'
            )}
          >
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-secondary)] px-1">
              {t.tubeUpNextTitle}
            </h3>
            <div
              className={cn(
                'grid gap-2.5',
                isTheaterExpanded ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'
              )}
            >
              {upNextVideos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => handlePlayVideo(vid)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePlayVideo(vid);
                    }
                  }}
                  className="liquid-inner-card rounded-2xl p-2 flex items-start gap-2.5 cursor-pointer hover:border-[var(--color-primary)] transition-colors"
                >
                  <div className="w-28 aspect-video rounded-xl overflow-hidden bg-black relative shrink-0 flex items-center justify-center">
                    {!failedThumbs[vid.id] && isSafeYouTubeId(vid.id) ? (
                      <img
                        src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedThumbs((prev) => ({ ...prev, [vid.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--color-secondary)]">
                        <BookOpen size={18} />
                      </div>
                    )}
                    <span className="absolute bottom-1 end-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[9px] font-bold">
                      {vid.durationLabel}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h4 className="text-[11px] sm:text-xs font-bold text-[var(--color-on-surface)] line-clamp-2 leading-snug">
                      {vid.title}
                    </h4>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openChannelPage(vid.channelId, vid.channelTitle, vid.id);
                      }}
                      className="text-[10px] text-[var(--color-primary)] hover:underline font-semibold truncate max-w-full cursor-pointer"
                    >
                      {vid.channelTitle}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </section>
      )}

      {/* VERTICAL SHORTS PLAYER WITH TRUE SWIPE UP/DOWN & ENDLESS FEED */}
      {feedTab === 'shorts' && !activeChannelId && !rejectedReason && (
        <section className="flex flex-col items-center gap-3">
          {/* Auto-Flip Toggle + Swipe Hint Bar */}
          <div className="ui-panel rounded-full px-4 py-2 flex flex-wrap items-center justify-center gap-3 border border-[var(--color-secondary)]/45">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[var(--color-on-surface)]">
              <input
                type="checkbox"
                checked={shortsAutoFlip}
                onChange={(e) => setShortsAutoFlip(e.target.checked)}
                className="accent-[var(--color-primary)] w-4 h-4 cursor-pointer"
              />
              <span>{t.tubeAutoFlipLabel}</span>
            </label>
            <HelpTrigger id="tube-shorts-auto" />
            <span className="text-[11px] font-semibold text-[var(--color-primary)]">
              {t.tubeShortsSwipeHint}
            </span>
          </div>

          {loading ? (
            <div className="ui-panel rounded-3xl w-full max-w-sm aspect-[9/16] max-h-[560px] animate-pulse" />
          ) : activeShort && isPlayableTubeVideo(activeShort) ? (
            <div className="flex items-center justify-center gap-3 w-full max-w-lg">
              {/* Vertical Player Frame with Live Swipe Feedback */}
              <div
                onWheel={handleShortWheel}
                className="ui-panel rounded-3xl p-3 sm:p-4 flex-1 max-w-sm flex flex-col gap-3 border border-[var(--color-secondary)]/50 shadow-2xl overflow-hidden"
              >
                <div
                  style={{
                    transform: swipeDragY ? `translate3d(0, ${swipeDragY}px, 0)` : undefined,
                    transition: swipeDragY === 0 ? 'transform 180ms ease-out' : 'none',
                  }}
                  className="aspect-[9/16] max-h-[560px] w-full rounded-2xl overflow-hidden bg-black relative flex items-center justify-center"
                >
                  {activeShort.isCommunityUpload && isSafeUploadPath(activeShort.mediaUrl) ? (
                    <video
                      ref={shortsHtmlVideoRef}
                      key={activeShort.id}
                      src={activeShort.mediaUrl}
                      controls
                      autoPlay
                      playsInline
                      loop={!shortsAutoFlip}
                      onPlay={() => setIsShortPaused(false)}
                      onPause={() => setIsShortPaused(true)}
                      onEnded={() => {
                        if (shortsAutoFlip) stepShort(1);
                        else setIsShortPaused(true);
                      }}
                      className="w-full h-full object-cover bg-black"
                    />
                  ) : isShortPaused ? (
                    <div className="w-full h-full relative flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0d241b] to-black">
                      {isSafeYouTubeId(activeShort.id) && (
                        <img
                          src={`https://i.ytimg.com/vi/${activeShort.id}/hqdefault.jpg`}
                          alt={activeShort.title}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-35"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setIsShortPaused(false)}
                        className="relative z-30 min-h-[48px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-2xl"
                      >
                        <Play size={18} fill="currentColor" />
                        <span>{t.radioPlayBtn}</span>
                      </button>
                    </div>
                  ) : (
                    <iframe
                      ref={shortsIframeRef}
                      key={activeShort.id}
                      title={activeShort.title}
                      src={buildYouTubeEmbedUrl(activeShort.id, true, true)}
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                      allowFullScreen
                    />
                  )}

                  {/* Swipe Up / Down Capture Layer over Iframe & Upper Video */}
                  <div
                    role="region"
                    aria-label={t.tubeShortsSwipeHint}
                    onTouchStart={handleShortTouchStart}
                    onTouchMove={handleShortTouchMove}
                    onTouchEnd={handleShortTouchEnd}
                    onPointerDown={handleShortPointerDown}
                    onPointerMove={handleShortPointerMove}
                    onPointerUp={handleShortPointerUp}
                    className={cn(
                      'absolute inset-x-0 top-0 z-20 touch-none select-none cursor-grab active:cursor-grabbing',
                      activeShort.isCommunityUpload ? 'bottom-12' : 'bottom-0'
                    )}
                  />

                  {/* Subtle swipe index indicator */}
                  <div className="pointer-events-none absolute top-2.5 end-2.5 z-20 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold tabular-nums flex items-center gap-1">
                    {loadingMoreShorts && <Loader2 size={10} className="animate-spin" />}
                    <span>{shortIndex + 1}</span>
                  </div>
                </div>

                {/* Clickable Channel & Caption */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      openChannelPage(activeShort.channelId, activeShort.channelTitle, activeShort.id)
                    }
                    className="flex items-center gap-2 cursor-pointer group"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-xs flex items-center justify-center shrink-0">
                      {getChannelInitial(activeShort.channelTitle)}
                    </div>
                    <span className="text-xs font-bold text-[var(--color-primary)] group-hover:underline truncate">
                      {activeShort.channelTitle}
                    </span>
                  </button>
                  <h3 className="text-sm font-bold text-[var(--color-on-surface)] line-clamp-2">
                    {activeShort.title}
                  </h3>
                </div>
              </div>

              {/* Right-Side Vertical YouTube Shorts Action Rail */}
              <div className="flex flex-col items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleReaction(activeShort.id, 'like', activeShort)}
                  className={cn(
                    'w-12 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors shadow',
                    reactions[activeShort.id] === 'like'
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'ui-panel text-[var(--color-on-surface)]'
                  )}
                >
                  <ThumbsUp size={16} />
                  <span className="tabular-nums">
                    {getDisplayLikeCount(activeShort.id, activeShort.likesCount || 1500)}
                  </span>
                </button>

                {/* Dislike Button: NO count shown */}
                <button
                  type="button"
                  onClick={() => toggleReaction(activeShort.id, 'dislike', activeShort)}
                  aria-label={t.tubeDislikeBtn}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors shadow',
                    reactions[activeShort.id] === 'dislike'
                      ? 'bg-[var(--color-error-dim)]/55 text-[var(--color-error)] border border-[var(--color-error)]/55'
                      : 'ui-panel text-[var(--color-on-surface-variant)]'
                  )}
                >
                  <ThumbsDown size={17} />
                </button>

                <button
                  type="button"
                  disabled={Boolean(savingOfflineIds[activeShort.id])}
                  onClick={() => void handleSaveOffline(activeShort)}
                  aria-label={t.tubeSaveOfflineBtn}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors shadow',
                    isSavedOffline(activeShort.id)
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'ui-panel text-[var(--color-on-surface)] hover:text-[var(--color-primary)]'
                  )}
                >
                  {savingOfflineIds[activeShort.id] ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : isSavedOffline(activeShort.id) ? (
                    <Check size={17} />
                  ) : (
                    <Download size={17} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareItem(activeShort.title, activeShort.id)}
                  aria-label={t.tubeShareBtn}
                  className="w-12 h-12 rounded-full ui-panel flex items-center justify-center text-[var(--color-on-surface)] hover:text-[var(--color-primary)] cursor-pointer shadow"
                >
                  <Share2 size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => toggleSubscribeMeta(activeShort)}
                  aria-label={t.tubeSubscribeBtn}
                  className={cn(
                    'w-12 h-12 rounded-full flex items-center justify-center cursor-pointer shadow',
                    isSubscribed(activeShort.channelId)
                      ? 'bg-[var(--color-secondary)] text-[var(--color-surface)]'
                      : 'ui-panel text-[var(--color-secondary)]'
                  )}
                >
                  {isSubscribed(activeShort.channelId) ? (
                    <BookmarkCheck size={17} />
                  ) : (
                    <BookmarkPlus size={17} />
                  )}
                </button>
              </div>
            </div>
          ) : null}
        </section>
      )}

      {/* REAL YOUTUBE COMMUNITY POSTS TAB */}
      {feedTab === 'posts' && !activeChannelId && !selectedVideo && !rejectedReason && (
        <section className="space-y-3">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] px-1 flex items-center gap-2">
            <FileText size={16} />
            <span>{t.tubePostsTitle}</span>
          </h2>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="ui-panel rounded-3xl h-56 animate-pulse" />
              ))}
            </div>
          ) : displayedPosts.length === 0 ? (
            <div className="ui-panel rounded-3xl p-6 text-center text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
              {t.tubePostsEmpty}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {displayedPosts.map(renderPostCard)}
            </div>
          )}
        </section>
      )}

      {/* WATCH HISTORY TAB */}
      {feedTab === 'history' && !activeChannelId && !selectedVideo && !rejectedReason && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] flex items-center gap-2">
              <Clock size={16} />
              <span>{t.tubeTabHistory}</span>
            </h2>
            {historyVideos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHistoryVideos([]);
                  setWatchHistory([]);
                }}
                className="min-h-[34px] px-3.5 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-error)] flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>{t.tubeHistoryClearBtn}</span>
              </button>
            )}
          </div>

          {historyVideos.length === 0 ? (
            <div className="ui-panel rounded-3xl p-6 text-center space-y-2">
              <Clock size={26} className="text-[var(--color-secondary)] mx-auto opacity-80" />
              <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] max-w-md mx-auto">
                {t.tubeHistoryEmpty}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {historyVideos.map((v, idx) => renderVideoCard(v, idx))}
            </div>
          )}
        </section>
      )}

      {/* LIKED VIDEOS TAB */}
      {feedTab === 'liked' && !activeChannelId && !selectedVideo && !rejectedReason && (
        <section className="space-y-3">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] px-1 flex items-center gap-2">
            <Heart size={16} />
            <span>{t.tubeTabLiked}</span>
          </h2>
          {likedVideos.length === 0 ? (
            <div className="ui-panel rounded-3xl p-6 text-center space-y-2">
              <Heart size={26} className="text-[var(--color-secondary)] mx-auto opacity-80" />
              <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] max-w-md mx-auto">
                {t.tubeLikedEmpty}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {likedVideos.map((v, idx) => renderVideoCard(v, idx))}
            </div>
          )}
        </section>
      )}

      {/* IN-APP OFFLINE DOWNLOADS TAB (INDEXEDDB ONLY — NO EXTERNAL DEVICE SAVE) */}
      {feedTab === 'downloads' && !activeChannelId && !selectedVideo && !rejectedReason && (
        <section className="space-y-4">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] px-1 flex items-center gap-2">
            <Download size={16} />
            <span>{t.tubeTabDownloads}</span>
          </h2>

          {playingOfflineId && playingOfflineUrl && (
            <div className="ui-panel rounded-3xl p-4 space-y-3 border border-[var(--color-primary)]/50">
              {(() => {
                const activeEntry = offlineEntries.find((e) => e.video.id === playingOfflineId);
                if (!activeEntry) return null;
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--color-on-surface)] truncate">
                          {activeEntry.video.title}
                        </p>
                        <p className="text-xs text-[var(--color-primary)] truncate">
                          {activeEntry.video.channelTitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handlePlayOfflineEntry(activeEntry)}
                        className="w-8 h-8 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>
                    {activeEntry.mediaKind === 'audio' ? (
                      <audio controls autoPlay src={playingOfflineUrl} className="w-full" />
                    ) : (
                      <video
                        controls
                        autoPlay
                        playsInline
                        src={playingOfflineUrl}
                        className="w-full max-h-[420px] rounded-2xl bg-black"
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {offlineEntries.length === 0 ? (
            <div className="ui-panel rounded-3xl p-6 text-center space-y-2">
              <WifiOff size={26} className="text-[var(--color-secondary)] mx-auto opacity-80" />
              <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] max-w-md mx-auto">
                {t.tubeDownloadsEmpty}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {offlineEntries.map((entry) => {
                const vid = entry.video;
                return (
                  <article
                    key={vid.id}
                    className="ui-panel rounded-3xl overflow-hidden flex flex-col justify-between border border-[var(--glass-border)]/70"
                  >
                    <div>
                      <div className="relative aspect-video w-full bg-[#0d241b] flex items-center justify-center overflow-hidden">
                        {entry.thumbDataUrl ? (
                          <img
                            src={entry.thumbDataUrl}
                            alt={vid.title}
                            className="w-full h-full object-cover"
                          />
                        ) : !failedThumbs[vid.id] && isSafeYouTubeId(vid.id) ? (
                          <img
                            src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                            alt={vid.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedThumbs((prev) => ({ ...prev, [vid.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BookOpen size={28} className="text-[var(--color-secondary)]" />
                        )}
                        <span className="absolute top-2 start-2 px-2.5 py-0.5 rounded-full bg-[var(--color-primary)]/90 text-[var(--color-surface)] text-[10px] font-bold">
                          {entry.mediaKind === 'metadata_only'
                            ? isRtl
                              ? 'محفوظ كمرجع'
                              : 'Saved Card'
                            : t.tubeSavedOfflineBadge}
                        </span>
                        <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold">
                          {vid.durationLabel}
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1">
                        <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] line-clamp-2">
                          {vid.title}
                        </h3>
                        <p className="text-[11px] text-[var(--color-primary)] font-semibold truncate">
                          {vid.channelTitle}
                        </p>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePlayOfflineEntry(entry)}
                        className="min-h-[34px] px-3.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play size={12} />
                        <span>{isRtl ? 'تشغيل أوفلاين' : 'Play Offline'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveOffline(vid.id)}
                        className="min-h-[34px] px-3 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-error)] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>{t.tubeRemoveOfflineBtn}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Subscriptions Empty Prompt */}
      {feedTab === 'subscriptions' &&
        !activeChannelId &&
        !selectedVideo &&
        subscriptions.length === 0 && (
          <div className="ui-panel rounded-3xl p-6 text-center space-y-2">
            <Sparkles size={26} className="text-[var(--color-secondary)] mx-auto" />
            <h3 className="text-base font-bold text-[var(--color-on-surface)]">
              {t.tubeSubscriptionsEmptyTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] max-w-md mx-auto">
              {t.tubeSubscriptionsEmptyDesc}
            </p>
          </div>
        )}

      {/* CHANNEL SEARCH RESULTS STRIP (Strict Islamic & Mixed-Channel Safe Filtering) */}
      {activeQuery &&
        searchChannels.length > 0 &&
        !activeChannelId &&
        !selectedVideo &&
        !rejectedReason && (
          <section className="ui-panel rounded-3xl p-4 space-y-3 border border-[var(--color-primary)]/40">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] flex items-center gap-2">
              <Tv size={16} />
              <span>{t.tubeMatchingChannelsTitle}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {searchChannels.map((ch) => {
                const subbed = isSubscribed(ch.channelId);
                return (
                  <div
                    key={ch.channelId}
                    className="liquid-inner-card rounded-2xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => openChannelPage(ch.channelId, ch.channelTitle)}
                      className="flex items-center gap-2.5 min-w-0 text-start cursor-pointer group flex-1"
                    >
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-[var(--color-surface)] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                        {sanitizeYouTubeImageUrl(ch.channelAvatar) ? (
                          <img
                            src={sanitizeYouTubeImageUrl(ch.channelAvatar)}
                            alt={ch.channelTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          getChannelInitial(ch.channelTitle)
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] group-hover:text-[var(--color-primary)] truncate">
                          {ch.channelTitle}
                        </div>
                        {ch.hasMixedFiltered && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--color-primary-dim)]/30 text-[var(--color-primary)] text-[10px] font-bold">
                            <ShieldCheck size={10} />
                            <span>{t.tubeMixedChannelFilteredBadge}</span>
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleSubscribeMeta({
                          channelId: ch.channelId,
                          channelTitle: ch.channelTitle,
                          speakerGender: ch.speakerGender,
                          category: 'islamic',
                        })
                      }
                      className={cn(
                        'min-h-[34px] px-3 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0',
                        subbed
                          ? 'bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] border border-[var(--color-secondary)]/45'
                          : 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      )}
                    >
                      {subbed ? <BookmarkCheck size={12} /> : <BookmarkPlus size={12} />}
                      <span>{subbed ? t.tubeSubscribedBtn : t.tubeSubscribeBtn}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      {/* HOME / PODCASTS / LIVE / SUBSCRIPTIONS FEED */}
      {feedTab !== 'shorts' &&
        feedTab !== 'posts' &&
        feedTab !== 'history' &&
        feedTab !== 'liked' &&
        feedTab !== 'downloads' &&
        !activeChannelId &&
        !selectedVideo &&
        !rejectedReason && (
          <>
            {feedTab === 'podcasts' && (
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] px-1 flex items-center gap-2">
                <Mic size={16} />
                <span>{t.tubePodcastsTitle}</span>
              </h2>
            )}

            {feedTab === 'subscriptions' && subscriptions.length > 0 && (
              <p className="text-xs font-bold text-[var(--color-secondary)] px-1">
                {t.tubeRecommendedTitle}
              </p>
            )}

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="ui-panel rounded-3xl h-64 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {/* First Row of Diverse Islamic Home Videos */}
                {feedTab === 'quran' && displayedList.some((v) => !v.isShort) && (
                  <div className="space-y-2.5">
                    <h2 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)] px-1">
                      {t.tubeHomeLongVideosTitle}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {displayedList
                        .filter((v) => !v.isShort)
                        .slice(0, 6)
                        .map((v, idx) => renderVideoCard(v, idx, true))}
                    </div>
                  </div>
                )}

                {/* Horizontal Shorts Shelf Mixed Into Home Page */}
                {feedTab === 'quran' && homeShortsShelf.length > 0 && (
                  <section className="ui-panel rounded-3xl p-4 space-y-3 border border-[var(--color-secondary)]/35">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-[var(--color-secondary)] flex items-center gap-2">
                        <Film size={17} />
                        <span>{t.tubeShortsShelfTitle}</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedTab('shorts');
                          setShortIndex(0);
                        }}
                        className="min-h-[34px] px-3.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1 cursor-pointer hover:brightness-110"
                      >
                        <span>{t.tubeEnterShortsBtn}</span>
                        {isRtl ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </div>

                    <div className="flex items-stretch gap-3 overflow-x-auto pb-1 hide-scrollbar">
                      {homeShortsShelf.map((shortVid) => (
                        <button
                          key={shortVid.id}
                          type="button"
                          onClick={() => handlePlayVideo(shortVid)}
                          className="w-36 sm:w-44 shrink-0 liquid-inner-card rounded-2xl overflow-hidden text-start cursor-pointer hover:border-[var(--color-secondary)] transition-colors group"
                        >
                          <div className="aspect-[9/16] bg-gradient-to-br from-[#0d241b] via-[#133226] to-[#0a1913] relative overflow-hidden flex items-center justify-center">
                            {!failedThumbs[shortVid.id] && isSafeYouTubeId(shortVid.id) ? (
                              <img
                                src={`https://i.ytimg.com/vi/${shortVid.id}/hqdefault.jpg`}
                                alt={shortVid.title}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumbs((prev) => ({ ...prev, [shortVid.id]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--color-secondary)]">
                                <Film size={24} />
                              </div>
                            )}
                            {shortVid.isNew && (
                              <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full bg-black/75 text-[var(--color-secondary)] text-[9px] font-bold">
                                {t.tubeNewBadge}
                              </span>
                            )}
                            <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-full bg-black/80 text-white text-[10px] font-bold">
                              {shortVid.durationLabel}
                            </span>
                          </div>
                          <div className="p-2.5 space-y-0.5">
                            <p className="text-[11px] font-bold text-[var(--color-on-surface)] line-clamp-2 leading-snug">
                              {shortVid.title}
                            </p>
                            <p className="text-[10px] text-[var(--color-primary)] truncate">
                              {shortVid.channelTitle}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Remaining Videos Grid */}
                {(feedTab !== 'quran'
                  ? displayedList
                  : displayedList.filter((v) => !v.isShort).slice(6)
                ).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {(feedTab !== 'quran'
                      ? displayedList
                      : displayedList.filter((v) => !v.isShort).slice(6)
                    ).map((v, idx) => renderVideoCard(v, idx, feedTab !== 'quran'))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

      {/* Infinite Scroll Sentinel for Home, Podcasts, & Posts */}
      {hasMoreFeed &&
        !activeQuery.trim() &&
        !activeChannelId &&
        !selectedVideo &&
        !rejectedReason &&
        (feedTab === 'quran' || feedTab === 'podcasts' || feedTab === 'posts') && (
          <div ref={loadMoreSentinelRef} className="py-4 flex justify-center">
            {loadingMoreFeed && (
              <div className="ui-panel rounded-full px-5 py-2 flex items-center gap-2 text-xs font-bold text-[var(--color-primary)]">
                <Loader2 size={14} className="animate-spin" />
                <span>{t.tubeLoadingMoreFeed}</span>
              </div>
            )}
          </div>
        )}
    </div>
  );
}
