import { BellRing, Compass, PlaySquare, Radio, Sparkles, X } from 'lucide-react';
import { useSettings } from '../SettingsContext';

interface WhatsNewModalProps {
  open: boolean;
  onEnableAdhanAndOpen: () => void;
  onDismissOnce: () => void;
  onNeverShowAgain: () => void;
}

export function WhatsNewModal({
  open,
  onEnableAdhanAndOpen,
  onDismissOnce,
  onNeverShowAgain,
}: WhatsNewModalProps) {
  const { language, t } = useSettings();
  if (!open) return null;
  const isRtl = language === 'ar';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="w-full max-w-lg ui-panel p-5 sm:p-6 flex flex-col gap-4 border border-[var(--color-primary)]/40 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--color-on-surface)]">
                {t.whatsNewTitle}
              </h2>
              <p className="text-xs text-[var(--color-on-surface-variant)]">
                {t.whatsNewSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissOnce}
            aria-label="Close"
            className="p-2 rounded-full hover:bg-[var(--color-surface-variant)]/40 text-[var(--color-on-surface-variant)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {/* Adhan Opt-in Feature Card */}
          <div className="p-4 rounded-2xl border border-[var(--color-primary)]/40 bg-[var(--color-primary-dim)]/20 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-[var(--color-on-surface)] flex items-center gap-2">
                <Compass size={17} className="text-[var(--color-primary)]" />
                {t.whatsNewAdhanTitle}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-[10px] font-bold">
                {isRtl ? 'اختياري' : 'Opt-In'}
              </span>
            </div>
            <p className="text-xs text-[var(--color-on-surface-variant)] leading-relaxed">
              {t.whatsNewAdhanDesc}
            </p>
            <button
              type="button"
              onClick={onEnableAdhanAndOpen}
              className="mt-1 self-start px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-on-primary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing size={14} />
              <span>{t.whatsNewEnableAdhanBtn}</span>
            </button>
          </div>

          {/* Creator Channels & Cloud Sync */}
          <div className="p-3.5 rounded-2xl border border-[var(--color-surface-variant)] bg-[var(--color-surface)]/70 flex items-start gap-2.5">
            <PlaySquare size={18} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-xs sm:text-sm text-[var(--color-on-surface)]">
                {t.whatsNewTubeTitle}
              </h3>
              <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                {t.whatsNewTubeDesc}
              </p>
            </div>
          </div>

          {/* Unified Radio & Multi-device Sync */}
          <div className="p-3.5 rounded-2xl border border-[var(--color-surface-variant)] bg-[var(--color-surface)]/70 flex items-start gap-2.5">
            <Radio size={18} className="text-[var(--color-secondary)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-xs sm:text-sm text-[var(--color-on-surface)]">
                {t.whatsNewRadioTitle}
              </h3>
              <p className="text-xs text-[var(--color-on-surface-variant)] mt-0.5">
                {t.whatsNewRadioDesc}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-surface-variant)]/50">
          <button
            type="button"
            onClick={onNeverShowAgain}
            className="text-xs font-semibold text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)] cursor-pointer underline underline-offset-4"
          >
            {t.whatsNewNeverAgainBtn}
          </button>
          <button
            type="button"
            onClick={onDismissOnce}
            className="px-4 py-2 rounded-full border border-[var(--color-surface-variant)] text-xs font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] cursor-pointer"
          >
            {t.whatsNewSkipBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
