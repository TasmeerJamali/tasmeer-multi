// Changes made here go to the chat's own home, where the app that keeps the chat reads them, so every app shows
// the same and nothing is kept here as a copy (Dec 2, 2026, Tasmeer: "any change here is original, that is delete
// rename or anything and also sync with others, no copy").
//   Claude, a chat the Claude desktop app lists: its record (Claude-Data/*/claude-code-sessions/**/local_*.json) the
//     way the Claude app changes it itself: a rename = title + titleSource "user" (the Claude app never puts an
//     automatic title over that) + previousTitles, newest first; archive = isArchived + the id in
//     archived-sessions.idx beside the records; star = isStarred. A rename also goes into Claude Code's transcript.
//   Claude, a chat only Claude Code has: the rename goes into its transcript. Claude Code keeps no archive or star.
//   Codex: its app server, with the calls the Codex app makes (thread/name/set, thread/archive, thread/unarchive,
//     thread/delete), so Codex's own records stay right too.
//   Gemini: Antigravity's annotation file (agy.js).
// The Claude app holds its records in memory and writes a record back whenever that chat changes there, so while it
// runs it can put an old value back over a change made here. Those changes are kept in a short list (pending) and
// written again when that happens, until the Claude app has been closed with the change in place.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { endChild, GROUP } = require('./kill-tree');

const roots = () => ({
  claudeData: process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || '', 'Claude-Data') : null, // the Claude desktop app's records: Windows only
  claude: path.join(os.homedir(), '.claude'),
});

// ---------- the Claude app's records ----------
const readRecs = new Map(); // file -> { size, mtime, rec }: a record is read again only when it was written (Dec 22, 2026)
function claudeRecords(r = roots()) {
  const out = []; const met = new Set();
  const walk = (d, depth) => {
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else if (/^local_.*\.json$/.test(e.name)) {
        try {
          const st = fs.statSync(p); let c = readRecs.get(p); met.add(p); if (!c || c.size !== st.size || c.mtime !== st.mtimeMs) { c = { size: st.size, mtime: st.mtimeMs, rec: JSON.parse(fs.readFileSync(p, 'utf8')) }; readRecs.set(p, c); }
          if (c.rec && c.rec.cliSessionId) out.push({ file: p, dir: d, rec: { ...c.rec } });
        } catch { readRecs.delete(p); /* being written */ }
      }
    }
  };
  if (!r.claudeData) return out;
  let pkgs = []; try { pkgs = fs.readdirSync(r.claudeData, { withFileTypes: true }); } catch { return out; }
  for (const e of pkgs) if (e.isDirectory()) walk(path.join(r.claudeData, e.name, 'claude-code-sessions'), 0);
  for (const p of readRecs.keys()) if (!met.has(p) && p.startsWith(r.claudeData)) readRecs.delete(p);
  return out;
}
function recordFor(cliSessionId, r = roots()) { // the newest record naming this Claude Code session
  let best = null;
  for (const x of claudeRecords(r)) if (x.rec.cliSessionId === cliSessionId && (!best || (x.rec.lastActivityAt || 0) > (best.rec.lastActivityAt || 0))) best = x;
  return best;
}
function writeAtomic(file, text) {
  const tmp = file + '.tm-' + process.pid + '.tmp';
  fs.writeFileSync(tmp, text);
  try { fs.renameSync(tmp, file); } catch (e) { try { fs.unlinkSync(tmp); } catch { /* gone */ } throw e; }
}
// The Claude app writes a record as compact JSON, no line break at the end; the same here, every other field kept.
function updateRecord(file, change) {
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const before = {}; for (const k of Object.keys(change)) before[k] = rec[k];
  Object.assign(rec, change);
  writeAtomic(file, JSON.stringify(rec));
  return { before, after: change };
}
// previousTitles: the names a chat had, newest first (as the Claude app keeps them).
function previousTitlesAfter(prev, oldTitle, newTitle) {
  const list = (Array.isArray(prev) ? prev : []).filter((t) => typeof t === 'string' && t !== oldTitle && t !== newTitle);
  return (oldTitle && oldTitle !== newTitle ? [oldTitle, ...list] : list).slice(0, 20);
}
const IDX = 'archived-sessions.idx';
const ID_RE = /^local_[A-Za-z0-9_-]+$/;
function setIdx(dir, sessionId, on) { // the Claude app's own list of the archived records in this folder
  let ids = null;
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, IDX), 'utf8')); if (j && j.v === 1 && Array.isArray(j.archived)) ids = new Set(j.archived.filter((x) => ID_RE.test(x))); } catch { /* none yet */ }
  if (!ids) { // none yet: start from the records here that are archived
    ids = new Set();
    for (const f of fs.readdirSync(dir)) {
      if (!/^local_.*\.json$/.test(f)) continue;
      try { const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (rec.isArchived === true && ID_RE.test(rec.sessionId)) ids.add(rec.sessionId); } catch { /* skip */ }
    }
  }
  if (on) ids.add(sessionId); else ids.delete(sessionId);
  writeAtomic(path.join(dir, IDX), JSON.stringify({ v: 1, archived: [...ids].filter((x) => ID_RE.test(x)).sort() }));
}

