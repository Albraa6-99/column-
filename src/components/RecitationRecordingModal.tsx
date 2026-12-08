import { X, Share2, Download, RotateCcw, Sparkles, CheckCircle2, Clock } from 'lucide-react';
import { useSettings } from '../SettingsContext';
import {
  type MergedStudioRecording,
  downloadStudioRecording,
  shareOrDownloadRecording,
} from '../lib/audioMerge';

interface RecitationRecordingModalProps {
  recording: MergedStudioRecording | null;
  isOpen: boolean;
  onClose: () => void;
  onRecordAgain: () => void;
  onNotify: (msg: string) => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function RecitationRecordingModal({
  recording,
  isOpen,
  onClose,
  onRecordAgain,
  onNotify,
}: RecitationRecordingModalProps) {
  const { language, t } = useSettings();
  if (!isOpen || !recording) return null;

  const uiDir = language === 'ar' ? 'rtl' : 'ltr';
  const rangeText = t.recStudioModalAyahsRange
    .replace('{start}', String(recording.startAyah))
    .replace('{end}', String(recording.endAyah));

  const handleShare = async () => {
    const outcome = await shareOrDownloadRecording(recording, language);
    if (outcome === 'shared') {
      onNotify(t.recStudioSharedSuccess);
    } else if (outcome === 'downloaded') {
      onNotify(t.recStudioDownloadedSuccess);
    }
  };

  const handleDownload = () => {
    downloadStudioRecording(recording);
    onNotify(t.recStudioDownloadedSuccess);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
      dir={uiDir}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ui-panel w-full sm:max-w-lg max-h-[88dvh] rounded-t-[28px] rounded-b-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--color-on-surface-variant)]/30 mx-auto mt-2.5 mb-0.5 shrink-0" />

        <div className="px-4 sm:px-5 py-3 border-b border-[var(--glass-border)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-[var(--color-primary)] min-w-0">
            <CheckCircle2 size={18} className="shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)] truncate">
              {t.recStudioModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-5 py-4 pb-[calc(24px+env(safe-area-inset-bottom,0px))] space-y-3.5">
          {/* Surah & Range Header */}
          <div className="liquid-inner-card rounded-3xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-quran font-bold text-[var(--color-secondary)]" dir="rtl">
                {recording.surahName}
              </span>
              <span className="px-3 py-1 rounded-full bg-[var(--color-primary-dim)]/45 border border-[var(--color-primary)]/40 text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1">
                <Sparkles size={12} />
                <span>
                  {recording.mode === 'full'
                    ? t.recStudioModalModeFullBadge
                    : t.recStudioModalModeCleanBadge}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-on-surface-variant)] tabular-nums">
              <span className="font-semibold text-[var(--color-on-surface)]">{rangeText}</span>
              <span>·</span>
              <span>
                {t.recStudioModalCleanAyahs}: <strong className="text-[var(--color-primary)]">{recording.ayahsCount}</strong>
              </span>
              {recording.durationSec > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} />
                    {t.recStudioModalDuration}: <strong>{formatDuration(recording.durationSec)}</strong>
                  </span>
                </>
              )}
              {recording.mode !== 'full' && recording.retakesSkipped > 0 && (
                <>
                  <span>·</span>
                  <span className="text-[var(--color-secondary)] font-semibold">
                    {t.recStudioModalRetakesSkipped}: {recording.retakesSkipped}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Native Audio Player */}
          <div className="liquid-inner-card rounded-3xl p-3.5">
            <audio controls src={recording.url} className="w-full h-10" preload="metadata" />
          </div>

          {/* Share / Download / Record Again Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleShare}
              className="w-full min-h-[46px] px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer"
            >
              <Share2 size={16} className="shrink-0" />
              <span>{t.recStudioShareBtn}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="min-h-[42px] px-4 py-2 rounded-full liquid-inner-card border-[var(--color-secondary)]/45 text-[var(--color-secondary)] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[var(--color-secondary)]/10 cursor-pointer"
              >
                <Download size={15} className="shrink-0" />
                <span>{t.recStudioDownloadBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRecordAgain();
                }}
                className="min-h-[42px] px-4 py-2 rounded-full liquid-inner-card text-[var(--color-on-surface)] hover:text-[var(--color-primary)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={15} className="shrink-0" />
                <span>{t.recStudioRetakeNewBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
