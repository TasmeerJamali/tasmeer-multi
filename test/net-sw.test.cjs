// The phone app's service worker: what it does with a push and with a tap on one (Dec 18, 2026). Its own file run in a
// made-up worker scope; no browser needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function worker() {
  const handlers = {}; const shown = []; const opened = []; const posted = []; const focused = []; let windows = [];
  const self = {
    location: { href: 'https://box.tail1234.ts.net/sw.js?v=1.0.0', origin: 'https://box.tail1234.ts.net' },
    addEventListener: (t, f) => { handlers[t] = f; },
    registration: { showNotification: (title, o) => { shown.push({ title, ...o }); return Promise.resolve(); } },
    clients: {
      claim: () => Promise.resolve(), openWindow: (u) => { opened.push(u); return Promise.resolve(); },
      matchAll: () => Promise.resolve(windows),
    },
    skipWaiting: () => Promise.resolve(),
  };
  const ctx = vm.createContext({ self, URL, caches: { open: async () => ({ add: async () => {}, match: async () => undefined, put: () => {} }), keys: async () => [], delete: async () => true }, fetch: async () => ({ ok: true, clone: () => ({}) }), Response: class {}, Promise, JSON, String, Number });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'net', 'sw.js'), 'utf8'), ctx);
  const fire = async (type, ev) => { const waits = []; handlers[type]({ ...ev, waitUntil: (p) => waits.push(p) }); await Promise.all(waits); };
  const win = (url) => ({ url, focus: async () => { focused.push(url); }, postMessage: (m) => posted.push(m) });
  return { fire, shown, opened, posted, focused, setWindows: (w) => { windows = w; }, win, handlers };
}
const pushOf = (obj) => ({ data: { json: () => obj } });

test('a push shows a notification named by the chat, one per chat, even when the app is closed', async () => {
  const w = worker();
  await w.fire('push', pushOf({ title: 'Garden shed', body: 'Finished.', key: 'claude:abc' }));
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].title, 'Garden shed'); assert.equal(w.shown[0].body, 'Finished.');
  assert.equal(w.shown[0].tag, 'chat:claude:abc', 'a second message about the same chat replaces the first'); assert.equal(w.shown[0].renotify, true);
  assert.deepEqual({ ...w.shown[0].data }, { key: 'claude:abc' });
});

test('a push with nothing readable still shows something (a browser requires it), and long text is cut', async () => {
  const w = worker();
  await w.fire('push', { data: { json: () => { throw new Error('not json'); } } });
  await w.fire('push', {});
  await w.fire('push', pushOf({ title: 'T'.repeat(500), body: 'b'.repeat(2000), key: 7 }));
  assert.equal(w.shown.length, 3); assert.equal(w.shown[0].title, 'Tasmeer Multi'); assert.equal(w.shown[1].title, 'Tasmeer Multi');
  assert.ok(w.shown[2].title.length <= 80 && w.shown[2].body.length <= 240); assert.equal(w.shown[2].data.key, null, 'a key that is not text is dropped');
});

test('a tap brings an open page forward and tells it which chat', async () => {
  const w = worker(); const page = w.win('https://box.tail1234.ts.net/');
  w.setWindows([w.win('https://other.example/'), page]);
  let closed = 0;
  await w.fire('notificationclick', { notification: { close: () => { closed += 1; }, data: { key: 'claude:abc' } } });
  assert.equal(closed, 1); assert.deepEqual(w.focused, ['https://box.tail1234.ts.net/']); assert.deepEqual(JSON.parse(JSON.stringify(w.posted)), [{ tm: 'open-chat', key: 'claude:abc' }]); assert.deepEqual(w.opened, []);
});

test('a tap with the app closed opens it on that chat; with no chat, on the list', async () => {
  const w = worker(); w.setWindows([]);
  await w.fire('notificationclick', { notification: { close() {}, data: { key: 'claude:a b&c' } } });
  await w.fire('notificationclick', { notification: { close() {}, data: { key: null } } });
  await w.fire('notificationclick', { notification: { close() {} } });
  assert.deepEqual(w.opened, ['/?chat=claude%3Aa%20b%26c', '/', '/']);
});

test('a page from another site is never given a chat key', async () => {
  const w = worker(); w.setWindows([w.win('https://evil.example/')]);
  await w.fire('notificationclick', { notification: { close() {}, data: { key: 'claude:abc' } } });
  assert.deepEqual(w.posted, []); assert.deepEqual(w.opened, ['/?chat=claude%3Aabc']);
});
