// Search in the full text of every chat: the index and the search itself (Dec 18, 2026).
// It needs node:sqlite (Node 22.5 or newer, with FTS5), which Electron's own Node does not have, so this file runs
// only under SYSTEM Node, in a child process (src/search-child.cjs, started by src/search.js). It also loads in the
// tests, which run under system Node.
//
// What is indexed: what you wrote and what the assistants answered, nothing else (no tool output, no thinking).
// The database (search.db in the app's data folder) can always be rebuilt: delete it and it is made again.
//   files: one row per chat file (its size, modified time, byte offset read up to, and a signature of its first KB)
//   msgs:  the FTS5 table, one row per message. Its rowid is fid * 2^32 + n (fid = the file's id), so all the
//          messages of one file are one rowid range: deleting or re-reading a file never scans the whole table.
// Chat files only grow (a new line at the end), so each pass reads from the saved offset to the end. A file that
// got shorter, or whose beginning changed, is read again from the start.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERSION = 1;          // a different number: the index is dropped and built again
const MSG_CAP = 4000;       // characters kept of one message
const CHUNK = 1024 * 1024;  // bytes read at a time
const MAX_LINE = 8 * 1024 * 1024; // a line longer than this (a pasted image, a huge result) is skipped, never held in memory
const BIG_LINE = 100 * 1024;      // a line this long that holds a tool result is skipped without parsing
const SEQ = 4294967296;
const PER_CHAT = 4;         // at most this many hits from one chat in a result list, so one long chat cannot fill it

let SQLITE = null;
function sqlite() {
  if (SQLITE) return SQLITE;
  if (process.env.TM_TEST_NO_SQLITE === '1') { const e = new Error('node:sqlite is missing (test)'); e.code = 'NO_SQLITE'; throw e; }
  try { SQLITE = require('node:sqlite'); } catch (err) { const e = new Error('node:sqlite is missing: ' + err.message); e.code = 'NO_SQLITE'; throw e; }
  return SQLITE;
}

