// One git worktree per chat (Dec 18, 2026; ideas from Conductor, Paradev, T3 Code and Vibe Kanban). A new chat that is
// started with "Own worktree" on gets its own folder and branch, so chats working on the same project never overwrite
// each other's files. The folder goes in <repo>/.claude/worktrees/<slug>, the same place Claude Code's own worktrees go,
// and the branch is tm/<slug>. No Electron here: the hub calls these, and the tests call them on temporary repositories.
//
//   gitTop(dir)            the repository a folder is in (a plain walk up, no git call), or null
//   slugFor(text, id)      "fix-the-login-bug-3f2a91"
//   create(dir, text)      the worktree + branch, or { error } in plain words
//   findSetup(dirs)        the project's setup script (.tasmeer/setup.ps1 | .cmd | .sh), or null
//   runSetup(...)          runs it in the new worktree; { ran, ok, output }
//   allocPorts(used)       a block of 10 free ports: the first number
//   remove(path, ...)      safety copy to a hidden ref, junctions and symlinks unlinked, worktree removed, branch kept
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');

const IDENT = { GIT_AUTHOR_NAME: 'Tasmeer Multi', GIT_AUTHOR_EMAIL: 'tasmeer-multi@localhost', GIT_COMMITTER_NAME: 'Tasmeer Multi', GIT_COMMITTER_EMAIL: 'tasmeer-multi@localhost' };
const SETUP_MS = 10 * 60 * 1000;

// Runs git; never throws. { code, out, err, missing }.
function git(args, { cwd, env, input, ms = 120000 } = {}) {
  return new Promise((resolve) => {
    let out = ''; let err = ''; let done = false;
    const fin = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    let child;
    try { child = spawn('git', args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...(env || {}) }, windowsHide: true }); }
    catch (e) { return resolve({ code: -1, out: '', err: String(e && e.message || e), missing: e && e.code === 'ENOENT' }); }
    const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } fin({ code: -1, out, err: err + '\ngit took too long', missing: false }); }, ms);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => fin({ code: -1, out, err: String(e && e.message || e), missing: !!e && e.code === 'ENOENT' }));
    child.on('close', (code) => fin({ code, out: out.trim(), err: err.trim(), missing: false }));
    if (input != null) { child.stdin.on('error', () => {}); child.stdin.end(input); } else child.stdin.end();
  });
}
const MISSING = 'Git is not installed on this computer (or it is not on the PATH), so a worktree cannot be made. Install Git for Windows, then try again, or turn "Own worktree" off.';

// The repository a folder is in: a plain walk up looking for a ".git" folder or file (a worktree has a file).
function gitTop(dir) {
  let d = path.resolve(String(dir || ''));
  for (let i = 0; i < 64; i++) {
    try { if (fs.existsSync(path.join(d, '.git'))) return d; } catch { /* not readable */ }
    const up = path.dirname(d); if (up === d) return null; d = up;
  }
  return null;
}
// The main folder of a project even when `dir` is one of its worktrees (.claude/worktrees/<name>).
function mainOf(dir) {
  const m = String(dir || '').match(/^(.*?)[\\/]\.(claude|codex|orca)[\\/]worktrees[\\/]/i);
  return m ? path.resolve(m[1]) : path.resolve(String(dir || ''));
}

// "Fix the login bug, please" + id -> fix-the-login-bug-please-3f2a91 (the first few words, then a short id).
function slugFor(text, id) {
  const words = String(text || '').split(/\s+Attached files? \(open from these paths\):/)[0].toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 4);
  const base = words.join('-').slice(0, 32).replace(/-+$/, '') || 'chat';
  return base + '-' + String(id || crypto.randomBytes(3).toString('hex')).replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
}

