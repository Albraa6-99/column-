import { useState, useRef, useEffect, type FormEvent } from 'react';
import {
  X,
  Lock,
  Sparkles,
  Volume2,
  Image as ImageIcon,
  Video,
  Download,
  Loader2,
  Play,
  Pause,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { cn } from '../lib/utils';
import { triggerBlobDownload } from '../lib/reciterAudioCache';

interface SecretAdStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AdKind = 'audio' | 'image_spec' | 'video_spec';

interface VideoScene {
  durationSec: number;
  headline: string;
  caption: string;
  accentHex: string;
}

const base64ToBlob = (b64: string, mimeType: string): Blob => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
};

const getAspectDims = (ratio: '1:1' | '9:16' | '16:9'): [number, number] => {
  if (ratio === '9:16') return [1080, 1920];
  if (ratio === '16:9') return [1920, 1080];
  return [1080, 1080];
};

const wrapCanvasText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
};

const renderPosterImage = async (
  spec: {
    headline: string;
    subheadline: string;
    featureBadges: string[];
    cta: string;
    bgStart: string;
    bgEnd: string;
    accent: string;
  },
  ratio: '1:1' | '9:16' | '16:9',
  lang: 'ar' | 'en'
): Promise<Blob> => {
  const [w, h] = getAspectDims(ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, /^#[0-9a-fA-F]{6}$/.test(spec.bgStart) ? spec.bgStart : '#071b14');
  grad.addColorStop(1, /^#[0-9a-fA-F]{6}$/.test(spec.bgEnd) ? spec.bgEnd : '#0f3628');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const accent = /^#[0-9a-fA-F]{6}$/.test(spec.accent) ? spec.accent : '#e9c349';

  // Ambient glow circles
  ctx.fillStyle = `${accent}24`;
  ctx.beginPath();
  ctx.arc(w * 0.22, h * 0.2, Math.min(w, h) * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.8, Math.min(w, h) * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Glass Card Frame
  ctx.strokeStyle = `${accent}aa`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(64, 64, w - 128, h - 128, 48);
  ctx.stroke();

  // Brand Tag
  ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 42px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(lang === 'ar' ? 'رتِّل  ·  Rattil Quran' : 'Rattil  ·  رتِّل', w / 2, h * 0.16);

  // Headline
  ctx.fillStyle = '#f8faf8';
  ctx.font = `bold ${ratio === '16:9' ? 62 : 66}px "Cairo", "Plus Jakarta Sans", sans-serif`;
  const hLines = wrapCanvasText(ctx, spec.headline, w - 210).slice(0, 3);
  let y = h * 0.3;
  for (const hl of hLines) {
    ctx.fillText(hl, w / 2, y);
    y += 86;
  }

  // Subheadline
  ctx.fillStyle = '#cde3d8';
  ctx.font = '34px "Cairo", "Plus Jakarta Sans", sans-serif';
  const sLines = wrapCanvasText(ctx, spec.subheadline, w - 240).slice(0, 3);
  y += 26;
  for (const sl of sLines) {
    ctx.fillText(sl, w / 2, y);
    y += 50;
  }

  // Feature pills
  const badges = (spec.featureBadges || []).slice(0, 3);
  y += 40;
  for (const b of badges) {
    const pillW = Math.min(w - 220, 640);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.roundRect((w - pillW) / 2, y - 38, pillW, 64, 32);
    ctx.fill();
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(b, w / 2, y + 4);
    y += 82;
  }

  // CTA Pill
  const ctaW = Math.min(w - 240, 520);
  const ctaY = h - 190;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect((w - ctaW) / 2, ctaY, ctaW, 82, 41);
  ctx.fill();
  ctx.fillStyle = '#091812';
  ctx.font = 'bold 34px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(spec.cta, w / 2, ctaY + 52);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Poster failed'))), 'image/png', 0.95);
  });
};

