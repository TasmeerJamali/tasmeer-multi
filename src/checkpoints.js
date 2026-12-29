// Checkpoints and rewind (Dec 18, 2026; ideas from T3 Code, Conductor, opcode and OpenCode). Just before each message goes
// out, the app saves a copy of the chat's folder (tracked changes AND new files) as a hidden git commit under
// refs/tasmeer/checkpoints/<chat>/<n>. "Rewind to here" puts the folder back as it was before a message; the rewind itself
// is saved first, so it can be undone. No Electron here: the hub calls these, and the tests call them on temporary repositories.
//
//   take(key, cwd, o)        save a checkpoint now: { record } | { skipped: 'why' } | { error }   (never throws)
//   restore(key, n, cwd)     folder back to checkpoint n: { ok, changed, redo, verified } | { error }
//   redo(key, cwd)           undo the last rewind: { ok, changed } | { error }
//   list / count / latest    what is saved for a chat
//   prune(o) / remove(key)   keep it bounded: the newest 50 and anything under 14 days (hard cap 200); delete a chat's all
//   currentTree(cwd)         the folder as it is now, as a git tree (for the exact "Last reply" diff)
//   isRisky(name, detail)    a command step that deletes, resets, rebases or force-pushes
//
// A record: { key, n, ref, sha, tree, top, at, text, pos, turnAt?, kind: 'message'|'step'|'manual'|'rewind', tag? }. `pos` is the uuid of the
// chat entry just before the message (so a fork can stop there); `turnAt` (a chat Claude and GPT share) is when that message's turn started. Records live in <data folder>/checkpoints.json:
//   { v: 1, chats: { <key>: { next, items: [record] } }, redo: { <key>: { ref, sha, tree, afterTree, top, n, toAt, at } } }
// What a command did outside the folder (a database, an install, a push) is not in any copy, and is not undone.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const W = require('./worktrees');

const ROOT = 'refs/tasmeer/checkpoints/';
const IDENT = { GIT_AUTHOR_NAME: 'Tasmeer Multi', GIT_AUTHOR_EMAIL: 'tasmeer-multi@localhost', GIT_COMMITTER_NAME: 'Tasmeer Multi', GIT_COMMITTER_EMAIL: 'tasmeer-multi@localhost' };
const DAY = 24 * 3600 * 1000;
const LIMITS = { keepCount: 50, keepMs: 14 * DAY, hardCap: 200, snapshotMs: 45000, maxNew: Number(process.env.TM_MAX_NEW) || 5000, maxBytes: 25 * 1024 * 1024 };
const MODES = ['each', 'risky', 'manual', 'off'];
const DEFAULT_MODE = 'each';

