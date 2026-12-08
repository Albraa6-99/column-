/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST?: Array<{ url: string; revision: string | null }>;
};

const CACHE_NAME = 'rattil-pwa-shell-v1';

const rawManifest = self.__WB_MANIFEST;
const wbEntries = Array.isArray(rawManifest) ? rawManifest : [];
const PRECACHE_URLS = Array.from(
  new Set([
    '/',
    '/index.html',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    ...wbEntries.map((e) => e.url),
  ])
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/') || url.pathname.startsWith('/uploads/')) {
    return;
  }

  // Network-first for HTML navigation, cache fallback for offline resilience
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('/index.html').then((m) => m || caches.match('/')).then((m) => m || Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      });
    })
  );
});

// Receive direct notification requests from app tabs (works reliably across Android Chrome & Windows)
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }
  if (data.type === 'RATTIL_NOTIFY' && typeof data.title === 'string') {
    const title = data.title;
    const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
      body: String(data.body || ''),
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: String(data.tag || 'rattil-alert'),
      renotify: Boolean(data.urgent),
      requireInteraction: Boolean(data.urgent),
      vibrate: data.urgent ? [250, 120, 250, 120, 250] : [180, 90, 180],
      data: {
        url: String(data.url || '/'),
        tab: data.tab ? String(data.tab) : undefined,
      },
    };
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

// Native Web Push payload handler
self.addEventListener('push', (event) => {
  let payload: any = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'رتِّل · Rattil', body: event.data?.text() || '' };
  }
  const title = String(payload.title || 'رتِّل · Rattil');
  const options: NotificationOptions & { vibrate?: number[] } = {
    body: String(payload.body || ''),
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: String(payload.tag || 'rattil-push'),
    vibrate: [220, 100, 220],
    requireInteraction: Boolean(payload.urgent),
    data: {
      url: String(payload.url || '/'),
      tab: payload.tab ? String(payload.tab) : undefined,
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// Focus existing window or open app + route to target tab on tap
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetData = (event.notification.data || {}) as { url?: string; tab?: string };
  const targetUrl = targetData.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientsList) => {
        for (const client of clientsList) {
          if ('focus' in client) {
            if (targetData.tab) {
              client.postMessage({ type: 'NAVIGATE_TAB', tab: targetData.tab });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
