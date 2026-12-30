// Search in the full text of every chat: the app's side (Dec 18, 2026). The index and the search run in a child
// process under system Node (src/search-child.cjs, using src/search-core.cjs and node:sqlite); this keeps it
// running, hands it the chat files after each list refresh, and asks it questions. Without a Node.js that has
// node:sqlite, search says so in plain words and the rest of the app is untouched.
// Not indexed in this version: ChatGPT Dots (they live in ChatGPT, not in a file here).
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

const CHILD = path.join(__dirname, 'search-child.cjs');
const NEEDS_NODE = 'Search needs Node.js 22.5 or newer on this PC';
const nodeExe = () => process.env.TM_NODE || (process.versions.electron ? 'node' : process.execPath);
const envMs = (name, dflt) => { const n = Number(process.env[name]); return Number.isFinite(n) && n >= 0 ? n : dflt; };

// onStatus(status): { state: 'starting'|'ready'|'building'|'unavailable', done, total, first, message? } whenever it changes
function createSearch({ dbFile, onStatus = () => {}, log = () => {} }) {
  let child = null; let next = 1; let buf = '';
  const waiting = new Map();
  let st = { state: 'starting', done: 0, total: 0, first: false, files: 0, messages: 0 };
  let dead = false; let crashes = []; let files = null; let timer = null; let lastSync = 0; let started = false; let closed = false;
  const set = (patch) => {
    const n = { ...st, ...patch };
    if (JSON.stringify(n) === JSON.stringify(st)) return;
    st = n; try { onStatus({ ...st }); } catch { /* the window is gone */ }
  };
  const unavailable = (message) => { dead = true; set({ state: 'unavailable', message }); for (const [, w] of waiting) w({ ok: false }); waiting.clear(); };
  const reasonFor = (s) => (s.code === 'NO_SQLITE' ? NEEDS_NODE : s.code === 'NO_FTS5' ? 'Search needs a Node.js with full-text search (SQLite FTS5), and this one has none' : 'Search could not start: ' + (s.reason || 'unknown error'));

  function start() {
    if (child || dead || closed) return;
    started = true;
    try {
      child = spawn(nodeExe(), ['--no-warnings', '--experimental-sqlite', '--max-old-space-size=160', CHILD, dbFile], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    } catch (e) { unavailable(NEEDS_NODE); return; }
    const me = child;
    try { if (me.pid) os.setPriority(me.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed: it stays gentle on its own */ }
    me.stdout.setEncoding('utf8');
    me.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line) continue;
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.ev === 'log') { log(m.text); continue; }
        if (m.ev === 'status' || m.ev === 'hello') { onChildStatus(m); continue; }
        const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); }
      }
    });
    me.on('error', (e) => { if (child === me) { child = null; unavailable(NEEDS_NODE); } }); // no `node` on this PC at all
    me.on('exit', () => {
      if (child !== me) return; child = null; buf = '';
      for (const [, w] of waiting) w({ ok: false, error: 'The search stopped.' }); waiting.clear();
      if (closed || dead) return;
      const now = Date.now(); crashes = crashes.filter((t) => now - t < 120000); crashes.push(now);
      if (crashes.length >= 3) { unavailable('Search stopped working. Restart Tasmeer Multi to try again.'); return; }
      set({ state: 'starting' });
      setTimeout(() => { if (!closed) { start(); if (files) push(); } }, 1500);
    });
  }
  function onChildStatus(m) {
    if (m.state === 'unavailable') { unavailable(reasonFor(m)); return; }
    set({ state: m.state, done: m.done || 0, total: m.total || 0, first: !!m.first, files: m.files || 0, messages: m.messages || 0, message: '' });
  }
  function call(op, args, ms = 10000) {
    return new Promise((resolve) => {
      if (dead) return resolve({ ok: false, state: 'unavailable', message: st.message });
      start();
      if (!child) return resolve({ ok: false, state: st.state, message: st.message || 'Search is not running.' });
      const id = next++;
      const t = setTimeout(() => { if (waiting.delete(id)) resolve({ ok: false, error: 'Search took too long. Try again in a moment.' }); }, ms);
      waiting.set(id, (m) => { clearTimeout(t); resolve(m); });
      try { child.stdin.write(JSON.stringify({ id, op, ...args }) + '\n'); } catch { waiting.delete(id); clearTimeout(t); resolve({ ok: false, error: 'The search stopped.' }); }
    });
  }
  function push() { if (!files || dead) return; lastSync = Date.now(); call('sync', { files }, 30000).catch(() => {}); }
  return {
    // The chat files now: { key, engine, file }. The first call waits a few seconds after start-up (the window comes
    // first); later ones are at most once every 10 s.
    sync(list) {
      files = list;
      if (dead || closed || timer) return;
      const wait = !started ? envMs('TM_SEARCH_DELAY_MS', 4000) : Math.max(0, lastSync + envMs('TM_SEARCH_EVERY_MS', 10000) - Date.now());
      timer = setTimeout(() => { timer = null; start(); push(); }, wait);
      if (timer.unref) timer.unref();
    },
    async query(q, limit = 50) {
      const r = await call('search', { q, limit });
      if (r.state === 'unavailable' || (r.ok === false && st.state === 'unavailable')) return { ok: false, state: 'unavailable', message: st.message || NEEDS_NODE };
      if (!r.ok) return { ok: false, state: st.state, message: r.error || 'Search is not ready yet.' };
      return { ok: true, results: r.results || [], hits: r.hits || 0, state: r.state, building: r.state === 'building', progress: { done: r.done || 0, total: r.total || 0 } };
    },
    names: async () => { const r = await call('names', {}, 60000); return r.ok && Array.isArray(r.names) ? r.names : []; }, // for talk to type (Dec 30, 2026)
    status: () => ({ ...st }),
    available: () => !dead,
    close() { closed = true; if (timer) clearTimeout(timer); const c = child; child = null; if (c) { try { c.stdin.end(); } catch { /* gone */ } setTimeout(() => { try { c.kill(); } catch { /* gone */ } }, 500).unref(); } },
  };
}

// the same secret hiding the index uses (a chat's title can hold a pasted key too); node:sqlite is not loaded by this
const redact = (t) => require('./search-core.cjs').redact(t);
module.exports = { createSearch, NEEDS_NODE, redact };