const renderMotionPromoVideo = async (
  spec: {
    title: string;
    cta: string;
    scenes: VideoScene[];
    audioBlob?: Blob;
  },
  ratio: '1:1' | '9:16' | '16:9',
  lang: 'ar' | 'en'
): Promise<Blob> => {
  const [w, h] = ratio === '9:16' ? [720, 1280] : ratio === '16:9' ? [1280, 720] : [800, 800];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const canvasStream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  let combinedStream: MediaStream = canvasStream;
  let totalMs = Math.max(
    8000,
    spec.scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec) * 1000, 0)
  );

  if (spec.audioBlob && spec.audioBlob.size > 0) {
    try {
      audioCtx = new AudioContext();
      const arr = await spec.audioBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arr);
      totalMs = Math.max(totalMs, Math.ceil(decoded.duration * 1000) + 400);
      audioDest = audioCtx.createMediaStreamDestination();
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = decoded;
      audioSource.connect(audioDest);
      combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks(),
      ]);
    } catch {
      // Proceed cleanly with video tracks if AudioContext blocked
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      if (audioCtx) void audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start(250);
  audioSource?.start(0);

  const startTime = performance.now();
  const scenes = spec.scenes.length > 0 ? spec.scenes : [{ durationSec: 5, headline: spec.title, caption: spec.cta, accentHex: '#6effc0' }];

  const drawFrame = () => {
    const elapsed = performance.now() - startTime;
    const progress = Math.min(1, elapsed / totalMs);
    const sceneFloat = progress * scenes.length;
    const sceneIdx = Math.min(scenes.length - 1, Math.floor(sceneFloat));
    const localProgress = sceneFloat - sceneIdx;
    const scene = scenes[sceneIdx];
    const accent = /^#[0-9a-fA-F]{6}$/.test(scene.accentHex) ? scene.accentHex : '#6effc0';

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#071711');
    grad.addColorStop(1, '#0d2b20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated radial pulse
    const radius = Math.min(w, h) * (0.28 + 0.08 * Math.sin(elapsed / 500));
    ctx.fillStyle = `${accent}26`;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.44, radius, 0, Math.PI * 2);
    ctx.fill();

    // Rounded glass border
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(36, 36, w - 72, h - 72, 34);
    ctx.stroke();

    ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';

    // Brand badge
    ctx.fillStyle = '#e9c349';
    ctx.font = 'bold 28px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(lang === 'ar' ? 'رتِّل  ·  رفيقك للقرآن الكريم' : 'Rattil  ·  Quran Companion', w / 2, 100);

    // Animated Scene Text entrance
    const alpha = Math.min(1, localProgress * 3.5);
    ctx.globalAlpha = alpha;
    const yShift = (1 - alpha) * 24;

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${w >= 1000 ? 52 : 44}px "Cairo", "Plus Jakarta Sans", sans-serif`;
    const hLines = wrapCanvasText(ctx, scene.headline, w - 140).slice(0, 2);
    let y = h * 0.42 + yShift;
    for (const hl of hLines) {
      ctx.fillText(hl, w / 2, y);
      y += 62;
    }

    ctx.fillStyle = '#cce3d8';
    ctx.font = `${w >= 1000 ? 30 : 26}px "Cairo", "Plus Jakarta Sans", sans-serif`;
    const cLines = wrapCanvasText(ctx, scene.caption, w - 160).slice(0, 3);
    y += 16;
    for (const cl of cLines) {
      ctx.fillText(cl, w / 2, y);
      y += 40;
    }

    ctx.globalAlpha = 1;
    // Bottom CTA bar
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(w / 2 - 200, h - 120, 400, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#071711';
    ctx.font = 'bold 24px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(spec.cta, w / 2, h - 84);

    if (elapsed < totalMs) {
      requestAnimationFrame(drawFrame);
    } else if (recorder.state === 'recording') {
      recorder.stop();
    }
  };

  requestAnimationFrame(drawFrame);
  return donePromise;
};

export function SecretAdStudioModal({ isOpen, onClose }: SecretAdStudioModalProps) {
  const { language, t } = useSettings();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [kind, setKind] = useState<AdKind>('audio');
  const [adLang, setAdLang] = useState<'ar' | 'en'>(language);
  const [voiceGender, setVoiceGender] = useState<'male' | 'female'>('male');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '9:16' | '16:9'>('1:1');
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState('inspiring');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  const [generatedText, setGeneratedText] = useState<{
    headline: string;
    body: string;
    cta: string;
  } | null>(null);
  const [assetBlob, setAssetBlob] = useState<Blob | null>(null);
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [assetFilename, setAssetFilename] = useState('');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (assetUrl) URL.revokeObjectURL(assetUrl);
    };
  }, [assetUrl]);

  if (!isOpen) return null;

  const handleCloseAndLock = () => {
    setToken(null);
    setPassword('');
    setAuthError('');
    setGeneratedText(null);
    if (assetUrl) URL.revokeObjectURL(assetUrl);
    setAssetUrl(null);
    setAssetBlob(null);
    audioElRef.current?.pause();
    setIsPlayingAudio(false);
    onClose();
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setAuthError(t.studioWrongPass);
        return;
      }
      const data = await res.json();
      setToken(data.token);
      setPassword('');
    } catch {
      setAuthError(t.studioWrongPass);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGenerateAd = async () => {
    if (!token) return;
    setGenerating(true);
    setGenError('');
    if (assetUrl) {
      URL.revokeObjectURL(assetUrl);
      setAssetUrl(null);
    }
    setAssetBlob(null);
    setGeneratedText(null);

    try {
      const res = await fetch('/api/admin/generate-ad', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          kind,
          lang: adLang,
          topic,
          tone,
          voiceGender,
          aspectRatio,
        }),
      });

      if (res.status === 401) {
        setToken(null);
        setAuthError(t.studioWrongPass);
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Generation failed');
      }

      const data = await res.json();

      if (data.kind === 'audio') {
        const wavBlob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
        const url = URL.createObjectURL(wavBlob);
        setAssetBlob(wavBlob);
        setAssetUrl(url);
        setAssetFilename(`Rattil-Audio-Promo-${adLang}.wav`);
        setGeneratedText({
          headline: data.headline,
          body: data.script,
          cta: data.cta,
        });
      } else if (data.kind === 'image_spec') {
        const posterBlob = await renderPosterImage(data, aspectRatio, adLang);
        const url = URL.createObjectURL(posterBlob);
        setAssetBlob(posterBlob);
        setAssetUrl(url);
        setAssetFilename(`Rattil-Poster-${aspectRatio.replace(':', 'x')}-${adLang}.png`);
        setGeneratedText({
          headline: data.headline,
          body: `${data.subheadline}\n• ${(data.featureBadges || []).join('\n• ')}`,
          cta: data.cta,
        });
      } else if (data.kind === 'video_spec') {
        const wavBlob = data.audioBase64
          ? base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav')
          : undefined;
        const webmBlob = await renderMotionPromoVideo(
          {
            title: data.title,
            cta: data.cta,
            scenes: data.scenes || [],
            audioBlob: wavBlob,
          },
          aspectRatio,
          adLang
        );
        const url = URL.createObjectURL(webmBlob);
        setAssetBlob(webmBlob);
        setAssetUrl(url);
        setAssetFilename(`Rattil-Video-Promo-${aspectRatio.replace(':', 'x')}-${adLang}.webm`);
        setGeneratedText({
          headline: data.title,
          body: data.voiceoverScript,
          cta: data.cta,
        });
      }
    } catch (err: any) {
      setGenError(String(err?.message || 'Error generating ad'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-5"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="ui-panel rounded-3xl p-4 sm:p-6 w-full max-w-xl max-h-[90dvh] overflow-y-auto shadow-2xl flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-2 text-[var(--color-primary)]">
            <Lock size={18} />
            <h3 className="text-base sm:text-lg font-bold">
              {token ? t.studioTitle : t.studioPassTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCloseAndLock}
            className="min-h-[38px] min-w-[38px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>

        {!token ? (
          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
              {t.studioPassDesc}
            </p>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.studioPassPlaceholder}
              className="w-full min-h-[44px] liquid-inner-card rounded-full px-4 text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
            />
            {authError && (
              <span className="text-xs font-semibold text-[var(--color-error)]">{authError}</span>
            )}
            <button
              type="submit"
              disabled={authLoading || !password}
              className="w-full min-h-[44px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {authLoading ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
              <span>{t.studioUnlockBtn}</span>
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Kind Tabs */}
            <div className="grid grid-cols-3 gap-1.5 liquid-glass-pill p-1">
              {(
                [
                  ['audio', t.studioKindAudio, Volume2],
                  ['image_spec', t.studioKindImage, ImageIcon],
                  ['video_spec', t.studioKindVideo, Video],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={cn(
                    'min-h-[38px] px-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                    kind === k
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-on-surface-variant)]'
                  )}
                >
                  <Icon size={14} />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-[var(--color-primary)]">
                  {t.studioLangLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAdLang('ar')}
                    className={cn(
                      'min-h-[38px] rounded-full border text-xs font-bold cursor-pointer',
                      adLang === 'ar'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    العربية
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdLang('en')}
                    className={cn(
                      'min-h-[38px] rounded-full border text-xs font-bold cursor-pointer',
                      adLang === 'en'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                        : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                    )}
                  >
                    English
                  </button>
                </div>
              </div>

              {kind !== 'image_spec' ? (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-[var(--color-primary)]">
                    {t.studioVoiceLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVoiceGender('male')}
                      className={cn(
                        'min-h-[38px] rounded-full border text-xs font-bold cursor-pointer',
                        voiceGender === 'male'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {t.aiVoiceMale}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceGender('female')}
                      className={cn(
                        'min-h-[38px] rounded-full border text-xs font-bold cursor-pointer',
                        voiceGender === 'female'
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {t.aiVoiceFemale}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-[var(--color-primary)]">
                    {t.studioAspectLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['1:1', '9:16', '16:9'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAspectRatio(r)}
                        className={cn(
                          'min-h-[38px] rounded-full border text-xs font-bold cursor-pointer',
                          aspectRatio === r
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                            : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {kind === 'video_spec' && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-[var(--color-primary)]">
                  {t.studioAspectLabel}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['1:1', '9:16', '16:9'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAspectRatio(r)}
                      className={cn(
                        'min-h-[36px] rounded-full border text-xs font-bold cursor-pointer',
                        aspectRatio === r
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                          : 'border-[var(--glass-border)] text-[var(--color-on-surface-variant)]'
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-[var(--color-primary)]">
                {t.studioTopicLabel}
              </label>
              <textarea
                rows={2}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t.studioTopicPlaceholder}
                className="w-full liquid-inner-card rounded-3xl px-4 py-2.5 text-xs sm:text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-[var(--color-primary)]">
                {t.studioToneLabel}
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="min-h-[40px] liquid-inner-card rounded-full px-3.5 text-xs text-[var(--color-on-surface)] outline-none"
              >
                <option value="inspiring">روحاني ملهم / Inspiring & Spiritual</option>
                <option value="modern">عصري تقني / Modern & Tech</option>
                <option value="ramadan">أجواء إيمانية وخشوع / Devotional</option>
              </select>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateAd}
              className="w-full min-h-[46px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {generating ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
              <span>{generating ? t.studioGenerating : t.studioGenerateBtn}</span>
            </button>

            {genError && (
              <div className="p-3 rounded-3xl bg-[var(--color-error-dim)]/35 border border-[var(--color-error)] text-xs text-[var(--color-error)]">
                {genError}
              </div>
            )}

            {generatedText && assetUrl && assetBlob && (
              <div className="liquid-inner-card p-4 rounded-3xl flex flex-col gap-3">
                <h4 className="font-bold text-sm text-[var(--color-secondary)]">
                  {generatedText.headline}
                </h4>
                <p className="text-xs leading-relaxed text-[var(--color-on-surface)] whitespace-pre-line">
                  {generatedText.body}
                </p>

                {kind === 'audio' && (
                  <div className="flex items-center gap-2">
                    <audio
                      ref={audioElRef}
                      src={assetUrl}
                      onEnded={() => setIsPlayingAudio(false)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!audioElRef.current) return;
                        if (isPlayingAudio) {
                          audioElRef.current.pause();
                          setIsPlayingAudio(false);
                        } else {
                          void audioElRef.current.play();
                          setIsPlayingAudio(true);
                        }
                      }}
                      className="min-h-[40px] px-4 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isPlayingAudio ? <Pause size={14} /> : <Play size={14} />}
                      <span>{generatedText.cta}</span>
                    </button>
                  </div>
                )}

                {kind === 'image_spec' && (
                  <img
                    src={assetUrl}
                    alt={generatedText.headline}
                    className="w-full max-h-80 object-contain rounded-2xl border border-[var(--glass-border)]"
                  />
                )}

                {kind === 'video_spec' && (
                  <video
                    src={assetUrl}
                    controls
                    className="w-full max-h-80 rounded-2xl border border-[var(--glass-border)] bg-black"
                  />
                )}

                <button
                  type="button"
                  onClick={() => triggerBlobDownload(assetBlob, assetFilename)}
                  className="w-full min-h-[42px] rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download size={15} />
                  <span>{t.studioDownloadAssetBtn}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCloseAndLock}
              className="w-full min-h-[40px] rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer"
            >
              {t.studioLockBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