// A command that deletes, resets, rebases or force-pushes (the "risky step" setting). Shell steps only.
const SHELL = /^(bash|shell|powershell|pwsh|cmd|exec_command|local_shell|run_command)$/i;
const RISKY = [
  /(^|[\s;&|(])(rm|rmdir|del|erase|rd|unlink|shred)\s/i,
  /\bremove-item\b/i,
  /\bgit\s+(-\S+\s+)*(reset|rebase|clean|restore|filter-branch)\b/i,
  /\bgit\s+(-\S+\s+)*checkout\s+(-f\b|--\s|\.)/i,
  /\bgit\s+(-\S+\s+)*stash\s+(drop|clear)\b/i,
  /\bgit\s+(-\S+\s+)*branch\s+-D\b/i,
  /\bgit\s+(-\S+\s+)*push\b[^\n]*(--force\b|--force-with-lease\b|\s-f\b|\s\+\S)/i,
  /\bfind\b[^\n]*\s-delete\b/i,
];
const isRisky = (name, detail) => SHELL.test(String(name || '').trim()) && RISKY.some((re) => re.test(String(detail || '')));

const safeId = (key) => String(key || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80) || 'chat';
// The first words of a message, for the list ("Fix the login bug, then ..."): attached-file lines and extra spaces dropped.
function firstWords(text, max = 70) {
  const t = String(text || '').split(/\s+Attached files? \(open from these paths\):/)[0].replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '...' : t;
}
const same = (a, b) => (process.platform === 'win32' ? String(a).toLowerCase() === String(b).toLowerCase() : a === b);

// ---------- the repository ----------
// { top } for a folder in a git repository, else { error, state }. The walk up is plain; git confirms it.
async function repoOf(cwd) {
  const top = cwd ? W.gitTop(cwd) : null;
  if (!top) return { error: 'This folder is not a git repository, so there is nothing to put back.', state: 'no-git' };
  const r = await W.git(['rev-parse', '--show-toplevel'], { cwd: top, ms: 20000 });
  if (r.missing) return { error: W.MISSING, state: 'no-git' };
  if (r.code !== 0) return { error: 'This folder is not a git repository, so there is nothing to put back.', state: 'no-git' };
  return { top: path.normalize(r.out) };
}

// The folder as a git tree, tracked changes and new files, without touching the real index: a copy of the index is
// the throw-away one (so git's file-stat cache still makes it quick), `git add -A` on the copy, `git write-tree`.
// some(new files): which of them to take when there are more than maxNew; many: how many there were then (0: all were asked for)
async function snapshotTree(top, { ms = LIMITS.snapshotMs, some = null } = {}) {
  const head = await W.git(['rev-parse', '-q', '--verify', 'HEAD^{commit}'], { cwd: top, ms: 20000 });
  const headSha = head.code === 0 ? head.out : '';
  const ip = await W.git(['rev-parse', '--git-path', 'index'], { cwd: top, ms: 20000 });
  const real = ip.code === 0 && ip.out ? path.resolve(top, ip.out) : '';
  const tmp = path.join(os.tmpdir(), 'tm-cp-' + crypto.randomBytes(6).toString('hex'));
  try {
    let copied = false;
    if (real) { try { fs.copyFileSync(real, tmp); copied = true; } catch { /* no index yet */ } }
    const env = { GIT_INDEX_FILE: tmp };
    if (!copied && headSha) { const rt = await W.git(['read-tree', 'HEAD'], { cwd: top, env, ms }); if (rt.code !== 0) return { error: W.plain(rt.err) }; }
    // Tracked changes and deletions first, then the new files. A project that forgot to ignore its node_modules must not fill .git
    // (T3 Code's checkpoint refs bloated .git): with more than LIMITS.maxNew new files none are saved, and a new file over LIMITS.maxBytes, or a link, is left out.
    const add = await W.git(['add', '-u', '--', '.'], { cwd: top, env, ms });
    if (add.missing) return { error: W.MISSING };
    if (add.code !== 0 && !/did not match any file/i.test(add.err)) return { error: W.plain(add.err) }; // (a repository with nothing tracked yet has nothing to update)
    const lo = await W.git(['ls-files', '-z', '--others', '--exclude-standard'], { cwd: top, env, ms });
    if (lo.code !== 0) return { error: W.plain(lo.err) };
    let fresh = lo.out.split('\0').filter(Boolean); let skipped = 0; const many = fresh.length > LIMITS.maxNew ? fresh.length : 0;
    if (many) { fresh = some ? some(fresh) : []; skipped = many - fresh.length; }
    fresh = fresh.filter((rel) => { try { const st = fs.lstatSync(path.join(top, rel)); if (st.isSymbolicLink() || (st.isFile() && st.size > LIMITS.maxBytes)) { skipped += 1; return false; } return true; } catch { return false; } });
    if (fresh.length) {
      const an = await W.git(['add', '--pathspec-from-file=-', '--pathspec-file-nul'], { cwd: top, env, input: fresh.join('\0'), ms });
      if (an.code !== 0) return { error: W.plain(an.err) };
    }
    const wt = await W.git(['write-tree'], { cwd: top, env, ms: 20000 });
    if (wt.code !== 0 || !wt.out) return { error: W.plain(wt.err) };
    return { tree: wt.out, head: headSha, skipped, many };
  } finally { try { fs.unlinkSync(tmp); } catch { /* none */ } }
}
async function currentTree(cwd) {
  const r = await repoOf(cwd); if (r.error) return r;
  const s = await snapshotTree(r.top); return s.error ? s : { tree: s.tree, top: r.top };
}

// ---------- the store ----------
function createStore(file) {
  let mem = null;
  const fresh = () => ({ v: 1, chats: {}, redo: {} });
  const load = () => {
    if (mem) return mem;
    try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); mem = o && typeof o === 'object' ? { ...fresh(), ...o, chats: o.chats || {}, redo: o.redo || {} } : fresh(); }
    catch { mem = fresh(); }
    return mem;
  };
  const save = () => { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(load())); fs.renameSync(file + '.tmp', file); } catch { /* a copy not remembered: the next save tries again */ } };
  return { load, save, file };
}

