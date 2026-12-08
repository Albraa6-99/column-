import { env, pipeline } from '@huggingface/transformers';

// Configure HuggingFace Transformers for browser WebGPU / single-thread WASM (no COOP/COEP headers required)
env.allowLocalModels = false;
if (typeof self !== 'undefined' && !self.crossOriginIsolated && env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
}

const MODEL_ID = 'onnx-community/whisper-tiny';

type AsrTranscriber = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{ text?: string } | Array<{ text?: string }>>;

let transcriberInstance: AsrTranscriber | null = null;
let loadPromise: Promise<AsrTranscriber> | null = null;
let activeBackend: 'webgpu' | 'wasm' = 'wasm';

interface FileProgressState {
  loaded: number;
  total: number;
}

const fileProgressMap = new Map<string, FileProgressState>();
let maxReportedPct = 0;

function emitProgress(info: any) {
  if (!info) return;
  if (info.status === 'progress' && info.file) {
    const loaded = typeof info.loaded === 'number' ? info.loaded : 0;
    const total = typeof info.total === 'number' && info.total > 0 ? info.total : 100;
    fileProgressMap.set(String(info.file), { loaded, total });

    let sumLoaded = 0;
    let sumTotal = 0;
    for (const item of fileProgressMap.values()) {
      sumLoaded += item.loaded;
      sumTotal += item.total;
    }

    if (sumTotal > 0) {
      const pct = Math.min(99, Math.max(maxReportedPct, Math.round((sumLoaded / sumTotal) * 100)));
      maxReportedPct = pct;
      self.postMessage({ type: 'progress', progress: pct, file: String(info.file) });
    }
  } else if (info.status === 'ready') {
    maxReportedPct = 100;
    self.postMessage({ type: 'progress', progress: 100 });
  }
}

async function ensureTranscriber(): Promise<AsrTranscriber> {
  if (transcriberInstance) return transcriberInstance;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    self.postMessage({ type: 'loading' });
    fileProgressMap.clear();
    maxReportedPct = 0;

    const createAsr = pipeline as unknown as (
      task: string,
      model: string,
      opts: Record<string, unknown>
    ) => Promise<AsrTranscriber>;

    const wasmInstance = await createAsr('automatic-speech-recognition', MODEL_ID, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: emitProgress,
    });
    transcriberInstance = wasmInstance;
    activeBackend = 'wasm';
    self.postMessage({ type: 'ready', backend: activeBackend });
    return wasmInstance;
  })().catch((err) => {
    loadPromise = null;
    transcriberInstance = null;
    throw err;
  });

  return loadPromise;
}

self.addEventListener('message', async (event: MessageEvent) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'load') {
    try {
      await ensureTranscriber();
    } catch (err) {
      self.postMessage({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to load Whisper model',
      });
    }
    return;
  }

  if (data.type === 'transcribe') {
    const id = String(data.id ?? '');
    const audio = data.audio as Float32Array | undefined;
    if (!audio || audio.length === 0) {
      self.postMessage({ type: 'result', id, text: '' });
      return;
    }

    try {
      const transcriber = await ensureTranscriber();
      const output = await transcriber(audio, {
        language: 'arabic',
        task: 'transcribe',
        return_timestamps: false,
      });

      const rawText = Array.isArray(output)
        ? output.map((item) => item?.text || '').join(' ')
        : output?.text || '';

      self.postMessage({ type: 'result', id, text: rawText.trim() });
    } catch (err) {
      self.postMessage({
        type: 'error',
        id,
        message: err instanceof Error ? err.message : 'Transcription error',
      });
    }
  }
});