// git's own words, in ours
function plain(err, ctx = {}) {
  const e = String(err || '');
  if (/not a git repository/i.test(e)) return 'This folder is not a git repository, so it cannot have its own worktree. Turn "Own worktree" off, or run "git init" in the folder first.';
  if (/already exists/i.test(e) && /branch/i.test(e)) return `The branch ${ctx.branch || ''} already exists in this project. Pick another message, or delete that branch, then try again.`.replace('  ', ' ');
  if (/already exists/i.test(e)) return 'The worktree folder already exists. Try the message again.';
  if (/invalid reference|unknown revision|does not have any commits|ambiguous argument 'HEAD'|bad revision/i.test(e)) return 'This repository has no commits yet, so there is nothing to start a worktree from. Make a first commit, or turn "Own worktree" off.';
  if (/index\.lock|unable to create .*lock|another git process/i.test(e)) return 'Another git command is running in this project right now (it left a lock file). Wait a moment and try again.';
  if (/local changes|would be overwritten|untracked working tree files|dirty|contains modified or untracked/i.test(e)) return 'The folder has changes that git will not remove without asking. Save or discard them, then try again.';
  if (/Permission denied|Access is denied|EBUSY|being used by another process|Device or resource busy|Directory not empty/i.test(e)) return 'Something still has the worktree folder open (a terminal, an editor or a running program). Close it and try again. Nothing was lost.';
  return 'Git said: ' + e.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3).join(' ').slice(0, 300);
}

async function repoInfo(dir) {
  const top = gitTop(dir);
  if (!top) return { error: plain('not a git repository') };
  const r = await git(['rev-parse', '--show-toplevel'], { cwd: top });
  if (r.missing) return { error: MISSING };
  if (r.code !== 0) return { error: plain(r.err) };
  return { repo: mainOf(path.normalize(r.out)) };
}

// Makes the worktree and its branch from the repository's current HEAD. { path, branch, slug, repo, note } or { error }.
async function create(dir, text, { id } = {}) {
  const info = await repoInfo(dir);
  if (info.error) return info;
  const repo = info.repo;
  const head = await git(['rev-parse', '--verify', 'HEAD'], { cwd: repo });
  if (head.missing) return { error: MISSING };
  if (head.code !== 0) return { error: plain('invalid reference: HEAD') };
  const slug = slugFor(text, id); const branch = 'tm/' + slug;
  const wt = path.join(repo, '.claude', 'worktrees', slug);
  if ((await git(['show-ref', '--verify', '--quiet', 'refs/heads/' + branch], { cwd: repo })).code === 0) return { error: plain('a branch named ' + branch + ' already exists', { branch }) };
  if (fs.existsSync(wt)) return { error: plain('already exists') };
  const dirty = (await git(['status', '--porcelain'], { cwd: repo })).out;
  fs.mkdirSync(path.dirname(wt), { recursive: true });
  const add = await git(['worktree', 'add', wt, '-b', branch], { cwd: repo });
  if (add.missing) return { error: MISSING };
  if (add.code !== 0) return { error: plain(add.err, { branch }) };
  await ensureIgnored(repo, wt);
  return { path: wt, branch, slug, repo, base: head.out,
    note: dirty ? 'Your project has changes that are not committed yet. The worktree starts from the last commit, so it does not have them.' : '' };
}
// The worktree folder must not show up in the project's own git status: when git does not ignore it already, it goes in
// .git/info/exclude (a private ignore list: nothing to commit, nothing in anyone else's clone).
async function ensureIgnored(repo, wt) {
  if ((await git(['check-ignore', '-q', wt], { cwd: repo })).code === 0) return false;
  const p = await git(['rev-parse', '--git-path', 'info/exclude'], { cwd: repo });
  if (p.code !== 0 || !p.out) return false;
  const file = path.resolve(repo, p.out);
  let cur = ''; try { cur = fs.readFileSync(file, 'utf8'); } catch { /* none yet */ }
  if (!/^\/?\.claude\/worktrees\/?\s*$/m.test(cur)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, (cur && !cur.endsWith('\n') ? '\n' : '') + '/.claude/worktrees/\n');
  }
  return true;
}

