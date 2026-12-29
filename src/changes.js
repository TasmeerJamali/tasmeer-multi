// The Changes panel's git work (Dec 18, 2026; ideas from T3 Code, Conductor, Paradev and Vibe Kanban): what a chat changed in
// its folder, in three views, and the commit and the push. No Electron here: the hub calls these and the tests call them on
// temporary repositories. Git is always run through spawn with an argument array, never a shell.
//
//   repoInfo(cwd)                       { state: 'ok'|'no-folder'|'no-git'|'no-repo'|'error', top, branch, ... } in plain words
//   view(cwd, 'uncommitted'|'branch'|'last', { base, files, full })   the files changed, with their lines
//   fileView(cwd, view, path, { oldPath, base, full })                 one file, in full (the "show all" button)
//   countChanges(cwd)                   how many files the working tree changes (the header badge)
//   commit(cwd, { message, files, confirmMain })
//   push(cwd, { confirmMain })
//   diffText(cwd, kind)                 the diff as text (for "Write it for me")
//
// A file: { path, oldPath?, status: 'M'|'A'|'D'|'R'|'T'|'same'|'gone', untracked?, binary?, add, del, hunks: [{ h, lines }],
// cut?: n lines hidden, lazy?: true (load it when opened), note? }. A line is [type, oldNo, newNo, text], type ' ' | '+' | '-' | '\\'.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'; // git's empty tree: "everything is new" in a repository with no commits
const LIMITS = { perFile: 400, total: 4000, maxFiles: 400, untracked: 300, untrackedBytes: 1024 * 1024, diffBytes: 24 * 1024 * 1024, full: 40000 };
const gitExe = () => process.env.TM_GIT_EXE || 'git'; // test hook: point it at nothing to see "git is not installed"

// Runs a program; never throws. { code, out, err, missing, capped }. `out` is not trimmed (a diff's last line may be blank).
function run(exe, args, { cwd, env, input, ms = 60000, maxBytes = 8 * 1024 * 1024 } = {}) {
  return new Promise((resolve) => {
    let out = ''; let err = ''; let done = false; let capped = false;
    const fin = (r) => { if (!done) { done = true; clearTimeout(timer); resolve({ capped, ...r }); } };
    let child;
    try { child = spawn(exe, args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', ...(env || {}) }, windowsHide: true, shell: false }); }
    catch (e) { return resolve({ code: -1, out: '', err: String((e && e.message) || e), missing: !!e && e.code === 'ENOENT', capped: false }); }
    const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } fin({ code: -1, out, err: err + '\nit took too long', missing: false, timeout: true }); }, ms);
    child.stdout.on('data', (d) => { if (out.length < maxBytes) out += d; else if (!capped) { capped = true; try { child.kill(); } catch { /* gone */ } } });
    child.stderr.on('data', (d) => { if (err.length < 200000) err += d; });
    child.on('error', (e) => fin({ code: -1, out, err: String((e && e.message) || e), missing: !!e && e.code === 'ENOENT' }));
    child.on('close', (code) => fin({ code: capped ? 0 : code, out, err, missing: false }));
    if (input != null) { child.stdin.on('error', () => {}); child.stdin.end(input); } else child.stdin.end();
  });
}
const git = (args, o = {}) => run(gitExe(), ['-c', 'core.quotepath=false', '-c', 'color.ui=false', ...args], { ...o, env: { GIT_LITERAL_PATHSPECS: '1', ...(o.env || {}) } });
const line1 = (s) => String(s || '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
const MISSING = 'Git is not installed on this computer (or it is not on the PATH). Install Git for Windows, then open this panel again.';

// git's own words, in ours
function plain(err) {
  const e = String(err || '');
  if (/index\.lock|unable to create .*lock|another git process/i.test(e)) return 'Another git command is running in this project right now (it left a lock file). Wait a moment and try again.';
  if (/dubious ownership|safe\.directory/i.test(e)) return 'Git does not trust this folder (it belongs to another user). Run "git config --global --add safe.directory <the folder>" once, then try again.';
  if (/Please tell me who you are|unable to auto-detect email|empty ident name/i.test(e)) return 'Git does not know your name and email yet. Run: git config --global user.name "Your Name" and git config --global user.email "you@example.com", then try again.';
  if (/nothing (added )?to commit|no changes added to commit/i.test(e)) return 'There is nothing to commit.';
  if (/does not appear to be a git repository|No configured push destination|No such remote|'origin' does not/i.test(e)) return 'This project has no remote called "origin", so there is nowhere to push. Add one with: git remote add origin <address>';
  if (/Authentication failed|could not read Username|Permission denied \(publickey\)|terminal prompts disabled|403|Invalid username or password/i.test(e)) return 'Git could not sign in to the remote. Sign in with your usual git credentials (or run "gh auth login"), push once from a terminal, then try again.';
  if (/non-fast-forward|\[rejected\]|fetch first|failed to push some refs/i.test(e)) return 'The remote has commits this branch does not have, so git refused the push. Pull or rebase in a terminal first. This app never forces a push.';
  if (/pre-commit|commit-msg|hook/i.test(e) && /fail|reject|denied|error/i.test(e)) return 'A git hook stopped it: ' + e.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 4).join(' ').slice(0, 400);
  if (/Could not resolve host|unable to access|Connection (timed out|refused)|Network is unreachable/i.test(e)) return 'Git could not reach the remote (no connection?). Check the internet and try again.';
  return 'Git said: ' + e.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3).join(' ').slice(0, 300);
}

