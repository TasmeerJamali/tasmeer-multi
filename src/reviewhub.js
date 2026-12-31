// The review loop, the hub's side (Dec 18, 2026; ideas from T3 Code, Conductor, Paradev and Vibe Kanban): the Changes panel's calls,
// review comments, commit / push / pull request, and "Watch this PR". The hub (src/hub/index.js) creates this once with what it
// can offer; the logic is in src/changes.js (git), src/gh.js (GitHub CLI), src/review.js and src/prwatch.js (the rules).
// State kept in prefs.json:
//   prefs.review   { <chat key>: [{ id, file, line, side, text, comment, at }] }  comments waiting for the next message
//   prefs.prs      { <chat key>: { number, url, branch } }                        the pull request opened (or found) for a chat
//   prefs.prWatch  { <chat key>: { on, number, url, branch, ... ended? } }        watches (src/prwatch.js has the fields)
// The window's calls (each also in src/preload.js, src/net/multi.js and server/rpc.js):
//   changes(key, view)  changes-file(key, view, path, oldPath)  changes-refresh(key)  changes-commit  changes-push  changes-pr-create
//   changes-pr(key)  changes-draft(key, kind)  review-add / review-remove / review-clear  pr-watch(key, on)  pr-watch-dismiss(key)
// Events to the window: changes-count, review, pr-watch.
const C = require('./changes');
const GH = require('./gh');
const review = require('./review');
const prwatch = require('./prwatch');
const fs = require('fs');
const path = require('path');
const { watchTree } = require('./treewatch');