// ---------- setup script ----------
const SETUP = process.platform === 'win32' ? ['setup.ps1', 'setup.cmd'] : ['setup.sh'];
function findSetup(dirs) {
  for (const d of dirs.filter(Boolean)) for (const f of SETUP) { const p = path.join(d, '.tasmeer', f); try { if (fs.statSync(p).isFile()) return { file: p, name: f }; } catch { /* none */ } }
  return null;
}
// Runs the project's setup script inside the new worktree. { ran: false } when there is none. A failure keeps the end of its output.
function runSetup(wt, { repo, env = {}, ms = SETUP_MS } = {}) {
  const s = findSetup([wt, repo]);
  if (!s) return Promise.resolve({ ran: false, ok: true, output: '' });
  const [exe, args] = /\.ps1$/.test(s.name) ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', s.file]]
    : /\.cmd$/.test(s.name) ? ['cmd.exe', ['/d', '/c', s.file]] : ['bash', [s.file]];
  return new Promise((resolve) => {
    let out = ''; let done = false;
    const fin = (r) => { if (!done) { done = true; clearTimeout(timer); resolve({ ran: true, script: s.name, ...r, output: tail(out) }); } };
    let child;
    try { child = spawn(exe, args, { cwd: wt, env: { ...process.env, ...env, TM_WORKTREE: wt, TM_REPO: repo || '' }, windowsHide: true }); }
    catch (e) { return fin({ ok: false, reason: 'Could not start the setup script: ' + (e && e.message || e) }); }
    const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } fin({ ok: false, reason: 'The setup script ran for more than ' + Math.round(ms / 60000) + ' minutes and was stopped.' }); }, ms);
    child.stdout.on('data', (d) => { out += d; if (out.length > 200000) out = out.slice(-100000); });
    child.stderr.on('data', (d) => { out += d; if (out.length > 200000) out = out.slice(-100000); });
    child.stdin.on('error', () => {}); child.stdin.end();
    child.on('error', (e) => fin({ ok: false, reason: 'Could not start the setup script: ' + (e && e.message || e) }));
    child.on('close', (code) => fin(code === 0 ? { ok: true } : { ok: false, reason: `The setup script (${s.name}) failed with exit code ${code}.` }));
  });
}
const tail = (s) => { s = String(s || '').replace(/\r/g, '').trim(); const l = s.split('\n'); return (l.length > 30 ? l.slice(-30) : l).join('\n').slice(-3000); };

// ---------- ports ----------
// A block of 10 free ports for one worktree (its dev server, its test server ...): the first is TM_PORT_BASE.
const PORT_FROM = 5100; const PORT_TO = 9000; const BLOCK = 10;
const portFree = (p) => new Promise((resolve) => {
  const s = net.createServer(); s.unref();
  s.once('error', () => resolve(false));
  s.listen({ port: p, host: '127.0.0.1', exclusive: true }, () => s.close(() => resolve(true)));
});
async function allocPorts(used = [], { isFree = portFree, from = PORT_FROM } = {}) {
  const taken = new Set(used.map(Number));
  for (let base = from; base + BLOCK <= PORT_TO; base += BLOCK) {
    if (taken.has(base)) continue;
    let ok = true; for (let i = 0; i < BLOCK && ok; i++) ok = await isFree(base + i);
    if (ok) return base;
  }
  return 0;
}

// ---------- removal ----------
// `git worktree remove` FOLLOWS junctions and symlinks and would delete what they point at (a linked node_modules, say). So every
// link inside the worktree is unlinked first: the link only, never its target. Node reports a junction as a symbolic link.
function unlinkLinks(dir) {
  let n = 0; const stack = [dir];
  while (stack.length) {
    const d = stack.pop(); let names = [];
    try { names = fs.readdirSync(d); } catch { continue; }
    for (const name of names) {
      if (d === dir && name === '.git') continue;
      const p = path.join(d, name); let st;
      try { st = fs.lstatSync(p); } catch { continue; }
      if (st.isSymbolicLink()) {
        try { fs.unlinkSync(p); n++; } catch { try { fs.rmdirSync(p); n++; } catch { /* left: the caller checks */ } }
      } else if (st.isDirectory()) stack.push(p);
    }
  }
  return n;
}
const hasLink = (dir) => { const stack = [dir]; while (stack.length) { const d = stack.pop(); let names = []; try { names = fs.readdirSync(d); } catch { continue; } for (const name of names) { if (d === dir && name === '.git') continue; const p = path.join(d, name); let st; try { st = fs.lstatSync(p); } catch { continue; } if (st.isSymbolicLink()) return true; if (st.isDirectory()) stack.push(p); } } return false; };

