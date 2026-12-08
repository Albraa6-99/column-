import { get, set, del } from 'idb-keyval';
import {
  Reciter,
  RecordedAyahEntry,
  RecordedRecitationSession,
  RecitationStudioMode,
} from '../types';
import { safeStorage } from './safeStorage';
import { saveCustomReciters, getAllReciters } from '../data/reciters';
import {
  USER_SELF_RECITER_ID,
  saveUserVoiceAyahBlob,
  markUserVoiceSurahSynced,
} from './reciterAudioCache';
import { AudioTakeSegment, mergeCleanAyahTakesToWav, MergedStudioRecording } from './audioMerge';

const SESSIONS_STORAGE_KEY = 'rattil_recorded_sessions_v1';
const CLIP_IDB_PREFIX = 'rattil_rec_clip_v1:';
const EN_STUDY_IDB_PREFIX = 'rattil_en_study_v2:';

export interface SurahEnglishAyahData {
  numberInSurah: number;
  sahihTranslation: string;
  transliteration: string;
}

const memoryEnglishStudyCache = new Map<number, Record<number, SurahEnglishAyahData>>();

/**
 * Fetches & caches Sahih International meaning translation + Latin Transliteration
 * for an entire Surah in one network call and persists it in IndexedDB.
 */
export async function fetchSurahEnglishStudyData(
  surahNumber: number
): Promise<Record<number, SurahEnglishAyahData>> {
  const mem = memoryEnglishStudyCache.get(surahNumber);
  if (mem && Object.keys(mem).length > 0) return mem;

  const idbKey = `${EN_STUDY_IDB_PREFIX}${surahNumber}`;
  try {
    const cached = await get<Record<number, SurahEnglishAyahData>>(idbKey);
    if (cached && Object.keys(cached).length > 0) {
      memoryEnglishStudyCache.set(surahNumber, cached);
      return cached;
    }
  } catch {
    // ignore idb read failure
  }

  try {
    const res = await fetch(
      `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/en.sahih,en.transliteration`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const editions: any[] = Array.isArray(json?.data) ? json.data : [];
    const sahihEdition =
      editions.find((e) => e?.edition?.identifier === 'en.sahih') || editions[0];
    const translitEdition =
      editions.find((e) => e?.edition?.identifier === 'en.transliteration') || editions[1];

    const sahihAyahs: any[] = Array.isArray(sahihEdition?.ayahs) ? sahihEdition.ayahs : [];
    const translitAyahs: any[] = Array.isArray(translitEdition?.ayahs) ? translitEdition.ayahs : [];

    const map: Record<number, SurahEnglishAyahData> = {};
    for (let i = 0; i < sahihAyahs.length; i++) {
      const a = sahihAyahs[i];
      const tr = translitAyahs.find((t) => t?.numberInSurah === a?.numberInSurah) || translitAyahs[i];
      const numInSurah = Number(a?.numberInSurah || i + 1);
      map[numInSurah] = {
        numberInSurah: numInSurah,
        sahihTranslation: String(a?.text || '').trim(),
        transliteration: String(tr?.text || '').trim(),
      };
    }

    if (Object.keys(map).length > 0) {
      memoryEnglishStudyCache.set(surahNumber, map);
      try {
        await set(idbKey, map);
      } catch {
        // ignore idb write error
      }
    }
    return map;
  } catch {
    return {};
  }
}

export function getRecordedSessions(): RecordedRecitationSession[] {
  try {
    const raw = safeStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildClipKey(sessionId: string, ayahNumberInSurah: number): string {
  return `${CLIP_IDB_PREFIX}${sessionId}:${ayahNumberInSurah}`;
}

export async function saveRecordedClipBlob(audioKey: string, blob: Blob): Promise<void> {
  if (!audioKey || !blob || blob.size === 0) return;
  try {
    await set(audioKey, blob);
  } catch {
    // ignore storage quota errors cleanly
  }
}

export async function getRecordedClipBlob(audioKey: string): Promise<Blob | null> {
  if (!audioKey) return null;
  try {
    const blob = await get<Blob>(audioKey);
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

export function saveRecordedSessionMetadata(session: RecordedRecitationSession): void {
  const existing = getRecordedSessions().filter((s) => s.id !== session.id);
  const next = [session, ...existing].slice(0, 60);
  safeStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(next));
}

export async function deleteRecordedSession(sessionId: string): Promise<RecordedRecitationSession[]> {
  const all = getRecordedSessions();
  const target = all.find((s) => s.id === sessionId);
  if (target) {
    await Promise.all(
      target.ayahs.map((a) => del(a.audioKey).catch(() => {}))
    );
  }
  const next = all.filter((s) => s.id !== sessionId);
  safeStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export interface CroppedMergeOptions {
  session: RecordedRecitationSession;
  fromAyah: number;
  toAyah: number;
  cleanOnly: boolean;
}

export async function mergeRecordedSessionRange({
  session,
  fromAyah,
  toAyah,
  cleanOnly,
}: CroppedMergeOptions): Promise<MergedStudioRecording | null> {
  const minA = Math.min(fromAyah, toAyah);
  const maxA = Math.max(fromAyah, toAyah);

  const selectedEntries = session.ayahs.filter(
    (a) =>
      a.ayahNumberInSurah >= minA &&
      a.ayahNumberInSurah <= maxA &&
      (!cleanOnly || a.isCorrect)
  );
  if (selectedEntries.length === 0) return null;

  const segments: AudioTakeSegment[] = [];
  for (const entry of selectedEntries) {
    const blob = await getRecordedClipBlob(entry.audioKey);
    if (blob && blob.size > 0) {
      segments.push({
        ayahNumberInSurah: entry.ayahNumberInSurah,
        blob,
      });
    }
  }
  if (segments.length === 0) return null;

  const merged = await mergeCleanAyahTakesToWav(segments);
  if (!merged) return null;

  const url = URL.createObjectURL(merged.blob);
  return {
    blob: merged.blob,
    url,
    durationSec: merged.durationSec,
    surahNumber: session.surahNumber,
    surahName: session.surahName,
    startAyah: selectedEntries[0].ayahNumberInSurah,
    endAyah: selectedEntries[selectedEntries.length - 1].ayahNumberInSurah,
    mode: cleanOnly ? 'clean_correct' : (session.studioMode as RecitationStudioMode),
    ayahsCount: segments.length,
    retakesSkipped: cleanOnly
      ? session.ayahs.filter(
          (a) => a.ayahNumberInSurah >= minA && a.ayahNumberInSurah <= maxA && !a.isCorrect
        ).length
      : 0,
    createdAt: session.createdAt,
  };
}

export interface UserReciterCriteriaCheck {
  wordAccuracyPercent: number;
  accuracyPassed: boolean;
  cleanAyahsCount: number;
  cleanRatioPercent: number;
  cleanCountPassed: boolean;
  totalDurationSec: number;
  durationPassed: boolean;
  eligible: boolean;
}

/**
 * Evaluates quality standards before permitting the user's recorded voice
 * to be registered into the app's selectable Reciters list.
 */
export function evaluateUserReciterCriteria(
  session: RecordedRecitationSession
): UserReciterCriteriaCheck {
  const cleanAyahs = session.ayahs.filter((a) => a.isCorrect);
  const cleanAyahsCount = cleanAyahs.length;
  const totalAyahsCount = Math.max(1, session.ayahs.length);
  const cleanRatioPercent = Math.round((cleanAyahsCount / totalAyahsCount) * 100);

  const accuracyPassed = session.accuracyPercent >= 88;
  const cleanCountPassed = cleanAyahsCount >= 2 && cleanRatioPercent >= 75;
  const durationPassed = session.durationSec >= 4;

  return {
    wordAccuracyPercent: session.accuracyPercent,
    accuracyPassed,
    cleanAyahsCount,
    cleanRatioPercent,
    cleanCountPassed,
    totalDurationSec: Number(session.durationSec.toFixed(1)),
    durationPassed,
    eligible: accuracyPassed && cleanCountPassed && durationPassed,
  };
}

export function isUserSelfReciterRegistered(): boolean {
  return getAllReciters().some((r) => r.id === USER_SELF_RECITER_ID || r.isUserVoice);
}

/**
 * Registers or updates the user's own voice ("صوتك") inside the app Reciters list
 * using clean verified Ayah recordings across saved archive sessions.
 */
export async function syncAndRegisterUserSelfReciter(
  sessions: RecordedRecitationSession[],
  customNameAr?: string
): Promise<{ reciter: Reciter; syncedAyahsCount: number; syncedSurahsCount: number }> {
  let syncedAyahsCount = 0;
  const syncedSurahs = new Set<number>();

  // Prioritize cleanest / newest recordings first when populating each Surah+Ayah slot
  const sortedNewestFirst = [...sessions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const populatedKeys = new Set<string>();

  for (const sess of sortedNewestFirst) {
    const cleanEntries: RecordedAyahEntry[] = sess.ayahs.filter((a) => a.isCorrect);
    for (const entry of cleanEntries) {
      const slot = `${sess.surahNumber}:${entry.ayahNumberInSurah}`;
      if (populatedKeys.has(slot)) continue;
      const blob = await getRecordedClipBlob(entry.audioKey);
      if (!blob || blob.size === 0) continue;
      await saveUserVoiceAyahBlob(sess.surahNumber, entry.ayahNumberInSurah, blob);
      populatedKeys.add(slot);
      syncedAyahsCount += 1;
      syncedSurahs.add(sess.surahNumber);
    }
  }

  for (const sNum of syncedSurahs) {
    await markUserVoiceSurahSynced(sNum);
  }

  const cleanLabel = (customNameAr || '').trim();
  const userReciter: Reciter = {
    id: USER_SELF_RECITER_ID,
    nameAr: cleanLabel ? `صوتك (${cleanLabel})` : 'صوتك (تلاوتك المسجلة)',
    nameEn: cleanLabel ? `Your Voice (${cleanLabel})` : 'Your Voice (Recorded)',
    countryAr: `تسجيل شخصي (${syncedAyahsCount} آية)`,
    countryEn: `Personal (${syncedAyahsCount} Ayahs)`,
    audioType: 'ayah',
    baseUrl: 'user-voice://local',
    availableSurahs: Array.from(syncedSurahs).sort((a, b) => a - b),
    isCustom: true,
    isUserVoice: true,
  };

  saveCustomReciters([userReciter]);
  return {
    reciter: userReciter,
    syncedAyahsCount,
    syncedSurahsCount: syncedSurahs.size,
  };
}
