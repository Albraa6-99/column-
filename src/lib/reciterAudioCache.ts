import { get, set, del, keys } from 'idb-keyval';
import JSZip from 'jszip';
import { AyahTiming, Reciter } from '../types';
import { estimateAyahTimeRange, getAyahAudioUrl, getSurahAudioUrl } from '../data/reciters';
import { fetchSurah, type SurahData } from './quranUtils';

const SURAH_AUDIO_PREFIX = 'rattil_reciter_surah_v1:';
const AYAH_AUDIO_PREFIX = 'rattil_reciter_ayah_v1:';

// Instant 0ms in-memory object URL cache for recently resolved/prefetched Ayahs & Surahs
const memAyahUrlCache = new Map<string, string>();
const inflightAyahPrefetches = new Map<string, Promise<string | null>>();

const rememberMemAyahUrl = (key: string, url: string) => {
  if (memAyahUrlCache.has(key)) return;
  if (memAyahUrlCache.size >= 48) {
    const oldestKey = memAyahUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = memAyahUrlCache.get(oldestKey);
      memAyahUrlCache.delete(oldestKey);
      if (oldUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(oldUrl);
        } catch {
          // ignore
        }
      }
    }
  }
  memAyahUrlCache.set(key, url);
};

const surahKey = (reciterId: string, surahNumber: number) =>
  `${SURAH_AUDIO_PREFIX}${reciterId}:${surahNumber}`;

const ayahKey = (reciterId: string, surahNumber: number, ayahInSurah: number) =>
  `${AYAH_AUDIO_PREFIX}${reciterId}:${surahNumber}:${ayahInSurah}`;

export const getFastMemoryAyahUrl = (
  reciterId: string,
  surahNumber: number,
  ayahInSurah: number
): string | null => memAyahUrlCache.get(ayahKey(reciterId, surahNumber, ayahInSurah)) || null;

export const prefetchAyahAudioToMemory = (
  reciter: Reciter,
  surahNumber: number,
  ayahInSurah: number,
  globalAyahNumber: number
): Promise<string | null> => {
  if (reciter.audioType !== 'ayah') return Promise.resolve(null);
  const k = ayahKey(reciter.id, surahNumber, ayahInSurah);
  const mem = memAyahUrlCache.get(k);
  if (mem) return Promise.resolve(mem);
  const inflight = inflightAyahPrefetches.get(k);
  if (inflight) return inflight;

  const work = (async (): Promise<string | null> => {
    try {
      const idbBlob = await get<Blob>(k);
      if (idbBlob && idbBlob.size > 0) {
        const blobUrl = URL.createObjectURL(idbBlob);
        rememberMemAyahUrl(k, blobUrl);
        return blobUrl;
      }
      if (reciter.isUserVoice || reciter.id === USER_SELF_RECITER_ID) return null;
      const remoteUrl = getAyahAudioUrl(reciter, surahNumber, ayahInSurah, globalAyahNumber);
      if (!remoteUrl) return null;
      const res = await fetch(remoteUrl);
      if (!res.ok) return remoteUrl;
      const blob = await res.blob();
      if (blob && blob.size > 0) {
        const blobUrl = URL.createObjectURL(blob);
        rememberMemAyahUrl(k, blobUrl);
        // Save quietly in IDB without blocking caller
        void set(k, blob).catch(() => {});
        return blobUrl;
      }
      return remoteUrl;
    } catch {
      return null;
    } finally {
      inflightAyahPrefetches.delete(k);
    }
  })();

  inflightAyahPrefetches.set(k, work);
  return work;
};

export const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 8000);
};

export const isSurahDownloadedForReciter = async (
  reciter: Reciter,
  surahNumber: number
): Promise<boolean> => {
  try {
    if (reciter.audioType === 'surah') {
      const blob = await get<Blob>(surahKey(reciter.id, surahNumber));
      return Boolean(blob && blob.size > 0);
    }
    const meta = await get<boolean>(`${SURAH_AUDIO_PREFIX}done:${reciter.id}:${surahNumber}`);
    return Boolean(meta);
  } catch {
    return false;
  }
};

export const getDownloadedSurahsMapForReciter = async (
  reciterId: string
): Promise<Set<number>> => {
  const result = new Set<number>();
  try {
    const allKeys = await keys();
    for (const k of allKeys) {
      if (typeof k !== 'string') continue;
      if (k.startsWith(`${SURAH_AUDIO_PREFIX}done:${reciterId}:`)) {
        const num = Number(k.split(':').pop());
        if (Number.isFinite(num)) result.add(num);
      } else if (k.startsWith(`${SURAH_AUDIO_PREFIX}${reciterId}:`)) {
        const num = Number(k.split(':').pop());
        if (Number.isFinite(num)) result.add(num);
      }
    }
  } catch {
    // ignore
  }
  return result;
};

