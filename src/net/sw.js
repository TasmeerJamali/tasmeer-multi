// The phone app's service worker (Dec 3, 2026): the window's own files open from the phone's cache at once and
// are refreshed from the server behind the scenes, so the app opens instantly, works on a weak network, and an
// update shows on the next open (the page also offers a reload when the server's build changes). The API and the
// socket are never touched: chats are never kept here.
// Registered as /sw.js?v=<build>: a new server build is a new worker, which drops the old files.
// Push (Dec 18, 2026): a message from the server (src/webpush.js) is shown even when the app is closed; a tap opens that chat.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = 'tm-ui-' + VERSION;
const FILES = ['/', '/app.css', '/app.js', '/markdown.js', '/agents.js', '/dropdown.js', '/ui/picker.js', '/ui/slash-core.js', '/ui/slash.js', '/ui/slash.css', '/group.js', '/demo/load.js',
  '/ui/spring.js', '/ui/icons.js', '/ui/token.js', '/ui/reach.js', '/ui/keys.js', '/ui/palette-core.js', '/ui/palette.js', '/ui/clean-shared.css', '/ui/monogram.js', '/ui/details-core.js', '/ui/details.js', '/ui/side-core.js', '/ui/sidebar.js', '/ui/clean-side.css', '/ui/clean-main.css', '/ui/clean-composer.css', '/ui/brand.css', '/ui/motion.css', '/ui/projects.css', '/ui/projects.js', '/net/multi.js', '/net/ui.js', '/manifest.webmanifest',
  '/net/icons/icon-192.png', '/net/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tm-ui-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// The server's push: { title, body, key }, already decrypted by the browser. Shown at once (a browser needs that), named by the chat.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const key = typeof d.key === 'string' ? d.key.slice(0, 300) : null;
  e.waitUntil(self.registration.showNotification(String(d.title || 'Tasmeer Multi').slice(0, 80), {
    body: String(d.body || '').slice(0, 240), tag: key ? 'chat:' + key : 'tm', renotify: true, icon: '/net/icons/icon-192.png', badge: '/net/icons/icon-192.png', data: { key },
  }));
});
// A tap: an open page of the app comes forward and is told which chat; with none open, one opens on /?chat=<key>.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const key = e.notification.data && e.notification.data.key;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
    const w = list.find((c) => { try { return new URL(c.url).origin === self.location.origin; } catch { return false; } });
    if (w) { try { await w.focus(); } catch { /* the page decides */ } w.postMessage({ tm: 'open-chat', key }); return undefined; }
    return self.clients.openWindow(key ? '/?chat=' + encodeURIComponent(key) : '/');
  }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/sw.js') return;
  const key = url.pathname === '/app.html' ? '/' : url.pathname; // one copy per file, whatever its query
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(key);
    const fresh = fetch(req).then((res) => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || new Response('Tasmeer Multi cannot reach its server right now.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});
