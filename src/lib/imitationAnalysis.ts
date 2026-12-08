import { isQuranWordMatch, stripTashkeel, tokenizeAyah } from './quranUtils';

export interface ImitationSegment {
  id: string;
  index: number;
  text: string;
  words: string[];
  hasWaqfMark: boolean;
  waqfSymbol?: string;
  maddCount: number;
  ghunnahCount: number;
  startFraction: number;
  endFraction: number;
}

export interface ImitationWordEval {
  raw: string;
  matched: boolean;
}

export interface ImitationTranscriptEvaluation {
  totalWords: number;
  matchedWords: number;
  missedWords: string[];
  wordAccuracyPercent: number;
  spokenText: string;
  wordEvaluations: ImitationWordEval[];
}

export interface ImitationAcousticAnalysis {
  durationSec: number;
  targetDurationSec: number;
  paceRatio: number;
  paceStatus: 'matched' | 'faster' | 'slower';
  toneExpressive: boolean;
  pitchSpanSemitones: number;
  pauseCount: number;
  waqfAligned: boolean;
  maddBalanced: boolean;
  waveform: number[];
}

export function compareImitationTranscript(
  expectedText: string,
  spokenRaw: string
): ImitationTranscriptEvaluation {
  const expectedTokens = tokenizeAyah(expectedText).filter((tk) => !tk.isOrnament);
  const spokenWords = stripTashkeel(spokenRaw)
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (expectedTokens.length === 0) {
    return {
      totalWords: 0,
      matchedWords: 0,
      missedWords: [],
      wordAccuracyPercent: 100,
      spokenText: spokenRaw.trim(),
      wordEvaluations: [],
    };
  }

  let spCursor = 0;
  let matchedCount = 0;
  const missedWords: string[] = [];
  const wordEvaluations: ImitationWordEval[] = [];

  for (const tok of expectedTokens) {
    let foundIdx = -1;
    const lookAheadLimit = Math.min(spokenWords.length, spCursor + 4);
    for (let j = spCursor; j < lookAheadLimit; j++) {
      if (isQuranWordMatch(spokenWords[j], tok.raw, 'reading')) {
        foundIdx = j;
        break;
      }
    }
    if (foundIdx >= 0) {
      matchedCount += 1;
      spCursor = foundIdx + 1;
      wordEvaluations.push({ raw: tok.raw, matched: true });
    } else {
      missedWords.push(tok.raw);
      wordEvaluations.push({ raw: tok.raw, matched: false });
    }
  }

  const wordAccuracyPercent =
    spokenWords.length === 0
      ? 0
      : Math.round((matchedCount / Math.max(1, expectedTokens.length)) * 100);

  return {
    totalWords: expectedTokens.length,
    matchedWords: matchedCount,
    missedWords,
    wordAccuracyPercent,
    spokenText: spokenRaw.trim(),
    wordEvaluations,
  };
}

const WAQF_REGEX = /[\u06D6-\u06DC]/g;
const MADD_REGEX = /(\u0653|\u0622|[\u064E]\u0627|[\u064F]\u0648|[\u0650]\u064A|\u0670)/g;
const GHUNNAH_SHADDAH_REGEX = /([\u0646\u0645]\u0651|\u0651)/g;

function scorePhoneticWeight(text: string): number {
  const letters = text.replace(/\s+/g, '').length;
  const maddMatches = (text.match(MADD_REGEX) || []).length;
  const shaddahMatches = (text.match(GHUNNAH_SHADDAH_REGEX) || []).length;
  const waqfMatches = (text.match(WAQF_REGEX) || []).length;
  return Math.max(2, letters + maddMatches * 3.5 + shaddahMatches * 1.5 + waqfMatches * 2.5);
}

