// The server's socket (Dec 3, 2026): one WebSocket per device at /ws, carrying the window's calls and events
// (window.multi on the phone, src/net/multi.js) and the host's questions (menus, dialogs, the folder picker).
//
// Messages (JSON):
//   server -> device  { t: 'hello', nonce, build, now }         device -> server  { t: 'auth', device, sig, visible, view }
//   server -> device  { t: 'ready', active } | { t: 'denied' } (then close 4401)
//   device -> server  { t: 'call', id, m, a }                   server -> device  { t: 'ret', id, ok, v | e }
//   server -> device  { t: 'ev', ch, d }                        (events: only to the device in charge)
//   server -> device  { t: 'host', id, kind, d }                device -> server  { t: 'host-ret', id, v }
//   device -> server  { t: 'vis', visible } | { t: 'focus', view } | { t: 'ping', at }   server -> device { t: 'pong', at } | { t: 'inactive' }
//
// One device is in charge at a time (Tasmeer's server has one owner, several devices): the one that proved its key
// while visible, or by asking (focus). The one before is told it is not in charge any more; its open question is
// answered as Cancel at once. A hidden device that reconnects never takes over.
const { WebSocketServer } = require('ws');
const { goodHost } = require('./static');

// window calls the phone may not make: the browsers panel (no Chrome of yours on a server), Explorer, local files,
// and opening links (the phone opens them itself)
const EXCLUDED = new Set(['browsers', 'browser-connect', 'browser-allow', 'browser-ask-sites', 'browser-forget-site', 'reveal', 'reveal-file', 'open-file', 'save-attachment', 'open-external']);
const PING_MS = 25e3;
const HOST_MS = 5 * 60e3; // a question nobody answers ends as Cancel after 5 minutes

