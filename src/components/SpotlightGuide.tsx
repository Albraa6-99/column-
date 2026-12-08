import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  Sparkles,
  X,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Loader2,
  Check,
} from 'lucide-react';
import { COACH_GUIDES, type CoachGuideEntry } from '../data/coachGuides';
import { useSettings } from '../SettingsContext';
import { cn } from '../lib/utils';
import { playGuideMaleVoice, stopGuideVoice } from '../lib/guideNarrator';

interface SpotlightContextValue {
  activeGuideId: string | null;
  openGuide: (guideId: string) => void;
  closeGuide: () => void;
}

const SpotlightContext = createContext<SpotlightContextValue | null>(null);

interface MeasuredRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function findVisibleCoachElement(id: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll(`[data-coach-id="${id}"]`)) as HTMLElement[];
  return (
    nodes.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) ?? null
  );
}

function getAllPresentStepIdsForGroup(group: CoachGuideEntry['group'], fallbackId: string): string[] {
  const ordered = Object.values(COACH_GUIDES)
    .filter((entry) => entry.group === group)
    .map((entry) => entry.id)
    .filter((id) => Boolean(findVisibleCoachElement(id)));
  if (!ordered.includes(fallbackId)) {
    return [fallbackId, ...ordered];
  }
  return ordered;
}

