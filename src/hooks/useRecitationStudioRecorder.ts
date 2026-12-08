import { useRef, useState, useCallback, useEffect } from 'react';
import { RecitationStudioMode } from '../types';
import {
  type AudioTakeSegment,
  type MergedStudioRecording,
  convertAudioTakeToWavBlob,
  mergeCleanAyahTakesToWav,
} from '../lib/audioMerge';

export interface CommittedAyahClip {
  ayahNumberInSurah: number;
  blob: Blob;
  durationSec: number;
  isCleanTake: boolean;
}

export interface StudioSessionResult {
  merged: MergedStudioRecording;
  ayahClips: CommittedAyahClip[];
}

function concatPcmChunks(chunks: Float32Array[]): Float32Array {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Float32Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

export function useRecitationStudioRecorder() {
  const [studioRecordingActive, setStudioRecordingActive] = useState(false);
  const [committedAyahNumbers, setCommittedAyahNumbers] = useState<number[]>([]);
  const [retakesSkipped, setRetakesSkipped] = useState(0);
  const [isMergingRecording, setIsMergingRecording] = useState(false);

  const activeRef = useRef(false);
  const useDirectPcmRef = useRef(false);
  const currentAyahNumRef = useRef<number>(1);
  const takeDirtyRef = useRef<boolean>(false);
  const retakesCountRef = useRef<number>(0);

  // MediaRecorder state (used in 'browser' mic engine)
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string>('audio/webm');

  // PCM chunks state (used in 'direct' mic engine so we share the same mic stream cleanly)
  const pcmChunksRef = useRef<Float32Array[]>([]);

  // Committed Ayah segments keyed by numberInSurah
  const committedMapRef = useRef<Map<number, AudioTakeSegment>>(new Map<number, AudioTakeSegment>());
  const dirtyMapRef = useRef<Map<number, boolean>>(new Map<number, boolean>());

  const getSortedCommittedKeys = (): number[] => {
    const keys: number[] = [];
    committedMapRef.current.forEach((_v, k) => keys.push(k));
    return keys.sort((a, b) => a - b);
  };

  const getSortedCommittedSegments = (): AudioTakeSegment[] => {
    const list: AudioTakeSegment[] = [];
    committedMapRef.current.forEach((v) => list.push(v));
    return list.sort((a, b) => a.ayahNumberInSurah - b.ayahNumberInSurah);
  };

  // Serialize recorder stop/restart transitions cleanly
  const opQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const enqueueOp = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const p = opQueueRef.current.then(fn, fn);
    opQueueRef.current = p.catch(() => {});
    return p;
  }, []);

  const startFreshMediaRecorderCycle = useCallback(async (): Promise<boolean> => {
    if (typeof MediaRecorder === 'undefined') return false;
    try {
      if (!streamRef.current || !streamRef.current.active) {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
          return false;
        }
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }

      if (!activeRef.current) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        return false;
      }

      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.onstop = null;
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }

      chunksRef.current = [];
      const stream = streamRef.current;
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      mimeTypeRef.current = recorder.mimeType || supportedType || 'audio/webm';

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.start(200);
      recorderRef.current = recorder;
      return true;
    } catch {
      return false;
    }
  }, []);

  const stopCurrentRecorderToBlob = useCallback(async (): Promise<Blob | null> => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') {
      const leftover = chunksRef.current;
      chunksRef.current = [];
      return leftover.length > 0 ? new Blob(leftover, { type: mimeTypeRef.current }) : null;
    }
    return new Promise<Blob | null>((resolve) => {
      const mimeType = mimeTypeRef.current;
      const snapshot = [...chunksRef.current];
      rec.onstop = () => {
        const finalChunks = chunksRef.current.length > 0 ? chunksRef.current : snapshot;
        chunksRef.current = [];
        recorderRef.current = null;
        if (finalChunks.length === 0) {
          resolve(null);
        } else {
          resolve(new Blob(finalChunks, { type: mimeType }));
        }
      };
      try {
        rec.stop();
      } catch {
        recorderRef.current = null;
        chunksRef.current = [];
        resolve(null);
      }
    });
  }, []);

  const startStudioSession = useCallback(
    async (initialAyahNum: number, useDirectPcm: boolean): Promise<boolean> => {
      return enqueueOp(async () => {
        committedMapRef.current.clear();
        dirtyMapRef.current.clear();
        pcmChunksRef.current = [];
        chunksRef.current = [];
        takeDirtyRef.current = false;
        retakesCountRef.current = 0;
        currentAyahNumRef.current = initialAyahNum;
        useDirectPcmRef.current = useDirectPcm;
        activeRef.current = true;
        setCommittedAyahNumbers([]);
        setRetakesSkipped(0);

        if (useDirectPcm) {
          setStudioRecordingActive(true);
          return true;
        }

        const ok = await startFreshMediaRecorderCycle();
        setStudioRecordingActive(ok);
        if (!ok) {
          activeRef.current = false;
        }
        return ok;
      });
    },
    [enqueueOp, startFreshMediaRecorderCycle]
  );

  const pushRawPcmFrame = useCallback((frame: Float32Array) => {
    if (!activeRef.current || !useDirectPcmRef.current) return;
    pcmChunksRef.current.push(new Float32Array(frame));
  }, []);

  const restartAyahTake = useCallback(
    async (ayahNumberInSurah: number) => {
      return enqueueOp(async () => {
        if (!activeRef.current) return;
        currentAyahNumRef.current = ayahNumberInSurah;
        takeDirtyRef.current = false;
        retakesCountRef.current += 1;
        setRetakesSkipped(retakesCountRef.current);

        // Remove any previous take for this same Ayah so only the clean retake remains
        committedMapRef.current.delete(ayahNumberInSurah);
        setCommittedAyahNumbers(getSortedCommittedKeys());

        if (useDirectPcmRef.current) {
          pcmChunksRef.current = [];
          return;
        }

        await stopCurrentRecorderToBlob(); // discard flawed audio
        if (activeRef.current) {
          await startFreshMediaRecorderCycle();
        }
      });
    },
    [enqueueOp, startFreshMediaRecorderCycle, stopCurrentRecorderToBlob]
  );

  const commitAyahAndContinue = useCallback(
    async (
      completedAyahNum: number,
      nextAyahNum: number | null,
      studioMode: RecitationStudioMode
    ) => {
      return enqueueOp(async () => {
        if (!activeRef.current) return;
        const wasDirty = takeDirtyRef.current;

        if (useDirectPcmRef.current) {
          const mergedPcm = concatPcmChunks(pcmChunksRef.current);
          pcmChunksRef.current = [];
          const shouldKeep =
            mergedPcm.length > 1600 && (studioMode === 'full' || !wasDirty);
          if (shouldKeep) {
            committedMapRef.current.set(completedAyahNum, {
              ayahNumberInSurah: completedAyahNum,
              pcm16k: mergedPcm,
            });
            dirtyMapRef.current.set(completedAyahNum, wasDirty);
            setCommittedAyahNumbers(getSortedCommittedKeys());
          }
        } else {
          const blob = await stopCurrentRecorderToBlob();
          const shouldKeep =
            blob && blob.size > 400 && (studioMode === 'full' || !wasDirty);
          if (shouldKeep && blob) {
            committedMapRef.current.set(completedAyahNum, {
              ayahNumberInSurah: completedAyahNum,
              blob,
            });
            dirtyMapRef.current.set(completedAyahNum, wasDirty);
            setCommittedAyahNumbers(getSortedCommittedKeys());
          }
          if (activeRef.current && nextAyahNum !== null) {
            await startFreshMediaRecorderCycle();
          }
        }

        takeDirtyRef.current = false;
        if (nextAyahNum !== null) {
          currentAyahNumRef.current = nextAyahNum;
        }
      });
    },
    [enqueueOp, startFreshMediaRecorderCycle, stopCurrentRecorderToBlob]
  );

  const markTakeDirty = useCallback(() => {
    takeDirtyRef.current = true;
  }, []);

  const pauseAndDiscardCurrentTake = useCallback(async () => {
    return enqueueOp(async () => {
      if (!activeRef.current) return;
      takeDirtyRef.current = false;
      retakesCountRef.current += 1;
      setRetakesSkipped(retakesCountRef.current);
      if (useDirectPcmRef.current) {
        pcmChunksRef.current = [];
        return;
      }
      await stopCurrentRecorderToBlob();
    });
  }, [enqueueOp, stopCurrentRecorderToBlob]);

  const resumeAyahTake = useCallback(
    async (ayahNumberInSurah: number) => {
      return enqueueOp(async () => {
        if (!activeRef.current) return;
        currentAyahNumRef.current = ayahNumberInSurah;
        takeDirtyRef.current = false;
        if (useDirectPcmRef.current) {
          pcmChunksRef.current = [];
          return;
        }
        await startFreshMediaRecorderCycle();
      });
    },
    [enqueueOp, startFreshMediaRecorderCycle]
  );

  const stopAndMergeSession = useCallback(
    async (meta: {
      surahNumber: number;
      surahName: string;
      mode: RecitationStudioMode;
      includeTrailingActiveTake: boolean;
    }): Promise<StudioSessionResult | null> => {
      return enqueueOp(async () => {
        if (!activeRef.current) return null;
        const trailingAyah = currentAyahNumRef.current;
        const wasDirty = takeDirtyRef.current;

        // Capture any active trailing segment if clean or in 'full' mode
        if (useDirectPcmRef.current) {
          const mergedPcm = concatPcmChunks(pcmChunksRef.current);
          pcmChunksRef.current = [];
          if (
            meta.includeTrailingActiveTake &&
            mergedPcm.length > 3200 &&
            (meta.mode === 'full' || !wasDirty) &&
            !committedMapRef.current.has(trailingAyah)
          ) {
            committedMapRef.current.set(trailingAyah, {
              ayahNumberInSurah: trailingAyah,
              pcm16k: mergedPcm,
            });
            dirtyMapRef.current.set(trailingAyah, wasDirty);
          }
        } else {
          const blob = await stopCurrentRecorderToBlob();
          if (
            meta.includeTrailingActiveTake &&
            blob &&
            blob.size > 800 &&
            (meta.mode === 'full' || !wasDirty) &&
            !committedMapRef.current.has(trailingAyah)
          ) {
            committedMapRef.current.set(trailingAyah, {
              ayahNumberInSurah: trailingAyah,
              blob,
            });
            dirtyMapRef.current.set(trailingAyah, wasDirty);
          }
        }

        activeRef.current = false;
        setStudioRecordingActive(false);

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }

        const segments = getSortedCommittedSegments();
        if (segments.length === 0) return null;

        setIsMergingRecording(true);
        try {
          const ayahClips: CommittedAyahClip[] = [];
          for (const seg of segments) {
            const wav = await convertAudioTakeToWavBlob(seg);
            if (wav && wav.blob.size > 0) {
              ayahClips.push({
                ayahNumberInSurah: seg.ayahNumberInSurah,
                blob: wav.blob,
                durationSec: wav.durationSec,
                isCleanTake: !(dirtyMapRef.current.get(seg.ayahNumberInSurah) ?? false),
              });
            }
          }

          const merged = await mergeCleanAyahTakesToWav(segments);
          if (!merged) return null;
          const url = URL.createObjectURL(merged.blob);
          const mergedRecording: MergedStudioRecording = {
            blob: merged.blob,
            url,
            durationSec: merged.durationSec,
            surahNumber: meta.surahNumber,
            surahName: meta.surahName,
            startAyah: segments[0].ayahNumberInSurah,
            endAyah: segments[segments.length - 1].ayahNumberInSurah,
            mode: meta.mode,
            ayahsCount: segments.length,
            retakesSkipped: retakesCountRef.current,
            createdAt: new Date().toISOString(),
          };
          return {
            merged: mergedRecording,
            ayahClips,
          };
        } finally {
          setIsMergingRecording(false);
        }
      });
    },
    [enqueueOp, stopCurrentRecorderToBlob]
  );

  const cancelStudioSession = useCallback(() => {
    activeRef.current = false;
    setStudioRecordingActive(false);
    pcmChunksRef.current = [];
    chunksRef.current = [];
    committedMapRef.current.clear();
    dirtyMapRef.current.clear();
    setCommittedAyahNumbers([]);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelStudioSession();
    };
  }, [cancelStudioSession]);

  return {
    studioRecordingActive,
    committedAyahNumbers,
    retakesSkipped,
    isMergingRecording,
    startStudioSession,
    pushRawPcmFrame,
    restartAyahTake,
    commitAyahAndContinue,
    markTakeDirty,
    pauseAndDiscardCurrentTake,
    resumeAyahTake,
    stopAndMergeSession,
    cancelStudioSession,
  };
}