export const getCachedSurahBlob = async (
  reciterId: string,
  surahNumber: number
): Promise<Blob | null> => {
  try {
    const blob = await get<Blob>(surahKey(reciterId, surahNumber));
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
};

export const getCachedAyahBlob = async (
  reciterId: string,
  surahNumber: number,
  ayahInSurah: number
): Promise<Blob | null> => {
  try {
    const blob = await get<Blob>(ayahKey(reciterId, surahNumber, ayahInSurah));
    if (blob && blob.size > 0) {
      rememberMemAyahUrl(ayahKey(reciterId, surahNumber, ayahInSurah), URL.createObjectURL(blob));
      return blob;
    }
    return null;
  } catch {
    return null;
  }
};

export const USER_SELF_RECITER_ID = 'user_self_reciter';

export const saveUserVoiceAyahBlob = async (
  surahNumber: number,
  ayahInSurah: number,
  blob: Blob
): Promise<void> => {
  try {
    await set(ayahKey(USER_SELF_RECITER_ID, surahNumber, ayahInSurah), blob);
  } catch {
    // ignore storage quota errors gracefully
  }
};

export const markUserVoiceSurahSynced = async (surahNumber: number): Promise<void> => {
  try {
    await set(`${SURAH_AUDIO_PREFIX}done:${USER_SELF_RECITER_ID}:${surahNumber}`, true);
  } catch {
    // ignore
  }
};

export interface AudioDownloadProgress {
  percent: number;
  completedUnits: number;
  totalUnits: number;
}

export const downloadReciterSurahForOffline = async (
  reciter: Reciter,
  surahNumber: number,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<boolean> => {
  if (reciter.audioType === 'surah') {
    const existing = await getCachedSurahBlob(reciter.id, surahNumber);
    if (existing) {
      onProgress?.({ percent: 100, completedUnits: 1, totalUnits: 1 });
      return true;
    }

    const url = getSurahAudioUrl(reciter, surahNumber);
    if (!url) throw new Error('Audio unavailable for this Surah');

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const total = Number(res.headers.get('content-length') || 0);
    if (res.body) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.length;
          onProgress?.({
            percent: total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 50,
            completedUnits: Math.round(loaded / 1024),
            totalUnits: total > 0 ? Math.round(total / 1024) : 100,
          });
        }
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
      await set(surahKey(reciter.id, surahNumber), blob);
      onProgress?.({ percent: 100, completedUnits: 1, totalUnits: 1 });
      return true;
    } else {
      const blob = await res.blob();
      await set(surahKey(reciter.id, surahNumber), blob);
      onProgress?.({ percent: 100, completedUnits: 1, totalUnits: 1 });
      return true;
    }
  }

  // Ayah-by-Ayah reciter: fetch Surah metadata & cache all Ayah MP3s in batches
  const surahData = await fetchSurah(surahNumber);
  const ayahs = surahData.ayahs;
  const total = ayahs.length;
  let completed = 0;
  const BATCH_SIZE = 4;

  for (let i = 0; i < ayahs.length; i += BATCH_SIZE) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const batch = ayahs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (ayah) => {
        const key = ayahKey(reciter.id, surahNumber, ayah.numberInSurah);
        const existing = await get<Blob>(key);
        if (!existing || existing.size === 0) {
          const url = getAyahAudioUrl(reciter, surahNumber, ayah.numberInSurah, ayah.number);
          const r = await fetch(url, { signal });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const blob = await r.blob();
          await set(key, blob);
        }
        completed += 1;
        onProgress?.({
          percent: Math.round((completed / total) * 100),
          completedUnits: completed,
          totalUnits: total,
        });
      })
    );
  }

  await set(`${SURAH_AUDIO_PREFIX}done:${reciter.id}:${surahNumber}`, true);
  onProgress?.({ percent: 100, completedUnits: total, totalUnits: total });
  return true;
};

const getMergedSurahMp3Blob = async (
  reciter: Reciter,
  surahNumber: number,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<Blob> => {
  await downloadReciterSurahForOffline(reciter, surahNumber, onProgress, signal);

  if (reciter.audioType === 'surah') {
    const b = await getCachedSurahBlob(reciter.id, surahNumber);
    if (!b) throw new Error('Audio download failed');
    return b;
  }

  const surahData = await fetchSurah(surahNumber);
  const parts: Blob[] = [];
  for (const ay of surahData.ayahs) {
    const b = await getCachedAyahBlob(reciter.id, surahNumber, ay.numberInSurah);
    if (b) parts.push(b);
  }
  if (parts.length === 0) throw new Error('Audio download failed');
  return new Blob(parts, { type: 'audio/mpeg' });
};

export const exportReciterSurahMp3ToDevice = async (
  reciter: Reciter,
  surahNumber: number,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const finalBlob = await getMergedSurahMp3Blob(reciter, surahNumber, onProgress, signal);
  triggerBlobDownload(
    finalBlob,
    `Rattil-${reciter.id}-Surah-${String(surahNumber).padStart(3, '0')}.mp3`
  );
};

// Snap offset to nearest MP3 frame sync header (0xFF 0xE0 mask)
const findNearestMp3Frame = (bytes: Uint8Array, startIdx: number): number => {
  const safeStart = Math.max(0, Math.min(startIdx, bytes.length - 2));
  const limit = Math.min(bytes.length - 1, safeStart + 8192);
  for (let i = safeStart; i < limit; i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      return i;
    }
  }
  return safeStart;
};