export function SpotlightProvider({ children }: { children: React.ReactNode }) {
  const { language, t, guideVoiceEnabled, updateSettings, dismissGuideId } = useSettings();
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [tourIds, setTourIds] = useState<string[]>([]);
  const [targetRect, setTargetRect] = useState<MeasuredRect | null>(null);
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing'>('idle');

  const activeEntry = activeGuideId ? COACH_GUIDES[activeGuideId] ?? null : null;

  const closeGuide = useCallback(() => {
    stopGuideVoice();
    setVoiceState('idle');
    setActiveGuideId(null);
    setTourIds([]);
    setTargetRect(null);
  }, []);

  const openGuide = useCallback((guideId: string) => {
    const entry = COACH_GUIDES[guideId];
    if (!entry) return;
    const steps = getAllPresentStepIdsForGroup(entry.group, guideId);
    setTourIds(steps);
    setActiveGuideId(guideId);
  }, []);

  // Automatically read step explanation aloud in a Male Voice when opened/changed if enabled
  useEffect(() => {
    if (!activeEntry) {
      stopGuideVoice();
      setVoiceState('idle');
      return;
    }
    if (!guideVoiceEnabled) {
      stopGuideVoice();
      setVoiceState('idle');
      return;
    }
    const copy = language === 'ar' ? activeEntry.ar : activeEntry.en;
    const spoken = `${copy.title}. ${copy.desc}`;
    void playGuideMaleVoice(spoken, language, {
      onStateChange: setVoiceState,
    });
    return () => {
      stopGuideVoice();
    };
  }, [activeEntry, guideVoiceEnabled, language]);

  const handleToggleVoicePlay = () => {
    if (!activeEntry) return;
    if (voiceState === 'playing' || voiceState === 'loading') {
      stopGuideVoice();
      setVoiceState('idle');
      return;
    }
    if (!guideVoiceEnabled) {
      updateSettings({ guideVoiceEnabled: true });
    }
    const copy = language === 'ar' ? activeEntry.ar : activeEntry.en;
    void playGuideMaleVoice(`${copy.title}. ${copy.desc}`, language, {
      onStateChange: setVoiceState,
    });
  };

  const handleMuteToggle = () => {
    const nextEnabled = !guideVoiceEnabled;
    updateSettings({ guideVoiceEnabled: nextEnabled });
    if (!nextEnabled) {
      stopGuideVoice();
      setVoiceState('idle');
    }
  };

  const measureTarget = useCallback(() => {
    if (!activeGuideId) {
      setTargetRect(null);
      return;
    }
    const el = findVisibleCoachElement(activeGuideId);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setTargetRect({
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
    });
  }, [activeGuideId]);

  useEffect(() => {
    if (!activeGuideId) return;
    const el = findVisibleCoachElement(activeGuideId);
    if (el) {
      const r = el.getBoundingClientRect();
      const outOfView =
        r.top < 72 || r.bottom > window.innerHeight - 90 || r.left < 0 || r.right > window.innerWidth;
      if (outOfView) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }

    measureTarget();
    const timers = [
      window.setTimeout(measureTarget, 80),
      window.setTimeout(measureTarget, 240),
      window.setTimeout(measureTarget, 440),
    ];

    const onReflow = () => {
      window.requestAnimationFrame(measureTarget);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeGuide();
      }
    };

    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeGuideId, measureTarget, closeGuide]);

  const currentIdx = activeGuideId ? tourIds.indexOf(activeGuideId) : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx + 1 < tourIds.length;

  const goToStep = (nextIdx: number) => {
    const nextId = tourIds[nextIdx];
    if (!nextId) return;
    setActiveGuideId(nextId);
  };

  // Mark THIS specific feature/button understood -> hides only its '?' badge!
  const handleGotItRemoveThis = () => {
    if (activeGuideId) {
      dismissGuideId(activeGuideId);
    }
    closeGuide();
  };

  const contextValue = useMemo(
    () => ({ activeGuideId, openGuide, closeGuide }),
    [activeGuideId, openGuide, closeGuide]
  );

  const isRtl = language === 'ar';

  const overlay =
    activeEntry && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[9999] pointer-events-auto select-none"
            dir={isRtl ? 'rtl' : 'ltr'}
            role="dialog"
            aria-modal="true"
            aria-label={isRtl ? activeEntry.ar.title : activeEntry.en.title}
          >
            {/* Dark Dimming Mask with Crisp Circle or Rounded-Rectangle Spotlight Cutout */}
            {(() => {
              const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
              const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
              const pad = activeEntry.shape === 'circle' ? 8 : 6;
              const cutout = targetRect
                ? (() => {
                    if (activeEntry.shape === 'circle') {
                      const cx = targetRect.left + targetRect.width / 2;
                      const cy = targetRect.top + targetRect.height / 2;
                      const r = Math.max(targetRect.width, targetRect.height) / 2 + pad;
                      return {
                        type: 'circle' as const,
                        cx,
                        cy,
                        r,
                        x: cx - r,
                        y: cy - r,
                        w: r * 2,
                        h: r * 2,
                        rx: r,
                      };
                    }
                    const x = Math.max(4, targetRect.left - pad);
                    const y = Math.max(4, targetRect.top - pad);
                    const w = Math.min(vw - x - 4, targetRect.width + pad * 2);
                    const h = Math.min(vh - y - 4, targetRect.height + pad * 2);
                    const rx = Math.min(20, Math.max(12, Math.min(w, h) / 2));
                    return {
                      type: 'rect' as const,
                      cx: x + w / 2,
                      cy: y + h / 2,
                      r: 0,
                      x,
                      y,
                      w,
                      h,
                      rx,
                    };
                  })()
                : null;

              const copy = isRtl ? activeEntry.ar : activeEntry.en;
              const cardW = Math.min(352, Math.max(255, vw - 24));
              const estCardH = 248;

              let cardLeft = vw / 2 - cardW / 2;
              let cardTop = vh / 2 - estCardH / 2;
              let placeBelow = true;

              if (cutout) {
                const spaceBelow = vh - (cutout.y + cutout.h);
                const spaceAbove = cutout.y;
                placeBelow = spaceBelow >= estCardH + 18 || spaceBelow >= spaceAbove;
                cardLeft = Math.max(12, Math.min(vw - cardW - 12, cutout.cx - cardW / 2));
                if (placeBelow) {
                  cardTop = Math.min(vh - estCardH - 12, cutout.y + cutout.h + 14);
                } else {
                  cardTop = Math.max(12, cutout.y - estCardH - 14);
                }
              }

              const arrowLeft = cutout
                ? Math.max(20, Math.min(cardW - 28, cutout.cx - cardLeft - 7))
                : cardW / 2 - 7;

              return (
                <>
                  {/* Dim Backdrop with SVG Hole Cutout (clicking outside closes without removing '?') */}
                  <svg
                    className="fixed inset-0 w-full h-full cursor-pointer"
                    viewBox={`0 0 ${vw} ${vh}`}
                    preserveAspectRatio="none"
                    onClick={closeGuide}
                  >
                    <defs>
                      <mask id="rattil-spotlight-mask">
                        <rect x="0" y="0" width={vw} height={vh} fill="white" />
                        {cutout &&
                          (cutout.type === 'circle' ? (
                            <circle cx={cutout.cx} cy={cutout.cy} r={cutout.r} fill="black" />
                          ) : (
                            <rect
                              x={cutout.x}
                              y={cutout.y}
                              width={cutout.w}
                              height={cutout.h}
                              rx={cutout.rx}
                              ry={cutout.rx}
                              fill="black"
                            />
                          ))}
                      </mask>
                    </defs>
                    <rect
                      x="0"
                      y="0"
                      width={vw}
                      height={vh}
                      fill="rgba(4, 11, 8, 0.76)"
                      mask="url(#rattil-spotlight-mask)"
                    />
                  </svg>

                  {/* Animated Game-HUD Highlight Ring Framing Exact Shape */}
                  {cutout && (
                    <div
                      aria-hidden="true"
                      onClick={closeGuide}
                      className="fixed pointer-events-none transition-all duration-200 ease-out"
                      style={{
                        left: `${cutout.x}px`,
                        top: `${cutout.y}px`,
                        width: `${cutout.w}px`,
                        height: `${cutout.h}px`,
                        borderRadius: cutout.type === 'circle' ? '9999px' : `${cutout.rx}px`,
                        border: '2.5px solid var(--color-secondary)',
                        boxShadow:
                          '0 0 0 4px rgba(16, 185, 129, 0.28), 0 0 28px rgba(212, 175, 55, 0.55)',
                      }}
                    >
                      <span
                        className="absolute inset-0 animate-ping opacity-35"
                        style={{
                          borderRadius: cutout.type === 'circle' ? '9999px' : `${cutout.rx}px`,
                          border: '2px solid var(--color-primary)',
                        }}
                      />
                    </div>
                  )}

                  {/* Instructional Game Tutorial Callout Card with Male Voice Narration */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      left: `${cardLeft}px`,
                      top: `${cardTop}px`,
                      width: `${cardW}px`,
                    }}
                    className="fixed ui-panel rounded-3xl p-4 sm:p-5 border-[1.5px] border-[var(--color-secondary)]/70 shadow-2xl flex flex-col gap-2.5 transition-all duration-200 ease-out"
                  >
                    {cutout && (
                      <div
                        aria-hidden="true"
                        style={{ left: `${arrowLeft}px` }}
                        className={cn(
                          'absolute w-3.5 h-3.5 rotate-45 bg-[var(--color-surface-container)] border-[var(--color-secondary)]/70',
                          placeBelow
                            ? '-top-2 border-t-[1.5px] border-l-[1.5px]'
                            : '-bottom-2 border-b-[1.5px] border-r-[1.5px]'
                        )}
                      />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--color-secondary)]/18 text-[var(--color-secondary)] text-[10px] font-bold">
                        <Sparkles size={11} className="shrink-0" />
                        <span>{copy.badge}</span>
                        {tourIds.length > 1 && currentIdx >= 0 && (
                          <span className="opacity-80 tabular-nums">
                            · {currentIdx + 1}/{tourIds.length}
                          </span>
                        )}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleToggleVoicePlay}
                          title={t.spotlightListenVoice}
                          aria-label={t.spotlightListenVoice}
                          className={cn(
                            'h-7 px-2 rounded-full liquid-inner-card flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors',
                            voiceState === 'playing'
                              ? 'text-[var(--color-primary)] border-[var(--color-primary)]/60'
                              : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary)]'
                          )}
                        >
                          {voiceState === 'loading' ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Volume2 size={12} />
                          )}
                          <span>
                            {voiceState === 'playing'
                              ? t.spotlightStopVoice
                              : t.spotlightListenVoice}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleMuteToggle}
                          title={guideVoiceEnabled ? t.spotlightMuteAuto : t.spotlightUnmuteAuto}
                          aria-label={guideVoiceEnabled ? t.spotlightMuteAuto : t.spotlightUnmuteAuto}
                          className="w-7 h-7 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-secondary)] cursor-pointer shrink-0"
                        >
                          {guideVoiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                        </button>

                        <button
                          type="button"
                          onClick={closeGuide}
                          aria-label={t.spotlightCloseAria}
                          className="w-7 h-7 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
                        {copy.title}
                      </h4>
                      <p className="text-xs sm:text-[13px] text-[var(--color-on-surface-variant)] leading-relaxed mt-1">
                        {copy.desc}
                      </p>
                      <p className="text-[10px] text-[var(--color-secondary)]/90 mt-1.5">
                        {t.spotlightDismissHint}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border)]/50">
                      <div className="flex items-center gap-1.5">
                        {tourIds.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={!hasPrev}
                              onClick={() => goToStep(currentIdx - 1)}
                              className="min-h-[36px] px-2.5 rounded-full liquid-inner-card text-[11px] font-bold text-[var(--color-on-surface)] disabled:opacity-35 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {isRtl ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
                              <span>{t.spotlightPrev}</span>
                            </button>
                            {hasNext && (
                              <button
                                type="button"
                                onClick={() => goToStep(currentIdx + 1)}
                                className="min-h-[36px] px-3 rounded-full bg-[var(--color-secondary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:brightness-110"
                              >
                                <span>{t.spotlightNext}</span>
                                {isRtl ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleGotItRemoveThis}
                        className="min-h-[36px] px-3.5 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:brightness-110"
                      >
                        <Check size={13} strokeWidth={2.6} />
                        <span>{t.spotlightDone}</span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>,
          document.body
        )
      : null;

  return (
    <SpotlightContext.Provider value={contextValue}>
      {children}
      {overlay}
    </SpotlightContext.Provider>
  );
}

export function useSpotlight() {
  const ctx = useContext(SpotlightContext);
  if (!ctx) {
    return {
      activeGuideId: null,
      openGuide: () => {},
      closeGuide: () => {},
    };
  }
  return ctx;
}

interface HelpTriggerProps {
  id: string;
  corner?: boolean;
  onPrimary?: boolean;
  forceShow?: boolean;
  className?: string;
}

/**
 * Compact '?' interactive tutorial trigger placed beside buttons and options.
 * Respects showHelpTriggers & per-control dismissedGuideIds ("فهمت").
 */
export function HelpTrigger({
  id,
  corner = false,
  onPrimary = false,
  forceShow = false,
  className,
}: HelpTriggerProps) {
  const { openGuide } = useSpotlight();
  const { t, isGuideDismissed } = useSettings();

  if (!forceShow && isGuideDismissed(id)) {
    return null;
  }

  const handleActivate = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openGuide(id);
  };

  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={t.spotlightAriaHelp}
      title={t.spotlightAriaHelp}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleActivate(e);
        }
      }}
      className={cn(
        'inline-flex items-center justify-center rounded-full font-extrabold cursor-pointer select-none transition-transform hover:scale-110 active:scale-95 shrink-0',
        corner
          ? 'w-4 h-4 text-[9px] bg-[var(--color-surface)] border border-[var(--color-secondary)]/85 text-[var(--color-secondary)] shadow-sm z-10'
          : onPrimary
          ? 'w-[19px] h-[19px] text-[10px] bg-black/20 border border-white/55 text-white hover:bg-black/35'
          : 'w-[19px] h-[19px] text-[10px] bg-[var(--color-secondary)]/16 border border-[var(--color-secondary)]/55 text-[var(--color-secondary)] hover:bg-[var(--color-secondary)] hover:text-[var(--color-surface)]',
        className
      )}
    >
      <HelpCircle size={corner ? 10 : 12} strokeWidth={2.5} aria-hidden="true" />
      <span className="sr-only">?</span>
    </span>
  );
}