// A commit holding everything not committed in the worktree (a stash-shaped commit, so `git stash apply <sha>` brings it
// back): `git stash create` when only tracked files changed, a copy through a throw-away index when new files are there too.
async function snapshot(wt) {
  const head = await git(['rev-parse', 'HEAD'], { cwd: wt });
  if (head.code !== 0) return { error: plain(head.err) };
  const st = await git(['status', '--porcelain'], { cwd: wt });
  if (st.code !== 0) return { error: plain(st.err) };
  if (!st.out) return { sha: head.out, dirty: false };
  const untracked = (await git(['ls-files', '-z', '--others', '--exclude-standard'], { cwd: wt })).out.split('\0').filter(Boolean)
    .filter((f) => { try { return !fs.lstatSync(path.join(wt, f)).isSymbolicLink(); } catch { return false; } });
  if (!untracked.length) {
    const c = await git(['stash', 'create', 'Tasmeer Multi: before removing the worktree'], { cwd: wt, env: IDENT });
    if (c.code === 0 && c.out) return { sha: c.out, dirty: true };
    if (c.code !== 0) return { error: plain(c.err) };
    return { sha: head.out, dirty: false };
  }
  const idx = path.join(os.tmpdir(), 'tm-idx-' + crypto.randomBytes(5).toString('hex'));
  const env = { ...IDENT, GIT_INDEX_FILE: idx };
  try {
    const i0 = await git(['write-tree'], { cwd: wt }); // what is staged now
    let iTree = i0.code === 0 ? i0.out : '';
    if (!iTree) iTree = (await git(['rev-parse', 'HEAD^{tree}'], { cwd: wt })).out;
    const iCommit = await git(['commit-tree', iTree, '-p', head.out, '-m', 'index on the worktree'], { cwd: wt, env: IDENT });
    if (iCommit.code !== 0) return { error: plain(iCommit.err) };
    const r1 = await git(['read-tree', 'HEAD'], { cwd: wt, env });
    const r2 = await git(['add', '-u'], { cwd: wt, env });
    const r3 = await git(['add', '-f', '--pathspec-from-file=-', '--pathspec-file-nul'], { cwd: wt, env, input: untracked.join('\0') });
    if (r1.code !== 0 || r2.code !== 0 || r3.code !== 0) return { error: plain(r1.err || r2.err || r3.err) };
    const wTree = await git(['write-tree'], { cwd: wt, env });
    if (wTree.code !== 0) return { error: plain(wTree.err) };
    const w = await git(['commit-tree', wTree.out, '-p', head.out, '-p', iCommit.out, '-m', 'Tasmeer Multi: before removing the worktree'], { cwd: wt, env: IDENT });
    if (w.code !== 0) return { error: plain(w.err) };
    return { sha: w.out, dirty: true, untracked: untracked.length };
  } finally { try { fs.unlinkSync(idx); } catch { /* none */ } }
}

// Removes a worktree safely. { ok, ref, sha, dirty, branch, links } or { error } (nothing deleted when the safety copy fails).
async function remove(wt, { repo, slug } = {}) {
  if (!fs.existsSync(wt)) return { error: 'The worktree folder is already gone.' };
  repo = repo || gitTop(wt);
  const br = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: wt });
  if (br.missing) return { error: MISSING };
  const snap = await snapshot(wt);
  if (snap.error) return { error: 'The safety copy of the changes could not be saved, so nothing was removed. ' + snap.error };
  slug = slug || path.basename(wt);
  let ref = 'refs/tasmeer/removed/' + slug;
  if ((await git(['show-ref', '--verify', '--quiet', ref], { cwd: repo })).code === 0) ref += '-' + Date.now().toString(36);
  const up = await git(['update-ref', ref, snap.sha], { cwd: repo });
  if (up.code !== 0) return { error: 'The safety copy of the changes could not be saved, so nothing was removed. ' + plain(up.err) };
  const links = unlinkLinks(wt);
  if (hasLink(wt)) return { error: 'A link inside the worktree could not be unlinked, so nothing else was removed (removing it could delete what it points to). Your safety copy is kept at ' + ref + '.', ref, sha: snap.sha };
  let rm = await git(['worktree', 'remove', '--force', wt], { cwd: repo });
  if (rm.code !== 0 && /locked/i.test(rm.err)) rm = await git(['worktree', 'remove', '--force', '--force', wt], { cwd: repo });
  if (rm.code !== 0) return { error: plain(rm.err) + ' Your safety copy is kept at ' + ref + '.', ref, sha: snap.sha };
  await git(['worktree', 'prune'], { cwd: repo });
  return { ok: true, ref, sha: snap.sha, dirty: snap.dirty, branch: br.out, links };
}
// How a gone worktree comes back, in the words shown to the person
const bringBack = (rec) => `git worktree add "${rec.path}" ${rec.branch}`;

module.exports = { gitTop, mainOf, slugFor, create, findSetup, runSetup, allocPorts, portFree, remove, unlinkLinks, snapshot, bringBack, plain, git, MISSING, BLOCK };
