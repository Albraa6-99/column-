import { Info, X, BookOpen, UserCheck, Sparkles } from 'lucide-react';
import { useSettings } from '../SettingsContext';

interface AboutAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AboutAppModal({ isOpen, onClose }: AboutAppModalProps) {
  const { language, t } = useSettings();
  if (!isOpen) return null;

  const uiDir = language === 'ar' ? 'rtl' : 'ltr';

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
            <Info size={18} className="shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)] truncate">
              {t.aboutModalTitle}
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
          {/* App Name & Version Header */}
          <div className="liquid-inner-card rounded-3xl p-4 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[11px] font-bold text-[var(--color-on-surface-variant)]">
                {t.aboutNameLabel}
              </span>
              <span className="text-xl font-quran font-bold text-[var(--color-secondary)]">
                {t.aboutNameValue}
              </span>
            </div>
            <div className="px-3.5 py-1.5 rounded-full bg-[var(--color-primary-dim)]/45 border border-[var(--color-primary)]/40 text-xs font-bold text-[var(--color-primary)] tabular-nums shrink-0">
              {t.aboutVersionLabel}: {t.aboutVersionValue}
            </div>
          </div>

          {/* About Description */}
          <div className="liquid-inner-card rounded-3xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)]">
              <Sparkles size={14} className="shrink-0" />
              <span>{t.aboutDescTitle}</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-on-surface-variant)]">
              {t.aboutDescBody}
            </p>
          </div>

          {/* How To Use */}
          <div className="liquid-inner-card rounded-3xl p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-secondary)]">
              <BookOpen size={14} className="shrink-0" />
              <span>{t.aboutHowToTitle}</span>
            </div>
            <div className="space-y-1.5 text-xs leading-relaxed text-[var(--color-on-surface-variant)]">
              <p>{t.aboutHowToStep1}</p>
              <p>{t.aboutHowToStep2}</p>
              <p>{t.aboutHowToStep3}</p>
              <p>{t.aboutHowToStep4}</p>
              <p>{t.aboutHowToStep5}</p>
            </div>
          </div>

          {/* Creator Information (Exact required values) */}
          <div className="liquid-inner-card rounded-3xl p-4 border-[var(--color-secondary)]/35 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-secondary)]">
              <UserCheck size={14} className="shrink-0" />
              <span>{t.aboutCreatorTitle}</span>
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--glass-border)]/50">
                <span className="text-[var(--color-on-surface-variant)] font-semibold">
                  {t.aboutCreatorNameLabel}:
                </span>
                <span className="font-bold text-[var(--color-on-surface)]" dir="rtl" lang="ar">
                  {t.aboutCreatorNameValue}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--color-on-surface-variant)] font-semibold">
                  {t.aboutCreatorCompanyLabel}:
                </span>
                <span className="font-bold text-[var(--color-primary)]" dir="rtl" lang="ar">
                  {t.aboutCreatorCompanyValue}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
