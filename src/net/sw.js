// The phone app's service worker (Dec 3, 2026): the window's own files open from the phone's cache at once and
// are refreshed from the server behind the scenes, so the app opens instantly, works on a weak network, and an
// update shows on the next open (the page also offers a reload when the server's build changes). The API and the
// socket are never touched: chats are never kept here.
// Registered as /sw.js?v=<build>: a new server build is a new worker, which drops the old files.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = 'tm-ui-' + VERSION;
const FILES = ['/', '/app.css', '/app.js', '/markdown.js', '/agents.js', '/dropdown.js', '/group.js', '/demo/mock.js',
  '/ui/spring.js', '/ui/icons.js', '/ui/token.js', '/net/multi.js', '/net/ui.js', '/manifest.webmanifest',
  '/net/icons/icon-192.png', '/net/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tm-ui-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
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
