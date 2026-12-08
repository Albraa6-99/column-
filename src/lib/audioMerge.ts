import { Language, RecitationStudioMode } from '../types';

export interface AudioTakeSegment {
  ayahNumberInSurah: number;
  blob?: Blob;
  pcm16k?: Float32Array;
}

export interface MergedStudioRecording {
  blob: Blob;
  url: string;
  durationSec: number;
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  mode: RecitationStudioMode;
  ayahsCount: number;
  retakesSkipped: number;
  createdAt: string;
}

const OUTPUT_SAMPLE_RATE = 24000;

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (input.length === 0) return input;
  if (fromRate === toRate) return new Float32Array(input);
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx0 = Math.floor(pos);
    const idx1 = Math.min(input.length - 1, idx0 + 1);
    const frac = pos - idx0;
    out[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
  }
  return out;
}

function mixAudioBufferToMono(audioBuf: AudioBuffer): Float32Array {
  const len = audioBuf.length;
  const channels = audioBuf.numberOfChannels;
  if (channels <= 1) {
    return resampleLinear(audioBuf.getChannelData(0), audioBuf.sampleRate, OUTPUT_SAMPLE_RATE);
  }
  const mixed = new Float32Array(len);
  for (let ch = 0; ch < channels; ch++) {
    const chData = audioBuf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      mixed[i] += chData[i] / channels;
    }
  }
  return resampleLinear(mixed, audioBuf.sampleRate, OUTPUT_SAMPLE_RATE);
}

function trimAndFadeSegment(samples: Float32Array): Float32Array {
  if (samples.length === 0) return samples;
  const threshold = 0.008;
  const padSamples = Math.floor(OUTPUT_SAMPLE_RATE * 0.08);
  let first = -1;
  let last = -1;

  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) >= threshold) {
      first = i;
      break;
    }
  }
  if (first === -1) {
    // Keep very short quiet breath if the entire clip was soft
    return samples.slice(0, Math.min(samples.length, Math.floor(OUTPUT_SAMPLE_RATE * 0.5)));
  }

  for (let i = samples.length - 1; i >= first; i--) {
    if (Math.abs(samples[i]) >= threshold) {
      last = i;
      break;
    }
  }

  const start = Math.max(0, first - padSamples);
  const end = Math.min(samples.length, last + padSamples);
  const slice = new Float32Array(samples.slice(start, end));

  // Gentle 15ms fade-in & 20ms fade-out to prevent any click/pop between merged Ayahs
  const fadeInLen = Math.min(Math.floor(slice.length / 4), Math.floor(OUTPUT_SAMPLE_RATE * 0.015));
  const fadeOutLen = Math.min(Math.floor(slice.length / 4), Math.floor(OUTPUT_SAMPLE_RATE * 0.02));
  for (let i = 0; i < fadeInLen; i++) {
    slice[i] *= i / Math.max(1, fadeInLen);
  }
  for (let i = 0; i < fadeOutLen; i++) {
    const idx = slice.length - 1 - i;
    if (idx >= 0) slice[idx] *= i / Math.max(1, fadeOutLen);
  }
  return slice;
}

function encodeWavMono(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function mergeCleanAyahTakesToWav(
  takes: AudioTakeSegment[]
): Promise<{ blob: Blob; durationSec: number } | null> {
  if (takes.length === 0) return null;

  const sorted = [...takes].sort((a, b) => a.ayahNumberInSurah - b.ayahNumberInSurah);
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = AudioCtx ? new AudioCtx() : null;

  const decodedParts: Float32Array[] = [];

  try {
    for (const seg of sorted) {
      if (seg.pcm16k && seg.pcm16k.length > 0) {
        const resampled = resampleLinear(seg.pcm16k, 16000, OUTPUT_SAMPLE_RATE);
        const trimmed = trimAndFadeSegment(resampled);
        if (trimmed.length > 0) decodedParts.push(trimmed);
      } else if (seg.blob && seg.blob.size > 0 && ctx) {
        try {
          const arrBuf = await seg.blob.arrayBuffer();
          const audioBuf = await ctx.decodeAudioData(arrBuf);
          const mono = mixAudioBufferToMono(audioBuf);
          const trimmed = trimAndFadeSegment(mono);
          if (trimmed.length > 0) decodedParts.push(trimmed);
        } catch {
          // Skip unreadable micro-clip safely without aborting the rest
        }
      }
    }
  } finally {
    if (ctx) {
      try {
        await ctx.close();
      } catch {
        // ignore
      }
    }
  }

  if (decodedParts.length === 0) {
    // Fallback: if browser couldn't decode WebM in memory, concatenate raw blob if single segment
    const firstBlob = sorted.find((s) => s.blob && s.blob.size > 0)?.blob;
    if (firstBlob) {
      return { blob: firstBlob, durationSec: 0 };
    }
    return null;
  }

  const gapSamples = Math.floor(OUTPUT_SAMPLE_RATE * 0.22); // 220ms natural pause between Ayahs
  let totalSamples = 0;
  for (let i = 0; i < decodedParts.length; i++) {
    totalSamples += decodedParts[i].length;
    if (i < decodedParts.length - 1) totalSamples += gapSamples;
  }

  const merged = new Float32Array(totalSamples);
  let cursor = 0;
  for (let i = 0; i < decodedParts.length; i++) {
    merged.set(decodedParts[i], cursor);
    cursor += decodedParts[i].length;
    if (i < decodedParts.length - 1) {
      cursor += gapSamples;
    }
  }

  const wavBlob = encodeWavMono(merged, OUTPUT_SAMPLE_RATE);
  const durationSec = totalSamples / OUTPUT_SAMPLE_RATE;
  return { blob: wavBlob, durationSec };
}

export async function convertAudioTakeToWavBlob(
  seg: AudioTakeSegment
): Promise<{ blob: Blob; durationSec: number } | null> {
  return mergeCleanAyahTakesToWav([seg]);
}

export function buildRecordingFilename(recording: MergedStudioRecording): string {
  const ext = recording.blob.type.includes('webm') ? 'webm' : 'wav';
  return `Rattil-Surah-${recording.surahNumber}-Ayah-${recording.startAyah}-${recording.endAyah}.${ext}`;
}

export function downloadStudioRecording(recording: MergedStudioRecording): void {
  const a = document.createElement('a');
  a.href = recording.url;
  a.download = buildRecordingFilename(recording);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function shareOrDownloadRecording(
  recording: MergedStudioRecording,
  language: Language
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const filename = buildRecordingFilename(recording);
  const title =
    language === 'ar'
      ? `تلاوة ${recording.surahName} (الآيات ${recording.startAyah}–${recording.endAyah})`
      : `${recording.surahName} Recitation (Ayahs ${recording.startAyah}-${recording.endAyah})`;
  const text =
    language === 'ar'
      ? `تسجيل تلاوة من تطبيق رتِّل · ${recording.surahName} (${recording.startAyah}–${recording.endAyah})`
      : `Quran recitation recorded with Rattil · ${recording.surahName} (${recording.startAyah}-${recording.endAyah})`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([recording.blob], filename, {
        type: recording.blob.type || 'audio/wav',
      });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({ files: [file], title, text });
        return 'shared';
      }
    } catch (err: any) {
      if (err && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  downloadStudioRecording(recording);
  return 'downloaded';
}
