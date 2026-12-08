import { useState, useEffect, useRef } from 'react';
import { X, Check } from 'lucide-react';
import { cn } from '../lib/utils';
import { useSettings } from '../SettingsContext';

export interface AyahRangePickerItem {
  numberInSurah: number;
  text: string;
  badgeText?: string;
  badgeTone?: 'ok' | 'err';
}

interface AyahRangePickerModalProps {
  isOpen: boolean;
  title?: string;
  surahName: string;
  ayahs: AyahRangePickerItem[];
  initialStart?: number | null;
  initialEnd?: number | null;
  onClose: () => void;
  onConfirm: (startAyah: number, endAyah: number) => void;
}

export function AyahRangePickerModal({
  isOpen,
  title,
  surahName,
  ayahs,
  initialStart,
  initialEnd,
  onClose,
  onConfirm,
}: AyahRangePickerModalProps) {
  const { language, t } = useSettings();
  const [pickRange, setPickRange] = useState<{ start: number; end: number } | null>(null);
  const wasOpenRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened || ayahs.length === 0) return;

    const minNum = ayahs[0].numberInSurah;
    const maxNum = ayahs[ayahs.length - 1].numberInSurah;
    if (
      typeof initialStart === 'number' &&
      initialStart >= minNum &&
      initialStart <= maxNum
    ) {
      const safeEnd =
        typeof initialEnd === 'number' && initialEnd >= minNum && initialEnd <= maxNum
          ? initialEnd
          : initialStart;
      const startVal = Math.min(initialStart, safeEnd);
      const endVal = Math.max(initialStart, safeEnd);
      setPickRange({ start: startVal, end: endVal });
      window.setTimeout(() => {
        const el = listRef.current?.querySelector(`[data-picker-ayah="${startVal}"]`);
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    } else {
      setPickRange(null);
    }
  }, [isOpen, initialStart, initialEnd, ayahs]);

  if (!isOpen) return null;

  const uiDir = language === 'ar' ? 'rtl' : 'ltr';
  const minNum = ayahs[0]?.numberInSurah ?? 1;
  const maxNum = ayahs[ayahs.length - 1]?.numberInSurah ?? 1;

  const handleTapAyah = (numInSurah: number) => {
    setPickRange((prev) => {
      if (!prev) {
        return { start: numInSurah, end: numInSurah };
      }
      if (prev.start === prev.end) {
        return {
          start: Math.min(prev.start, numInSurah),
          end: Math.max(prev.start, numInSurah),
        };
      }
      return { start: numInSurah, end: numInSurah };
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
      dir={uiDir}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ui-panel w-full sm:max-w-2xl max-h-[88dvh] rounded-t-[28px] rounded-b-none sm:rounded-3xl p-4 sm:p-6 flex flex-col gap-3 sm:gap-4 shadow-2xl"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--color-on-surface-variant)]/30 mx-auto -mt-1 mb-0.5 shrink-0" />

        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[var(--color-on-surface)] truncate">
              {title || surahName}
            </h3>
            <span className="font-quran text-sm text-[var(--color-secondary)] block truncate" dir="rtl">
              {surahName}
            </span>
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

        {/* Range Status & Whole-Surah / Clear Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-surface-variant)] shrink-0">
          <span className="text-xs text-[var(--color-on-surface-variant)]">
            {pickRange
              ? `${t.wirdTargetFromTo} ${pickRange.start} ${t.wirdTargetTo} ${
                  pickRange.end
                } (${pickRange.end - pickRange.start + 1} ${t.ayahsCount})`
              : t.wirdTapAyahHint}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickRange({ start: minNum, end: maxNum })}
              className="min-h-[32px] px-3 py-1 rounded-full bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)] text-xs font-bold text-[var(--color-on-surface)] cursor-pointer whitespace-nowrap"
            >
              {t.wirdPickerWholeSurah}
            </button>
            {pickRange && (
              <button
                type="button"
                onClick={() => setPickRange(null)}
                className="min-h-[32px] px-3 py-1 rounded-full border border-[var(--color-surface-variant)] text-xs font-bold text-[var(--color-on-surface-variant)] cursor-pointer whitespace-nowrap"
              >
                {t.wirdPickerClear}
              </button>
            )}
          </div>
        </div>

        {/* Interactive Ayah List (Exact Wird Tap-Start/Tap-End UX) */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[var(--color-surface-variant)] bg-[var(--color-surface)] p-3 sm:p-4 flex flex-col gap-2"
          dir="rtl"
          lang="ar"
        >
          {ayahs.map((a) => {
            const isSelected =
              pickRange !== null &&
              a.numberInSurah >= pickRange.start &&
              a.numberInSurah <= pickRange.end;
            return (
              <button
                key={a.numberInSurah}
                data-picker-ayah={a.numberInSurah}
                type="button"
                onClick={() => handleTapAyah(a.numberInSurah)}
                className={cn(
                  'w-full text-right p-3 sm:p-3.5 rounded-3xl border transition-colors flex items-start gap-3 cursor-pointer',
                  isSelected
                    ? 'bg-[var(--color-primary-dim)]/45 border-[var(--color-primary)] text-[var(--color-on-surface)]'
                    : 'bg-transparent border-[var(--color-surface-variant)]/50 hover:border-[var(--color-primary)]/50 text-[var(--color-on-surface)]'
                )}
              >
                <span
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-1 tabular-nums',
                    isSelected
                      ? 'bg-[var(--color-primary)] text-[var(--color-surface)]'
                      : 'border border-[var(--color-secondary)]/50 text-[var(--color-secondary)]'
                  )}
                >
                  {a.numberInSurah}
                </span>
                <div className="flex-1 min-w-0">
                  <span className="font-quran text-lg sm:text-xl leading-loose block">
                    {a.text}
                  </span>
                  {a.badgeText && (
                    <span
                      className={cn(
                        'inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold',
                        a.badgeTone === 'err'
                          ? 'bg-[var(--color-error-dim)]/35 text-[var(--color-error)]'
                          : 'bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)]'
                      )}
                    >
                      {a.badgeText}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Confirm */}
        <div className="flex flex-wrap items-center justify-stretch sm:justify-end gap-2 pt-1 pb-[env(safe-area-inset-bottom,0px)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-full border border-[var(--color-surface-variant)] text-xs sm:text-sm font-bold text-[var(--color-on-surface-variant)] cursor-pointer"
          >
            {t.wirdPickerCancel}
          </button>
          <button
            type="button"
            disabled={!pickRange}
            onClick={() => {
              if (!pickRange) return;
              onConfirm(pickRange.start, pickRange.end);
              onClose();
            }}
            className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] disabled:opacity-40 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Check size={16} />
            <span>{t.wirdPickerConfirm}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