export const exportSingleAyahMp3ToDevice = async (
  reciter: Reciter,
  surahData: SurahData,
  ayahIndex: number,
  surahTimings?: AyahTiming[] | null,
  knownDurationSec?: number,
  signal?: AbortSignal
): Promise<void> => {
  const ayah = surahData.ayahs[ayahIndex];
  if (!ayah) throw new Error('Invalid Ayah');

  const padS = String(surahData.number).padStart(3, '0');
  const padA = String(ayah.numberInSurah).padStart(3, '0');

  if (reciter.audioType === 'ayah') {
    let blob = await getCachedAyahBlob(reciter.id, surahData.number, ayah.numberInSurah);
    if (!blob) {
      const url = getAyahAudioUrl(reciter, surahData.number, ayah.numberInSurah, ayah.number);
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      blob = await res.blob();
      await set(ayahKey(reciter.id, surahData.number, ayah.numberInSurah), blob);
    }
    triggerBlobDownload(blob, `Rattil-${reciter.id}-S${padS}-A${padA}.mp3`);
    return;
  }

  // Surah-level reciter: download/use cached Surah MP3 and extract proportional MP3 frames
  const surahBlob = await getMergedSurahMp3Blob(reciter, surahData.number, undefined, signal);
  const buffer = await surahBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  let startFrac = 0;
  let endFrac = 1;

  if (surahTimings && surahTimings.length > 0) {
    const lastEndMs =
      knownDurationSec && knownDurationSec > 0
        ? knownDurationSec * 1000
        : Math.max(...surahTimings.map((t) => t.end_time), 1);
    const tm = surahTimings.find((t) => t.ayah === ayah.numberInSurah);
    if (tm && lastEndMs > 0) {
      startFrac = Math.max(0, tm.start_time / lastEndMs);
      endFrac = Math.min(1, tm.end_time / lastEndMs);
    }
  } else {
    const estTotal = Math.max(knownDurationSec || 120, surahData.ayahs.length * 6);
    const { startSec, endSec } = estimateAyahTimeRange(
      surahData.ayahs.map((a) => a.text),
      ayahIndex,
      estTotal,
      surahData.number
    );
    startFrac = Math.max(0, startSec / estTotal);
    endFrac = Math.min(1, endSec / estTotal);
  }

  const rawStart = Math.floor(startFrac * bytes.length);
  const rawEnd = Math.min(bytes.length, Math.max(rawStart + 4096, Math.ceil(endFrac * bytes.length)));
  const alignedStart = findNearestMp3Frame(bytes, rawStart);
  const sliceBlob = new Blob([bytes.slice(alignedStart, rawEnd)], { type: 'audio/mpeg' });
  triggerBlobDownload(sliceBlob, `Rattil-${reciter.id}-S${padS}-A${padA}.mp3`);
};

export const downloadFullQuranAudioOfflineForReciter = async (
  reciter: Reciter,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  for (let s = 1; s <= 114; s++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await downloadReciterSurahForOffline(reciter, s, undefined, signal);
    onProgress?.({
      percent: Math.round((s / 114) * 100),
      completedUnits: s,
      totalUnits: 114,
    });
  }
};

export const exportFullQuranReciterZipToDevice = async (
  reciter: Reciter,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const zip = new JSZip();
  const folder = zip.folder(`Rattil-${reciter.id}-Quran-MP3`);

  for (let s = 1; s <= 114; s++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const mp3Blob = await getMergedSurahMp3Blob(reciter, s, undefined, signal);
    const fileName = `${String(s).padStart(3, '0')}.mp3`;
    folder?.file(fileName, mp3Blob);
    onProgress?.({
      percent: Math.round((s / 114) * 95),
      completedUnits: s,
      totalUnits: 114,
    });
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });
  onProgress?.({ percent: 100, completedUnits: 114, totalUnits: 114 });
  triggerBlobDownload(zipBlob, `Rattil-${reciter.id}-Full-Quran-114-MP3.zip`);
};

export const deleteCachedReciterSurah = async (
  reciter: Reciter,
  surahNumber: number
): Promise<void> => {
  try {
    if (reciter.audioType === 'surah') {
      await del(surahKey(reciter.id, surahNumber));
      return;
    }
    await del(`${SURAH_AUDIO_PREFIX}done:${reciter.id}:${surahNumber}`);
    const surahData = await fetchSurah(surahNumber).catch(() => null);
    if (surahData) {
      await Promise.all(
        surahData.ayahs.map((a) => del(ayahKey(reciter.id, surahNumber, a.numberInSurah)))
      );
    }
  } catch {
    // ignore
  }
};