function createRpc({ auth, build, now = Date.now, log = () => {} }) {
  let hub = null;
  const own = {};            // the server's own calls: name -> (client, ...args)
  const clients = new Set(); // { ws, deviceId, authed, visible, alive, nonce }
  let active = null;
  const pending = new Map(); // host question id -> { client, resolve, cancel, timer }
  let nextId = 1;

  const send = (c, msg) => { if (c && c.ws.readyState === 1) { try { c.ws.send(JSON.stringify(msg)); } catch (e) { log('send failed: ' + e.message); } } };
  function finish(id, value) { const p = pending.get(id); if (!p) return; pending.delete(id); clearTimeout(p.timer); p.resolve(value); }
  function cancelFor(c) { for (const [id, p] of pending) if (p.client === c) finish(id, p.cancel); }

  function makeActive(c, view) {
    if (active && active !== c) { send(active, { t: 'inactive' }); cancelFor(active); }
    active = c;
    send(c, { t: 'ready', active: true });
    try { hub.resync(typeof view === 'string' ? view : undefined); } catch (e) { log('resync failed: ' + e.message); }
    for (const fn of activeFns) { try { fn(c); } catch (e) { log('on active failed: ' + e.message); } } // e.g. a sign-in still running
  }
  const activeFns = [];

  // events from the hub: only the device in charge gets them (the others show "Use here")
  const emit = (ch, d) => { if (active) send(active, { t: 'ev', ch, d }); };
  // a question to the person on the device in charge: resolves with the answer, or `cancel` when that device goes
  function ask(kind, d, cancel, ms = HOST_MS) {
    return new Promise((resolve) => {
      const c = active; if (!c) { resolve(cancel); return; }
      const id = nextId++;
      pending.set(id, { client: c, resolve, cancel, timer: setTimeout(() => finish(id, cancel), ms) });
      send(c, { t: 'host', id, kind, d });
    });
  }
  // something to show, with no answer to wait for (a download, the window title)
  const tell = (kind, d) => { if (active) send(active, { t: 'host', id: nextId++, kind, d }); };
  const activeVisible = () => !!(active && active.visible);

  function originOk(req) {
    const host = String(req.headers.host || ''); const origin = String(req.headers.origin || '');
    if (!goodHost(host)) return false;
    if (origin === 'https://' + host) return true;
    return origin === 'http://' + host && /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host); // a local test run
  }

  function connected(ws) {
    const c = { ws, deviceId: null, authed: false, visible: false, alive: true, nonce: auth.challenge() };
    clients.add(c);
    send(c, { t: 'hello', nonce: c.nonce, build, now: now() });
    const proofTimer = setTimeout(() => { if (!c.authed) ws.close(4401, 'no proof'); }, 15e3);
    ws.on('pong', () => { c.alive = true; });
    ws.on('message', (data) => { onMessage(c, data).catch((e) => log('message failed: ' + (e && e.stack || e))); });
    ws.on('close', () => { clearTimeout(proofTimer); clients.delete(c); cancelFor(c); if (active === c) active = null; });
    ws.on('error', () => {});
  }

  async function onMessage(c, data) {
    c.alive = true;
    let m; try { m = JSON.parse(String(data)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!c.authed) {
      if (m.t !== 'auth') return;
      if (!auth.verify(String(m.device || ''), c.nonce, String(m.sig || ''))) { send(c, { t: 'denied' }); c.ws.close(4401, 'denied'); return; }
      c.authed = true; c.deviceId = String(m.device); c.visible = m.visible !== false;
      auth.touch(c.deviceId);
      if (c.visible || !active) makeActive(c, m.view); else send(c, { t: 'ready', active: false });
      return;
    }
    switch (m.t) {
      case 'ping': send(c, { t: 'pong', at: m.at }); return;
      case 'vis': c.visible = !!m.visible; return;
      case 'focus': makeActive(c, m.view); return;
      case 'host-ret': { const p = pending.get(m.id); if (p && p.client === c) finish(m.id, m.v); return; }
      case 'call': break;
      default: return;
    }
    const id = m.id; const name = String(m.m || ''); const args = Array.isArray(m.a) ? m.a : [];
    if (c !== active) { send(c, { t: 'ret', id, ok: false, e: 'inactive' }); return; }
    const mine = Object.prototype.hasOwnProperty.call(own, name) ? own[name] : null;
    const fn = mine || (hub && Object.prototype.hasOwnProperty.call(hub.handlers, name) && !EXCLUDED.has(name) ? hub.handlers[name] : null);
    if (!fn) { send(c, { t: 'ret', id, ok: false, e: 'unknown call' }); return; }
    try {
      const v = mine ? await fn(c, ...args) : await fn(null, ...args);
      send(c, { t: 'ret', id, ok: true, v: v === undefined ? null : v });
    } catch (e) { send(c, { t: 'ret', id, ok: false, e: String(e && e.message || e) }); }
  }

  function listen(httpServer) {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024, perMessageDeflate: { threshold: 1024 } });
    httpServer.on('upgrade', (req, socket, head) => {
      let pathname = ''; try { pathname = new URL(req.url, 'http://local').pathname; } catch { /* bad url */ }
      if (pathname !== '/ws' || !originOk(req)) { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, connected);
    });
    // a socket silent for a whole ping round is gone; a device removed from the command line is cut off
    const timer = setInterval(() => {
      for (const c of clients) {
        if (c.authed && !auth.has(c.deviceId)) { c.ws.close(4403, 'removed'); continue; }
        if (!c.alive) { c.ws.terminate(); continue; }
        c.alive = false; try { c.ws.ping(); } catch { /* closing */ }
      }
    }, PING_MS);
    timer.unref();
    httpServer.on('close', () => clearInterval(timer));
  }

  auth.onRemoved((deviceId) => { for (const c of clients) if (c.deviceId === deviceId) c.ws.close(4403, 'removed'); });

  // the server's own calls, next to the hub's
  const method = (name, fn) => { own[name] = fn; };
  method('devices', (c) => auth.devices().map((d) => ({ ...d, current: d.id === c.deviceId })));
  method('device-remove', (_c, id) => auth.remove(String(id)));

  return { attach: (h) => { hub = h; }, listen, emit, ask, tell, activeVisible, method, onActive: (fn) => { activeFns.push(fn); }, clients: () => clients.size };
}

module.exports = { createRpc, EXCLUDED };
