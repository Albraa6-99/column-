import { Tab } from '../types';
import { cn } from '../lib/utils';
import { Home, BookOpen, CalendarCheck, History, PlaySquare, Radio, Compass } from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { HelpTrigger } from './SpotlightGuide';

interface BottomNavProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
}

export function BottomNav({ activeTab, setActiveTab }: BottomNavProps) {
  const { t, language, showIslamicTubeTab, showRadioTab, showAdhanTab } = useSettings();

  const navItems: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'mushaf', label: t.navMushaf, icon: BookOpen },
    { id: 'wird', label: t.navWird, icon: CalendarCheck },
    { id: 'history', label: t.navHistory, icon: History },
    ...(showIslamicTubeTab ? [{ id: 'tube' as Tab, label: t.navTube, icon: PlaySquare }] : []),
    ...(showRadioTab ? [{ id: 'radio' as Tab, label: t.navRadio, icon: Radio }] : []),
    ...(showAdhanTab ? [{ id: 'adhan' as Tab, label: t.navAdhan, icon: Compass }] : []),
  ];

  const colClass =
    navItems.length >= 7
      ? 'grid-cols-7'
      : navItems.length === 6
      ? 'grid-cols-6'
      : navItems.length === 5
      ? 'grid-cols-5'
      : 'grid-cols-4';

  return (
    <nav
      aria-label="Primary Navigation"
      className={cn(
        'car-compact-nav fixed bottom-[max(8px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-16px)] sm:w-[calc(100%-24px)] max-w-md md:max-w-lg lg:max-w-2xl z-40 liquid-glass-pill rounded-full grid items-center py-1 sm:py-1.5 px-1.5 sm:px-2',
        colClass
      )}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        const coachId = `nav-${item.id}`;

        return (
          <div key={item.id} className="relative min-w-0">
            <button
              data-coach-id={coachId}
              onClick={() => setActiveTab(item.id)}
              className={cn(
                'w-full flex flex-col items-center justify-center gap-0.5 min-h-[42px] sm:min-h-[46px] py-1 px-0.5 sm:px-1.5 rounded-full transition-all duration-200 cursor-pointer min-w-0',
                isActive
                  ? 'bg-[var(--color-primary-dim)]/55 text-[var(--color-primary)] shadow-sm scale-[1.03]'
                  : 'text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]'
              )}
            >
              <Icon size={17} className="sm:w-5 sm:h-5 shrink-0" strokeWidth={isActive ? 2.4 : 1.9} />
              <span className="text-[9px] sm:text-[11px] font-semibold tracking-tight truncate max-w-full">
                {item.label}
              </span>
            </button>
            <HelpTrigger id={coachId} corner className="absolute -top-0.5 end-0.5 sm:end-1.5" />
          </div>
        );
      })}
    </nav>
  );
}