// ---------- hiding secrets in what is shown ----------
// Chats hold keys and tokens people pasted. A snippet never shows them: each one becomes "[hidden]".
const SECRET_RES = [
  /sk-[A-Za-z0-9_-]{16,}/g,                                   // OpenAI, Anthropic (sk-ant-...), and friends
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g, // GitHub
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,                          // Slack
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,                           // AWS
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}/g, // a JWT
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{20,}/gi,
];
// a long hex or base64-like string right after a word like key, token, secret, password
const NEAR_WORD = /\b((?:api[_ -]?key|access[_ -]?key|secret[_ -]?key|private[_ -]?key|client[_ -]?secret|auth[_ -]?token|access[_ -]?token|refresh[_ -]?token|token|secret|passwd|password|pwd|key|credentials?)s?["']?\s*(?:[:=]|is|was|are)?\s*["'`]?)([A-Za-z0-9+/_=-]{20,})/gi;
function redact(text) {
  let t = String(text || '');
  for (const re of SECRET_RES) t = t.replace(re, (m, g1) => (g1 && /^bearer/i.test(g1) ? g1 : '') + '[hidden]');
  t = t.replace(NEAR_WORD, (m, lead, val) => {
    const hex = /^[0-9a-fA-F]{20,}$/.test(val);
    const mixed = /[0-9]/.test(val) && /[A-Za-z]/.test(val); // a long plain word is not a secret
    return hex || mixed ? lead + '[hidden]' : m;
  });
  return t;
}

// ---------- the query ----------
// What the person typed -> an FTS5 query that can never be a syntax error: "quoted phrases" stay phrases, every
// other word must be there (AND), and the last word also matches as a start while typing ("deplo" finds "deploy").
function parseQuery(input) {
  const phrases = []; const terms = [];
  const s = String(input || '').slice(0, 300);
  const re = /"([^"]*)"|"([^"]*)$|([^\s"]+)/g; let m;
  const words = (x) => x.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  const parts = [];
  while ((m = re.exec(s))) {
    if (m[1] !== undefined || m[2] !== undefined) { const w = words(m[1] !== undefined ? m[1] : m[2]); if (w.length) { phrases.push(w); parts.push({ phrase: w }); } }
    else for (const w of words(m[3])) { terms.push(w); parts.push({ term: w }); }
  }
  if (!parts.length) return { fts: '', terms: [], phrases: [] };
  const lastTerm = parts.length && parts[parts.length - 1].term !== undefined ? parts.length - 1 : -1;
  const q = parts.map((p, i) => (p.phrase ? `"${p.phrase.join(' ')}"` : `"${p.term}"` + (i === lastTerm && p.term.length >= 2 ? ' *' : ''))).join(' AND ').replace(/" \*/g, '"*');
  return { fts: q, terms, phrases };
}

// ---------- the snippet ----------
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function markRe(q) {
  const alts = [];
  for (const p of q.phrases) alts.push(p.map(esc).join('[^\\p{L}\\p{N}_]+'));
  for (const t of q.terms) alts.push(esc(t));
  if (!alts.length) return null;
  return new RegExp('(?<![\\p{L}\\p{N}_])(?:' + alts.sort((a, b) => b.length - a.length).join('|') + ')', 'giu');
}
// About 200 characters around the first match, secrets hidden, with the matched words' places in hl.
function snippetOf(text, q, width = 200) {
  // text from a chat is shown as it is, except what could turn the list inside out: control characters and the marks that
  // flip the direction of the text around them (a pasted right-to-left override would reverse the words after it)
  const flat = redact(String(text || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim());
  const re = markRe(q);
  let first = -1;
  if (re) { const m = re.exec(flat); if (m) first = m.index; }
  let start = first > 60 ? first - 60 : 0;
  if (start > 0) { const sp = flat.indexOf(' ', start); if (sp >= 0 && sp < first) start = sp + 1; }
  let end = Math.min(flat.length, start + width);
  if (end < flat.length) { const sp = flat.lastIndexOf(' ', end); if (sp > start + width * 0.6) end = sp; }
  const lead = start > 0 ? '... ' : ''; const tail = end < flat.length ? ' ...' : '';
  const body = flat.slice(start, end);
  const hl = [];
  if (re) { re.lastIndex = 0; let m; while ((m = re.exec(body)) && hl.length < 12) { if (m[0].length) hl.push([lead.length + m.index, lead.length + m.index + m[0].length]); else re.lastIndex += 1; } }
  return { snippet: lead + body + tail, hl };
}

// ---------- reading one file ----------
const has = (buf, key, val) => buf.indexOf(`"${key}":"${val}"`) >= 0 || buf.indexOf(`"${key}": "${val}"`) >= 0;
// Decide from the raw bytes whether a line can hold a message, before paying for JSON.parse. Most of a big file is
// tool results, which this skips. Returns the parsed entry, or null.
function lineEntry(engine, buf) {
  if (buf.length < 2 || buf[0] !== 123) return null;
  if (engine === 'claude') {
    const asst = has(buf, 'type', 'assistant');
    if (asst) { if (!has(buf, 'type', 'text')) return null; }
    else if (has(buf, 'type', 'user')) { if (buf.length > BIG_LINE && has(buf, 'type', 'tool_result')) return null; }
    else if (buf.indexOf('queued_command') < 0) return null;
  } else {
    if (!has(buf, 'type', 'message')) return null;
  }
  try { return JSON.parse(buf.toString('utf8')); } catch { return null; }
}
const keepRole = (it) => it && (it.role === 'user' || it.role === 'assistant') && typeof it.text === 'string' && it.text.trim();

function openCore(dbFile, opts = {}) {
  const { DatabaseSync } = sqlite();
  let db;
  const make = () => {
    db = new DatabaseSync(dbFile);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=OFF; PRAGMA cache_size=-8000; PRAGMA temp_store=MEMORY;');
    const v = db.prepare('PRAGMA user_version').get().user_version;
    if (v !== VERSION) {
      db.exec('DROP TABLE IF EXISTS msgs; DROP TABLE IF EXISTS files;');
    }
    db.exec('CREATE TABLE IF NOT EXISTS files (fid INTEGER PRIMARY KEY, path TEXT UNIQUE NOT NULL, key TEXT NOT NULL, engine TEXT NOT NULL, size INTEGER NOT NULL, mtime REAL NOT NULL, off INTEGER NOT NULL, seq INTEGER NOT NULL, sig TEXT NOT NULL)');
    try { db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS msgs USING fts5(text, role UNINDEXED, ts UNINDEXED, pos UNINDEXED, tokenize='unicode61 remove_diacritics 2')"); }
    catch (err) { const e = new Error('FTS5 is missing: ' + err.message); e.code = 'NO_FTS5'; throw e; }
    db.exec('PRAGMA user_version=' + VERSION);
  };
  try { make(); }
  catch (err) {
    if (err.code === 'NO_SQLITE' || err.code === 'NO_FTS5') throw err;
    try { db.close(); } catch { /* not open */ }
    for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(dbFile + x); } catch { /* none */ } } // damaged: start over
    make();
  }
  const q = {
    file: db.prepare('SELECT * FROM files WHERE path = ?'),
    insFile: db.prepare('INSERT INTO files (path, key, engine, size, mtime, off, seq, sig) VALUES (?,?,?,?,?,0,0,?)'),
    upFile: db.prepare('UPDATE files SET key = ?, engine = ?, size = ?, mtime = ?, off = ?, seq = ?, sig = ? WHERE fid = ?'),
    setKey: db.prepare('UPDATE files SET key = ? WHERE fid = ?'),
    delRange: db.prepare('DELETE FROM msgs WHERE rowid >= ? AND rowid < ?'),
    delFile: db.prepare('DELETE FROM files WHERE fid = ?'),
    allFiles: db.prepare('SELECT fid, path, key FROM files'),
    ins: db.prepare('INSERT INTO msgs (rowid, text, role, ts, pos) VALUES (?,?,?,?,?)'),
    count: db.prepare('SELECT COUNT(*) AS n FROM files'),
    msgCount: db.prepare('SELECT COUNT(*) AS n FROM msgs'),
  };
  const wipeFile = (fid) => { q.delRange.run(fid * SEQ, (fid + 1) * SEQ); };
    const stat = (f, engine) => { try { const s = fs.statSync(f); let size = s.size; let mtime = s.mtimeMs; if (engine === 'antigravity') { try { const w = fs.statSync(f + '-wal'); size += w.size; mtime = Math.max(mtime, w.mtimeMs); } catch { /* no wal */ } } return { size, mtime }; } catch { return null; } };

  // Which of these chat files have something new to read? (a cheap look: no file is opened except a changed one's first KB)
  function pending(files) {
    const out = [];
    for (const f of files) {
      const row = q.file.get(f.file); const there = stat(f.file, f.engine);
      if (!there && f.packed) { // packed by Codex: what was read before stays, else it is read once, to its end (its row has no time until then)
        if (row && row.key !== f.key) q.setKey.run(f.key, row.fid); const z = row && row.mtime > 0 ? null : stat(f.packed); if (z) out.push({ ...f, st: z }); continue;
      }
      const st = there; if (!st) continue;
      if (!row) { out.push({ ...f, st }); continue; }
      if (row.key !== f.key) q.setKey.run(f.key, row.fid); // the chat got a new key (it joined a mixed chat): the same messages
      if (row.size === st.size && row.engine === f.engine) { if (row.mtime !== st.mtime) db.prepare('UPDATE files SET mtime = ? WHERE fid = ?').run(st.mtime, row.fid); continue; }
      out.push({ ...f, st });
    }
    return out;
  }

  // Index one file from where it was left. opts: tick() waits between batches (to stay gentle), onRows(n).
  async function indexFile(f, st, o = {}) {
    const stats = { bytes: 0, rows: 0, restarted: false };
    let fh = null;
    try { fh = await fs.promises.open(f.from || f.file, 'r'); } catch { return stats; }
    try {
      const size = (await fh.stat()).size; st = { size, mtime: st.mtime };
      // the file's beginning: its first 512 bytes (or what there was) as 'length:hash'; a file only grows at the end, so the
      // same length of beginning must hash the same next time
      const headSig = async (n) => { const b = Buffer.alloc(Math.min(n, size)); if (b.length) await fh.read(b, 0, b.length, 0); return b.length + ':' + crypto.createHash('md5').update(b).digest('hex'); };
      const sig = await headSig(512);
      let row = q.file.get(f.file);
      if (!row) { q.insFile.run(f.file, f.key, f.engine, 0, 0, sig); row = q.file.get(f.file); }
      let off = row.off; let seq = row.seq;
      // shorter than what was read, a different beginning, or a missing line end before the offset: read it all again
      let again = size < off || row.sig !== await headSig(Number(String(row.sig).split(":")[0]) || 0);
      if (!again && off > 0) { const b = Buffer.alloc(1); await fh.read(b, 0, 1, off - 1); again = b[0] !== 10; }
      if (again) { q.delRange.run(row.fid * SEQ, (row.fid + 1) * SEQ); off = 0; seq = 0; stats.restarted = true; }
      const fid = row.fid;
      const save = (o2, s2, sizeNow) => q.upFile.run(f.key, f.engine, sizeNow, st.mtime, o2, s2, sig, fid);
      let batch = []; let batchBytes = 0; let lastEnd = off; let lastTs = 0;
      const flush = async (done) => {
        db.exec('BEGIN');
        try {
          for (const r of batch) { q.ins.run(fid * SEQ + seq, r.text, r.role, r.ts, r.pos); seq += 1; }
          save(lastEnd, seq, done ? size : Math.min(size, lastEnd));
          db.exec('COMMIT');
        } catch (e) { try { db.exec('ROLLBACK'); } catch { /* none */ } throw e; }
        stats.rows += batch.length; if (o.onRows) o.onRows(batch.length);
        batch = []; batchBytes = 0;
        if (o.tick) await o.tick();
      };
      const addLine = (line, lineStart) => {
        const e = lineEntry(f.engine, line); if (!e) return;
        const t = Date.parse(e.timestamp || '') || 0; if (t) lastTs = t;
        let items; try { items = o.normalize(f.engine, e); } catch { return; }
        let n = 0;
        for (const it of items) {
          if (!keepRole(it)) continue;
          const tm = Date.parse(it.ts || '') || lastTs || st.mtime;
          const text = it.text.length > MSG_CAP ? it.text.slice(0, MSG_CAP) : it.text;
          batch.push({ text, role: it.role, ts: Math.round(tm), pos: lineStart * 8 + Math.min(n, 7) }); n += 1; batchBytes += text.length;
        }
      };
      // stream from `off` to the end, one whole line at a time; a last line with no line end yet waits for the next pass
      const buf = Buffer.allocUnsafe(CHUNK); let pos = off; let carry = []; let carryLen = 0; let skipping = false; let lineStart = off;
      while (pos < size) {
        const { bytesRead } = await fh.read(buf, 0, Math.min(CHUNK, size - pos), pos);
        if (!bytesRead) break;
        stats.bytes += bytesRead;
        const chunk = buf.subarray(0, bytesRead); let s = 0;
        for (;;) {
          const i = chunk.indexOf(10, s);
          if (i < 0) {
            if (!skipping) { carry.push(Buffer.from(chunk.subarray(s))); carryLen += bytesRead - s; if (carryLen > MAX_LINE) { skipping = true; carry = []; carryLen = 0; } }
            break;
          }
          const seg = chunk.subarray(s, i);
          if (skipping) skipping = false;
          else { const line = carry.length ? Buffer.concat([...carry, seg]) : seg; carry = []; carryLen = 0; if (line.length <= MAX_LINE) addLine(line, lineStart); }
          lineStart = pos + i + 1; lastEnd = lineStart; s = i + 1;
        }
        pos += bytesRead;
        if (batch.length >= 300 || batchBytes > 400000) await flush(false);
      }
      await flush(true);
      if (lastEnd < size && !stats.restarted) { /* a partial last line: its bytes are read again next pass */ }
    } finally { await fh.close(); }
    return stats;
  }

  // A file that is not a plain JSONL (Gemini's own database): its items from the reader, all again when it changed.
  async function indexItems(f, st, o) {
    const stats = { bytes: 0, rows: 0, restarted: true };
    let row = q.file.get(f.file);
    if (!row) { q.insFile.run(f.file, f.key, f.engine, 0, 0, 'items'); row = q.file.get(f.file); }
    const items = await o.agyItems(f.file);
    wipeFile(row.fid);
    db.exec('BEGIN');
    try {
      let seq = 0;
      (items || []).forEach((it, i) => {
        if (!keepRole(it)) return;
        const text = it.text.length > MSG_CAP ? it.text.slice(0, MSG_CAP) : it.text;
        q.ins.run(row.fid * SEQ + seq, text, it.role, Math.round(Date.parse(it.ts || '') || st.mtime), i); seq += 1; stats.rows += 1;
      });
      q.upFile.run(f.key, f.engine, st.size, st.mtime, st.size, seq, 'items', row.fid);
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch { /* none */ } throw e; }
    return stats;
  }

  // A chat Codex has packed (.jsonl.zst, Dec 26, 2026), unpacked beside the index for as long as it is read. null: this Node cannot, or it is too big
  async function unpacked(zst) {
    const zlib = require('zlib'); if (!zlib.createZstdDecompress || fs.statSync(zst).size > 60e6) return null; const to = dbFile + '.unpacked-' + process.pid;
    try { await require('stream/promises').pipeline(fs.createReadStream(zst), zlib.createZstdDecompress(), fs.createWriteStream(to)); return to; } catch { try { fs.rmSync(to, { force: true }); } catch { /* none */ } return null; }
  }

  // One pass over the chats: files that vanished are dropped, changed ones read, newest first (so the chats you
  // used lately can be searched first). o.onProgress(done, total, firstBuild), o.tick(), o.normalize, o.agyItems.
  async function sync(files, o = {}) {
    if (!o.normalize) o = { ...o, normalize: require('./history').normalize };
    const known = new Set(files.map((f) => f.file));
    for (const r of q.allFiles.all()) if (!known.has(r.path) && !fs.existsSync(r.path)) { wipeFile(r.fid); q.delFile.run(r.fid); }
    const firstBuild = q.count.get().n === 0;
    const todo = pending(files).sort((a, b) => b.st.mtime - a.st.mtime);
    const total = todo.length; let done = 0; const out = { total, rows: 0, bytes: 0, firstBuild };
    if (o.onPlan) o.onPlan({ total, firstBuild });
    for (const f of todo) {
      if (o.stop && o.stop()) break;
      try {
        const from = f.packed && !fs.existsSync(f.file) ? await unpacked(f.packed) : ''; if (from === null) { done += 1; continue; }
        let r; try { r = f.engine === 'antigravity' ? await indexItems(f, f.st, o) : await indexFile(from ? { ...f, from } : f, from ? { ...f.st, mtime: -1 } : f.st, o); if (from) db.prepare('UPDATE files SET mtime = ? WHERE path = ?').run(f.st.mtime, f.file); } finally { if (from) fs.rmSync(from, { force: true }); }
        out.rows += r.rows; out.bytes += r.bytes;
      } catch (e) { if (o.onError) o.onError(f, e); }
      done += 1; if (o.onProgress) o.onProgress(done, total, firstBuild);
    }
    return out;
  }

  // ---------- searching ----------
  // bm25 (how well the words fit a message) with a small boost for recent messages: a message from today counts
  // up to 25% more than an old one, fading over about four months.
  function search(input, o = {}) {
    const pq = parseQuery(input);
    if (!pq.fts) return { results: [], terms: 0 };
    const limit = Math.max(1, Math.min(100, Number(o.limit) || 50));
    const now = o.now || Date.now();
    let rows;
    try { rows = db.prepare('SELECT rowid AS rid, role, ts, pos, text, bm25(msgs) AS r FROM msgs WHERE msgs MATCH ? ORDER BY r LIMIT 600').all(pq.fts); }
    catch (e) { return { results: [], terms: pq.terms.length + pq.phrases.length, error: 'bad query' }; }
    const keys = new Map(q.allFiles.all().map((r) => [r.fid, r]));
    const scored = rows.map((r) => {
      const age = Math.max(0, now - Number(r.ts)) / 86400000;
      return { ...r, score: -r.r * (1 + 0.25 * Math.exp(-age / 120)) };
    }).sort((a, b) => (b.score - a.score) || (Number(b.ts) - Number(a.ts)));
    const per = new Map(); const results = [];
    for (const r of scored) {
      const f = keys.get(Math.floor(r.rid / SEQ)); if (!f) continue;
      const n = per.get(f.key) || 0; if (n >= PER_CHAT) continue; per.set(f.key, n + 1);
      const sn = snippetOf(r.text, pq);
      results.push({ key: f.key, role: r.role, ts: Number(r.ts), snippet: sn.snippet, hl: sn.hl, pos: r.pos });
      if (results.length >= limit) break;
    }
    return { results, terms: pq.terms.length + pq.phrases.length, hits: rows.length };
  }
  // The names this person uses (Dec 30, 2026; talk to type): out of the newest chats, their own words beside the answers. Picked by src/dictation/words.js.
  async function names(o = {}) {
    const by = new Map(); const rows = db.prepare('SELECT text, role FROM msgs WHERE rowid >= ? AND rowid < ? ORDER BY rowid DESC LIMIT 400');
    for (const f of db.prepare('SELECT fid, key FROM files ORDER BY mtime DESC LIMIT ?').all(o.files || 300)) {
      const c = by.get(f.key) || { mine: [], reply: [], left: 60000 }; by.set(f.key, c);
      if (c.left > 0) for (const r of rows.all(f.fid * SEQ, (f.fid + 1) * SEQ)) { (r.role === 'user' ? c.mine : c.reply).push(r.text); c.left -= r.text.length; if (c.left <= 0) break; }
      if (o.tick) await o.tick();
    }
    return require('./dictation/words').harvest([...by.values()].map((c) => ({ mine: c.mine.join('\n'), reply: c.reply.join('\n') })), { max: 200 });
  }
  const counts = () => ({ files: q.count.get().n, messages: q.msgCount.get().n });
  const close = () => { try { db.close(); } catch { /* already */ } };
  return { sync, pending, search, names, counts, close, db };
}

module.exports = { openCore, redact, parseQuery, snippetOf, VERSION, MSG_CAP, PER_CHAT };
