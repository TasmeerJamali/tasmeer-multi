// The search index, as a child process under SYSTEM Node (Dec 18, 2026): Electron's own Node has no node:sqlite, so
// src/search.js starts this with `node` (TM_NODE, like src/agy.js starts agy-read.cjs). One JSON message per line.
//   in:  { id, op: 'sync', files: [{ key, engine, file }] }   look at these chat files, read what is new (in the background)
//        { id, op: 'search', q, limit }                         answer at once, even while a sync is running
//        { id, op: 'status' }   { id, op: 'names' }              the names this person uses (talk to type, Dec 30, 2026)
//   out: { id, ok, ... } for each call, and { ev: 'status', state, done, total, first } while it works
//        state: 'ready' | 'building' | 'unavailable' (reason says why)
// Gentle by design: low priority (set by the parent), small batches in one transaction, a pause after each batch
// (about a third of the time it worked), lines over 8 MB skipped, and the memory cap set by the parent.
const path = require('path');
const { execFile } = require('child_process');

const dbFile = process.argv[2];
const send = (m) => { try { process.stdout.write(JSON.stringify(m) + '\n'); } catch { /* the parent is gone */ } };

let core = null; let state = 'ready'; let unavailable = null;
let done = 0; let total = 0; let first = false; let running = false; let again = null; let lastSent = 0;
const status = () => ({ state, done, total, first, rss: process.memoryUsage().rss, ...(unavailable ? { reason: unavailable.reason, code: unavailable.code } : {}), ...(core ? core.counts() : {}) });
const emit = (force) => { const t = Date.now(); if (!force && t - lastSent < 400) return; lastSent = t; send({ ev: 'status', ...status() }); };

try {
  core = require('./search-core.cjs').openCore(dbFile);
} catch (e) {
  unavailable = { code: e.code || 'ERROR', reason: e.code === 'NO_SQLITE' ? 'node:sqlite is not in this Node.js' : e.code === 'NO_FTS5' ? 'this Node.js has no full-text search (FTS5)' : String(e && e.message || e) };
  state = 'unavailable';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const agyItems = (file) => new Promise((resolve) => {
  execFile(process.execPath, [path.join(__dirname, 'agy-read.cjs'), 'items', file], { windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 60000 }, (err, out) => {
    try { resolve((JSON.parse(out) || {}).items || []); } catch { resolve([]); }
  });
});

async function runSync(files) {
  if (running) { again = files; return; }
  running = true;
  try {
    let worked = 0; let mark = Date.now();
    const tick = async () => { // work a while, then rest about half as long: never a long grab of the CPU or the disk
      const spent = Date.now() - mark; worked += spent;
      await sleep(Math.min(120, Math.max(8, Math.round(spent / 2)))); mark = Date.now();
    };
    await core.sync(files, {
      tick, agyItems,
      onPlan: ({ total: t, firstBuild }) => { total = t; done = 0; first = firstBuild; state = t >= 8 || (firstBuild && t > 0) ? 'building' : 'ready'; emit(true); },
      onProgress: (d) => { done = d; emit(false); },
      onError: (f, e) => send({ ev: 'log', text: `index ${f.file}: ${e && e.message}` }),
    });
  } catch (e) { send({ ev: 'log', text: 'sync failed: ' + (e && e.stack || e) }); }
  state = 'ready'; running = false; emit(true);
  if (again) { const f = again; again = null; runSync(f); }
}

function handle(m) {
  const { id, op } = m;
  if (op === 'status') return send({ id, ok: true, ...status() });
  if (unavailable) return send({ id, ok: false, ...status() });
  if (op === 'sync') { send({ id, ok: true }); runSync(Array.isArray(m.files) ? m.files.filter((f) => f && f.file && f.key && (f.engine === 'claude' || f.engine === 'codex' || f.engine === 'antigravity')) : []); return; }
  if (op === 'search') {
    try { const r = core.search(m.q, { limit: m.limit }); send({ id, ok: true, ...r, ...status() }); }
    catch (e) { send({ id, ok: false, error: String(e && e.message || e), ...status() }); }
    return;
  }
  if (op === 'names') { core.names({ tick: () => sleep(5) }).then((names) => send({ id, ok: true, names }), (e) => send({ id, ok: false, error: String(e && e.message || e) })); return; }
  send({ id, ok: false, error: 'unknown call' });
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { let m = null; try { m = JSON.parse(line); } catch { /* not JSON */ } if (m) { try { handle(m); } catch (e) { send({ id: m.id, ok: false, error: String(e && e.message || e) }); } } } }
});
process.stdin.on('end', () => { try { core && core.close(); } catch { /* ignore */ } process.exit(0); });
send({ ev: 'hello', ...status() });
if (unavailable) emit(true);
