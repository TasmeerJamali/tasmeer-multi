// The server's socket (Dec 3, 2026): one WebSocket per device at /ws, carrying the window's calls and events
// (window.multi on the phone, src/net/multi.js) and the host's questions (menus, dialogs, the folder picker).
//
// Messages (JSON):
//   server -> device  { t: 'hello', nonce, build, now }         device -> server  { t: 'auth', device, sig, visible, view }
//   server -> device  { t: 'ready', active } | { t: 'denied', why } and a close: 4401 the key is no good (unknown device, wrong
//                     key), 4429 too many failed proofs (try later), 4408 too slow or the challenge ran out (try again),
//                     4403 the device was removed. Only 4401 and 4403 mean the device must pair again.
//   device -> server  { t: 'call', id, m, a }                   server -> device  { t: 'ret', id, ok, v | e }
//   server -> device  { t: 'ev', ch, d }                        (events: only to the device in charge)
//   server -> device  { t: 'host', id, kind, d }                device -> server  { t: 'host-ret', id, v }
//   device -> server  { t: 'vis', visible } | { t: 'focus', view } | { t: 'ping', at }   server -> device { t: 'pong', at } | { t: 'inactive' }
//
//   Catch-up (Dec 18, 2026, from Happy): every event has a number (`n`, in order, from 1 for each run of the server; `epoch` names
//   the run). A device that reconnects sends the last number it saw (`auth`/`focus` carry `epoch` and `last`) and, if it was the
//   last device in charge and the buffer (the last 500 events or 10 minutes, at most 8 MB) still holds everything after that
//   number, gets just the missed events (`ready.resumed` is true, then `caught-up`). Otherwise it gets today's full resync.
//   4425 close: the key is right but the person has not confirmed the pairing check code on the server yet.
// One device is in charge at a time (Tasmeer's server has one owner, several devices): the one that proved its key
// while visible, or by asking (focus). The one before is told it is not in charge any more; its open question is
// answered as Cancel at once. A hidden device that reconnects never takes over.
const { WebSocketServer } = require('ws');
const { goodHost } = require('./static');

// window calls the phone may not make: the browsers panel (no Chrome of yours on a server), Explorer, local files,
// and opening links (the phone opens them itself)
// The window calls a phone may make: a fixed list (the spec's phase 1: every call but the browsers panel, Explorer,
// local files and opening links), so a hub handler added later is not reachable until it is put here on purpose.
const ALLOWED = new Set(['refresh-usage', 'commands', 'init', 'open', 'agent-liveness', 'mark-all-read', 'act', 'keybindings', 'keybindings-open', 'more', 'set-prefs', 'set-collapsed',
  'changes', 'changes-file', 'changes-refresh', 'changes-commit', 'changes-push', 'changes-pr-create', 'changes-pr', 'changes-draft', // the review loop (Dec 18, 2026): changes, commit, push, pull request
  'term-open', 'term-new', 'term-buffer', 'term-run', 'term-input', 'term-eof', 'term-stop', 'term-close', 'term-clear', 'term-shell', // the terminal (Dec 19, 2026): the hub refuses every one of them unless the server's own settings allow terminals
  'checkpoints', 'checkpoint-info', 'rewind', 'rewind-redo', 'checkpoint-now', 'checkpoint-mode', // checkpoints and rewind (Dec 18, 2026)
  'review-add', 'review-remove', 'review-clear', 'pr-watch', 'pr-watch-dismiss', // review comments and Watch this PR
  'projects', 'project-create', 'project-update', 'project-remove', 'project-lead', 'project-remember', 'project-forget', 'project-watch', 'project-task', // projects (Dec 24, 2026): a lead chat and its workers
  'jams', 'jam-create', 'jam-set', 'jam-go', 'jam-folder', 'jam-seat-add', 'jam-seat-set', 'jam-seat-remove', 'jam-watch', // a jam (Dec 31, 2026): several chats, one shared page
  'place-info', 'place-cloud', 'place-pc', 'place-ask', 'place-login', 'memory-now', // a chat to Claude's cloud and back (Dec 29, 2026)
  'chats-menu', 'delete-chats', 'archive-chats', // several chats at once (Dec 20, 2026)
  'organise', 'undo', 'stash-add', 'stash-pick', 'stash-drop', 'chat-menu', // undo toast, prompt stash (Dec 18, 2026); the keep-awake menu is the desktop's only
  'delete-chat', 'export-chat', 'folder-menu', 'pick-folder', 'send', 'send-now', 'queue-send-now', 'unqueue', 'stop',
  'read-now', 'take-back', 'answer', 'restart', 'add-account', 'account-menu', 'rename-account',
  'side-new', 'side-menu', 'side-open', 'side-set', 'side-delete',
  'key-providers', 'key-models', 'add-key-account', 'edit-key-account', // key accounts (Dec 5, 2026): the key goes in once and never comes back
  'auto-switch', // the account switcher's auto-switch panel (Dec 7, 2026): rules and on/off, nothing else
  'resets', 'use-reset', // limit resets (Dec 8, 2026): see them, use one on a click (the sign-in stays on the server)
  'schedules', 'schedule-save', 'schedule-pause', 'schedule-delete', 'unattended', 'unattended-set', 'continue-at-reset', // scheduled messages, unattended runs, continue at reset (Dec 18, 2026)
  'search-chats', // search in the text of every chat (Dec 18, 2026)
  'notes', 'notes-set', 'remember-list', 'remember-answer', 'learn-settings', 'learn-auto', 'learn-run', 'learn-preview', 'learn-save', 'learn-undo', // memory and learning (Dec 18, 2026)
  'chat-export-bundle', 'chat-export-safe', 'chat-import-bundle', 'recipes', 'recipe-defaults', 'recipe-save', 'recipe-delete', 'recipe-start',
  'reach-status', 'telegram-token', 'telegram-link', 'telegram-unlink', 'telegram-forget', 'telegram-test', 'show-chat']); // Telegram set-up and a tap on a push (Dec 18, 2026): the token goes in once and never comes back
