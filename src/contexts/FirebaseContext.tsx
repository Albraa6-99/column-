import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { IslamicTubeCategory, IslamicTubePost, IslamicTubeVideo } from '../types';

export interface CloudIslamicChannel {
  channelId: string;
  ownerId: string;
  channelTitle: string;
  handle: string;
  bio?: string;
  country?: string;
  speakerGender: 'male' | 'female';
  defaultCategory: 'quran' | 'tafsir' | 'tajweed' | 'podcast' | 'islamic' | 'live';
  subscribersCount: number;
  isPublic: boolean;
  islamicVerified: boolean;
}

export interface CloudRadioSyncState {
  roomId: string;
  activeChannel: string;
  speakerUid: string;
  speakerName: string;
  queueCount: number;
  listenersCount: number;
  announcementAr?: string;
  announcementEn?: string;
  updatedAt?: unknown;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  cloudChannels: CloudIslamicChannel[];
  cloudVideos: IslamicTubeVideo[];
  cloudPosts: IslamicTubePost[];
  radioSyncState: CloudRadioSyncState | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutGoogle: () => Promise<void>;
  getMyChannel: () => CloudIslamicChannel | null;
  upsertMyChannel: (payload: {
    channelTitle: string;
    handle: string;
    bio?: string;
    country?: string;
    speakerGender: 'male' | 'female';
    defaultCategory: 'quran' | 'tafsir' | 'tajweed' | 'podcast' | 'islamic' | 'live';
  }) => Promise<CloudIslamicChannel>;
  incrementCloudChannelSubscriber: (channelId: string, delta: 1 | -1) => Promise<void>;
  publishCloudCommunityItem: (payload: {
    itemType: 'long' | 'short' | 'post';
    category: IslamicTubeCategory;
    speakerGender: 'male' | 'female';
    title: string;
    body: string;
    mediaUrl?: string;
    durationLabel?: string;
    channelTitleOverride?: string;
  }) => Promise<string>;
  toggleCloudItemLike: (itemId: string, delta: 1 | -1) => Promise<void>;
  syncRadioStateToCloud: (payload: {
    roomId: string;
    activeChannel: string;
    speakerName: string;
    queueCount: number;
    listenersCount: number;
    announcementAr?: string;
    announcementEn?: string;
  }) => Promise<void>;
  savePrivateCloudProfile: (payload: {
    displayName?: string;
    language?: 'ar' | 'en';
    showAdhanTab?: boolean;
    adhanSettingsJson?: string;
    subscriptionsJson?: string;
    wirdSummaryJson?: string;
  }) => Promise<void>;
  loadPrivateCloudProfile: () => Promise<Record<string, any> | null>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

const safeDocId = (prefix: string): string =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-zA-Z0-9_-]/g, '');

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudChannels, setCloudChannels] = useState<CloudIslamicChannel[]>([]);
  const [cloudVideos, setCloudVideos] = useState<IslamicTubeVideo[]>([]);
  const [cloudPosts, setCloudPosts] = useState<IslamicTubePost[]>([]);
  const [radioSyncState, setRadioSyncState] = useState<CloudRadioSyncState | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Live listener: Public Islamic Creator Channels across all users
  useEffect(() => {
    const path = 'channels';
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      where('islamicVerified', '==', true),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CloudIslamicChannel[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            channelId: d.id,
            ownerId: String(data.ownerId || d.id),
            channelTitle: String(data.channelTitle || ''),
            handle: String(data.handle || ''),
            bio: data.bio ? String(data.bio) : undefined,
            country: data.country ? String(data.country) : undefined,
            speakerGender: data.speakerGender === 'female' ? 'female' : 'male',
            defaultCategory: data.defaultCategory || 'quran',
            subscribersCount: Number(data.subscribersCount || 0),
            isPublic: Boolean(data.isPublic),
            islamicVerified: Boolean(data.islamicVerified),
          });
        });
        setCloudChannels(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  // Live listener: Public IslamicTube Community Videos, Shorts & Posts
  useEffect(() => {
    const path = 'communityItems';
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      where('islamicVerified', '==', true),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const vids: Array<IslamicTubeVideo & { _ts: number }> = [];
        const psts: Array<IslamicTubePost & { _ts: number }> = [];

        snap.forEach((d) => {
          const data = d.data();
          const tsVal =
            data.createdAt && typeof data.createdAt.toMillis === 'function'
              ? data.createdAt.toMillis()
              : Date.now();
          const itemType = String(data.itemType || 'post');
          const speakerGender = data.speakerGender === 'female' ? 'female' : 'male';

          if (itemType === 'post') {
            psts.push({
              _ts: tsVal,
              id: d.id,
              channelId: String(data.channelId || data.ownerId || ''),
              channelTitle: String(data.channelTitle || 'قناة إسلامية'),
              speakerGender,
              category:
                data.category === 'quran' || data.category === 'tafsir'
                  ? data.category
                  : 'reminder',
              title: String(data.title || ''),
              body: String(data.body || ''),
              imageUrl: data.mediaUrl ? String(data.mediaUrl) : undefined,
              publishedLabel: 'متزامن سحابياً',
              likesCount: Number(data.likesCount || 0),
              isNew: true,
            });
          } else {
            const isShort = itemType === 'short';
            vids.push({
              _ts: tsVal,
              id: d.id,
              title: String(data.title || ''),
              channelId: String(data.channelId || data.ownerId || ''),
              channelTitle: String(data.channelTitle || 'قناة إسلامية'),
              category: isShort ? 'shorts' : (data.category || 'quran'),
              speakerGender,
              isShort,
              isLive: false,
              durationLabel: String(data.durationLabel || (isShort ? '0:45' : '4:30')),
              viewsLabel: 'قناة يوتيوبر إسلامية',
              publishedLabel: 'متزامن سحابياً',
              description: String(data.body || ''),
              likesCount: Number(data.likesCount || 0),
              isNew: true,
              isCommunityUpload: true,
              mediaUrl: data.mediaUrl ? String(data.mediaUrl) : undefined,
            });
          }
        });

        vids.sort((a, b) => b._ts - a._ts);
        psts.sort((a, b) => b._ts - a._ts);
        setCloudVideos(vids.map(({ _ts, ...rest }) => rest));
        setCloudPosts(psts.map(({ _ts, ...rest }) => rest));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  // Live listener: Cross-Device Radio Sync Room
  useEffect(() => {
    const path = 'radioSync';
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      where('islamicVerified', '==', true),
      limit(10)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setRadioSyncState(null);
          return;
        }
        const first = snap.docs[0].data();
        setRadioSyncState({
          roomId: String(first.roomId || snap.docs[0].id),
          activeChannel: String(first.activeChannel || 'unified'),
          speakerUid: String(first.speakerUid || ''),
          speakerName: String(first.speakerName || ''),
          queueCount: Number(first.queueCount || 0),
          listenersCount: Number(first.listenersCount || 0),
          announcementAr: first.announcementAr ? String(first.announcementAr) : undefined,
          announcementEn: first.announcementEn ? String(first.announcementEn) : undefined,
          updatedAt: first.updatedAt,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch {
      return null;
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    await signOut(auth);
  }, []);

  const getMyChannel = useCallback((): CloudIslamicChannel | null => {
    if (!user) return null;
    return cloudChannels.find((c) => c.channelId === user.uid || c.ownerId === user.uid) || null;
  }, [user, cloudChannels]);

  const upsertMyChannel = useCallback<FirebaseContextValue['upsertMyChannel']>(
    async (payload) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('AUTH_REQUIRED');
      const path = `channels/${uid}`;
      try {
        const ref = doc(db, 'channels', uid);
        const existingSnap = await getDoc(ref);
        const cleanHandle = payload.handle
          .replace(/^@+/, '')
          .replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '')
          .slice(0, 38) || `rattil_${uid.slice(0, 6)}`;

        if (existingSnap.exists()) {
          await updateDoc(ref, {
            channelTitle: payload.channelTitle.trim().slice(0, 80),
            handle: cleanHandle,
            bio: (payload.bio || '').trim().slice(0, 500),
            country: (payload.country || 'العالم الإسلامي').trim().slice(0, 60),
            speakerGender: payload.speakerGender,
            defaultCategory: payload.defaultCategory,
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            channelTitle: payload.channelTitle.trim().slice(0, 80),
            handle: cleanHandle,
            bio: (payload.bio || '').trim().slice(0, 500),
            country: (payload.country || 'العالم الإسلامي').trim().slice(0, 60),
            speakerGender: payload.speakerGender,
            defaultCategory: payload.defaultCategory,
            subscribersCount: 0,
            isPublic: true,
            islamicVerified: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          channelId: uid,
          ownerId: uid,
          channelTitle: payload.channelTitle.trim().slice(0, 80),
          handle: cleanHandle,
          bio: (payload.bio || '').trim().slice(0, 500),
          country: (payload.country || 'العالم الإسلامي').trim().slice(0, 60),
          speakerGender: payload.speakerGender,
          defaultCategory: payload.defaultCategory,
          subscribersCount: existingSnap.exists()
            ? Number(existingSnap.data()?.subscribersCount || 0)
            : 0,
          isPublic: true,
          islamicVerified: true,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  const incrementCloudChannelSubscriber = useCallback(async (channelId: string, delta: 1 | -1) => {
    if (!auth.currentUser?.uid) return;
    const path = `channels/${channelId}`;
    try {
      const ref = doc(db, 'channels', channelId);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const prevCount = Number(snap.data()?.subscribersCount || 0);
      const nextCount = Math.max(0, prevCount + delta);
      await updateDoc(ref, {
        subscribersCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const publishCloudCommunityItem = useCallback<FirebaseContextValue['publishCloudCommunityItem']>(
    async (payload) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('AUTH_REQUIRED');

      const channel = cloudChannels.find((c) => c.channelId === uid);
      const channelTitle = (
        payload.channelTitleOverride ||
        channel?.channelTitle ||
        auth.currentUser?.displayName ||
        'قناة قرآنية إسلامية'
      )
        .trim()
        .slice(0, 80);

      // Ensure creator channel doc exists automatically if first upload
      if (!channel) {
        await upsertMyChannel({
          channelTitle,
          handle: `rattil_${uid.slice(0, 6)}`,
          bio: 'قناة قرآنية ومحتوى إسلامي موثوق على رتِّل',
          speakerGender: payload.speakerGender,
          defaultCategory: 'quran',
        });
      }

      const itemId = safeDocId('comm');
      const path = `communityItems/${itemId}`;
      try {
        await setDoc(doc(db, 'communityItems', itemId), {
          ownerId: uid,
          channelId: uid,
          channelTitle,
          itemType: payload.itemType,
          category: payload.category,
          speakerGender: payload.speakerGender,
          title: payload.title.trim().slice(0, 140),
          body: (payload.body || payload.title).trim().slice(0, 2000),
          mediaUrl: payload.mediaUrl ? String(payload.mediaUrl).slice(0, 500) : '',
          durationLabel: payload.durationLabel || (payload.itemType === 'short' ? '0:45' : '4:30'),
          likesCount: 1,
          isPublic: true,
          islamicVerified: true,
          createdAt: serverTimestamp(),
        });
        return itemId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [cloudChannels, upsertMyChannel]
  );

  const toggleCloudItemLike = useCallback(async (itemId: string, delta: 1 | -1) => {
    if (!auth.currentUser?.uid) return;
    const path = `communityItems/${itemId}`;
    try {
      const ref = doc(db, 'communityItems', itemId);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const prevLikes = Number(snap.data()?.likesCount || 0);
      await updateDoc(ref, {
        likesCount: Math.max(0, prevLikes + delta),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const syncRadioStateToCloud = useCallback<FirebaseContextValue['syncRadioStateToCloud']>(
    async (payload) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const roomId = payload.roomId.replace(/[^a-zA-Z0-9_-]/g, '') || 'main_unified';
      const path = `radioSync/${roomId}`;
      try {
        await setDoc(doc(db, 'radioSync', roomId), {
          roomId,
          activeChannel: payload.activeChannel.slice(0, 64),
          speakerUid: uid,
          speakerName: (payload.speakerName || 'قارئ رتِّل').slice(0, 80),
          queueCount: Math.max(0, Math.min(500, payload.queueCount)),
          listenersCount: Math.max(0, Math.min(100000, payload.listenersCount)),
          announcementAr: (payload.announcementAr || '').slice(0, 300),
          announcementEn: (payload.announcementEn || '').slice(0, 300),
          isPublic: true,
          islamicVerified: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  const savePrivateCloudProfile = useCallback<FirebaseContextValue['savePrivateCloudProfile']>(
    async (payload) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const path = `users/${uid}/private/profile`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'private', 'profile'),
          {
            uid,
            ...(payload.displayName ? { displayName: payload.displayName.slice(0, 80) } : {}),
            ...(payload.language ? { language: payload.language } : {}),
            ...(typeof payload.showAdhanTab === 'boolean'
              ? { showAdhanTab: payload.showAdhanTab }
              : {}),
            ...(payload.adhanSettingsJson
              ? { adhanSettingsJson: payload.adhanSettingsJson.slice(0, 4000) }
              : {}),
            ...(payload.subscriptionsJson
              ? { subscriptionsJson: payload.subscriptionsJson.slice(0, 8000) }
              : {}),
            ...(payload.wirdSummaryJson
              ? { wirdSummaryJson: payload.wirdSummaryJson.slice(0, 8000) }
              : {}),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  const loadPrivateCloudProfile = useCallback(async (): Promise<Record<string, any> | null> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    const path = `users/${uid}/private/profile`;
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
      return snap.exists() ? (snap.data() as Record<string, any>) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        cloudChannels,
        cloudVideos,
        cloudPosts,
        radioSyncState,
        signInWithGoogle,
        signOutGoogle,
        getMyChannel,
        upsertMyChannel,
        incrementCloudChannelSubscriber,
        publishCloudCommunityItem,
        toggleCloudItemLike,
        syncRadioStateToCloud,
        savePrivateCloudProfile,
        loadPrivateCloudProfile,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export const useFirebase = () => {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used within FirebaseProvider');
  return ctx;
};
