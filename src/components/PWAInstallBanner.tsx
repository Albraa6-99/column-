import { useEffect, useState } from 'react';
import { Download, Smartphone, Share, X } from 'lucide-react';
import { useSettings } from '../SettingsContext';
import { safeStorage } from '../lib/safeStorage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PWA_BANNER_DISMISSED_KEY = 'rattil_pwa_banner_dismissed';

export function PWAInstallBanner() {
  const { language, t } = useSettings();
  const isRtl = language === 'ar';

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(
    () => safeStorage.getItem(PWA_BANNER_DISMISSED_KEY) === '1'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any)?.standalone === true;
    if (checkStandalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent || '';
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    setIsIos(iosDevice);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled || dismissed || (!deferredPrompt && !isIos)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <div
      className="mb-5 p-3.5 sm:p-4 ui-panel rounded-3xl border border-[var(--color-primary)]/45 flex flex-wrap items-center justify-between gap-3"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)]/16 text-[var(--color-primary)] flex items-center justify-center shrink-0">
          {isIos ? <Share size={18} /> : <Smartphone size={18} />}
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-[var(--color-on-surface)] truncate">
            {t.pwaInstallTitle}
          </p>
          <p className="text-[11px] text-[var(--color-on-surface-variant)] leading-relaxed">
            {isIos ? t.pwaInstallIosHint : t.pwaInstallDesc}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="min-h-[38px] px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
          >
            <Download size={14} />
            <span>{t.pwaInstallBtn}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            safeStorage.setItem(PWA_BANNER_DISMISSED_KEY, '1');
            setDismissed(true);
          }}
          aria-label="Dismiss"
          className="w-8 h-8 rounded-full liquid-inner-card flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