// The folder -> the tree `to`. Only what differs from the tree it is in now is touched: files that are not in `to` are
// deleted (their folders too when left empty), the others written from it. Ignored files are never looked at.
async function apply(top, fromTree, toTree) {
  const d = await W.git(['diff-tree', '-r', '-z', '--name-status', '--no-renames', fromTree, toTree], { cwd: top, ms: 60000 });
  if (d.code !== 0) return { error: W.plain(d.err) };
  const parts = d.out.split('\0'); const del = []; const put = [];
  for (let i = 0; i + 1 < parts.length; i += 2) { const st = parts[i].trim()[0]; const p = parts[i + 1]; if (!st || !p) continue; if (st === 'D') del.push(p); else put.push(p); }
  for (const p of del) {
    const abs = path.join(top, p);
    try { fs.rmSync(abs, { force: true, recursive: false }); } catch (e) { return { error: 'Could not remove ' + p + ': ' + String((e && e.message) || e) }; }
    let dir = path.dirname(abs); // an emptied folder goes too, or a file of the same name could not come back
    while (dir.length > top.length && !same(dir, top)) { try { fs.rmdirSync(dir); } catch { break; } dir = path.dirname(dir); }
  }
  if (put.length) {
    const tmp = path.join(os.tmpdir(), 'tm-cp-' + crypto.randomBytes(6).toString('hex'));
    try {
      const env = { GIT_INDEX_FILE: tmp };
      const rt = await W.git(['read-tree', toTree], { cwd: top, env, ms: 60000 }); if (rt.code !== 0) return { error: W.plain(rt.err) };
      const co = await W.git(['checkout-index', '-f', '-z', '--stdin'], { cwd: top, env, input: put.join('\0') + '\0', ms: 120000 });
      if (co.code !== 0) return { error: W.plain(co.err) };
    } finally { try { fs.unlinkSync(tmp); } catch { /* none */ } }
  }
  return { written: put.length, removed: del.length };
}

