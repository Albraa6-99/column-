import { useEffect, useState } from 'react';
import {
  Sparkles,
  BookOpen,
  Mic,
  HelpCircle,
  PlaySquare,
  Volume2,
  Square,
  Loader2,
  Compass,
  X,
} from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { playGuideMaleVoice, stopGuideVoice } from '../lib/guideNarrator';
import { cn } from '../lib/utils';

interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  onSkipSession: () => void;
  onNeverShow: () => void;
  onStartTour: () => void;
  onOpenGuidePage: () => void;
}

export function WelcomeOnboardingModal({
  isOpen,
  onSkipSession,
  onNeverShow,
  onStartTour,
  onOpenGuidePage,
}: WelcomeOnboardingModalProps) {
  const { language, t } = useSettings();
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing'>('idle');

  useEffect(() => {
    if (!isOpen) {
      stopGuideVoice();
      setVoiceState('idle');
    }
    return () => {
      stopGuideVoice();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isRtl = language === 'ar';

  const handleToggleWelcomeVoice = () => {
    if (voiceState === 'playing' || voiceState === 'loading') {
      stopGuideVoice();
      setVoiceState('idle');
      return;
    }
    const script = [
      t.welcomeTitle,
      t.welcomeSubtitle,
      `${t.welcomeFeature1Title}. ${t.welcomeFeature1Desc}`,
      `${t.welcomeFeature2Title}. ${t.welcomeFeature2Desc}`,
      `${t.welcomeFeature3Title}. ${t.welcomeFeature3Desc}`,
      `${t.welcomeFeature4Title}. ${t.welcomeFeature4Desc}`,
    ].join(' ');
    void playGuideMaleVoice(script, language, {
      onStateChange: setVoiceState,
    });
  };

  const features = [
    {
      icon: Mic,
      title: t.welcomeFeature1Title,
      desc: t.welcomeFeature1Desc,
      accent: 'text-[var(--color-primary)] bg-[var(--color-primary)]/14',
    },
    {
      icon: BookOpen,
      title: t.welcomeFeature2Title,
      desc: t.welcomeFeature2Desc,
      accent: 'text-[var(--color-secondary)] bg-[var(--color-secondary)]/14',
    },
    {
      icon: HelpCircle,
      title: t.welcomeFeature3Title,
      desc: t.welcomeFeature3Desc,
      accent: 'text-[var(--color-primary)] bg-[var(--color-primary)]/14',
    },
    {
      icon: PlaySquare,
      title: t.welcomeFeature4Title,
      desc: t.welcomeFeature4Desc,
      accent: 'text-[var(--color-secondary)] bg-[var(--color-secondary)]/14',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-0 sm:p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={() => {
        stopGuideVoice();
        onSkipSession();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ui-panel w-full sm:max-w-xl max-h-[90dvh] rounded-t-[28px] rounded-b-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-[var(--color-secondary)]/45"
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--color-on-surface-variant)]/30 mx-auto mt-2.5 mb-0.5 shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-[var(--glass-border)]/70 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--color-secondary)]/16 text-[var(--color-secondary)] text-[10px] sm:text-[11px] font-bold mb-1.5">
              <Sparkles size={12} className="shrink-0" />
              <span>{t.welcomeBadge}</span>
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--color-on-surface)] font-quran">
              {t.welcomeTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-on-surface-variant)] mt-1 leading-relaxed">
              {t.welcomeSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopGuideVoice();
              onSkipSession();
            }}
            aria-label={t.welcomeSkipBtn}
            className="min-h-[38px] min-w-[38px] rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-error)] cursor-pointer shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
          {/* Male Voice Welcome Intro CTA */}
          <button
            type="button"
            onClick={handleToggleWelcomeVoice}
            className={cn(
              'w-full min-h-[46px] px-4 py-2.5 rounded-3xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-bold cursor-pointer transition-all',
              voiceState === 'playing'
                ? 'bg-[var(--color-primary-dim)]/50 border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'liquid-inner-card border-[var(--color-secondary)]/55 text-[var(--color-secondary)] hover:border-[var(--color-primary)]'
            )}
          >
            {voiceState === 'loading' ? (
              <Loader2 size={16} className="animate-spin shrink-0" />
            ) : voiceState === 'playing' ? (
              <Square size={15} className="shrink-0" />
            ) : (
              <Volume2 size={17} className="shrink-0" />
            )}
            <span>
              {voiceState === 'playing' ? t.welcomeStopVoiceBtn : t.welcomeListenBtn}
            </span>
          </button>

          {/* Feature Highlights + What's New */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div
                  key={idx}
                  className="liquid-inner-card rounded-3xl p-3.5 flex items-start gap-3"
                >
                  <div
                    className={cn(
                      'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                      feat.accent
                    )}
                  >
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)]">
                      {feat.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[var(--color-on-surface-variant)] leading-relaxed mt-0.5">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions: Start Voice Tour | Open Full Guide | Skip (Session) | Never Show Again */}
        <div className="px-4 sm:px-6 pt-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] border-t border-[var(--glass-border)]/70 flex flex-col gap-2 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                stopGuideVoice();
                onStartTour();
              }}
              className="min-h-[46px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110"
            >
              <Sparkles size={16} className="shrink-0" />
              <span>{t.welcomeStartTourBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopGuideVoice();
                onOpenGuidePage();
              }}
              className="min-h-[46px] px-4 rounded-full liquid-inner-card border-[var(--color-secondary)]/45 text-[var(--color-secondary)] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:border-[var(--color-primary)]"
            >
              <Compass size={16} className="shrink-0" />
              <span>{t.welcomeOpenGuideBtn}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                stopGuideVoice();
                onSkipSession();
              }}
              className="min-h-[42px] px-3 rounded-full liquid-inner-card text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] text-xs font-bold cursor-pointer"
            >
              {t.welcomeSkipBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                stopGuideVoice();
                onNeverShow();
              }}
              className="min-h-[42px] px-3 rounded-full liquid-inner-card border-[var(--color-error)]/30 text-[var(--color-error)]/90 hover:bg-[var(--color-error-dim)]/30 text-xs font-bold cursor-pointer"
            >
              {t.welcomeNeverBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