export function splitAyahIntoImitationSegments(ayahText: string): ImitationSegment[] {
  const rawTokens = ayahText.trim().split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return [];

  // Group standalone Waqf symbols with preceding token so pauses attach cleanly
  const groupedWords: string[] = [];
  for (const tk of rawTokens) {
    if (/^[\u06D6-\u06ED]+$/.test(tk) && groupedWords.length > 0) {
      groupedWords[groupedWords.length - 1] = `${groupedWords[groupedWords.length - 1]} ${tk}`;
    } else {
      groupedWords.push(tk);
    }
  }

  // First pass: split at Quranic Waqf marks
  const rawChunks: string[][] = [];
  let buffer: string[] = [];
  for (const w of groupedWords) {
    buffer.push(w);
    if (WAQF_REGEX.test(w)) {
      rawChunks.push(buffer);
      buffer = [];
    }
    WAQF_REGEX.lastIndex = 0;
  }
  if (buffer.length > 0) {
    rawChunks.push(buffer);
  }

  // Second pass: sub-split any long chunk (> 6 words) into ~4-word breathable practice phrases
  const finalChunks: string[][] = [];
  for (const chunk of rawChunks) {
    if (chunk.length <= 6) {
      finalChunks.push(chunk);
    } else {
      const targetParts = Math.ceil(chunk.length / 4.5);
      const step = Math.ceil(chunk.length / targetParts);
      for (let i = 0; i < chunk.length; i += step) {
        const sub = chunk.slice(i, i + step);
        if (sub.length === 1 && finalChunks.length > 0) {
          finalChunks[finalChunks.length - 1] = [...finalChunks[finalChunks.length - 1], ...sub];
        } else {
          finalChunks.push(sub);
        }
      }
    }
  }

  const weights = finalChunks.map((ch) => scorePhoneticWeight(ch.join(' ')));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  let running = 0;

  return finalChunks.map((words, idx) => {
    const text = words.join(' ');
    const waqfFound = text.match(WAQF_REGEX) || [];
    const maddCount = (text.match(MADD_REGEX) || []).length;
    const ghunnahCount = (text.match(GHUNNAH_SHADDAH_REGEX) || []).length;
    const w = weights[idx];
    const startFraction = running / totalWeight;
    running += w;
    const endFraction = idx === finalChunks.length - 1 ? 1 : running / totalWeight;

    return {
      id: `seg_${idx}`,
      index: idx,
      text,
      words,
      hasWaqfMark: waqfFound.length > 0,
      waqfSymbol: waqfFound[waqfFound.length - 1],
      maddCount,
      ghunnahCount,
      startFraction,
      endFraction,
    };
  });
}

function estimatePitchHz(frame: Float32Array, sampleRate: number): number | null {
  let rms = 0;
  for (let i = 0; i < frame.length; i++) {
    rms += frame[i] * frame[i];
  }
  rms = Math.sqrt(rms / frame.length);
  if (rms < 0.015) return null;

  const minLag = Math.floor(sampleRate / 380); // ~380 Hz upper bound
  const maxLag = Math.floor(sampleRate / 70);  // ~70 Hz lower bound
  if (maxLag >= frame.length) return null;

  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    const limit = frame.length - lag;
    for (let i = 0; i < limit; i++) {
      const a = frame[i];
      const b = frame[i + lag];
      num += a * b;
      denA += a * a;
      denB += b * b;
    }
    const denom = Math.sqrt(denA * denB);
    const corr = denom > 1e-6 ? num / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestLag > 0 && bestCorr > 0.42) {
    return sampleRate / bestLag;
  }
  return null;
}

