import { useRef, useState, useCallback, useEffect } from 'react';
import { saveAudioBlob } from '../lib/quranUtils';

export type DirectModelState = 'idle' | 'loading' | 'ready' | 'error';

export interface DirectSpeechCallbacks {
  onTranscript: (text: string, chunkId: string) => void;
  onError?: (errCode: 'mic-denied' | 'unsupported' | 'model-error', detail?: string) => void;
  onPcmFrame?: (pcm16k: Float32Array) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_SAMPLES = Math.floor(TARGET_SAMPLE_RATE * 0.35); // 350ms pre-roll
const RING_BUFFER_MAX_SAMPLES = TARGET_SAMPLE_RATE * 6; // 6s ring buffer for mistake WAV clips
const MAX_ACTIVE_SAMPLES = Math.floor(TARGET_SAMPLE_RATE * 3.0); // flush every ~3.0s on continuous speech
const MIN_VOICED_SAMPLES = Math.floor(TARGET_SAMPLE_RATE * 0.22); // ignore tiny clicks < 220ms
const SILENCE_FLUSH_MS = 460;
const MAX_QUEUED_SAMPLES = TARGET_SAMPLE_RATE * 12;

const HALLUCINATION_PATTERNS = [
  /اشتركوا?\s+في\s+القناة/,
  /لا\s+تنس[ىو]ا?\s+الاشتراك/,
  /شكر[اً]?\s+للمشاهدة/,
  /نانسي\s+قنقر/,
  /ترجمة\s+وتدقيق/,
  /^\s*(ترجمة|موسيقى|تصفيق|ضحك|صمت|نهاية)\s*$/,
];

export function cleanWhisperArabicText(raw: string): string {
  if (!raw) return '';
  const stripped = raw
    .replace(/[،.؟!:«»"'()[\]{}\-—…_/\\*#@~`+=<>|0-9٠-٩]/g, ' ')
    .replace(/[^\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length < 2) return '';
  for (const rx of HALLUCINATION_PATTERNS) {
    if (rx.test(stripped)) return '';
  }
  return stripped;
}

function concatFloat32(chunks: Float32Array[]): Float32Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const out = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function encodeWavMono16k(samples: Float32Array): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function useDirectSpeech(callbacks: DirectSpeechCallbacks) {
  const [modelState, setModelState] = useState<DirectModelState>('idle');
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [isProcessingChunk, setIsProcessingChunk] = useState<boolean>(false);

  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const workerRef = useRef<Worker | null>(null);
  const workerBusyRef = useRef<boolean>(false);
  const modelReadyRef = useRef<boolean>(false);
  const activeListeningRef = useRef<boolean>(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainNodeRef = useRef<GainNode | null>(null);

  // Audio DSP & VAD state
  const preRollRef = useRef<Float32Array[]>([]);
  const preRollSamplesRef = useRef<number>(0);
  const activeChunksRef = useRef<Float32Array[]>([]);
  const activeSamplesRef = useRef<number>(0);
  const ringBufferRef = useRef<Float32Array[]>([]);
  const ringSamplesRef = useRef<number>(0);

  const isSpeakingRef = useRef<boolean>(false);
  const silenceMsRef = useRef<number>(0);
  const voicedSamplesRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.005);
  const lastLevelUiAtRef = useRef<number>(0);

  // Pending worker transcription queue
  const queuedAudioRef = useRef<Float32Array[]>([]);
  const queuedSamplesRef = useRef<number>(0);
  const chunkCounterRef = useRef<number>(0);

  const dispatchNextInQueue = useCallback(() => {
    if (!workerRef.current || workerBusyRef.current || !modelReadyRef.current) return;
    if (queuedChunksLength() === 0) return;

    const merged = concatFloat32(queuedAudioRef.current);
    queuedAudioRef.current = [];
    queuedSamplesRef.current = 0;

    if (merged.length < MIN_VOICED_SAMPLES) return;

    const id = `direct_${++chunkCounterRef.current}`;
    workerBusyRef.current = true;
    setIsProcessingChunk(true);

    try {
      workerRef.current.postMessage({ type: 'transcribe', id, audio: merged }, [merged.buffer]);
    } catch {
      workerBusyRef.current = false;
      setIsProcessingChunk(false);
    }

    function queuedChunksLength() {
      return queuedAudioRef.current.length;
    }
  }, []);

  const ensureWorker = useCallback((): Worker | null => {
    if (typeof Worker === 'undefined') {
      callbacksRef.current.onError?.('unsupported');
      return null;
    }
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(new URL('../workers/whisper.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'loading') {
        modelReadyRef.current = false;
        setModelState('loading');
      } else if (msg.type === 'progress') {
        const pct = typeof msg.progress === 'number' ? msg.progress : 0;
        setLoadProgress(pct);
      } else if (msg.type === 'ready') {
        modelReadyRef.current = true;
        setLoadProgress(100);
        setModelState('ready');
        dispatchNextInQueue();
      } else if (msg.type === 'result') {
        workerBusyRef.current = false;
        setIsProcessingChunk(false);
        const cleaned = cleanWhisperArabicText(String(msg.text || ''));
        if (cleaned && activeListeningRef.current) {
          callbacksRef.current.onTranscript(cleaned, String(msg.id || 'direct'));
        }
        dispatchNextInQueue();
      } else if (msg.type === 'error') {
        if (msg.id) {
          workerBusyRef.current = false;
          setIsProcessingChunk(false);
          dispatchNextInQueue();
        } else {
          setModelState('error');
          callbacksRef.current.onError?.('model-error', String(msg.message || ''));
        }
      }
    };

    worker.onerror = () => {
      workerBusyRef.current = false;
      setIsProcessingChunk(false);
      setModelState('error');
      callbacksRef.current.onError?.('model-error');
    };

    workerRef.current = worker;
    return worker;
  }, [dispatchNextInQueue]);

  const preloadDirectModel = useCallback(() => {
    const worker = ensureWorker();
    if (!worker || modelReadyRef.current) return;
    setModelState((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    worker.postMessage({ type: 'load' });
  }, [ensureWorker]);

  const enqueueSegment = useCallback(
    (pcm: Float32Array) => {
      if (!activeListeningRef.current || pcm.length < MIN_VOICED_SAMPLES) return;

      queuedAudioRef.current.push(pcm);
      queuedSamplesRef.current += pcm.length;

      // Keep queue bounded in case user speaks continuously while 1st download finishes
      while (queuedSamplesRef.current > MAX_QUEUED_SAMPLES && queuedAudioRef.current.length > 1) {
        const dropped = queuedAudioRef.current.shift();
        if (dropped) queuedSamplesRef.current -= dropped.length;
      }

      dispatchNextInQueue();
    },
    [dispatchNextInQueue]
  );

  const flushActiveSpeech = useCallback(() => {
    if (activeChunksRef.current.length === 0) return;
    if (voicedSamplesRef.current >= MIN_VOICED_SAMPLES) {
      const merged = concatFloat32(activeChunksRef.current);
      enqueueSegment(merged);
    }
    activeChunksRef.current = [];
    activeSamplesRef.current = 0;
    voicedSamplesRef.current = 0;
    isSpeakingRef.current = false;
    silenceMsRef.current = 0;
  }, [enqueueSegment]);

  const teardownAudioPipeline = useCallback(() => {
    activeListeningRef.current = false;
    setAudioLevel(0);
    setIsProcessingChunk(false);

    if (processorNodeRef.current) {
      try {
        processorNodeRef.current.onaudioprocess = null;
        processorNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      processorNodeRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }

    if (muteGainNodeRef.current) {
      try {
        muteGainNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      muteGainNodeRef.current = null;
    }

    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }

    preRollRef.current = [];
    preRollSamplesRef.current = 0;
    activeChunksRef.current = [];
    activeSamplesRef.current = 0;
    voicedSamplesRef.current = 0;
    isSpeakingRef.current = false;
    silenceMsRef.current = 0;
    queuedAudioRef.current = [];
    queuedSamplesRef.current = 0;
  }, []);

  const startDirectMic = useCallback(async (): Promise<boolean> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      callbacksRef.current.onError?.('unsupported');
      return false;
    }

    // Begin loading or reusing cached Whisper model in Web Worker immediately
    preloadDirectModel();

    teardownAudioPipeline();
    activeListeningRef.current = true;
    ringBufferRef.current = [];
    ringSamplesRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      if (!activeListeningRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      const bufferSize = 4096;
      const processor = ctx.createScriptProcessor(bufferSize, 1, 1);
      processorNodeRef.current = processor;

      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      muteGainNodeRef.current = muteGain;

      const inputRate = ctx.sampleRate || 48000;
      const step = inputRate / TARGET_SAMPLE_RATE;

      processor.onaudioprocess = (audioEv: AudioProcessingEvent) => {
        if (!activeListeningRef.current) return;
        const input = audioEv.inputBuffer.getChannelData(0);
        if (!input || input.length === 0) return;

        // Downsample linearly from device sampleRate -> 16kHz mono
        const outLen = Math.max(1, Math.floor(input.length / step));
        const downsampled = new Float32Array(outLen);
        let energySum = 0;

        for (let i = 0; i < outLen; i++) {
          const pos = i * step;
          const idx0 = Math.floor(pos);
          const idx1 = Math.min(input.length - 1, idx0 + 1);
          const frac = pos - idx0;
          const sample = input[idx0] * (1 - frac) + input[idx1] * frac;
          downsampled[i] = sample;
          energySum += sample * sample;
        }

        const rms = Math.sqrt(energySum / outLen);
        const frameDurationMs = (outLen / TARGET_SAMPLE_RATE) * 1000;
        callbacksRef.current.onPcmFrame?.(downsampled);

        // Throttled live volume indicator (0..1)
        const now = performance.now();
        if (now - lastLevelUiAtRef.current > 85) {
          lastLevelUiAtRef.current = now;
          const normalizedLevel = Math.min(1, Math.max(0, (rms - 0.004) / 0.09));
          setAudioLevel(normalizedLevel);
        }

        // Maintain rolling ring buffer for optional mistake clip recording
        ringBufferRef.current.push(downsampled);
        ringSamplesRef.current += outLen;
        while (
          ringSamplesRef.current > RING_BUFFER_MAX_SAMPLES &&
          ringBufferRef.current.length > 1
        ) {
          const oldest = ringBufferRef.current.shift();
          if (oldest) ringSamplesRef.current -= oldest.length;
        }

        // Adaptive voice activity detection
        const speechThreshold = Math.min(0.034, Math.max(0.011, noiseFloorRef.current * 2.5));
        const isFrameVoiced = rms >= speechThreshold;

        if (!isSpeakingRef.current) {
          // Track ambient noise floor softly during silence
          noiseFloorRef.current = noiseFloorRef.current * 0.94 + Math.min(rms, 0.025) * 0.06;

          // Keep short pre-roll buffer
          preRollRef.current.push(downsampled);
          preRollSamplesRef.current += outLen;
          while (preRollSamplesRef.current > PRE_ROLL_SAMPLES && preRollRef.current.length > 1) {
            const popped = preRollRef.current.shift();
            if (popped) preRollSamplesRef.current -= popped.length;
          }

          if (isFrameVoiced) {
            isSpeakingRef.current = true;
            silenceMsRef.current = 0;
            activeChunksRef.current = [...preRollRef.current];
            activeSamplesRef.current = preRollSamplesRef.current;
            voicedSamplesRef.current = outLen;
            preRollRef.current = [];
            preRollSamplesRef.current = 0;
          }
          return;
        }

        // Currently inside active utterance
        activeChunksRef.current.push(downsampled);
        activeSamplesRef.current += outLen;

        if (isFrameVoiced) {
          voicedSamplesRef.current += outLen;
          silenceMsRef.current = 0;
        } else {
          silenceMsRef.current += frameDurationMs;
        }

        if (
          silenceMsRef.current >= SILENCE_FLUSH_MS ||
          activeSamplesRef.current >= MAX_ACTIVE_SAMPLES
        ) {
          flushActiveSpeech();
        }
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);

      return true;
    } catch {
      teardownAudioPipeline();
      callbacksRef.current.onError?.('mic-denied');
      return false;
    }
  }, [flushActiveSpeech, preloadDirectModel, teardownAudioPipeline]);

  const stopDirectMic = useCallback(() => {
    // Flush whatever short final words were just spoken before stopping
    if (isSpeakingRef.current && voicedSamplesRef.current >= MIN_VOICED_SAMPLES) {
      flushActiveSpeech();
    }
    teardownAudioPipeline();
  }, [flushActiveSpeech, teardownAudioPipeline]);

  const captureDirectClip = useCallback(async (key: string): Promise<boolean> => {
    if (ringBufferRef.current.length === 0) return false;
    try {
      const pcm = concatFloat32(ringBufferRef.current);
      if (pcm.length < MIN_VOICED_SAMPLES) return false;
      const wavBlob = encodeWavMono16k(pcm);
      await saveAudioBlob(key, wavBlob);
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetDirectClipSegment = useCallback(() => {
    ringBufferRef.current = [];
    ringSamplesRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      teardownAudioPipeline();
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [teardownAudioPipeline]);

  return {
    modelState,
    loadProgress,
    audioLevel,
    isProcessingChunk,
    preloadDirectModel,
    startDirectMic,
    stopDirectMic,
    captureDirectClip,
    resetDirectClipSegment,
  };
}