// ---------- the repository ----------
// Where a chat's folder stands. Never throws.
async function repoInfo(cwd) {
  if (!cwd || !fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) return { state: 'no-folder', message: 'This chat has no folder on this computer.' };
  const top = await git(['rev-parse', '--show-toplevel'], { cwd, ms: 15000 });
  if (top.missing) return { state: 'no-git', message: MISSING };
  if (top.code !== 0) {
    if (/not a git repository/i.test(top.err)) return { state: 'no-repo', message: 'This folder is not a git repository, so there are no changes to show.' };
    return { state: 'error', message: plain(top.err) };
  }
  const root = path.normalize(top.out.trim());
  const [br, head, up] = await Promise.all([
    git(['symbolic-ref', '--short', '-q', 'HEAD'], { cwd, ms: 15000 }),
    git(['rev-parse', '--verify', '-q', 'HEAD'], { cwd, ms: 15000 }),
    git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { cwd, ms: 15000 }),
  ]);
  const branch = br.out.trim(); const sha = head.code === 0 ? head.out.trim() : '';
  const upstream = up.code === 0 ? up.out.trim() : '';
  let ahead = 0; let behind = 0;
  if (upstream && sha) {
    const c = await git(['rev-list', '--left-right', '--count', '@{u}...HEAD'], { cwd, ms: 15000 });
    const m = c.code === 0 && c.out.trim().match(/^(\d+)\s+(\d+)$/); if (m) { behind = Number(m[1]); ahead = Number(m[2]); }
  }
  const def = await defaultBranch(root);
  return { state: 'ok', top: root, branch, detached: !branch, head: sha, hasCommits: !!sha, upstream, ahead, behind, defaultBranch: def.name, defaultRef: def.ref,
    onDefault: !!branch && (branch === def.name || branch === 'main' || branch === 'master') };
}
// The project's main branch: origin's HEAD, else main, master, develop. { name, ref } ('' when none is found).
async function defaultBranch(top) {
  const o = await git(['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD'], { cwd: top, ms: 15000 });
  if (o.code === 0 && o.out.trim()) { const ref = o.out.trim(); return { name: ref.replace(/^origin\//, ''), ref }; }
  for (const n of ['main', 'master', 'develop', 'trunk']) {
    if ((await git(['show-ref', '--verify', '--quiet', 'refs/heads/' + n], { cwd: top, ms: 15000 })).code === 0) return { name: n, ref: n };
    if ((await git(['show-ref', '--verify', '--quiet', 'refs/remotes/origin/' + n], { cwd: top, ms: 15000 })).code === 0) return { name: n, ref: 'origin/' + n };
  }
  return { name: '', ref: '' };
}
// The commit "This branch" compares against: the base the app recorded for a worktree chat, else where the branch left the
// main branch. { base, note }. base is '' when there is none to compare with.
async function branchBase(info, recorded) {
  const top = info.top;
  if (recorded && /^[0-9a-f]{7,64}$/i.test(recorded) && (await git(['cat-file', '-e', recorded + '^{commit}'], { cwd: top, ms: 15000 })).code === 0) return { base: recorded, note: '' };
  if (!info.hasCommits) return { base: '', note: 'This project has no commits yet, so there is no branch to compare.' };
  if (!info.defaultRef) return { base: '', note: 'No main branch (main, master) was found to compare this branch with. Use "Uncommitted".' };
  if (info.onDefault) return { base: '', note: `You are on ${info.branch}, the project's main branch, so no separate branch is open. Use "Uncommitted" for your changes.` };
  const mb = await git(['merge-base', 'HEAD', info.defaultRef], { cwd: top, ms: 30000 });
  if (mb.code !== 0 || !mb.out.trim()) return { base: '', note: `This branch shares no history with ${info.defaultRef}, so it cannot be compared. Use "Uncommitted".` };
  return { base: mb.out.trim(), note: '' };
}

// ---------- reading a diff ----------
const unquote = (s) => {
  s = String(s || '');
  if (s.length < 2 || s[0] !== '"') return s;
  const raw = Buffer.from(s.slice(1, -1).replace(/\\(?:([0-7]{3})|(.))/g, (m, oct, ch) => (oct ? String.fromCharCode(parseInt(oct, 8)) : { n: '\n', t: '\t', '"': '"', '\\': '\\' }[ch] || ch)), 'latin1');
  return raw.toString('utf8');
};
// The two names in "diff --git a/X b/X" when nothing else says them (a binary file, a mode change).
function headerNames(rest) {
  rest = rest.trim();
  const q = rest.match(/^("(?:[^"\\]|\\.)*")\s+("(?:[^"\\]|\\.)*")$/);
  if (q) return [unquote(q[1]).replace(/^a\//, ''), unquote(q[2]).replace(/^b\//, '')];
  const n = (rest.length - 3) / 2; // "a/P b/P" with the same P
  if (Number.isInteger(n) && rest.slice(0, 2) === 'a/' && rest.slice(n + 1, n + 3) === ' b' && rest.slice(2, n + 2) === rest.slice(n + 3)) { const p = rest.slice(2, n + 2); return [p, p]; }
  const m = rest.match(/^a\/(.*) b\/(.*)$/); return m ? [m[1], m[2]] : [rest, rest];
}
// Unified diff text -> files with every line (limits are applied after, by `limit`).
function parseDiff(text) {
  const files = []; let f = null; let h = null; let oldNo = 0; let newNo = 0;
  const lines = String(text || '').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (const raw of lines) {
    const l = raw.endsWith('\r') && !/^[ +\\-]/.test(raw) ? raw.slice(0, -1) : raw; // a CRLF file keeps its \r inside its lines; headers lose it
    if (l.startsWith('diff --git ')) {
      const [a, b] = headerNames(l.slice(11));
      f = { path: b, oldPath: a !== b ? a : undefined, status: 'M', binary: false, add: 0, del: 0, hunks: [] }; files.push(f); h = null; continue;
    }
    if (!f) continue;
    if (!h) {
      let m;
      if (l.startsWith('new file mode')) f.status = 'A';
      else if (l.startsWith('deleted file mode')) f.status = 'D';
      else if (l.startsWith('rename from ')) { f.oldPath = unquote(l.slice(12)); f.status = 'R'; }
      else if (l.startsWith('rename to ')) { f.path = unquote(l.slice(10)); f.status = 'R'; }
      else if ((m = l.match(/^similarity index (\d+)%/))) f.similarity = Number(m[1]);
      else if (/^(old|new) mode /.test(l)) f.modeChange = true;
      else if (/^Binary files .* differ$/.test(l) || l.startsWith('GIT binary patch')) f.binary = true;
      else if (l.startsWith('--- ') || l.startsWith('+++ ')) { /* names are already known */ }
    }
    const hm = l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/);
    if (hm) { oldNo = Number(hm[1]); newNo = Number(hm[2]); h = { h: l, ctx: hm[3] || '', lines: [] }; f.hunks.push(h); continue; }
    if (!h) continue;
    const t = l[0];
    if (t === '+') { h.lines.push(['+', null, newNo++, l.slice(1)]); f.add += 1; }
    else if (t === '-') { h.lines.push(['-', oldNo++, null, l.slice(1)]); f.del += 1; }
    else if (t === ' ') { h.lines.push([' ', oldNo++, newNo++, l.slice(1)]); }
    else if (t === '\\') h.lines.push(['\\', null, null, 'No newline at end of file']);
  }
  for (const x of files) {
    if (x.status === 'R' && x.similarity === 100 && !x.hunks.length) x.note = 'Renamed, with no other change.';
    else if (x.modeChange && !x.hunks.length && !x.binary) x.note = 'Only the file mode changed.';
  }
  return files;
}
// Cuts the lines to what the window should draw at once: perFile lines of a file, `total` lines overall; a file beyond the
// total comes without lines (lazy: the window asks for it when it is opened).
function limit(files, { perFile = LIMITS.perFile, total = LIMITS.total, full = false } = {}) {
  let left = full ? Infinity : total;
  for (const f of files) {
    const n = f.hunks.reduce((s, h) => s + h.lines.length, 0); f.lineCount = n;
    if (full) continue;
    if (left <= 0 && n) { f.hunks = []; f.lazy = true; continue; }
    const cap = Math.min(perFile, left);
    if (n > cap) {
      let keep = cap; const out = [];
      for (const h of f.hunks) { if (keep <= 0) break; const lines = h.lines.slice(0, keep); keep -= lines.length; out.push({ ...h, lines }); }
      f.hunks = out; f.cut = n - cap; left -= cap;
    } else left -= n;
  }
  return files;
}

// A file that is not in git yet, read from the disk as an all-new file.
function readUntracked(top, rel, { full = false } = {}) {
  const abs = path.join(top, rel); let st;
  try { st = fs.lstatSync(abs); } catch { return { path: rel, status: 'A', untracked: true, add: 0, del: 0, hunks: [], note: 'The file is gone.' }; }
  const base = { path: rel, status: 'A', untracked: true, binary: false, add: 0, del: 0, hunks: [] };
  if (st.isSymbolicLink()) return { ...base, note: 'A link to another file.' };
  if (st.isDirectory()) return { ...base, note: 'A folder with a git repository of its own inside.' };
  const cap = full ? LIMITS.untrackedBytes * 8 : LIMITS.untrackedBytes;
  let buf; try { const fd = fs.openSync(abs, 'r'); try { buf = Buffer.alloc(Math.min(st.size, cap)); fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); } } catch { return { ...base, note: 'This file could not be read.' }; }
  if (buf.subarray(0, 8000).includes(0)) return { ...base, binary: true, size: st.size };
  let text = buf.toString('utf8'); const clipped = st.size > buf.length;
  if (clipped) text = text.slice(0, text.lastIndexOf('\n') + 1);
  const rows = text.split('\n'); const noEol = !text.endsWith('\n') && text.length > 0; if (text.endsWith('\n') || !text) rows.pop();
  const lines = rows.map((t, i) => ['+', null, i + 1, t]);
  if (noEol && !clipped) lines.push(['\\', null, null, 'No newline at end of file']);
  const n = rows.length;
  return { ...base, add: n, hunks: n ? [{ h: `@@ -0,0 +1,${n} @@`, ctx: '', lines }] : [], ...(clipped ? { note: 'This new file is large: only its first part is shown.' } : {}), size: st.size };
}
async function untrackedList(top, paths) {
  const a = ['ls-files', '--others', '--exclude-standard', '-z']; if (paths && paths.length) a.push('--', ...paths);
  const r = await git(a, { cwd: top, ms: 30000 });
  return r.code === 0 ? r.out.split('\0').filter(Boolean) : [];
}

// ---------- the three views ----------
// info: repoInfo(cwd) when it is 'ok'. Options: { base } for 'branch' (a worktree chat's recorded base), { files } for 'last' (paths
// from the chat's Edit/Write steps), { full } to skip the line limits.
async function view(cwd, which, opts = {}) {
  const info = opts.info || await repoInfo(cwd);
  if (info.state !== 'ok') return { ok: false, state: info.state, message: info.message };
  const top = info.top; const out = { ok: true, view: which, repo: summary(info), files: [], note: '' };
  let against = info.hasCommits ? 'HEAD' : EMPTY_TREE; let paths = null;
  if (which === 'last' && opts.exact && opts.exact.from && opts.exact.to) return exactView(top, out, opts); // checkpoints (Dec 18, 2026)
  if (which === 'branch') {
    const b = await branchBase(info, opts.base);
    out.note = b.note; out.base = b.base;
    if (!b.base) return out;
    against = b.base;
  } else if (which === 'last') {
    const norm = normalizeEdited(top, cwd, opts.files || []);
    out.outside = norm.outside; paths = norm.inside;
    out.note = 'The files the last reply edited, with their changes as they are now. Exact snapshots of each reply come later.';
    if (!paths.length) { out.note = norm.outside.length ? `The last reply only edited files outside this project (${norm.outside.length}).` : 'The last reply did not edit any files.'; return out; }
  }
  const args = ['diff', '--no-color', '--no-ext-diff', '-M', '-U3', against]; if (paths) args.push('--', ...paths);
  const d = await git(args, { cwd: top, maxBytes: LIMITS.diffBytes });
  if (d.missing) return { ok: false, state: 'no-git', message: MISSING };
  if (d.code !== 0 && !d.capped) return { ok: false, state: 'error', message: plain(d.err) };
  const files = parseDiff(d.out); if (d.capped) out.note = (out.note ? out.note + ' ' : '') + 'This change is very large: only the first part of it is shown.';
  // new files that git does not track yet (the Uncommitted view and the others show them too)
  const seen = new Set(files.map((f) => f.path)); const ut = await untrackedList(top, paths);
  const extra = ut.filter((p) => !seen.has(p));
  for (const rel of extra.slice(0, LIMITS.untracked)) files.push(readUntracked(top, rel, { full: !!opts.full }));
  if (extra.length > LIMITS.untracked) out.moreUntracked = extra.length - LIMITS.untracked;
  if (paths) { // the last reply's files that show no change now
    const have = new Set(files.map((f) => f.path));
    for (const p of paths) if (!have.has(p)) files.push({ path: p, status: fs.existsSync(path.join(top, p)) ? 'same' : 'gone', add: 0, del: 0, hunks: [], note: fs.existsSync(path.join(top, p)) ? 'No uncommitted change: it matches the last commit now (perhaps it was committed, or the edit was undone).' : 'This file does not exist any more.' });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  out.truncatedFiles = Math.max(0, files.length - LIMITS.maxFiles);
  out.files = limit(files.slice(0, LIMITS.maxFiles), { full: !!opts.full });
  out.stats = { files: files.length, add: files.reduce((s, f) => s + f.add, 0), del: files.reduce((s, f) => s + f.del, 0) };
  return out;
}
// "Last reply", exact (Dec 18, 2026): the saved copy of the folder from just before your last message against the folder now
// (src/checkpoints.js). `exact` is { from: the checkpoint's commit, to: the folder now as a tree, at: when it was saved }.
// Both sides are saved trees, so new files, removed files and renames are all in it, and nothing else is.
async function exactView(top, out, opts) {
  const d = await git(['diff', '--no-color', '--no-ext-diff', '-M', '-U3', opts.exact.from, opts.exact.to], { cwd: top, maxBytes: LIMITS.diffBytes });
  if (d.missing) return { ok: false, state: 'no-git', message: MISSING };
  if (d.code !== 0 && !d.capped) return { ok: false, state: 'error', message: plain(d.err) };
  const files = parseDiff(d.out);
  out.exact = { at: opts.exact.at || 0 };
  out.note = opts.exact.note || 'Exact: compared with the copy saved just before your last message.';
  if (d.capped) out.note += ' This change is very large: only the first part of it is shown.';
  if (!files.length) out.note = 'Nothing in this folder has changed since the copy saved just before your last message.';
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  out.truncatedFiles = Math.max(0, files.length - LIMITS.maxFiles);
  out.files = limit(files.slice(0, LIMITS.maxFiles), { full: !!opts.full });
  out.stats = { files: files.length, add: files.reduce((s, f) => s + f.add, 0), del: files.reduce((s, f) => s + f.del, 0) };
  return out;
}
const summary = (i) => ({ branch: i.branch, detached: i.detached, hasCommits: i.hasCommits, upstream: i.upstream, ahead: i.ahead, behind: i.behind, onDefault: i.onDefault, defaultBranch: i.defaultBranch, top: i.top });

// One file in full: "show all", and a file the window did not get lines for.
async function fileView(cwd, which, rel, opts = {}) {
  const info = opts.info || await repoInfo(cwd);
  if (info.state !== 'ok') return { ok: false, state: info.state, message: info.message };
  const top = info.top; rel = String(rel || '');
  if (!rel || path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) return { ok: false, state: 'error', message: 'That is not a file of this project.' };
  let against = info.hasCommits ? 'HEAD' : EMPTY_TREE;
  if (which === 'branch') { const b = await branchBase(info, opts.base); if (!b.base) return { ok: false, state: 'error', message: b.note }; against = b.base; }
  const names = [rel]; if (opts.oldPath && opts.oldPath !== rel) names.push(String(opts.oldPath));
  const ex = which === 'last' && opts.exact && opts.exact.from && opts.exact.to ? opts.exact : null; // the exact "Last reply" (checkpoints)
  const d = await git(['diff', '--no-color', '--no-ext-diff', '-M', '-U3', ...(ex ? [ex.from, ex.to] : [against]), '--', ...names], { cwd: top, maxBytes: LIMITS.diffBytes });
  if (d.code !== 0 && !d.capped) return { ok: false, state: 'error', message: plain(d.err) };
  let f = parseDiff(d.out).find((x) => x.path === rel);
  if (!f && !ex && (await untrackedList(top, [rel])).includes(rel)) f = readUntracked(top, rel, { full: true });
  if (!f) return { ok: true, file: { path: rel, status: 'same', add: 0, del: 0, hunks: [], note: 'No change to show.' } };
  if (f.hunks) { const n = f.hunks.reduce((s, h) => s + h.lines.length, 0); f.lineCount = n; if (n > LIMITS.full) { let keep = LIMITS.full; f.hunks = f.hunks.map((h) => { const lines = h.lines.slice(0, Math.max(0, keep)); keep -= lines.length; return { ...h, lines }; }).filter((h) => h.lines.length); f.cut = n - LIMITS.full; } }
  return { ok: true, file: f };
}
// Edited paths (as the chat's steps name them: absolute, or relative to its folder) -> paths inside the repository.
function normalizeEdited(top, cwd, files) {
  const inside = []; const outside = []; const seen = new Set();
  for (const raw of files) {
    const p = String(raw || '').trim(); if (!p) continue;
    const abs = path.resolve(cwd || top, p); const rel = path.relative(top, abs);
    const key = rel.replace(/\\/g, '/');
    if (seen.has(key)) continue; seen.add(key);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) outside.push(p); else inside.push(key);
  }
  return { inside, outside };
}

// The header badge: how many files the working tree changes (the same files as the Uncommitted view).
// Asked often for the open chat, so it starts git once or twice, not eight times (Dec 22, 2026): one `git status` gives the branch, its
// upstream, ahead and behind, and the files; the lines are only asked for when a file git knows has changed; where the project's top
// folder is and what its main branch is are remembered for a while.
const topSeen = new Map(); const defSeen = new Map(); const TOP_MS = 60 * 1000; const DEF_MS = 5 * 60 * 1000;
async function topOf(cwd) { // the project's top folder, '' when there is none
  const t = topSeen.get(cwd); if (t && Date.now() - t.at < TOP_MS && fs.existsSync(path.join(t.top, '.git'))) return t.top;
  if (!cwd || !fs.existsSync(cwd)) return ''; const r = await git(['rev-parse', '--show-toplevel'], { cwd, ms: 15000 }); if (r.code !== 0 || !r.out.trim()) return '';
  const top = path.normalize(r.out.trim()); if (topSeen.size > 200) topSeen.clear(); topSeen.set(cwd, { top, at: Date.now() }); return top;
}
async function quickInfo(cwd) { // { info, parts } or null: then the full way (repoInfo) says what is the matter
  const top = await topOf(cwd); if (!top) return null;
  const r = await git(['status', '--porcelain=v2', '--branch', '--ahead-behind', '-z', '-uall'], { cwd: top, ms: 20000, maxBytes: 8 * 1024 * 1024 }); if (r.code !== 0 && !r.capped) { topSeen.delete(cwd); return null; }
  const parts = r.out.split('\0'); if (r.capped) parts.pop(); const head = {}; while (parts.length && parts[0].startsWith('# ')) { const m = /^# (\S+) (.*)$/s.exec(parts.shift()); if (m) head[m[1]] = m[2]; }
  const ab = /^\+(\d+) -(\d+)$/.exec(head['branch.ab'] || ''); if (!head['branch.oid'] || !head['branch.head'] || (head['branch.upstream'] && !ab)) return null; // an upstream that is gone, no commit yet: the full way
  let def = defSeen.get(top); if (!def || Date.now() - def.at > DEF_MS) { def = { ...(await defaultBranch(top)), at: Date.now() }; if (defSeen.size > 200) defSeen.clear(); defSeen.set(top, def); }
  const detached = head['branch.head'] === '(detached)'; const branch = detached ? '' : head['branch.head']; const hasCommits = head['branch.oid'] !== '(initial)';
  return { parts: parts.filter(Boolean), info: { state: 'ok', top, branch, detached, hasCommits, upstream: ab ? head['branch.upstream'] : '', ahead: ab ? Number(ab[1]) : 0, behind: ab ? Number(ab[2]) : 0, defaultBranch: def.name, onDefault: !!branch && (branch === def.name || branch === 'main' || branch === 'master') } };
}
async function countChanges(cwd) {
  const quick = await quickInfo(cwd); const info = quick ? quick.info : await repoInfo(cwd);
  if (info.state !== 'ok') return { repo: false, state: info.state };
  let n = 0; let known = 0; const untracked = [];
  if (quick) for (let i = 0; i < quick.parts.length; i++) { const p = quick.parts[i]; n += 1; if (p.startsWith('? ')) untracked.push(p.slice(2)); else known += 1; if (p.startsWith('2 ')) i += 1; } // a rename carries its old name as the next field
  else {
    const r = await git(['status', '--porcelain', '-z', '-uall'], { cwd: info.top, ms: 20000, maxBytes: 4 * 1024 * 1024 });
    if (r.code !== 0 && !r.capped) return { repo: true, files: 0, error: plain(r.err), ...summary(info) };
    const parts = r.out.split('\0').filter(Boolean);
    for (let i = 0; i < parts.length; i++) { n += 1; if (parts[i].startsWith('?? ')) untracked.push(parts[i].slice(3)); else known += 1; if (/^[RC]/.test(parts[i])) i += 1; }
  }
  // The lines too (Dec 21, 2026: the clean layout's header shows +n -n), added up exactly as the Uncommitted view does:
  // git's own count against HEAD (renames found the same way, a binary file adds none), and new files read as the view reads them.
  let add = 0; let del = 0;
  const ns = known ? await git(['diff', '--numstat', '-M', '-z', info.hasCommits ? 'HEAD' : EMPTY_TREE], { cwd: info.top, ms: 20000, maxBytes: 4 * 1024 * 1024 }) : null;
  if (ns && (ns.code === 0 || ns.capped)) {
    const f = ns.out.split('\0');
    for (let i = 0; i < f.length; i++) {
      const m = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(f[i]); if (!m) continue;
      if (m[1] !== '-') add += Number(m[1]); if (m[2] !== '-') del += Number(m[2]);
      if (m[3] === '') i += 2; // a rename: its old and new names follow as two fields
    }
  }
  for (const rel of untracked.slice(0, LIMITS.untracked)) add += untrackedAdd(info.top, rel);
  return { repo: true, files: n, fresh: untracked.length, add, del, ...summary(info) };
}
// The badge asks every 6 s, so a new file is read again only when its size or times changed (up to 300 files of 1 MB each otherwise).
const untrackedSeen = new Map();
function untrackedAdd(top, rel) {
  const abs = path.join(top, rel); let st;
  try { st = fs.lstatSync(abs); } catch { untrackedSeen.delete(abs); return 0; }
  const k = `${st.size}:${st.mtimeMs}:${st.ctimeMs}:${st.ino}`; const hit = untrackedSeen.get(abs);
  if (hit && hit.k === k) return hit.add;
  const add = readUntracked(top, rel).add;
  if (untrackedSeen.size >= 5000) untrackedSeen.clear();
  untrackedSeen.set(abs, { k, add }); return add;
}

// ---------- commit and push ----------
const isProtected = (info) => info.onDefault;
const needsMain = (info) => ({ needsConfirm: 'main', branch: info.branch, message: `You are on ${info.branch}, the project's main branch. Commits and pushes there go straight to the main line. Do it anyway?` });
// Commits everything, or only `files` (paths; for a rename, also its old path is taken). { ok, sha, subject, branch, count } or { error } or { needsConfirm }.
async function commit(cwd, { message, files, confirmMain } = {}) {
  const info = await repoInfo(cwd);
  if (info.state !== 'ok') return { error: info.message };
  const msg = String(message || '').replace(/\r\n/g, '\n').trim();
  if (!msg) return { error: 'Write a commit message first.' };
  if (isProtected(info) && !confirmMain) return needsMain(info);
  if (info.detached) return { error: 'This folder is not on a branch (a detached HEAD). Switch to a branch first.' };
  const top = info.top; const picked = Array.isArray(files) && files.length ? [...new Set(files.map(String))] : null;
  if (picked && picked.some((p) => !p || path.isAbsolute(p) || p.split(/[\\/]/).includes('..'))) return { error: 'One of the files is not part of this project.' };
  let add = await git(picked ? ['add', '-A', '--', ...picked] : ['add', '-A'], { cwd: top });
  if (add.missing) return { error: MISSING };
  if (add.code !== 0 && picked && /did not match any files/.test(add.err)) { // a rename's old path is already staged away: add the others one by one
    add = { code: 0, err: '' };
    for (const p of picked) { const one = await git(['add', '-A', '--', p], { cwd: top }); if (one.code !== 0 && !/did not match any files/.test(one.err)) { add = one; break; } }
  }
  if (add.code !== 0) return { error: plain(add.err) };
  const stage = await git(['diff', '--cached', '--name-only', '-z', ...(picked ? ['--', ...picked] : [])], { cwd: top });
  const count = stage.out.split('\0').filter(Boolean).length;
  if (!count) return { error: 'There is nothing to commit' + (picked ? ' in the files you ticked.' : '.') };
  // `-- <files>` with --only commits just those files, even when other changes are staged
  const c = await git(['commit', '-F', '-', ...(picked ? ['--only', '--', ...picked] : [])], { cwd: top, input: msg + '\n', ms: 120000 });
  if (c.code !== 0) return { error: plain(c.err + '\n' + c.out) };
  const head = await git(['rev-parse', '--short', 'HEAD'], { cwd: top });
  return { ok: true, sha: head.out.trim(), subject: msg.split('\n')[0], branch: info.branch, count };
}
// git push -u origin <branch>. Never forces. { ok, branch, output } or { error } or { needsConfirm }.
async function push(cwd, { confirmMain } = {}) {
  const info = await repoInfo(cwd);
  if (info.state !== 'ok') return { error: info.message };
  if (info.detached) return { error: 'This folder is not on a branch (a detached HEAD), so there is nothing to push.' };
  if (!info.hasCommits) return { error: 'This project has no commits yet, so there is nothing to push.' };
  if (isProtected(info) && !confirmMain) return needsMain(info);
  const r = await git(['push', '-u', 'origin', info.branch], { cwd: info.top, ms: 180000 });
  if (r.missing) return { error: MISSING };
  if (r.code !== 0) return { error: plain(r.err || r.out) };
  return { ok: true, branch: info.branch, output: (r.err + '\n' + r.out).trim().split('\n').slice(-6).join('\n') };
}

// The diff as plain text for "Write it for me" ('commit': what is not committed; 'branch': since the branch started, with its
// commit subjects). Cut to `max` characters. { text, files } or { error }.
async function diffText(cwd, kind, { base, max = 24000 } = {}) {
  const info = await repoInfo(cwd);
  if (info.state !== 'ok') return { error: info.message };
  const top = info.top; let against = info.hasCommits ? 'HEAD' : EMPTY_TREE; let log = '';
  if (kind === 'branch') {
    const b = await branchBase(info, base);
    if (b.base) { against = b.base; const l = await git(['log', '--format=- %s', b.base + '..HEAD'], { cwd: top, ms: 30000 }); log = l.out.trim(); }
  }
  const stat = await git(['diff', '--no-color', '--no-ext-diff', '-M', '--stat', against], { cwd: top, maxBytes: 1024 * 1024 });
  const d = await git(['diff', '--no-color', '--no-ext-diff', '-M', '-U2', against], { cwd: top, maxBytes: 2 * 1024 * 1024 });
  const ut = kind === 'branch' ? [] : (await untrackedList(top)).slice(0, 50);
  let text = (log ? 'Commits on this branch:\n' + log + '\n\n' : '') + stat.out.trim() + '\n\n' + d.out;
  if (ut.length) text += '\n\nNew files not in git yet: ' + ut.join(', ');
  if (text.length > max) text = text.slice(0, max) + '\n... (the rest of the diff was cut)';
  if (!d.out.trim() && !ut.length && !log) return { error: 'There are no changes to describe.' };
  return { text, branch: info.branch };
}

module.exports = { topOf, run, git, repoInfo, defaultBranch, branchBase, parseDiff, limit, view, fileView, normalizeEdited, countChanges, commit, push, diffText, plain, readUntracked, EMPTY_TREE, LIMITS, MISSING };