export async function analyzeImitationRecording(
  blob: Blob,
  fallbackDurationSec: number,
  liveEnvelope: number[],
  targetDurationSec: number,
  segment: ImitationSegment
): Promise<ImitationAcousticAnalysis> {
  let durationSec = Math.max(0.4, fallbackDurationSec);
  let waveform: number[] = [];
  let pauseCount = 0;
  let pitchSpanSemitones = 2.5;
  let sustainedHighRatio = 0.45;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const arrayBuf = await blob.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
        durationSec = Math.max(0.4, audioBuf.duration);
        const channel = audioBuf.getChannelData(0);
        const sr = audioBuf.sampleRate;

        // 36-bin RMS waveform
        const bins = 36;
        const binSize = Math.max(1, Math.floor(channel.length / bins));
        let maxRms = 0.001;
        const rawBins: number[] = [];
        for (let b = 0; b < bins; b++) {
          const start = b * binSize;
          const end = Math.min(channel.length, start + binSize);
          let sum = 0;
          for (let i = start; i < end; i++) {
            sum += channel[i] * channel[i];
          }
          const rms = Math.sqrt(sum / Math.max(1, end - start));
          if (rms > maxRms) maxRms = rms;
          rawBins.push(rms);
        }
        waveform = rawBins.map((v) => Math.min(1, Math.max(0.08, v / maxRms)));

        // Frame analysis (40ms windows) for silence/Waqf gaps, sustained Madd energy, and F0 pitch contour
        const frameLen = Math.max(512, Math.floor(sr * 0.04));
        const activeThreshold = Math.max(0.012, maxRms * 0.16);
        const sustainThreshold = Math.max(0.018, maxRms * 0.34);

        let silentRun = 0;
        let speechSeen = false;
        let activeFrames = 0;
        let sustainedFrames = 0;
        const pitches: number[] = [];

        for (let off = 0; off + frameLen <= channel.length; off += frameLen) {
          const slice = channel.subarray(off, off + frameLen);
          let sq = 0;
          for (let i = 0; i < slice.length; i++) sq += slice[i] * slice[i];
          const fRms = Math.sqrt(sq / slice.length);

          if (fRms >= activeThreshold) {
            if (speechSeen && silentRun >= 4) {
              // >= 160ms genuine pause inside/between recitation phrases
              pauseCount += 1;
            }
            speechSeen = true;
            silentRun = 0;
            activeFrames += 1;
            if (fRms >= sustainThreshold) sustainedFrames += 1;

            if (pitches.length < 60) {
              const f0 = estimatePitchHz(slice, sr);
              if (f0) pitches.push(f0);
            }
          } else if (speechSeen) {
            silentRun += 1;
          }
        }

        if (activeFrames > 0) {
          sustainedHighRatio = sustainedFrames / activeFrames;
        }
        if (pitches.length >= 4) {
          const sorted = [...pitches].sort((a, b) => a - b);
          const lowP = sorted[Math.floor(sorted.length * 0.15)];
          const highP = sorted[Math.floor(sorted.length * 0.85)];
          if (lowP > 0 && highP > lowP) {
            pitchSpanSemitones = Number((12 * Math.log2(highP / lowP)).toFixed(1));
          }
        }
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fallback cleanly using live microphone RMS envelope if decodeAudioData fails on device codec
  }

  if (waveform.length === 0) {
    if (liveEnvelope.length > 0) {
      const targetLen = 36;
      const step = liveEnvelope.length / targetLen;
      waveform = Array.from({ length: targetLen }, (_, idx) => {
        const s = liveEnvelope[Math.min(liveEnvelope.length - 1, Math.floor(idx * step))] || 0.12;
        return Math.min(1, Math.max(0.08, s));
      });
    } else {
      waveform = Array.from({ length: 36 }, (_, idx) => 0.25 + ((idx % 5) * 0.12));
    }
  }

  const safeTarget = Math.max(0.8, targetDurationSec);
  const paceRatio = durationSec / safeTarget;
  const paceStatus: 'matched' | 'faster' | 'slower' =
    paceRatio >= 0.78 && paceRatio <= 1.24
      ? 'matched'
      : paceRatio < 0.78
      ? 'faster'
      : 'slower';

  const toneExpressive = pitchSpanSemitones >= 2.0 || sustainedHighRatio >= 0.38;
  const waqfAligned = segment.hasWaqfMark
    ? pauseCount >= 1 || durationSec >= safeTarget * 0.78
    : durationSec >= safeTarget * 0.7;
  const maddBalanced =
    segment.maddCount === 0
      ? paceRatio >= 0.74
      : paceRatio >= 0.8 && sustainedHighRatio >= 0.34;

  return {
    durationSec: Number(durationSec.toFixed(1)),
    targetDurationSec: Number(safeTarget.toFixed(1)),
    paceRatio: Number(paceRatio.toFixed(2)),
    paceStatus,
    toneExpressive,
    pitchSpanSemitones,
    pauseCount,
    waqfAligned,
    maddBalanced,
    waveform,
  };
}