// Each returns what was written to the Claude app ({ file, before, after }), or null when it does not list the chat.
function renameClaudeRecord(cliSessionId, title, r = roots()) {
  const x = recordFor(cliSessionId, r); if (!x) return null;
  const change = { title, titleSource: 'user', previousTitles: previousTitlesAfter(x.rec.previousTitles, x.rec.title, title) };
  return { file: x.file, ...updateRecord(x.file, change) };
}
function archiveClaudeRecord(cliSessionId, on, r = roots()) {
  const x = recordFor(cliSessionId, r); if (!x) return null;
  const done = updateRecord(x.file, { isArchived: !!on });
  setIdx(x.dir, x.rec.sessionId, !!on);
  return { file: x.file, dir: x.dir, sessionId: x.rec.sessionId, ...done };
}
function starClaudeRecord(cliSessionId, on, r = roots()) {
  const x = recordFor(cliSessionId, r); if (!x) return null;
  return { file: x.file, ...updateRecord(x.file, { isStarred: !!on }) };
}
function deleteClaudeRecords(cliSessionId, r = roots()) { // every record of the chat, and its archive mark
  let n = 0;
  for (const x of claudeRecords(r)) {
    if (x.rec.cliSessionId !== cliSessionId) continue;
    fs.rmSync(x.file, { force: true }); n += 1;
    try { setIdx(x.dir, x.rec.sessionId, false); } catch { /* no folder left */ }
  }
  return n;
}

// Claude Code keeps a project's transcripts in ~/.claude/projects/<the folder, every other character as ->.
const projectDirName = (cwd) => String(cwd || '').replace(/[^A-Za-z0-9]/g, '-');
// A transcript moved into ~/.claude/archived-sessions/<date>/ (and its side folder) goes back to its project.
function restoreMovedTranscript({ id, file, cwd }, r = roots()) {
  if (!cwd) throw new Error('This chat does not say which folder it ran in, so it cannot be put back.');
  const dir = path.join(r.claude, 'projects', projectDirName(cwd));
  fs.mkdirSync(dir, { recursive: true });
  const to = path.join(dir, id + '.jsonl');
  if (fs.existsSync(to)) throw new Error('A chat with this id is already in its project folder.');
  fs.renameSync(file, to);
  const side = path.join(path.dirname(file), id);
  if (fs.existsSync(side) && !fs.existsSync(path.join(dir, id))) fs.renameSync(side, path.join(dir, id));
  return to;
}

