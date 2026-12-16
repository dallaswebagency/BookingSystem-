// CleanBook staff app service worker: keeps the job pages you opened available offline,
// shows push alerts for new and changed jobs, and opens the right job when an alert is tapped.
const PAGES = 'cb-pro-pages-v1';
const STATIC = 'cb-pro-static-v1';
const OFFLINE = '/pro-offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, '/icons/pro-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![PAGES, STATIC].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // App code and fonts: cache first (file names change when the code changes).
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  // Staff pages: network first, keep a copy, fall back to the copy when offline.
  if (url.pathname.startsWith('/pro/') && (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html') || req.headers.get('rsc'))) {
    e.respondWith(fetch(req).then((r) => {
      if (r.ok && !r.redirected) caches.open(PAGES).then((c) => c.put(req, r.clone()));
      return r;
    }).catch(async () => (await caches.match(req, { ignoreVary: true })) || (req.mode === 'navigate' ? caches.match(OFFLINE) : Response.error())));
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'CleanBook', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'New update', {
    body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icons/pro-192.png', badge: '/icons/pro-192.png', data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (new URL(c.url).pathname.startsWith('/pro/') && 'focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
