import {
  ADHAN_DUA_AR,
  ADHAN_DUA_EN,
  ADHAN_FALLBACK_AUDIO_URLS,
  MuezzinEntry,
} from '../data/muezzins';
import { playGuideMaleVoice, stopGuideVoice } from './guideNarrator';
import { AdhanLengthMode, Language, PrayerKey } from '../types';

export interface AdhanPlaybackState {
  playing: boolean;
  muezzinNameAr: string;
  muezzinNameEn: string;
  prayerKey: PrayerKey | 'preview';
  phase: 'announcer' | 'adhan' | 'dua' | 'idle';
}

type StateListener = (state: AdhanPlaybackState) => void;

const listeners = new Set<StateListener>();
let activeAudio: HTMLAudioElement | null = null;
let shortCutoffTimer: ReturnType<typeof setTimeout> | null = null;
let currentState: AdhanPlaybackState = {
  playing: false,
  muezzinNameAr: '',
  muezzinNameEn: '',
  prayerKey: 'preview',
  phase: 'idle',
};

const emitState = (next: Partial<AdhanPlaybackState>) => {
  currentState = { ...currentState, ...next };
  for (const fn of listeners) {
    try {
      fn(currentState);
    } catch {
      // ignore listener error
    }
  }
};

export const subscribeAdhanPlayback = (fn: StateListener): (() => void) => {
  listeners.add(fn);
  fn(currentState);
  return () => listeners.delete(fn);
};

export const getAdhanPlaybackState = (): AdhanPlaybackState => currentState;

export const stopAdhanPlayback = () => {
  if (shortCutoffTimer) {
    clearTimeout(shortCutoffTimer);
    shortCutoffTimer = null;
  }
  stopGuideVoice();
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  emitState({ playing: false, phase: 'idle' });
};

const PRAYER_AR_NAMES: Record<PrayerKey | 'preview', string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  preview: 'الصلاة',
};

const PRAYER_EN_NAMES: Record<PrayerKey | 'preview', string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
  preview: 'Prayer',
};

const playSingleAudioUrl = (
  url: string,
  shortMode: boolean,
  runId: number,
  activeRunIdRef: () => number
): Promise<boolean> => {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    activeAudio = audio;
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (shortCutoffTimer) {
        clearTimeout(shortCutoffTimer);
        shortCutoffTimer = null;
      }
      resolve(ok);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    audio
      .play()
      .then(() => {
        if (runId !== activeRunIdRef()) {
          audio.pause();
          finish(true);
          return;
        }
        if (shortMode) {
          // Short mode plays opening Takbirat & Shahadah (~22 seconds) cleanly then finishes
          shortCutoffTimer = setTimeout(() => {
            if (activeAudio === audio) {
              try {
                audio.pause();
              } catch {
                // ignore
              }
              finish(true);
            }
          }, 22000);
        }
      })
      .catch(() => finish(false));
  });
};

let playbackRunCounter = 0;

export async function playAdhanWithOptions(options: {
  muezzin: MuezzinEntry;
  lengthMode: AdhanLengthMode;
  prayerKey: PrayerKey | 'preview';
  language: Language;
  cityLabel: string;
  announceFirst: boolean;
}): Promise<void> {
  stopAdhanPlayback();
  const runId = ++playbackRunCounter;
  const getRunId = () => playbackRunCounter;

  const { muezzin, lengthMode, prayerKey, language, cityLabel, announceFirst } = options;
  emitState({
    playing: true,
    muezzinNameAr: muezzin.nameAr,
    muezzinNameEn: muezzin.nameEn,
    prayerKey,
    phase: announceFirst ? 'announcer' : 'adhan',
  });

  if (announceFirst) {
    const script =
      language === 'ar'
        ? `حان الآن موعد أذان ${PRAYER_AR_NAMES[prayerKey]} بتوقيت ${cityLabel}، بصوت ${muezzin.nameAr}.`
        : `It is now time for ${PRAYER_EN_NAMES[prayerKey]} Adhan in ${cityLabel}, recited by ${muezzin.nameEn}.`;
    await playGuideMaleVoice(script, language).catch(() => {});
  }

  if (runId !== playbackRunCounter) return;
  emitState({ phase: 'adhan' });

  const candidateUrls = Array.from(
    new Set(
      [muezzin.audioUrl, muezzin.fallbackUrl, ...ADHAN_FALLBACK_AUDIO_URLS].filter(
        (u): u is string => Boolean(u && u.startsWith('https://'))
      )
    )
  );

  let playedOk = false;
  for (const url of candidateUrls) {
    if (runId !== playbackRunCounter) return;
    playedOk = await playSingleAudioUrl(url, lengthMode === 'short', runId, getRunId);
    if (playedOk) break;
  }

  if (runId !== playbackRunCounter) return;

  if (lengthMode === 'with_dua') {
    emitState({ phase: 'dua' });
    const duaText = language === 'ar' ? ADHAN_DUA_AR : ADHAN_DUA_EN;
    await playGuideMaleVoice(duaText, language).catch(() => {});
  } else if (!playedOk) {
    // Voice fallback if audio blocked offline
    const fallbackChant =
      language === 'ar'
        ? 'الله أكبر الله أكبر، أشهد أن لا إله إلا الله، أشهد أن محمداً رسول الله، حي على الصلاة، حي على الفلاح، الله أكبر الله أكبر، لا إله إلا الله.'
        : 'Allahu Akbar, Allahu Akbar. Ashhadu an la ilaha illallah. Ashhadu anna Muhammadan Rasulullah.';
    await playGuideMaleVoice(fallbackChant, language).catch(() => {});
  }

  if (runId === playbackRunCounter) {
    stopAdhanPlayback();
  }
}
