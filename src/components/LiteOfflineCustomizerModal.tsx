import { useState, useEffect } from 'react';
import {
  Check,
  Download,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Smartphone,
  X,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { AUTO_LITE_CONFIG } from '../lib/offlineExport';
import { LiteOfflineConfig } from '../types';
import { cn } from '../lib/utils';

interface LiteOfflineCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmDownload: (config: LiteOfflineConfig) => void;
  downloading: boolean;
}

function isSameConfig(a: LiteOfflineConfig, b: LiteOfflineConfig): boolean {
  return (
    a.visualMode === b.visualMode &&
    a.includeMemorize === b.includeMemorize &&
    a.includeWird === b.includeWird &&
    a.searchMode === b.searchMode &&
    a.historyMode === b.historyMode &&
    a.correctionAlertMode === b.correctionAlertMode &&
    a.includeQuickGuide === b.includeQuickGuide &&
    a.includeOnlineReciterStream === b.includeOnlineReciterStream
  );
}

export function LiteOfflineCustomizerModal({
  isOpen,
  onClose,
  onConfirmDownload,
  downloading,
}: LiteOfflineCustomizerModalProps) {
  const { language, liteOfflineConfig, updateSettings, t } = useSettings();
  const [draft, setDraft] = useState<LiteOfflineConfig>(liteOfflineConfig);

  useEffect(() => {
    if (isOpen) {
      setDraft(liteOfflineConfig);
    }
  }, [isOpen, liteOfflineConfig]);

  if (!isOpen) return null;

  const isAutoPreset = isSameConfig(draft, AUTO_LITE_CONFIG);

  const patchDraft = (partial: Partial<LiteOfflineConfig>) => {
    const next = { ...draft, ...partial };
    setDraft(next);
    updateSettings({ liteOfflineConfig: next });
  };

  const applyAutoPreset = () => {
    setDraft(AUTO_LITE_CONFIG);
    updateSettings({ liteOfflineConfig: AUTO_LITE_CONFIG });
  };

  const handleConfirm = () => {
    updateSettings({ liteOfflineConfig: draft });
    onConfirmDownload(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lite-customizer-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] ui-panel rounded-t-[28px] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border border-[var(--glass-border)]">
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--glass-border)]/60 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Smartphone size={18} className="text-[var(--color-secondary)] shrink-0" />
              <h2
                id="lite-customizer-title"
                className="font-bold text-base sm:text-lg text-[var(--color-on-surface)] truncate"
              >
                {t.liteCustomModalTitle}
              </h2>
            </div>
            <p className="text-xs text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
              {t.liteCustomModalSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={downloading}
            aria-label={t.liteCustomCancelBtn}
            className="min-h-[42px] min-w-[42px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {/* Prominent Auto Recommended Button */}
          <div className="rounded-3xl border border-[var(--color-secondary)]/55 bg-[var(--color-secondary)]/12 p-4 space-y-2.5">
            <button
              type="button"
              onClick={applyAutoPreset}
              className={cn(
                'w-full min-h-[48px] px-4 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-between gap-2 transition-all cursor-pointer',
                isAutoPreset
                  ? 'bg-[var(--color-secondary)] text-[var(--color-surface)] shadow-md'
                  : 'bg-[var(--color-surface)]/80 text-[var(--color-secondary)] border border-[var(--color-secondary)]/50 hover:border-[var(--color-secondary)]'
              )}
            >
              <span className="flex items-center gap-2">
                <Sparkles size={17} className="shrink-0" />
                <span>{t.liteCustomAutoBtn}</span>
              </span>
              {isAutoPreset && <Check size={17} className="shrink-0" />}
            </button>
            <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
              {t.liteCustomAutoDesc}
            </p>
            {isAutoPreset && (
              <p className="text-[11px] font-bold text-[var(--color-secondary)]">
                {t.liteCustomAutoActiveBadge}
              </p>
            )}
          </div>

          {/* Always Included Core */}
          <section className="liquid-inner-card rounded-3xl p-4 space-y-2">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-primary)] flex items-center gap-1.5">
              <ShieldCheck size={16} className="shrink-0" />
              <span>{t.liteCustomAlwaysIncludedTitle}</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--color-on-surface)] leading-relaxed">
              {[t.liteCustomAlways1, t.liteCustomAlways2, t.liteCustomAlways3, t.liteCustomAlways4].map(
                (item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check size={14} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                )
              )}
            </ul>
          </section>

          {/* Customizable Modules & Replacements */}
          <section className="space-y-4">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] flex items-center gap-1.5">
              <SlidersHorizontal size={15} className="text-[var(--color-primary)] shrink-0" />
              <span>{t.liteCustomOptionsTitle}</span>
            </h3>

            {/* Visual Profile */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] block">
                {t.liteCustomVisualLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['fast_mobile', t.liteCustomVisualFast],
                    ['full_glass', t.liteCustomVisualGlass],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => patchDraft({ visualMode: val })}
                    className={cn(
                      'min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs font-semibold text-start flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      draft.visualMode === val
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] font-bold'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    <span>{label}</span>
                    {draft.visualMode === val && <Check size={14} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Scope */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] block">
                {t.liteCustomSearchLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['surah_only', t.liteCustomSearchSurahOnly],
                    ['full_ayahs', t.liteCustomSearchFullAyahs],
                    ['off', t.liteCustomSearchOff],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => patchDraft({ searchMode: val })}
                    className={cn(
                      'min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold text-start flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      draft.searchMode === val
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] font-bold'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    <span>{label}</span>
                    {draft.searchMode === val && <Check size={14} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* History Limit */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] block">
                {t.liteCustomHistoryLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['compact_10', t.liteCustomHistoryCompact],
                    ['full', t.liteCustomHistoryFull],
                    ['off', t.liteCustomHistoryOff],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => patchDraft({ historyMode: val })}
                    className={cn(
                      'min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold text-start flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      draft.historyMode === val
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] font-bold'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    <span>{label}</span>
                    {draft.historyMode === val && <Check size={14} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Offline Mistake Alert */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] block">
                {t.liteCustomCorrectionAlertLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['visual_chime', t.liteCustomCorrectionAlertChime],
                    ['visual_only', t.liteCustomCorrectionAlertVisual],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => patchDraft({ correctionAlertMode: val })}
                    className={cn(
                      'min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs font-semibold text-start flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      draft.correctionAlertMode === val
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)] font-bold'
                        : 'liquid-inner-card text-[var(--color-on-surface)]'
                    )}
                  >
                    <span>{label}</span>
                    {draft.correctionAlertMode === val && <Check size={14} className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Toggles */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-[var(--color-on-surface-variant)] block">
                {t.liteCustomModulesLabel}
              </span>
              <div className="liquid-inner-card rounded-3xl divide-y divide-[var(--glass-border)]/45">
                {(
                  [
                    ['includeMemorize', t.liteCustomModMemorize],
                    ['includeWird', t.liteCustomModWird],
                    ['includeQuickGuide', t.liteCustomModGuide],
                    ['includeOnlineReciterStream', t.liteCustomModReciterStream],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 px-4 py-3 min-h-[46px] cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[var(--color-on-surface)] leading-snug">
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(draft[key])}
                      onChange={(e) => patchDraft({ [key]: e.target.checked })}
                      className="accent-[var(--color-primary)] w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          </section>

          {/* Transparent Auto-Excluded & Lightweight Substitutions */}
          <section className="rounded-3xl border border-[var(--glass-border)]/70 bg-[var(--color-surface-variant)]/25 p-4 space-y-2">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)]">
              {t.liteCustomExcludedTitle}
            </h3>
            <ul className="space-y-1.5 text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
              <li>• {t.liteCustomExcluded1}</li>
              <li>• {t.liteCustomExcluded2}</li>
              <li>• {t.liteCustomExcluded3}</li>
            </ul>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] border-t border-[var(--glass-border)]/60 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={downloading}
            className="min-h-[44px] px-4 rounded-2xl liquid-inner-card text-xs font-bold text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] cursor-pointer disabled:opacity-50"
          >
            {t.liteCustomCancelBtn}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={downloading}
            className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-2xl bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
          >
            {downloading ? (
              <>
                <Loader2 size={16} className="animate-spin shrink-0" />
                <span>{t.liteCustomDownloadingBtn}</span>
              </>
            ) : (
              <>
                <Download size={16} className="shrink-0" />
                <span>{t.liteCustomDownloadBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