// ---------- changes the Claude app may write over while it runs ----------
async function claudeAppRunning() { // the desktop app, not the claude CLI
  if (process.platform !== 'win32') return false; // no Claude desktop app (and no PowerShell) on a server
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "(Get-Process -Name claude -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\\WindowsApps\\Claude_*' -or $_.Path -like '*\\AnthropicClaude\\*' } | Measure-Object).Count"],
  { windowsHide: true, timeout: 10000 }, (e, out) => resolve(Number(String(out || '').trim()) > 0)));
}
const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
// One look at each change in the list: written again when the Claude app put the old value back; dropped once it
// holds with the Claude app closed, when the chat was changed in the Claude app since, or after a week.
function checkPending(list, { appRunning, now = Date.now() } = {}) {
  const keep = []; let rewritten = 0;
  for (const p of list || []) {
    if (!p || !p.file || now - (p.at || 0) > 7 * 86400e3) continue;
    let rec; let mtime = 0; try { rec = JSON.parse(fs.readFileSync(p.file, 'utf8')); mtime = fs.statSync(p.file).mtimeMs; } catch { continue; }
    const keys = Object.keys(p.after || {});
    const holds = keys.every((k) => same(rec[k], p.after[k]));
    if (holds) { if (appRunning) keep.push(p); continue; }
    const putBack = keys.every((k) => same(rec[k], p.before[k]));
    if (!putBack || mtime <= (p.writtenAt || p.at || 0)) continue; // changed in the Claude app since: that change wins
    try {
      updateRecord(p.file, p.after);
      if (p.dir && p.sessionId && 'isArchived' in p.after) setIdx(p.dir, p.sessionId, !!p.after.isArchived);
      rewritten += 1; keep.push({ ...p, writtenAt: fs.statSync(p.file).mtimeMs });
    } catch { keep.push(p); }
  }
  return { keep, rewritten };
}

// ---------- Codex: its own app server ----------
// One call, no window, nothing left running: start `codex app-server` on the main Codex home, ask, close it.
function codexThread(method, params, { timeoutMs = 30000, spawnFn = spawn, env } = {}) {
  return new Promise((resolve) => {
    let done = false; let buf = '';
    const e = { ...(env || process.env) }; delete e.CODEX_HOME; // the chats this app lists are in ~/.codex
    // one string: no arguments for a shell to join; TM_CODEX_EXE: tests only, a made-up app-server (like TM_CLAUDE_EXE)
    const child = spawnFn((e.TM_CODEX_EXE || 'codex') + ' app-server', { shell: true, windowsHide: true, ...GROUP, env: e, stdio: ['pipe', 'pipe', 'pipe'] });
    if (child.stdin && child.stdin.on) child.stdin.on('error', () => {}); // Codex is missing or ended at once: no unhandled EPIPE
    const finish = (out) => { if (done) return; done = true; clearTimeout(timer); endChild(child); resolve(out); };
    const timer = setTimeout(() => finish({ error: 'Codex did not answer in time' }), timeoutMs);
    const send = (m) => { try { child.stdin.write(JSON.stringify(m) + '\n'); } catch { /* closed */ } };
    child.on('error', (err) => finish({ error: 'Could not start codex: ' + err.message }));
    child.on('close', () => finish({ error: 'Codex stopped before answering' }));
    if (child.stderr) child.stderr.on('data', () => {});
    child.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.id === 0) {
          if (m.error) { finish({ error: String(m.error.message || 'Codex refused to start') }); return; }
          send({ method: 'initialized' }); send({ method, id: 1, params });
        } else if (m.id === 1) finish(m.error ? { error: String(m.error.message || 'Codex refused') } : { result: m.result || {} });
      }
    });
    send({ method: 'initialize', id: 0, params: { clientInfo: { name: 'tasmeer-multi', title: 'Tasmeer Multi', version: '1' } } });
  });
}
const renameCodex = (id, name, o) => codexThread('thread/name/set', { threadId: id, name }, o);
const archiveCodex = (id, on, o) => codexThread(on ? 'thread/archive' : 'thread/unarchive', { threadId: id }, o);
const deleteCodex = (id, o) => codexThread('thread/delete', { threadId: id }, o);

module.exports = {
  roots, claudeRecords, recordFor, updateRecord, previousTitlesAfter, setIdx,
  renameClaudeRecord, archiveClaudeRecord, starClaudeRecord, deleteClaudeRecords,
  projectDirName, restoreMovedTranscript, claudeAppRunning, checkPending,
  codexThread, renameCodex, archiveCodex, deleteCodex,
};
