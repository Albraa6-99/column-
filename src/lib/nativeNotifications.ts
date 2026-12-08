export interface NativeNotificationOptions {
  tag?: string;
  url?: string;
  tab?: 'home' | 'mushaf' | 'wird' | 'history' | 'tube' | 'radio' | 'adhan';
  urgent?: boolean;
}

export const notificationsSupported = (): boolean => {
  try {
    return typeof window !== 'undefined' && 'Notification' in window && typeof window.Notification !== 'undefined';
  } catch {
    return false;
  }
};

export const getNativeNotificationPermission = (): NotificationPermission | 'unsupported' => {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
};

export const requestNativeNotificationPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
  if (!notificationsSupported()) return 'unsupported';
  try {
    const perm = await window.Notification.requestPermission();
    return perm;
  } catch {
    return 'unsupported';
  }
};

export const registerAppServiceWorker = async (): Promise<void> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  const isProd = import.meta.env.PROD;
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  // Skip dev-sw registration inside cross-site preview iframes where auth proxies issue 302 redirects
  if (!isProd && inIframe) return;

  const swUrl = isProd ? '/sw.js' : '/dev-sw.js?dev-sw';
  try {
    const preflight = await fetch(swUrl, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (preflight.type === 'opaqueredirect' || preflight.redirected || !preflight.ok) {
      return;
    }
    const contentType = preflight.headers.get('content-type') || '';
    if (!contentType.includes('javascript') && !contentType.includes('ecmascript')) {
      return;
    }

    await navigator.serviceWorker.register(
      swUrl,
      isProd ? { scope: '/' } : { scope: '/', type: 'module' }
    );
  } catch {
    // Gracefully skip if SW registration is blocked by preview/iframe or redirect policy
  }
};

/**
 * Fires native OS tray/toast notifications that work identically across:
 * - Android Chrome / PWA (via ServiceWorkerRegistration.showNotification — lockscreen + shade alerts like WhatsApp)
 * - Windows Desktop Edge/Chrome PWA (via Windows Action Center / native desktop toast like Windows Security)
 */
export const sendNativeNotification = async (
  title: string,
  body: string,
  opts: NativeNotificationOptions = {}
): Promise<boolean> => {
  if (!notificationsSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;

  const cleanTitle = String(title || 'رتِّل · Rattil').trim();
  const cleanBody = String(body || '').trim();
  const tag = opts.tag || 'rattil-alert';
  const url = opts.url || '/';

  // 1. Prefer Service Worker Registration notification (required on Android, native Action Center on Windows)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const existingReg = await navigator.serviceWorker.getRegistration?.().catch(() => undefined);
      const reg =
        existingReg ||
        (navigator.serviceWorker.controller
          ? await Promise.race([
              navigator.serviceWorker.ready,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
            ])
          : null);
      if (reg && typeof reg.showNotification === 'function') {
        const notifOpts: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
          body: cleanBody,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          renotify: Boolean(opts.urgent),
          requireInteraction: Boolean(opts.urgent),
          vibrate: opts.urgent ? [250, 120, 250, 120, 250] : [180, 90, 180],
          data: { url, tab: opts.tab },
        };
        await reg.showNotification(cleanTitle, notifOpts);
        return true;
      }

      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'RATTIL_NOTIFY',
          title: cleanTitle,
          body: cleanBody,
          tag,
          url,
          tab: opts.tab,
          urgent: Boolean(opts.urgent),
        });
        return true;
      }
    } catch {
      // Fall through to standard Notification constructor
    }
  }

  // 2. Fallback to standard Desktop Notification API
  try {
    const n = new window.Notification(cleanTitle, {
      body: cleanBody,
      icon: '/pwa-192x192.png',
      tag,
      requireInteraction: Boolean(opts.urgent),
    });
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // ignore
      }
    };
    return true;
  } catch {
    return false;
  }
};