const BUF_EVENTS = 500; const BUF_MS = 10 * 60e3; const BUF_BYTES = 8 * 1024 * 1024; // the catch-up buffer (Dec 18, 2026)
// events that are a whole picture each time: a device catching up needs only the newest of each
const SNAPSHOT = new Set(['sessions', 'accounts', 'org', 'collapsed', 'commands', 'search-status', 'reach']);
const PROOF_MS = Number(process.env.TM_PROOF_MS) || 15e3; // a device that has not proved its key by then is asked to try again
const PING_MS = 25e3;
const HOST_MS = 5 * 60e3; // a question nobody answers ends as Cancel after 5 minutes

function createRpc({ auth, build, now = Date.now, log = () => {} }) {
  let hub = null;
  const epoch = require('crypto').randomBytes(6).toString('hex'); // names this run of the server: its event numbers mean nothing to a later one
  let seq = 0; let lastActiveId = null; let buf = []; let bufBytes = 0; // buf: { n, at, ch, text }
  const own = {};            // the server's own calls: name -> (client, ...args)
  const clients = new Set(); // { ws, deviceId, authed, visible, alive, nonce }
  let active = null;
  const pending = new Map(); // host question id -> { client, resolve, cancel, timer }
  let nextId = 1;

  const send = (c, msg) => { if (c && c.ws.readyState === 1) { try { c.ws.send(JSON.stringify(msg)); } catch (e) { log('send failed: ' + e.message); } } };
  function finish(id, value) { const p = pending.get(id); if (!p) return; pending.delete(id); clearTimeout(p.timer); p.resolve(value); }
  function cancelFor(c) { for (const [id, p] of pending) if (p.client === c) finish(id, p.cancel); }

  const sendRaw = (c, text) => { if (c && c.ws.readyState === 1) { try { c.ws.send(text); } catch (e) { log('send failed: ' + e.message); } } };
  function trim() {
    while (buf.length && (buf.length > BUF_EVENTS || bufBytes > BUF_BYTES || now() - buf[0].at > BUF_MS)) bufBytes -= buf.shift().text.length;
  }
  // the events a device missed after number `last`, newest-only for whole-picture events; null when the buffer no longer reaches back that far
  function missedAfter(last) {
    trim();
    if (!Number.isInteger(last) || last < 0 || last > seq) return null;
    if (last === seq) return [];
    if (!buf.length || buf[0].n > last + 1) return null;
    const list = buf.filter((e) => e.n > last);
    const newest = new Map(); for (const e of list) if (SNAPSHOT.has(e.ch)) newest.set(e.ch, e.n);
    return list.filter((e) => !SNAPSHOT.has(e.ch) || newest.get(e.ch) === e.n).map((e) => e.text);
  }
  function makeActive(c, view, resume) {
    if (active && active !== c) { send(active, { t: 'inactive' }); cancelFor(active); }
    active = c;
    // catching up instead of a full resync: only the device that was last in charge, from this run of the server
    const missed = resume && resume.epoch === epoch && lastActiveId === c.deviceId ? missedAfter(resume.last) : null;
    lastActiveId = c.deviceId;
    send(c, { t: 'ready', active: true, epoch, n: seq, resumed: !!missed });
    if (missed) { for (const text of missed) sendRaw(c, text); send(c, { t: 'caught-up', n: seq, count: missed.length }); }
    else { try { hub.resync(typeof view === 'string' ? view : undefined); } catch (e) { log('resync failed: ' + e.message); } }
    for (const fn of activeFns) { try { fn(c); } catch (e) { log('on active failed: ' + e.message); } } // e.g. a sign-in still running
  }
  const activeFns = [];

  // events from the hub: only the device in charge gets them (the others show "Use here")
  // every event is numbered and kept for a while, whether or not a device is listening
  const emit = (ch, d) => {
    seq += 1; const text = JSON.stringify({ t: 'ev', ch, d, n: seq });
    buf.push({ n: seq, at: now(), ch, text }); bufBytes += text.length; trim();
    if (active) sendRaw(active, text);
  };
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
    send(c, { t: 'hello', nonce: c.nonce, build, now: now(), epoch });
    const proofTimer = setTimeout(() => { if (!c.authed) ws.close(4408, 'too slow'); }, PROOF_MS); // slow is not wrong: the device keeps its key
    ws.on('pong', () => { c.alive = true; });
    ws.on('message', (data) => { onMessage(c, data).catch((e) => log('message failed: ' + (e && e.stack || e))); });
    ws.on('close', () => {
      clearTimeout(proofTimer); clients.delete(c); cancelFor(c);
      if (active !== c) return;
      active = null; // the person may be on another device that is in view: it takes over
      const next = [...clients].reverse().find((x) => x.authed && x.visible);
      if (next) makeActive(next, next.view);
    });
    ws.on('error', () => {});
  }

  async function onMessage(c, data) {
    c.alive = true;
    let m; try { m = JSON.parse(String(data)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!c.authed) {
      if (m.t !== 'auth') return;
      const why = auth.check(String(m.device || ''), c.nonce, String(m.sig || ''));
      if (why === 'locked') { send(c, { t: 'denied', why }); c.ws.close(4429, 'try later'); return; } // too many failed proofs: wait
      if (why === 'pending') { send(c, { t: 'denied', why }); c.ws.close(4425, 'confirm on the server'); return; } // not a failure: the phone shows the check code and tries again
      if (why === 'stale') { c.ws.close(4408, 'try again'); return; } // the challenge ran out: a new connection gets a new one
      if (why !== 'ok') { send(c, { t: 'denied', why }); c.ws.close(4401, 'denied'); return; } // a key that is no good
      c.authed = true; c.deviceId = String(m.device); c.visible = m.visible !== false; c.view = m.view;
      auth.touch(c.deviceId);
      // in view, nobody in charge, or the same device back on a new link (its old socket is stale): it takes over
      if (c.visible || !active || active.deviceId === c.deviceId) makeActive(c, m.view, m); else send(c, { t: 'ready', active: false, epoch, n: seq });
      return;
    }
    switch (m.t) {
      case 'ping': send(c, { t: 'pong', at: m.at }); return;
      case 'vis': // back in view: in charge again when nobody else is, or when the one in charge is this device's old socket
        c.visible = !!m.visible; if (m.view !== undefined) c.view = m.view;
        if (c.visible && active !== c && (!active || active.deviceId === c.deviceId)) makeActive(c, c.view);
        return;
      case 'focus': c.view = m.view; makeActive(c, m.view, m); return;
      case 'host-ret': { const p = pending.get(m.id); if (p && p.client === c) finish(m.id, m.v); return; }
      case 'call': break;
      default: return;
    }
    const id = m.id; const name = String(m.m || ''); const args = Array.isArray(m.a) ? m.a : [];
    if (c !== active) { send(c, { t: 'ret', id, ok: false, e: 'inactive' }); return; }
    const mine = Object.prototype.hasOwnProperty.call(own, name) ? own[name] : null;
    const fn = mine || (hub && ALLOWED.has(name) && Object.prototype.hasOwnProperty.call(hub.handlers, name) ? hub.handlers[name] : null);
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

module.exports = { createRpc, ALLOWED };