const EDIT_TOOLS = /^(Edit|Write|MultiEdit|NotebookEdit|apply_patch|str_replace_editor|str_replace_based_edit_tool|create_file|edit_file)$/i;
// The paths one step names. A Codex "Edit" lists them comma by comma; an apply_patch step holds the patch's own headers.
function pathsOfStep(name, detail) {
  const d = String(detail || '').trim(); if (!d) return [];
  if (/^apply_patch$/i.test(name) || /\*\*\* (Update|Add|Delete) File: /.test(d)) return [...d.matchAll(/\*\*\* (?:Update|Add|Delete) File: (.+?)(?=\s+\*\*\*|$)/g)].map((m) => m[1].trim());
  if (!EDIT_TOOLS.test(name)) return [];
  return /^edit$/i.test(name) && d.includes(', ') ? d.split(', ').map((x) => x.trim()).filter(Boolean) : [d];
}
// Files the chat's last turn edited, from its items (history.js: { role: 'user'|'assistant'|'tool', name, detail }), oldest first.
function editedFromItems(items) {
  let from = -1; for (let i = items.length - 1; i >= 0; i--) if (items[i].role === 'user') { from = i; break; }
  const out = [];
  for (const it of items.slice(from + 1)) if (it.role === 'tool') for (const p of pathsOfStep(it.name, it.detail)) if (!out.includes(p)) out.push(p);
  return out;
}
function createReviewHub(d) {
  const P = () => d.prefs();
  const watchMs = Number(process.env.TM_PR_WATCH_MS) > 0 ? Number(process.env.TM_PR_WATCH_MS) : 2 * 60 * 1000;
  const norm = (k) => (typeof k === 'string' && k && k.length <= 200 && k !== 'new' ? k : null);
  const sessionOf = (key) => d.sessions().find((s) => s.key === key) || null;
  const cwdOf = (key) => { const s = sessionOf(key); return s && s.cwd ? s.cwd : ''; };
  const baseOf = (cwd) => { const r = d.worktreeRecord && cwd ? d.worktreeRecord(cwd) : null; return r && r.base ? r.base : ''; };

  // ---------- the Changes panel ----------
  async function editedFiles(key) { // from the chat's own file (a mixed chat: from the files of its engines), the steps after your last message
    const s = sessionOf(key); if (!s || s.engine === 'antigravity' || s.engine === 'dot') return [];
    try { return editedFromItems(d.itemsOf(s)); } catch { return []; }
  }
  // When your last message was sent (the chat's last user item): the exact "Last reply" only trusts a checkpoint taken for it.
  async function exactOf(key, cwd) {
    if (!d.exactLast) return null;
    const s = sessionOf(key); let ts = 0;
    try { const it = s ? d.itemsOf(s) : []; for (let i = it.length - 1; i >= 0; i--) if (it[i].role === 'user' && !it[i].midRun) { ts = Date.parse(it[i].ts) || 0; break; } } catch { /* no time: the hub decides */ }
    try { return await d.exactLast(key, cwd, ts); } catch { return null; }
  }
  const nobody = { ok: false, state: 'no-folder', message: 'This chat has no folder on this computer.' };
  d.handle('changes', async (_e, key, which) => {
    key = norm(key); const cwd = key && cwdOf(key); if (!cwd) return nobody;
    which = ['uncommitted', 'branch', 'last'].includes(which) ? which : 'uncommitted';
    const exact = which === 'last' ? await exactOf(key, cwd) : null; // the saved copy from before the last message (src/checkpointhub.js), Dec 18, 2026
    const r = await C.view(cwd, which, { base: baseOf(cwd), files: which === 'last' ? await editedFiles(key) : null, exact });
    if (r.ok) { countKnown(key, r); }
    return r;
  });
  d.handle('changes-file', async (_e, key, which, rel, oldPath) => {
    key = norm(key); const cwd = key && cwdOf(key); if (!cwd) return nobody;
    const exact = which === 'last' ? await exactOf(key, cwd) : null;
    return C.fileView(cwd, which === 'branch' ? 'branch' : exact ? 'last' : 'uncommitted', rel, { base: baseOf(cwd), oldPath, exact });
  });
  // the header badge: files changed now, for the open chat; sent only when it changed
  const counts = new Map(); let counting = false;
  function countKnown(key, r) { // a full reading is also a fresh count (the uncommitted view lists exactly what the badge counts)
    if (r.view === 'uncommitted') push(key, { repo: true, files: r.files.length, add: r.stats.add, del: r.stats.del, ...r.repo }); // the lines too, as countChanges sends them
  }
  function push(key, c) { const sig = JSON.stringify(c); if (counts.get(key) !== sig) { counts.set(key, sig); d.send('changes-count', { key, ...c }); } }
  // When it is counted (Dec 22, 2026). Before: every 6 s, whatever happened; in a folder with tens of thousands of new files one count
  // takes 4 to 7 s, so git never stopped and kept a CPU core busy all day. Now the open chat's folder is followed (src/treewatch.js):
  //   nothing written in it and nothing done in git since the last count: git is not started (but for one count every 2 minutes)
  //   something changed: at the next look, every 6 s, and a count that takes long waits 15 times as long as it took
  //   the chat opened, its reply ended, a commit or push from here: at once, as before
  let follow = null; // { key, cwd, at, took, dirty, again, sig, tree, names }
  const clock = d.now || Date.now; const onScreen = d.visible || (() => true);
  function stopCounting() { if (follow && follow.tree) follow.tree.close(); follow = null; }
  // what git itself writes when the branch, the index, a commit, a fetch or a push changes something
  function gitFiles(top) {
    let gd = path.join(top, '.git'); let common = gd;
    try { if (fs.statSync(gd).isFile()) { const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(gd, 'utf8')); if (m) gd = path.resolve(top, m[1].trim()); common = gd; try { common = path.resolve(gd, fs.readFileSync(path.join(gd, 'commondir'), 'utf8').trim()); } catch { /* not a linked worktree */ } } } catch { return null; }
    return { gd, common };
  }
  function gitSig(f) {
    if (!f.dirs) { for (let p = f.cwd; ; p = path.dirname(p)) { if (fs.existsSync(path.join(p, '.git'))) return 'a project since: ' + p; if (path.dirname(p) === p) return ''; } } // no project here: only a new .git changes that
    const list = [path.join(f.dirs.gd, 'HEAD'), path.join(f.dirs.gd, 'index'), path.join(f.dirs.gd, 'logs', 'HEAD'), path.join(f.dirs.common, 'packed-refs'), path.join(f.dirs.common, 'FETCH_HEAD'), path.join(f.dirs.common, 'config'), path.join(f.dirs.common, 'info', 'exclude')];
    if (f.names) { if (f.names.branch) list.push(path.join(f.dirs.common, 'refs', 'heads', f.names.branch)); if (f.names.upstream) list.push(path.join(f.dirs.common, 'refs', 'remotes', f.names.upstream)); }
    return list.map((p) => { try { const s = fs.statSync(p); return s.size + ':' + s.mtimeMs; } catch { return '-'; } }).join('|');
  }
  function followTree(f, top) { // until the first change: a busy folder then costs nothing more until the next count
    if (f.tree) f.tree.close(); f.dirty = false;
    f.tree = watchTree(top, (name) => { if (name != null && /^\.git([\\/]|$)/.test(name)) return; f.dirty = true; if (f.tree) { f.tree.close(); f.tree = null; } });
    if (!f.tree) f.dirty = true;
  }
  async function refreshCount(key) {
    key = norm(key); const cwd = key && cwdOf(key);
    if (!cwd) { if (key) push(key, { repo: false, state: 'no-folder' }); return; }
    if (key !== norm(d.viewKey())) { try { push(key, await C.countChanges(cwd)); } catch { /* not the open chat: just the number */ } return; }
    if (!follow || follow.key !== key || follow.cwd !== cwd) { stopCounting(); follow = { key, cwd, at: 0, took: 0, dirty: true, again: false, sig: '', tree: null, names: null, dirs: null }; }
    const f = follow; f.again = false; const t0 = clock();
    try {
      const top = await C.topOf(cwd); if (follow !== f) return; f.dirs = top ? gitFiles(top) : null; if (top) followTree(f, top); else f.dirty = false; // before the count: what changes meanwhile is counted again
      const sig = gitSig(f); const c = await C.countChanges(cwd); push(key, c); f.sig = sig; const names = { branch: c.branch || '', upstream: c.upstream || '' }; if (JSON.stringify(names) !== JSON.stringify(f.names)) { f.names = names; f.sig = gitSig(f); }
    } catch { f.dirty = true; /* the next check */ }
    f.at = clock(); f.took = f.at - t0;
  }
  d.handle('changes-refresh', async (_e, key) => { await refreshCount(key); return true; });
  d.every(async () => {
    const k = norm(d.viewKey()); if (follow && follow.key !== k) stopCounting(); if (!k || counting || !onScreen()) return;
    const f = follow; if (f && f.at && !f.again) { const age = clock() - f.at; if (age < Math.max(5500, f.took * 15) || (!f.dirty && age < Math.max(2 * 60 * 1000, f.took * 120) && gitSig(f) === f.sig)) return; } // (every 2 minutes all the same, seldomer where it takes long: a program that keeps its file open is told about late)
    counting = true; try { await refreshCount(k); } finally { counting = false; }
  }, 6000);

  // ---------- review comments ----------
  const pushReview = (key) => d.send('review', { key, items: review.listOf(P(), key).map((c) => ({ id: c.id, file: c.file, line: c.line, side: c.side, text: c.text, comment: c.comment })) });
  function setReview(key, list) { const p = P(); if (!p.review) p.review = {}; if (list.length) p.review[key] = list; else delete p.review[key]; d.save(); pushReview(key); }
  d.handle('review-add', (_e, key, c) => {
    key = norm(key); if (!key) return false;
    const was = review.listOf(P(), key); const now = review.add(was, c); if (now === was) return false;
    setReview(key, now); return now[now.length - 1].id;
  });
  d.handle('review-remove', (_e, key, id) => { key = norm(key); if (!key) return false; const was = review.listOf(P(), key); const now = review.remove(was, id); if (now.length === was.length) return false; setReview(key, now); return true; });
  d.handle('review-clear', (_e, key) => { key = norm(key); if (!key || !review.listOf(P(), key).length) return false; setReview(key, []); return true; });
  // The comments go in front of what was typed, and are cleared once the message is sent or waiting in the queue (never when it was refused).
  function wrapSend(baseSend) {
    return (e, key, text, files, ...more) => { // more: whom it is for, in a jam (Dec 31, 2026)
      const items = norm(key) ? review.listOf(P(), key) : [];
      if (!items.length) return baseSend(e, key, text, files, ...more);
      const out = baseSend(e, key, review.compose(items, text), files, ...more);
      const clear = (r) => { if (r && r !== 'refused') setReview(key, review.listOf(P(), key).filter((c) => !items.some((x) => x.id === c.id))); return r; };
      return out && typeof out.then === 'function' ? out.then(clear) : clear(out);
    };
  }

  // ---------- commit, push, pull request ----------
  const cwdFor = (key) => { key = norm(key); return key ? cwdOf(key) : ''; };
  d.handle('changes-commit', async (_e, key, o = {}) => {
    const cwd = cwdFor(key); if (!cwd) return { error: nobody.message };
    const r = await C.commit(cwd, { message: o.message, files: Array.isArray(o.files) ? o.files.slice(0, 5000) : null, confirmMain: !!o.confirmMain });
    if (r.ok) { d.usageLog(`changes: committed ${r.count} file(s) on ${r.branch} (${r.sha}) in chat ${key}`); refreshCount(key); }
    return r;
  });
  d.handle('changes-push', async (_e, key, o = {}) => {
    const cwd = cwdFor(key); if (!cwd) return { error: nobody.message };
    const r = await C.push(cwd, { confirmMain: !!o.confirmMain });
    if (r.ok) { d.usageLog(`changes: pushed ${r.branch} for chat ${key}`); refreshCount(key); }
    return r;
  });
  d.handle('changes-pr-create', async (_e, key, o = {}) => {
    const cwd = cwdFor(key); if (!cwd) return { error: nobody.message };
    const info = await C.repoInfo(cwd); if (info.state !== 'ok') return { error: info.message };
    if (info.detached) return { error: 'This folder is not on a branch, so a pull request cannot be opened from it.' };
    if (info.onDefault) return { error: `You are on ${info.branch}, the project's main branch. A pull request needs a branch of its own: make one first.` };
    if (!info.upstream) return { error: 'Push the branch first (the Push button), then open the pull request.' };
    if (info.ahead > 0) return { error: `${info.ahead} commit${info.ahead === 1 ? ' is' : 's are'} not pushed yet. Push first, so the pull request has them.` };
    const r = await GH.prCreate(cwd, { title: o.title, body: o.body, base: info.defaultBranch || undefined });
    if (r.error) return r;
    const p = P(); if (!p.prs) p.prs = {}; p.prs[key] = { number: r.number, url: r.url, branch: info.branch }; d.save();
    d.usageLog(`changes: ${r.existed ? 'found' : 'opened'} PR #${r.number} for chat ${key}`);
    return { ok: true, url: r.url, number: r.number, existed: !!r.existed };
  });
  // the pull request this chat's branch has (opened here, or found through gh)
  d.handle('changes-pr', async (_e, key) => {
    const cwd = cwdFor(key); if (!cwd) return { none: true };
    const r = await GH.prFind(cwd);
    if (r.pr) { const p = P(); if (!p.prs) p.prs = {}; if (!p.prs[key] || p.prs[key].number !== r.pr.number) { p.prs[key] = { number: r.pr.number, url: r.pr.url, branch: r.pr.branch }; d.save(); } return { pr: r.pr, watch: prwatch.view((P().prWatch || {})[key]) }; }
    return r.none ? { none: true } : r;
  });
  // "Write it for me": a short one-off helper run on the chat's own account, from the diff
  d.handle('changes-draft', async (_e, key, kind) => {
    const cwd = cwdFor(key); if (!cwd) return { error: nobody.message };
    kind = kind === 'pr' ? 'pr' : 'commit';
    const t = await C.diffText(cwd, kind === 'pr' ? 'branch' : 'commit', { base: baseOf(cwd) });
    if (t.error) return { error: t.error };
    const what = kind === 'pr' ? 'a GitHub pull request title and description' : 'a git commit message';
    const prompt = `Write ${what} for the changes below. Reply with the text only, nothing before or after it, and do not use any tools. `
      + `The first line is a short subject (under 70 characters, plain words, no full stop). Then a blank line. Then ${kind === 'pr' ? 'a short description: what changed and why, in 2 to 6 plain lines' : 'a short body of 1 to 4 lines saying what changed and why'}.\n\n${t.text}`;
    const r = await d.oneOff(key, prompt);
    if (r.error) return r;
    return parseDraft(r.text);
  });

  // ---------- Watch this PR ----------
  const watchOf = (key) => (P().prWatch || {})[key] || null;
  const pushWatch = (key) => d.send('pr-watch', { key, watch: prwatch.view(watchOf(key)) });
  function setWatch(key, rec) { const p = P(); if (!p.prWatch) p.prWatch = {}; if (rec) p.prWatch[key] = rec; else delete p.prWatch[key]; d.save(); pushWatch(key); }
  function endWatch(key, rec, stop) {
    rec.on = false; rec.ended = { why: stop.why, text: stop.text, at: Date.now() };
    setWatch(key, rec); d.usageLog(`pr watch: ${key} PR #${rec.number} stopped (${stop.why})`);
    try { d.notify({ title: 'Watch this PR', body: stop.text, key }); } catch { /* best effort */ }
  }
  const inflight = new Set();
  async function pollOne(key) {
    let rec = watchOf(key); if (!rec || !rec.on || inflight.has(key)) return;
    inflight.add(key);
    try {
      const sessions = d.sessions(); const cwd = cwdOf(key);
      if (sessions.length && !cwd) return endWatch(key, rec, { why: 'gone', text: `PR #${rec.number}: the chat is gone, so the watch stopped.` });
      if (!cwd) return;
      const snap = await GH.snapshot(cwd, rec.number);
      rec = watchOf(key); if (!rec || !rec.on) return; // stopped while gh was working
      if (snap.error) {
        rec = { ...rec, lastAt: Date.now(), lastError: snap.error, errors: (rec.errors || 0) + 1 };
        if (snap.missing || snap.signedOut) return endWatch(key, rec, { why: 'gh', text: `PR #${rec.number}: the watch stopped. ${snap.error}` });
        if (rec.errors >= 5) return endWatch(key, rec, { why: 'errors', text: `PR #${rec.number}: the watch stopped after 5 readings in a row failed. The last one said: ${snap.error}` });
        return setWatch(key, rec);
      }
      const r = prwatch.decide(rec, snap);
      if (r.message) { // told once: only when the chat took the message is it marked as told
        const q = d.enqueue(key, { prompt: r.message, by: 'chat', note: `From the pull request watch (PR #${rec.number}): goes when this reply finishes` });
        if (q.error) { setWatch(key, { ...rec, lastAt: Date.now(), lastError: q.error }); return; }
        d.usageLog(`pr watch: PR #${rec.number} woke chat ${key} (${r.rec.wakes} wake-up${r.rec.wakes === 1 ? '' : 's'})`);
      }
      if (r.stop) endWatch(key, r.rec, r.stop); else setWatch(key, r.rec);
    } finally { inflight.delete(key); }
  }
  d.every(() => { for (const key of Object.keys(P().prWatch || {})) pollOne(key).catch((e) => d.usageLog('pr watch: ' + ((e && e.message) || e))); }, watchMs);
  d.handle('pr-watch', async (_e, key, on) => {
    key = norm(key); if (!key) return { error: 'Open a chat first.' };
    if (!on) { if (watchOf(key)) { d.usageLog('pr watch: ' + key + ' stopped by the user'); setWatch(key, null); } return { ok: true }; } // Stop: the watch is simply gone
    const cwd = cwdOf(key); if (!cwd) return { error: nobody.message };
    let pr = (P().prs || {})[key];
    if (!pr) { const f = await GH.prFind(cwd); if (f.pr) pr = { number: f.pr.number, url: f.pr.url, branch: f.pr.branch }; else return f.none ? { error: "This chat's branch has no pull request yet. Open one first (Open PR), then watch it." } : f; }
    setWatch(key, prwatch.newRecord(pr));
    await pollOne(key); // the first reading now: it is the baseline, and a check that already fails is told at once
    return { ok: true, watch: prwatch.view(watchOf(key)) };
  });
  d.handle('pr-watch-dismiss', (_e, key) => { key = norm(key); const rec = key && watchOf(key); if (rec && !rec.on) { setWatch(key, null); return true; } return false; });

  return {
    wrapSend,
    // the window just opened this chat: everything it shows about it
    stopCounting, onRunEnd(key) { if (follow && follow.key === key) follow.again = true; }, // its reply ended: the lines it changed show at the next look
    onOpen(key) { if (!norm(key)) return; pushReview(key); pushWatch(key); counts.delete(key); refreshCount(key); }, // counts.delete: a phone that just connected has not heard the number yet
    stopAll() { /* watches are timers only: nothing runs between ticks */ },
  };
}

// "Subject\n\nbody" out of a helper's reply: code fences and a "Subject:" label are dropped.
function parseDraft(text) {
  let t = String(text || '').trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
  if (!t) return { error: 'The helper wrote nothing. Try again, or write it yourself.' };
  const lines = t.split(/\r?\n/);
  const subject = lines[0].replace(/^(subject|title|commit message)\s*:\s*/i, '').replace(/^["'`]+|["'`]+$/g, '').trim().slice(0, 200);
  const body = lines.slice(1).join('\n').replace(/^\s*(body|description)\s*:\s*/i, '').trim().slice(0, 6000);
  return subject ? { subject, body } : { error: 'The helper wrote nothing usable. Try again, or write it yourself.' };
}
module.exports = { createReviewHub, pathsOfStep, editedFromItems, parseDraft };
