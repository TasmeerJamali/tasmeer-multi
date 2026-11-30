// The link between Tasmeer Multi and the browsers plugged into it (Nov 30, 2026). The app's extension, running
// in each plugged-in profile, opens a WebSocket to 127.0.0.1 (the first free port of 47835-47839) with its
// profile's key; the app sends it commands and gets answers back. Only this extension may connect: the
// connection must come from this PC, carry the extension's own origin (chrome-extension://<id>), and hold a
// key the app gave a profile (setup.js). Programs running as the same Windows user are trusted: they could
// read the browser's own files anyway, so there is no challenge on top of that.
//
// Wire format, JSON text frames:
//   extension -> app: { t: 'hello', version } | { t: 'ping' } | { t: 'res', id, ok, data | error }
//                     | { t: 'canceled', tabId } (Cancel on the browser's debugging bar) | { t: 'bye', reason }
//   app -> extension: { t: 'cmd', id, cmd, args } | { t: 'pong' }
const EventEmitter = require('events');

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// Who is knocking: the profile id for a good request, else null (the request gets 403).
function checkUpgrade({ remoteAddress, origin, url }, { extensionId, profileForKey }) {
  if (!LOCAL.has(String(remoteAddress || ''))) return null;
  if (!extensionId || origin !== 'chrome-extension://' + extensionId) return null;
  let u; try { u = new URL(String(url || ''), 'http://127.0.0.1'); } catch { return null; }
  if (u.pathname !== '/link') return null;
  const key = u.searchParams.get('key') || '';
  if (!/^[0-9a-f]{64}$/.test(key)) return null;
  return profileForKey(key) || null;
}

// WebSocketServer is passed in by tests, and otherwise loaded here, not at the top of the file: an app whose
// node_modules lacks `ws` still starts, and only the browsers are off (see service.js).
function createHub({ ports, extensionId, profileForKey, labelFor = (id) => id, log = () => {}, WebSocketServer } = {}) {
  const hub = new EventEmitter();
  const conns = new Map();   // profile id -> { ws, version, hello }
  const pending = new Map(); // command id -> { id, ws, resolve, reject, timer }
  let wss = null; let counter = 0;
  const label = (id) => labelFor(id) || id;

  function failPending(ws, why) {
    for (const [mid, p] of pending) {
      if (ws && p.ws !== ws) continue;
      pending.delete(mid); clearTimeout(p.timer); p.reject(new Error(why(p.id)));
    }
  }
  function onConnection(ws, req) {
    const id = req.tmProfile;
    const conn = { ws, version: null, hello: false };
    const old = conns.get(id);
    conns.set(id, conn);
    if (old) { try { old.ws.close(4000, 'replaced'); } catch { /* gone already */ } } // the browser reconnected: the newer link wins
    ws.on('message', (data) => {
      let m; try { m = JSON.parse(String(data)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') { conn.version = String(m.version || ''); conn.hello = true; hub.emit('hello', { id, version: conn.version }); }
      else if (m.t === 'ping') { try { ws.send(JSON.stringify({ t: 'pong' })); } catch { /* closing */ } }
      else if (m.t === 'res') {
        const p = pending.get(m.id);
        if (!p || p.ws !== ws) return;
        pending.delete(m.id); clearTimeout(p.timer);
        if (m.ok) p.resolve(m.data); else p.reject(new Error(String(m.error || `${label(id)} refused that.`)));
      } else if (m.t === 'canceled') hub.emit('canceled', { id, tabId: m.tabId });
      else if (m.t === 'bye') hub.emit('bye', { id, reason: String(m.reason || '') });
    });
    ws.on('close', () => {
      failPending(ws, (pid) => `${label(pid)} closed before it answered.`);
      if (conns.get(id) === conn) { conns.delete(id); hub.emit('gone', { id }); }
    });
    ws.on('error', (e) => log('browser link: ' + e.message));
  }
  function listen(WSS, port) {
    return new Promise((resolve) => {
      let s;
      const verifyClient = (info, cb) => {
        const id = checkUpgrade({ remoteAddress: info.req.socket.remoteAddress, origin: info.origin, url: info.req.url }, { extensionId, profileForKey });
        if (!id) { cb(false, 403, 'Forbidden'); return; }
        info.req.tmProfile = id; cb(true);
      };
      try { s = new WSS({ host: '127.0.0.1', port, verifyClient }); } catch { resolve(null); return; }
      const failed = () => { try { s.close(); } catch { /* never opened */ } resolve(null); };
      s.once('error', failed);
      s.once('listening', () => { s.off('error', failed); s.on('error', (e) => log('browser link: ' + e.message)); resolve(s); });
    });
  }

  hub.start = async () => {
    const WSS = WebSocketServer || require('ws').WebSocketServer;
    for (const port of ports) {
      const s = await listen(WSS, port);
      if (s) { wss = s; wss.on('connection', onConnection); return port; }
    }
    const first = ports[0]; const last = ports[ports.length - 1];
    throw new Error(ports.length > 1 ? `Browsers are off: ports ${first}-${last} are all in use on this PC.` : `Browsers are off: port ${first} is in use on this PC.`);
  };
  hub.stop = () => new Promise((resolve) => {
    const s = wss; wss = null;
    for (const c of conns.values()) { try { c.ws.terminate(); } catch { /* gone */ } }
    conns.clear();
    failPending(null, (pid) => `${label(pid)} closed before it answered.`);
    if (!s) { resolve(); return; }
    for (const client of s.clients) { try { client.terminate(); } catch { /* gone */ } }
    s.close(() => resolve());
  });
  hub.isConnected = (id) => { const c = conns.get(id); return !!(c && c.hello && c.ws.readyState === 1); };
  hub.versionOf = (id) => { const c = conns.get(id); return c && c.hello ? c.version : null; };
  hub.command = (id, cmd, args = {}, { timeoutMs = 30000 } = {}) => new Promise((resolve, reject) => {
    const c = conns.get(id);
    if (!c || c.ws.readyState !== 1) { reject(new Error(`${label(id)} is not connected.`)); return; }
    const mid = ++counter;
    const timer = setTimeout(() => { if (pending.delete(mid)) reject(new Error(`${label(id)} did not answer within ${timeoutMs / 1000} s.`)); }, timeoutMs);
    pending.set(mid, { id, ws: c.ws, resolve, reject, timer });
    try { c.ws.send(JSON.stringify({ t: 'cmd', id: mid, cmd, args })); }
    catch { pending.delete(mid); clearTimeout(timer); reject(new Error(`${label(id)} closed before it answered.`)); }
  });
  return hub;
}

module.exports = { createHub, checkUpgrade };
