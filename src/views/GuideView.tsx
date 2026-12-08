import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Volume2,
  Square,
  Loader2,
  RotateCcw,
  Sparkles,
  Eye,
  Compass,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { COACH_GUIDES } from '../data/coachGuides';
import { playGuideMaleVoice, stopGuideVoice } from '../lib/guideNarrator';
import { Tab } from '../types';
import { cn } from '../lib/utils';

type GuideSectionKey = 'whatsNew' | 'mushaf' | 'studio' | 'wirdHistory' | 'tube' | 'radio';

interface GuideItemSpec {
  coachId: string;
  targetTab: Tab;
}

const SECTION_GUIDE_ITEMS: Record<GuideSectionKey, GuideItemSpec[]> = {
  whatsNew: [
    { coachId: 'home-guide-btn', targetTab: 'home' },
    { coachId: 'hs-guides-restore', targetTab: 'home' },
    { coachId: 'hs-mushaf-order', targetTab: 'home' },
    { coachId: 'nav-tube', targetTab: 'home' },
    { coachId: 'nav-radio', targetTab: 'radio' },
    { coachId: 'mushaf-main-mic', targetTab: 'mushaf' },
  ],
  mushaf: [
    { coachId: 'mushaf-mode-read', targetTab: 'mushaf' },
    { coachId: 'mushaf-mode-memorize', targetTab: 'mushaf' },
    { coachId: 'mushaf-mode-listen', targetTab: 'mushaf' },
    { coachId: 'mushaf-mode-imitate', targetTab: 'mushaf' },
    { coachId: 'mushaf-mode-exam', targetTab: 'mushaf' },
    { coachId: 'mushaf-reciter', targetTab: 'mushaf' },
    { coachId: 'mushaf-tafsir-btn', targetTab: 'mushaf' },
    { coachId: 'mushaf-translate-btn', targetTab: 'mushaf' },
    { coachId: 'ms-mushaf-order', targetTab: 'mushaf' },
  ],
  studio: [
    { coachId: 'ms-autocorrect', targetTab: 'mushaf' },
    { coachId: 'ms-autocorrect-levels', targetTab: 'mushaf' },
    { coachId: 'ms-recstudio-enable', targetTab: 'mushaf' },
    { coachId: 'ms-recstudio-modes', targetTab: 'mushaf' },
    { coachId: 'ms-recstudio-scope', targetTab: 'mushaf' },
    { coachId: 'ms-imitate-scope', targetTab: 'mushaf' },
    { coachId: 'ms-mic-engine', targetTab: 'mushaf' },
  ],
  wirdHistory: [
    { coachId: 'wird-add-target', targetTab: 'wird' },
    { coachId: 'wird-split', targetTab: 'wird' },
    { coachId: 'wird-autocomplete', targetTab: 'wird' },
    { coachId: 'hist-tab-recordings', targetTab: 'history' },
    { coachId: 'hist-user-reciter', targetTab: 'history' },
    { coachId: 'home-offline-full', targetTab: 'home' },
    { coachId: 'home-offline-lite', targetTab: 'home' },
  ],
  tube: [
    { coachId: 'tube-search', targetTab: 'tube' },
    { coachId: 'tube-tabs', targetTab: 'tube' },
    { coachId: 'tube-publish', targetTab: 'tube' },
    { coachId: 'tube-gender', targetTab: 'tube' },
    { coachId: 'tube-subscribe', targetTab: 'tube' },
    { coachId: 'tube-notifications', targetTab: 'tube' },
    { coachId: 'tube-visibility', targetTab: 'tube' },
  ],
  radio: [
    { coachId: 'nav-radio', targetTab: 'radio' },
    { coachId: 'radio-countries', targetTab: 'radio' },
    { coachId: 'radio-simulated', targetTab: 'radio' },
    { coachId: 'radio-community', targetTab: 'radio' },
    { coachId: 'hs-radio-toggle', targetTab: 'home' },
  ],
};

interface GuideViewProps {
  onBackHome: () => void;
  onJumpToSpotlight: (tab: Tab, coachId: string) => void;
}

