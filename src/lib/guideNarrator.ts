import { get, set } from 'idb-keyval';
import { Language } from '../types';

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeSpeechSessionId = 0;
let chromeKeepAliveTimer: number | null = null;
let activeFinishResolver: (() => void) | null = null;

// Fast in-memory & IndexedDB cache for Gemini male narrator WAV clips
const TTS_IDB_PREFIX = 'rattil_tts_v2:';
const memAudioBlobCache = new Map<string, Blob>();
const inflightTtsFetches = new Map<string, Promise<Blob | null>>();

function clearChromeKeepAlive() {
  if (chromeKeepAliveTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(chromeKeepAliveTimer);
    chromeKeepAliveTimer = null;
  }
}

export function sanitizeSpokenGuideText(raw: string): string {
  return raw
    .replace(/[*_`#]+/g, ' ')
    .replace(/\s*[·•—–]+\s*/g, '، ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopGuideVoice(): void {
  activeSpeechSessionId += 1;
  clearChromeKeepAlive();

  if (activeFinishResolver) {
    const resolve = activeFinishResolver;
    activeFinishResolver = null;
    resolve();
  }

  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function splitTextIntoSpeechChunks(text: string, maxChunkLen = 360): string[] {
  const normalized = sanitizeSpokenGuideText(text);
  if (!normalized) return [];
  if (normalized.length <= maxChunkLen) return [normalized];

  const sentenceParts = normalized
    .split(/(?<=[.!?؟،؛:\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  const pushWrappedWords = (longSentence: string) => {
    const words = longSentence.split(/\s+/).filter(Boolean);
    let cur = '';
    for (const w of words) {
      if (cur && cur.length + 1 + w.length > maxChunkLen) {
        chunks.push(cur.trim());
        cur = w;
      } else {
        cur = cur ? `${cur} ${w}` : w;
      }
    }
    if (cur.trim()) chunks.push(cur.trim());
  };

  for (const part of sentenceParts) {
    if (part.length > maxChunkLen) {
      if (buffer.trim()) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      pushWrappedWords(part);
      continue;
    }
    if (buffer && buffer.length + 1 + part.length > maxChunkLen) {
      chunks.push(buffer.trim());
      buffer = part;
    } else {
      buffer = buffer ? `${buffer} ${part}` : part;
    }
  }
  if (buffer.trim()) {
    chunks.push(buffer.trim());
  }
  return chunks.length > 0 ? chunks : [normalized];
}

function base64ToAudioBlob(audioBase64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

async function fetchOrCacheMaleTtsBlob(
  chunkText: string,
  lang: Language,
  signal?: AbortSignal
): Promise<Blob | null> {
  const clean = sanitizeSpokenGuideText(chunkText);
  if (!clean) return null;

  const cacheKey = `${lang}:male:${clean}`;
  const memHit = memAudioBlobCache.get(cacheKey);
  if (memHit && memHit.size > 0) return memHit;

  try {
    const idbHit = await get<Blob>(`${TTS_IDB_PREFIX}${cacheKey}`);
    if (idbHit && idbHit.size > 0) {
      memAudioBlobCache.set(cacheKey, idbHit);
      return idbHit;
    }
  } catch {
    // ignore idb read error
  }

  const existingInflight = inflightTtsFetches.get(cacheKey);
  if (existingInflight && !signal?.aborted) {
    return existingInflight;
  }

  const work = (async () => {
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          text: clean,
          lang,
          voiceGender: 'male',
          mode: 'guide',
        }),
      });
      if (!res.ok) return null;
      const { audioBase64, mimeType } = await res.json();
      if (!audioBase64) return null;
      const blob = base64ToAudioBlob(audioBase64, mimeType || 'audio/wav');
      if (memAudioBlobCache.size >= 80) {
        const firstKey = memAudioBlobCache.keys().next().value;
        if (firstKey) memAudioBlobCache.delete(firstKey);
      }
      memAudioBlobCache.set(cacheKey, blob);
      void set(`${TTS_IDB_PREFIX}${cacheKey}`, blob).catch(() => {});
      return blob;
    } catch {
      return null;
    } finally {
      inflightTtsFetches.delete(cacheKey);
    }
  })();

  inflightTtsFetches.set(cacheKey, work);
  return work;
}

export function preloadGuideMaleVoice(text: string, lang: Language): void {
  const chunks = splitTextIntoSpeechChunks(text, 360);
  if (chunks.length > 0) {
    void fetchOrCacheMaleTtsBlob(chunks[0], lang);
  }
}

function pickBestMaleVoice(lang: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const langPrefix = lang === 'ar' ? 'ar' : 'en';
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const maleCandidate = matching.find(
    (v) =>
      /male|tarik|naayf|maged|hamed|majed|david|daniel|alex|google|microsoft|omar|khaled/i.test(
        v.name
      ) && !/female|hoda|laila|salma|sara|zira|samantha|victoria|amina/i.test(v.name)
  );
  return maleCandidate || matching[0] || null;
}

export function speakWithBrowserMaleVoice(
  text: string,
  lang: Language,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    clearChromeKeepAlive();

    const sessionId = ++activeSpeechSessionId;
    const chunks = splitTextIntoSpeechChunks(text, 170);
    if (chunks.length === 0) {
      onEnd?.();
      return false;
    }

    const selectedVoice = pickBestMaleVoice(lang);
    let idx = 0;
    let startedSignaled = false;

    chromeKeepAliveTimer = window.setInterval(() => {
      if (sessionId !== activeSpeechSessionId) {
        clearChromeKeepAlive();
        return;
      }
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore
      }
    }, 6500);

    const speakNextChunk = () => {
      if (sessionId !== activeSpeechSessionId) return;
      if (idx >= chunks.length) {
        clearChromeKeepAlive();
        onEnd?.();
        return;
      }

      const chunkText = chunks[idx];
      idx += 1;

      const utter = new SpeechSynthesisUtterance(chunkText);
      utter.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
      utter.rate = lang === 'ar' ? 0.96 : 0.98;
      utter.pitch = 0.88;
      if (selectedVoice) utter.voice = selectedVoice;

      utter.onstart = () => {
        if (!startedSignaled && sessionId === activeSpeechSessionId) {
          startedSignaled = true;
          onStart?.();
        }
      };
      utter.onend = () => {
        if (sessionId !== activeSpeechSessionId) return;
        window.setTimeout(speakNextChunk, 45);
      };
      utter.onerror = () => {
        if (sessionId !== activeSpeechSessionId) return;
        if (idx < chunks.length) {
          window.setTimeout(speakNextChunk, 60);
        } else {
          clearChromeKeepAlive();
          onEnd?.();
        }
      };

      window.speechSynthesis.speak(utter);
    };

    onStart?.();
    startedSignaled = true;
    speakNextChunk();
    return true;
  } catch {
    clearChromeKeepAlive();
    onEnd?.();
    return false;
  }
}

const playSingleAudioBlob = (
  blob: Blob,
  sessionId: number
): Promise<'ended' | 'aborted' | 'error'> => {
  return new Promise((resolve) => {
    if (sessionId !== activeSpeechSessionId) {
      resolve('aborted');
      return;
    }
    const url = URL.createObjectURL(blob);
    if (activeAudioUrl) {
      try {
        URL.revokeObjectURL(activeAudioUrl);
      } catch {
        // ignore
      }
    }
    activeAudioUrl = url;

    const audio = new Audio(url);
    audio.preload = 'auto';
    activeAudioEl = audio;
    let settled = false;

    const done = (outcome: 'ended' | 'aborted' | 'error') => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    audio.onended = () => done('ended');
    audio.onerror = () => done('error');

    audio.play().catch(() => done('error'));
  });
};

export async function playGuideMaleVoice(
  text: string,
  lang: Language,
  callbacks?: {
    onStateChange?: (state: 'loading' | 'playing' | 'idle') => void;
  }
): Promise<void> {
  const cleanText = sanitizeSpokenGuideText(text);
  if (!cleanText) return;

  stopGuideVoice();

  const sessionId = activeSpeechSessionId;
  const controller = new AbortController();
  activeAbortController = controller;

  const chunks = splitTextIntoSpeechChunks(cleanText, 360).slice(0, 7);
  if (chunks.length === 0) return;

  // Check if first chunk is already cached synchronously in memory for 0ms start
  const firstKey = `${lang}:male:${chunks[0]}`;
  if (!memAudioBlobCache.has(firstKey)) {
    callbacks?.onStateChange?.('loading');
  }

  return new Promise<void>((resolveOuter) => {
    let finished = false;
    const finishAll = () => {
      if (finished) return;
      finished = true;
      if (activeFinishResolver === finishAll) activeFinishResolver = null;
      callbacks?.onStateChange?.('idle');
      resolveOuter();
    };
    activeFinishResolver = finishAll;

    void (async () => {
      try {
        // Kick off chunk 0 fetch and eagerly pre-fetch chunk 1 so multi-sentence guides never pause between sentences
        const firstPromise = fetchOrCacheMaleTtsBlob(chunks[0], lang, controller.signal);
        if (chunks[1]) {
          void fetchOrCacheMaleTtsBlob(chunks[1], lang, controller.signal);
        }

        for (let i = 0; i < chunks.length; i += 1) {
          if (controller.signal.aborted || sessionId !== activeSpeechSessionId) {
            finishAll();
            return;
          }
          const blob =
            i === 0
              ? await firstPromise
              : await fetchOrCacheMaleTtsBlob(chunks[i], lang, controller.signal);

          if (controller.signal.aborted || sessionId !== activeSpeechSessionId) {
            finishAll();
            return;
          }

          // Pre-fetch next chunk while current chunk plays
          if (chunks[i + 1]) {
            void fetchOrCacheMaleTtsBlob(chunks[i + 1], lang, controller.signal);
          }

          if (!blob) {
            // Fallback to browser voice for remaining text if TTS endpoint is unreachable offline
            const remaining = chunks.slice(i).join(' ');
            speakWithBrowserMaleVoice(
              remaining,
              lang,
              () => callbacks?.onStateChange?.('playing'),
              finishAll
            );
            return;
          }

          callbacks?.onStateChange?.('playing');
          const outcome = await playSingleAudioBlob(blob, sessionId);
          if (outcome === 'aborted' || sessionId !== activeSpeechSessionId) {
            finishAll();
            return;
          }
          if (outcome === 'error') {
            const remaining = chunks.slice(i).join(' ');
            speakWithBrowserMaleVoice(
              remaining,
              lang,
              () => callbacks?.onStateChange?.('playing'),
              finishAll
            );
            return;
          }
        }

        if (sessionId === activeSpeechSessionId) {
          stopGuideVoice();
          finishAll();
        }
      } catch {
        if (controller.signal.aborted || sessionId !== activeSpeechSessionId) {
          finishAll();
          return;
        }
        speakWithBrowserMaleVoice(
          cleanText,
          lang,
          () => callbacks?.onStateChange?.('playing'),
          finishAll
        );
      }
    })();
  });
}