function create({ file, now = () => Date.now() } = {}) {
  const store = createStore(file);
  const chat = (key) => { const d = store.load(); return d.chats[key] || (d.chats[key] = { next: 1, items: [] }); };
  const list = (key) => [...(store.load().chats[key] || { items: [] }).items].sort((a, b) => a.n - b.n);
  const count = (key) => list(key).length;
  const latest = (key, kind) => { const l = list(key).filter((r) => !kind || r.kind === kind); return l.length ? l[l.length - 1] : null; };
  const redoOf = (key) => store.load().redo[key] || null;
  const queues = new Map(); // one save at a time per chat, so numbers are in order
  const inLine = (key, fn) => { const prev = queues.get(key) || Promise.resolve(); const p = prev.then(fn, fn); queues.set(key, p.catch(() => {})); return p; };

  // Saves a checkpoint. dedupe: skip when the folder is the same as the chat's newest checkpoint (a risky step right after a message).
  function take(key, cwd, { text = '', pos = null, turnAt = 0, kind = 'message', tag = '', dedupe = false, some = null } = {}) {
    if (kind === 'message') { const d = store.load(); if (d.redo[key]) { delete d.redo[key]; store.save(); } } // the next message makes a rewind final
    return inLine(key, async () => {
      try {
        const r = await repoOf(cwd); if (r.error) return lost(key, kind, { skipped: r.state === 'no-git' ? 'not a git repository' : r.error });
        const s = await snapshotTree(r.top, { some }); if (s.error) return lost(key, kind, { error: s.error });
        if (dedupe) { const l = latest(key); if (l && l.tree === s.tree && l.top === r.top) return { skipped: 'nothing changed' }; }
        const out = await save(key, r.top, s, { text, pos, turnAt, kind, tag });
        return out.error ? lost(key, kind, out) : out;
      } catch (e) { return lost(key, kind, { error: String((e && e.message) || e) }); }
    });
  }
  // A message that went out with no copy (setting off, not a repository, git failed): "Last reply" must not trust an older copy for it.
  function lost(key, kind, result) { if (kind === 'message') markSkipped(key); return result; }
  function markSkipped(key) { chat(key).skippedAt = now(); store.save(); }
  const skippedAfter = (key, t) => { const c = store.load().chats[key]; return !!(c && c.skippedAt && c.skippedAt > t); };
  async function save(key, top, s, { text, pos, turnAt, kind, tag }) {
    const c = await W.git(['commit-tree', s.tree, ...(s.head ? ['-p', s.head] : []), '-m', 'Tasmeer Multi checkpoint (' + kind + '): ' + firstWords(text, 60)], { cwd: top, env: IDENT, ms: 20000 });
    if (c.code !== 0 || !c.out) return { error: W.plain(c.err) };
    const ch = chat(key); const n = ch.next++;
    const ref = ROOT + safeId(/^new/.test(key) && tag ? 'new-' + tag : key) + '/' + n; // a chat not named yet: its own ref folder, so two new chats never share one
    const up = await W.git(['update-ref', ref, c.out], { cwd: top, ms: 20000 });
    if (up.code !== 0) { store.save(); return { error: W.plain(up.err) }; }
    const record = { key, n, ref, sha: c.out, tree: s.tree, top, at: now(), text: firstWords(text), pos: pos || null, ...(turnAt ? { turnAt } : {}), ...(s.skipped ? { skipped: s.skipped } : {}), kind, ...(tag ? { tag } : {}) };
    ch.items.push(record); store.save();
    return { record };
  }

  const objectThere = async (top, sha) => (await W.git(['cat-file', '-e', sha + '^{commit}'], { cwd: top, ms: 20000 })).code === 0;
  const NOTHING = { error: 'Nothing was changed.' };

  // Folder back to checkpoint n. The state it replaces is saved first (kind 'rewind'): if that cannot be saved, nothing is touched.
  function restore(key, n, cwd) {
    return inLine(key, async () => {
      try {
        const rec = list(key).find((r) => r.n === Number(n));
        if (!rec) return { error: 'That checkpoint is not saved any more. ' + NOTHING.error };
        const r = await repoOf(cwd); if (r.error) return { error: r.error + ' ' + NOTHING.error };
        if (!same(r.top, rec.top)) return { error: 'This chat\'s folder is in another repository now than when the checkpoint was saved. ' + NOTHING.error };
        if (!(await objectThere(r.top, rec.sha))) return { error: 'git has already cleaned that copy up, so it cannot be put back. ' + NOTHING.error };
        const cur = await snapshotTree(r.top); if (cur.error) return { error: 'The folder as it is now could not be saved first, so nothing was changed. ' + cur.error };
        const saved = await save(key, r.top, cur, { text: 'before the rewind to ' + (rec.text || 'checkpoint ' + rec.n), pos: null, kind: 'rewind' });
        if (saved.error) return { error: 'The folder as it is now could not be saved first, so nothing was changed. ' + saved.error };
        const a = await apply(r.top, cur.tree, rec.tree);
        if (a.error) return { error: a.error + ' (The folder as it was before is saved: use Redo.)', redo: setRedo(key, saved.record, r.top, rec, cur.tree) };
        const after = await snapshotTree(r.top);
        const redo = setRedo(key, saved.record, r.top, rec, after.tree || rec.tree);
        const verified = !!after.tree && after.tree === rec.tree;
        return { ok: true, changed: { written: a.written, removed: a.removed }, redo, verified, record: rec };
      } catch (e) { return { error: String((e && e.message) || e) }; }
    });
  }
  function setRedo(key, savedRec, top, toRec, afterTree) {
    const d = store.load();
    d.redo[key] = { ref: savedRec.ref, sha: savedRec.sha, tree: savedRec.tree, afterTree, top, n: toRec.n, toAt: toRec.at, text: toRec.text, at: now() };
    store.save(); return d.redo[key];
  }
  // Put back the state from before the rewind, as long as the folder is still as the rewind left it.
  function redo(key, cwd) {
    return inLine(key, async () => {
      try {
        const rd = redoOf(key); if (!rd) return { error: 'There is no rewind to undo.' };
        const r = await repoOf(cwd); if (r.error) return { error: r.error };
        if (!same(r.top, rd.top)) return { error: 'This chat\'s folder is in another repository now. Nothing was changed.' };
        if (!(await objectThere(r.top, rd.sha))) { clearRedo(key); return { error: 'git has already cleaned that copy up, so the rewind cannot be undone any more.' }; }
        const cur = await snapshotTree(r.top); if (cur.error) return { error: 'The folder could not be read, so nothing was changed. ' + cur.error };
        if (cur.tree !== rd.afterTree) { clearRedo(key); return { error: 'The folder changed after the rewind, so redoing it would overwrite newer work. Nothing was changed.', stale: true }; }
        const a = await apply(r.top, cur.tree, rd.tree); if (a.error) return { error: a.error };
        clearRedo(key);
        return { ok: true, changed: { written: a.written, removed: a.removed } };
      } catch (e) { return { error: String((e && e.message) || e) }; }
    });
  }
  function clearRedo(key) { const d = store.load(); if (d.redo[key]) { delete d.redo[key]; store.save(); } }

  // Keeps each chat's newest `keepCount` and everything newer than `keepMs` (never more than `hardCap`); the rest are
  // deleted from git as well (isLive(key) false: a chat no longer in the list keeps nothing by count). A rewind that can still be redone keeps its copy. { removed, kept, errors }.
  async function prune({ keepCount = LIMITS.keepCount, keepMs = LIMITS.keepMs, hardCap = LIMITS.hardCap, isLive = null } = {}) {
    const d = store.load(); const t = now(); let removed = 0; let kept = 0; let errors = 0; const byTop = new Map();
    for (const [key, ch] of Object.entries(d.chats)) {
      const items = [...ch.items].sort((a, b) => b.n - a.n); // newest first
      const protect = d.redo[key] && d.redo[key].ref;
      const keep = []; const drop = [];
      const cnt = !isLive || isLive(key) ? keepCount : 0; // a chat that is gone from the list keeps only what is under 14 days
      items.forEach((r, i) => { (i < cnt || (i < hardCap && t - r.at < keepMs) || r.ref === protect ? keep : drop).push(r); });
      if (!drop.length) { kept += keep.length; continue; }
      for (const r of drop) { if (!byTop.has(r.top)) byTop.set(r.top, []); byTop.get(r.top).push({ key, r }); }
      kept += keep.length;
    }
    for (const [top, rows] of byTop) {
      let gone = !fs.existsSync(top);
      if (!gone) {
        const input = rows.map(({ r }) => 'delete ' + r.ref + '\n').join('');
        const u = await W.git(['update-ref', '--stdin'], { cwd: top, input, ms: 60000 });
        if (u.code !== 0) { // one by one: a ref already gone must not hold the others back
          for (const { r } of rows) { const one = await W.git(['update-ref', '-d', r.ref], { cwd: top, ms: 20000 }); if (one.code !== 0) errors += 1; }
        }
      }
      for (const { key, r } of rows) { const ch = d.chats[key]; ch.items = ch.items.filter((x) => x.n !== r.n); removed += 1; }
    }
    if (removed) store.save();
    return { removed, kept, errors };
  }
  // Every checkpoint of one chat (the menu's "Delete checkpoints"). { removed }
  async function remove(key) {
    const items = list(key); const byTop = new Map();
    for (const r of items) { if (!byTop.has(r.top)) byTop.set(r.top, []); byTop.get(r.top).push(r); }
    for (const [top, rows] of byTop) if (fs.existsSync(top)) await W.git(['update-ref', '--stdin'], { cwd: top, input: rows.map((r) => 'delete ' + r.ref + '\n').join(''), ms: 60000 });
    const d = store.load(); if (d.chats[key]) d.chats[key].items = []; delete d.redo[key]; store.save();
    return { removed: items.length };
  }
  // A chat that was started as "new" gets its real key once it has one.
  function adopt(tag, key) {
    const d = store.load(); let moved = 0;
    for (const [k, ch] of Object.entries(d.chats)) {
      if (k === key) continue;
      const mine = ch.items.filter((r) => r.tag === tag); if (!mine.length) continue;
      ch.items = ch.items.filter((r) => r.tag !== tag); if (!ch.items.length && /^new/.test(k)) delete d.chats[k];
      const to = chat(key); for (const r of mine) { r.key = key; r.n = to.next++; to.items.push(r); moved += 1; } // (the git ref keeps its first name: the record holds it)
    }
    if (moved) store.save(); return moved;
  }
  const all = () => Object.keys(store.load().chats);
  // A rewind done with "Both": the forked chat can redo it too.
  function shareRedo(from, to) { const d = store.load(); if (d.redo[from]) { d.redo[to] = { ...d.redo[from] }; store.save(); } }
  return { take, markSkipped, skippedAfter, restore, redo, redoOf, clearRedo, shareRedo, list, count, latest, prune, remove, adopt, all, store };
}

module.exports = { create, createStore, repoOf, snapshotTree, currentTree, apply, isRisky, firstWords, safeId, MODES, DEFAULT_MODE, LIMITS, ROOT };