export function GuideView({ onBackHome, onJumpToSpotlight }: GuideViewProps) {
  const {
    language,
    t,
    showHelpTriggers,
    dismissedGuideIds,
    guideVoiceEnabled,
    showIslamicTubeTab,
    showRadioTab,
    updateSettings,
    restoreGuideId,
    restoreAllGuides,
  } = useSettings();

  const [activeSection, setActiveSection] = useState<GuideSectionKey>('whatsNew');
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isRtl = language === 'ar';

  useEffect(() => {
    return () => {
      stopGuideVoice();
    };
  }, []);

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const handlePlayText = (key: string, text: string) => {
    if (speakingKey === key && (voiceState === 'playing' || voiceState === 'loading')) {
      stopGuideVoice();
      setSpeakingKey(null);
      setVoiceState('idle');
      return;
    }
    setSpeakingKey(key);
    void playGuideMaleVoice(text, language, {
      onStateChange: (st) => {
        setVoiceState(st);
        if (st === 'idle') setSpeakingKey(null);
      },
    });
  };

  const categories: { key: GuideSectionKey; label: string }[] = [
    { key: 'whatsNew', label: t.guideCatWhatsNew },
    { key: 'mushaf', label: t.guideCatMushaf },
    { key: 'studio', label: t.guideCatStudio },
    { key: 'wirdHistory', label: t.guideCatWirdHistory },
    { key: 'tube', label: t.guideCatTube },
    { key: 'radio', label: t.guideCatRadio },
  ];

  const items = SECTION_GUIDE_ITEMS[activeSection] || [];

  const handlePlayWholeSection = () => {
    const script = items
      .map((item) => {
        const g = COACH_GUIDES[item.coachId];
        if (!g) return '';
        const copy = isRtl ? g.ar : g.en;
        return `${copy.title}. ${copy.desc}`;
      })
      .filter(Boolean)
      .join(' ');
    handlePlayText(`section_${activeSection}`, script);
  };

  const handlePlayCompleteAppGuide = () => {
    const seen = new Set<string>();
    const allScripts: string[] = [];
    for (const cat of categories) {
      allScripts.push(cat.label);
      for (const spec of SECTION_GUIDE_ITEMS[cat.key] || []) {
        if (seen.has(spec.coachId)) continue;
        seen.add(spec.coachId);
        const g = COACH_GUIDES[spec.coachId];
        if (!g) continue;
        const copy = isRtl ? g.ar : g.en;
        allScripts.push(`${copy.title}. ${copy.desc}`);
      }
    }
    handlePlayText('complete_app_guide', allScripts.join(' '));
  };

  const isPlayingCompleteApp =
    speakingKey === 'complete_app_guide' && (voiceState === 'playing' || voiceState === 'loading');

  return (
    <div
      className="w-full max-w-6xl mx-auto pt-[calc(3.75rem+env(safe-area-inset-top,0px))] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] min-h-[100dvh] px-3 sm:px-6 lg:px-8 space-y-5"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopGuideVoice();
              onBackHome();
            }}
            className="min-h-[44px] px-4 rounded-full liquid-glass-pill flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--color-on-surface)] hover:border-[var(--color-primary)] cursor-pointer shrink-0"
          >
            {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
            <span>{t.guideBackHomeBtn}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-secondary)] font-quran truncate">
              {t.guidePageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)]">
              {t.guidePageSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePlayCompleteAppGuide}
          className={cn(
            'min-h-[44px] px-4 rounded-full border text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors shrink-0',
            isPlayingCompleteApp
              ? 'bg-[var(--color-error-dim)] border-[var(--color-error)] text-[var(--color-error)]'
              : 'bg-[var(--color-secondary)] text-black border-[var(--color-secondary)] hover:brightness-105'
          )}
        >
          {speakingKey === 'complete_app_guide' && voiceState === 'loading' ? (
            <Loader2 size={15} className="animate-spin" />
          ) : isPlayingCompleteApp ? (
            <Square size={14} />
          ) : (
            <Volume2 size={16} />
          )}
          <span>
            {isPlayingCompleteApp ? t.guideStopCompleteAppBtn : t.guidePlayCompleteAppBtn}
          </span>
        </button>
      </header>

      {toastMsg && (
        <div className="p-3 rounded-3xl bg-[var(--color-primary-dim)]/50 border border-[var(--color-primary)]/45 text-[var(--color-primary)] text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Control Panel: Restore Dismissed '?', Toggle Auto-Voice, Re-enable Welcome Modal */}
      <section className="ui-panel rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[var(--color-primary)]">
          <HelpCircle size={18} className="shrink-0" />
          <h2>{t.guideControlsCardTitle}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updateSettings({ showHelpTriggers: !showHelpTriggers })}
            className={cn(
              'min-h-[48px] px-4 py-2.5 rounded-3xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors',
              showHelpTriggers
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/35 text-[var(--color-primary)]'
                : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
            )}
          >
            <span>{t.guideHelpTriggersToggle}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-black/15 text-[11px]">
              {showHelpTriggers ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ guideVoiceEnabled: !guideVoiceEnabled })}
            className={cn(
              'min-h-[48px] px-4 py-2.5 rounded-3xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors',
              guideVoiceEnabled
                ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/16 text-[var(--color-secondary)]'
                : 'liquid-inner-card text-[var(--color-on-surface-variant)]'
            )}
          >
            <span>{t.guideVoiceNarrationToggle}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-black/15 text-[11px]">
              {guideVoiceEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--glass-border)]/50">
          <span className="text-xs font-bold text-[var(--color-on-surface-variant)] tabular-nums">
            {t.guideDismissedCountLabel} {dismissedGuideIds.length}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                restoreAllGuides();
                showNotice(t.guideAllRestoredToast);
              }}
              className="min-h-[42px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
            >
              <RotateCcw size={14} />
              <span>{t.guideRestoreAllBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings({ neverShowWelcomeModal: false });
                if (typeof window !== 'undefined') {
                  window.sessionStorage.removeItem('rattil_welcome_skipped_session');
                }
                showNotice(t.guideWelcomeReenabledToast);
              }}
              className="min-h-[42px] px-4 rounded-full liquid-inner-card text-xs font-bold text-[var(--color-on-surface)] hover:border-[var(--color-secondary)] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} className="text-[var(--color-secondary)]" />
              <span>{t.guideReenableWelcomeBtn}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setActiveSection(cat.key)}
            className={cn(
              'min-h-[42px] px-4 rounded-full border text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0',
              activeSection === cat.key
                ? 'bg-[var(--color-primary)] text-[var(--color-surface)] border-[var(--color-primary)]'
                : 'liquid-glass-pill text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
            )}
          >
            {cat.label}
          </button>
        ))}

        <button
          type="button"
          onClick={handlePlayWholeSection}
          className="min-h-[42px] px-4 rounded-full liquid-inner-card border-[var(--color-secondary)]/55 text-[var(--color-secondary)] text-xs sm:text-sm font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 ms-auto"
        >
          {speakingKey === `section_${activeSection}` && voiceState === 'loading' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : speakingKey === `section_${activeSection}` && voiceState === 'playing' ? (
            <Square size={14} />
          ) : (
            <Volume2 size={15} />
          )}
          <span>
            {speakingKey === `section_${activeSection}` && voiceState === 'playing'
              ? t.spotlightStopVoice
              : t.guidePlayAllSectionBtn}
          </span>
        </button>
      </div>

      {/* Interactive Guide Directory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {items.map(({ coachId, targetTab }) => {
          const entry = COACH_GUIDES[coachId];
          if (!entry) return null;
          const copy = isRtl ? entry.ar : entry.en;
          const isDismissed = dismissedGuideIds.includes(coachId);
          const itemKey = `item_${coachId}`;
          const isSpeakingThis = speakingKey === itemKey && voiceState === 'playing';
          const isLoadingThis = speakingKey === itemKey && voiceState === 'loading';
          const isTargetHidden =
            (targetTab === 'tube' && !showIslamicTubeTab) ||
            (targetTab === 'radio' && !showRadioTab);

          return (
            <div
              key={coachId}
              className="ui-panel rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-secondary)]/16 text-[var(--color-secondary)] text-[10px] font-bold">
                    {copy.badge}
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full',
                      isDismissed
                        ? 'bg-[var(--color-surface-variant)]/40 text-[var(--color-on-surface-variant)]'
                        : 'bg-[var(--color-primary-dim)]/40 text-[var(--color-primary)]'
                    )}
                  >
                    {isDismissed ? t.guideBadgeHiddenStatus : t.guideBadgeVisibleStatus}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--color-on-surface)]">
                  {copy.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] leading-relaxed">
                  {copy.desc}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--glass-border)]/45">
                <button
                  type="button"
                  onClick={() => handlePlayText(itemKey, `${copy.title}. ${copy.desc}`)}
                  className="min-h-[38px] px-3 rounded-full liquid-inner-card text-[var(--color-secondary)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-[var(--color-secondary)]"
                >
                  {isLoadingThis ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : isSpeakingThis ? (
                    <Square size={13} />
                  ) : (
                    <Volume2 size={14} />
                  )}
                  <span>{isSpeakingThis ? t.spotlightStopVoice : t.spotlightListenVoice}</span>
                </button>

                {!isTargetHidden && (
                  <button
                    type="button"
                    onClick={() => {
                      stopGuideVoice();
                      onJumpToSpotlight(targetTab, coachId);
                    }}
                    className="min-h-[38px] px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                  >
                    <Compass size={13} />
                    <span>{t.guideTryLiveBtn}</span>
                  </button>
                )}

                {isDismissed && (
                  <button
                    type="button"
                    onClick={() => restoreGuideId(coachId)}
                    className="min-h-[38px] px-3 rounded-full liquid-inner-card text-[var(--color-primary)] text-xs font-bold flex items-center gap-1 cursor-pointer ms-auto"
                  >
                    <Eye size={13} />
                    <span>{t.guideRestoreThisBtn}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
