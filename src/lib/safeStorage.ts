import {
  getNativeNotificationPermission,
  notificationsSupported as nativeNotificationsSupported,
  requestNativeNotificationPermission,
  sendNativeNotification,
} from './nativeNotifications';

const memoryFallback = new Map<string, string>();

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Blocked in restricted iframe/privacy mode
    }
    return memoryFallback.get(key) ?? null;
  },

  setItem(key: string, value: string): void {
    memoryFallback.set(key, value);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore storage quota / security errors
    }
  },

  removeItem(key: string): void {
    memoryFallback.delete(key);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  },
};

export const notificationsSupported = nativeNotificationsSupported;
export const getNotificationPermission = getNativeNotificationPermission;
export const requestNotificationPermission = requestNativeNotificationPermission;

export const sendBrowserNotification = (
  title: string,
  body: string,
  opts?: { tag?: string; urgent?: boolean; tab?: 'home' | 'mushaf' | 'wird' | 'history' | 'tube' | 'radio' | 'adhan' }
): boolean => {
  if (!notificationsSupported()) return false;
  void sendNativeNotification(title, body, opts);
  return getNativeNotificationPermission() === 'granted';
};
