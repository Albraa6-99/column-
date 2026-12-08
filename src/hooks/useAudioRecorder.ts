import { useRef, useCallback } from 'react';
import { saveAudioBlob } from '../lib/quranUtils';

export function useAudioRecorder() {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeRef = useRef(false);
  const mimeTypeRef = useRef<string>('audio/webm');

  const initStream = useCallback(async (): Promise<MediaStream | null> => {
    if (streamRef.current && streamRef.current.active) {
      return streamRef.current;
    }
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      return stream;
    } catch {
      return null;
    }
  }, []);

  const startCycle = useCallback(async () => {
    if (typeof MediaRecorder === 'undefined') return;
    const stream = await initStream();
    if (!stream) return;

    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore stop errors
    }

    chunksRef.current = [];
    try {
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      mimeTypeRef.current = recorder.mimeType || supportedType || 'audio/webm';

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      activeRef.current = true;
    } catch {
      activeRef.current = false;
    }
  }, [initStream]);

  // Saves the currently captured audio segment (what the user just recited) and immediately starts a fresh cycle
  const captureMistakeClip = useCallback(
    async (key: string): Promise<boolean> => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        return false;
      }

      return new Promise<boolean>((resolve) => {
        const mimeType = mimeTypeRef.current;
        const capturedChunks = [...chunksRef.current];

        recorder.onstop = async () => {
          const finalChunks = chunksRef.current.length > 0 ? chunksRef.current : capturedChunks;
          const blob = new Blob(finalChunks, { type: mimeType });
          let saved = false;
          if (blob.size > 0) {
            await saveAudioBlob(key, blob);
            saved = true;
          }
          if (activeRef.current) {
            startCycle();
          }
          resolve(saved);
        };

        try {
          recorder.stop();
        } catch {
          resolve(false);
        }
      });
    },
    [startCycle]
  );

  // Call when moving cleanly to a new Ayah so the rolling segment stays short and focused on the active Ayah
  const resetSegment = useCallback(() => {
    if (activeRef.current) {
      startCycle();
    }
  }, [startCycle]);

  const stopSessionRecorder = useCallback(() => {
    activeRef.current = false;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  return {
    startSessionRecorder: startCycle,
    captureMistakeClip,
    resetSegment,
    stopSessionRecorder,
  };
}
