// A worktree for each chat (Dec 18, 2026): the git work, on temporary repositories (git is on this PC and on CI's Linux).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const W = require('../src/worktrees');

const IDENT = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];
const g = (cwd, ...a) => execFileSync('git', [...IDENT, ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();
function tmp(p) { return fs.mkdtempSync(path.join(os.tmpdir(), 'tm-wt-' + p + '-')); }
function repo() {
  const d = tmp('repo');
  g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'core.autocrlf', 'false'); fs.writeFileSync(path.join(d, 'a.txt'), 'one\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'first');
  return d;
}
const clean = (...d) => { for (const x of d) try { fs.rmSync(x, { recursive: true, force: true }); } catch { /* best effort */ } };

test('slugFor: the first few words and a short id, plain letters only', () => {
  assert.equal(W.slugFor('Fix the login bug, please! It breaks.', 'ab12cd'), 'fix-the-login-bug-ab12cd');
  assert.equal(W.slugFor('   ', 'x1'), 'chat-x1');
  assert.equal(W.slugFor('Ünïcode / path\\chars *?', 'q9'), 'unicode-path-chars-q9');
  assert.match(W.slugFor('hello'), /^hello-[0-9a-f]{6}$/);
  assert.equal(W.slugFor('Do it\n\nAttached file (open from these paths):\n- C:\\x.png', 'z'), 'do-it-z');
});

test('create: a fresh worktree and branch from HEAD in .claude/worktrees, hidden from git status', async () => {
  const d = repo();
  try {
    const r = await W.create(d, 'Add a dark mode switch now', { id: 'aa11bb' });
    assert.ok(!r.error, r.error);
    assert.equal(r.slug, 'add-a-dark-mode-aa11bb'); assert.equal(r.branch, 'tm/add-a-dark-mode-aa11bb');
    assert.equal(path.normalize(r.path), path.join(path.resolve(d), '.claude', 'worktrees', r.slug));
    assert.equal(fs.readFileSync(path.join(r.path, 'a.txt'), 'utf8'), 'one\n');
    assert.equal(g(r.path, 'rev-parse', '--abbrev-ref', 'HEAD'), r.branch);
    assert.equal(g(r.path, 'rev-parse', 'HEAD'), g(d, 'rev-parse', 'HEAD'), 'from the current HEAD');
    assert.equal(g(d, 'status', '--porcelain'), '', 'the worktree folder does not show in the project');
    const ex = fs.readFileSync(path.join(d, '.git', 'info', 'exclude'), 'utf8');
    assert.match(ex, /\.claude\/worktrees\//);
    // a second one: the exclude line is not added twice
    const r2 = await W.create(d, 'another one', { id: 'cc22dd' }); assert.ok(!r2.error, r2.error);
    assert.equal((fs.readFileSync(path.join(d, '.git', 'info', 'exclude'), 'utf8').match(/\.claude\/worktrees\//g) || []).length, 1);
  } finally { clean(d); }
});

test('create: a folder git already ignores gets no exclude line', async () => {
  const d = repo();
  try {
    fs.writeFileSync(path.join(d, '.gitignore'), '.claude/\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'ignore');
    const r = await W.create(d, 'x y z', { id: '000001' }); assert.ok(!r.error, r.error);
    assert.doesNotMatch(fs.readFileSync(path.join(d, '.git', 'info', 'exclude'), 'utf8'), /worktrees/);
  } finally { clean(d); }
});

test('create from a subfolder or from another worktree: always the project\'s own .claude/worktrees', async () => {
  const d = repo();
  try {
    fs.mkdirSync(path.join(d, 'sub')); const a = await W.create(path.join(d, 'sub'), 'one', { id: '000002' }); assert.ok(!a.error, a.error);
    const b = await W.create(a.path, 'two', { id: '000003' }); assert.ok(!b.error, b.error);
    assert.equal(path.dirname(path.normalize(b.path)), path.join(path.resolve(d), '.claude', 'worktrees'));
  } finally { clean(d); }
});

test('create: errors in plain words (not a repository, no commits, branch exists)', async () => {
  const plainDir = tmp('plain'); const empty = tmp('empty'); const d = repo();
  try {
    const a = await W.create(plainDir, 'hi'); assert.match(a.error, /not a git repository/i);
    g(empty, 'init', '-q'); const b = await W.create(empty, 'hi'); assert.match(b.error, /no commits yet/i);
    g(d, 'branch', 'tm/hello-aaaaaa'); const c = await W.create(d, 'hello', { id: 'aaaaaa' });
    assert.match(c.error, /branch tm\/hello-aaaaaa already exists/i); assert.equal(fs.existsSync(path.join(d, '.claude', 'worktrees', 'hello-aaaaaa')), false, 'nothing half-made');
  } finally { clean(plainDir, empty, d); }
});

test('create: git missing is said in plain words', async () => {
  const d = repo(); const was = process.env.PATH; const Path = process.env.Path;
  try {
    process.env.PATH = os.tmpdir(); if (Path !== undefined) process.env.Path = os.tmpdir();
    const r = await W.create(d, 'hi'); assert.match(r.error, /Git is not installed/i);
  } finally { process.env.PATH = was; if (Path !== undefined) process.env.Path = Path; clean(d); }
});

test('create: uncommitted changes in the project are not copied, and it says so', async () => {
  const d = repo();
  try {
    fs.writeFileSync(path.join(d, 'a.txt'), 'changed\n');
    const r = await W.create(d, 'edit', { id: '000004' }); assert.ok(!r.error, r.error);
    assert.match(r.note, /not committed/i); assert.equal(fs.readFileSync(path.join(r.path, 'a.txt'), 'utf8'), 'one\n');
  } finally { clean(d); }
});

test('allocPorts: the first block of 10 where every port is free and no other worktree holds it', async () => {
  assert.equal(await W.allocPorts([], { isFree: async () => true }), 5100);
  assert.equal(await W.allocPorts([5100, 5110], { isFree: async () => true }), 5120);
  assert.equal(await W.allocPorts([], { isFree: async (p) => p !== 5105 }), 5110, 'one busy port rules its block out');
  // for real: a port held on this PC is stepped over
  const net = require('node:net'); const s = net.createServer(); await new Promise((r) => s.listen(5103, '127.0.0.1', r));
  try { const b = await W.allocPorts([], {}); assert.ok(b >= 5110 || b === 0 || b < 5100 === false); assert.notEqual(b, 5100); } finally { s.close(); }
});

test('remove: uncommitted changes go to a hidden ref, the folder goes, the branch stays', async () => {
  const d = repo();
  try {
    const r = await W.create(d, 'work', { id: '000005' }); assert.ok(!r.error, r.error);
    fs.writeFileSync(path.join(r.path, 'a.txt'), 'edited in the worktree\n'); // tracked change
    fs.writeFileSync(path.join(r.path, 'new.txt'), 'a new file\n'); // untracked
    const x = await W.remove(r.path, { repo: d, slug: r.slug });
    assert.ok(x.ok, x.error);
    assert.equal(x.ref, 'refs/tasmeer/removed/' + r.slug); assert.equal(x.dirty, true);
    assert.equal(fs.existsSync(r.path), false, 'the folder is gone');
    assert.equal(g(d, 'rev-parse', x.ref), x.sha, 'the ref holds the saved copy');
    assert.equal(g(d, 'show', `${x.sha}:a.txt`), 'edited in the worktree');
    assert.equal(g(d, 'show', `${x.sha}:new.txt`), 'a new file', 'a file git did not know yet is in the copy too');
    assert.equal(g(d, 'rev-parse', '--verify', r.branch).length, 40, 'the branch is kept');
    assert.doesNotMatch(g(d, 'worktree', 'list'), /worktrees/, 'git no longer lists the folder');
    // and it comes back: the worktree on the branch, the copy applied
    g(d, 'worktree', 'add', r.path, r.branch); g(r.path, 'stash', 'apply', x.sha);
    assert.equal(fs.readFileSync(path.join(r.path, 'a.txt'), 'utf8'), 'edited in the worktree\n');
    assert.equal(fs.readFileSync(path.join(r.path, 'new.txt'), 'utf8'), 'a new file\n');
  } finally { clean(d); }
});

test('remove: only tracked changes use git stash create; no changes records HEAD', async () => {
  const d = repo();
  try {
    const a = await W.create(d, 'tracked', { id: '000006' }); fs.writeFileSync(path.join(a.path, 'a.txt'), 'two\n');
    const x = await W.remove(a.path, { repo: d, slug: a.slug }); assert.ok(x.ok, x.error);
    assert.equal(g(d, 'show', `${x.sha}:a.txt`), 'two'); assert.notEqual(x.sha, g(d, 'rev-parse', 'HEAD'));
    const b = await W.create(d, 'clean', { id: '000007' });
    const y = await W.remove(b.path, { repo: d, slug: b.slug }); assert.ok(y.ok, y.error);
    assert.equal(y.dirty, false); assert.equal(g(d, 'rev-parse', y.ref), g(d, 'rev-parse', 'HEAD'), 'HEAD is recorded when nothing changed');
  } finally { clean(d); }
});

test('remove: a second worktree with the same name keeps both safety refs', async () => {
  const d = repo();
  try {
    const a = await W.create(d, 'again', { id: '000008' }); const x = await W.remove(a.path, { repo: d, slug: a.slug }); assert.ok(x.ok, x.error);
    g(d, 'worktree', 'add', a.path, a.branch); const y = await W.remove(a.path, { repo: d, slug: a.slug }); assert.ok(y.ok, y.error);
    assert.notEqual(x.ref, y.ref); assert.equal(g(d, 'for-each-ref', 'refs/tasmeer/removed').split('\n').length, 2);
  } finally { clean(d); }
});

test('remove: a folder that is already gone says so', async () => {
  const d = repo();
  try { const r = await W.remove(path.join(d, 'nope'), { repo: d }); assert.match(r.error, /already gone/); } finally { clean(d); }
});

test('junction safety: a link inside the worktree is unlinked, never followed: the folder it points to keeps its files', async () => {
  const d = repo(); const target = tmp('target');
  try {
    fs.writeFileSync(path.join(target, 'keep.txt'), 'must survive\n'); fs.mkdirSync(path.join(target, 'deep')); fs.writeFileSync(path.join(target, 'deep', 'also.txt'), 'and me\n');
    const r = await W.create(d, 'linked', { id: '000009' }); assert.ok(!r.error, r.error);
    // a junction on Windows (no rights needed), a symlink elsewhere
    fs.symlinkSync(target, path.join(r.path, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    try { fs.symlinkSync(path.join(target, 'keep.txt'), path.join(r.path, 'file-link'), 'file'); } catch { /* a file symlink needs a right on Windows */ }
    fs.writeFileSync(path.join(r.path, '.git-ignored-note'), 'x');
    const x = await W.remove(r.path, { repo: d, slug: r.slug });
    assert.ok(x.ok, x.error); assert.ok(x.links >= 1);
    assert.equal(fs.existsSync(r.path), false);
    assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'must survive\n');
    assert.equal(fs.readFileSync(path.join(target, 'deep', 'also.txt'), 'utf8'), 'and me\n');
  } finally { clean(d, target); }
});

test('junction safety (Windows): git worktree remove on its own would follow the junction (why the links go first)', { skip: process.platform !== 'win32' }, async () => {
  const d = repo(); const target = tmp('target2');
  try {
    fs.writeFileSync(path.join(target, 'keep.txt'), 'must survive\n');
    const r = await W.create(d, 'junction', { id: '00000a' });
    fs.symlinkSync(target, path.join(r.path, 'libs'), 'junction');
    assert.equal(fs.lstatSync(path.join(r.path, 'libs')).isSymbolicLink(), true, 'Node sees a junction as a link');
    const x = await W.remove(r.path, { repo: d, slug: r.slug }); assert.ok(x.ok, x.error);
    assert.equal(fs.existsSync(path.join(target, 'keep.txt')), true, 'the file the junction pointed to is still there');
  } finally { clean(d, target); }
});

test('setup script: found in the worktree or the project; it runs in the worktree with TM_PORT_BASE; a failure is reported', async () => {
  const d = repo(); const wt = tmp('wt');
  try {
    assert.equal(W.findSetup([wt, d]), null);
    assert.deepEqual(await W.runSetup(wt, { repo: d }), { ran: false, ok: true, output: '' });
    const win = process.platform === 'win32';
    const name = win ? 'setup.cmd' : 'setup.sh';
    fs.mkdirSync(path.join(d, '.tasmeer'));
    fs.writeFileSync(path.join(d, '.tasmeer', name), win ? '@echo off\r\necho port=%TM_PORT_BASE%\r\ncd > where.txt\r\n' : '#!/bin/sh\necho port=$TM_PORT_BASE\npwd > where.txt\n');
    assert.equal(W.findSetup([wt, d]).name, name, 'the project copy is used when the worktree has none');
    const ok = await W.runSetup(wt, { repo: d, env: { TM_PORT_BASE: '5120' } });
    assert.equal(ok.ran, true); assert.equal(ok.ok, true, JSON.stringify(ok)); assert.match(ok.output, /port=5120/);
    assert.ok(fs.existsSync(path.join(wt, 'where.txt')), 'it ran in the worktree folder');
    fs.writeFileSync(path.join(wt, '.tasmeer-dummy'), ''); fs.mkdirSync(path.join(wt, '.tasmeer'));
    fs.writeFileSync(path.join(wt, '.tasmeer', name), win ? '@echo off\r\necho boom happened\r\nexit /b 3\r\n' : '#!/bin/sh\necho boom happened\nexit 3\n');
    const bad = await W.runSetup(wt, { repo: d });
    assert.equal(bad.ok, false); assert.match(bad.reason, /exit code 3/); assert.match(bad.output, /boom happened/);
    const slow = await W.runSetup(wt, { repo: d, ms: 1 });
    assert.equal(slow.ok, false);
  } finally { clean(d, wt); }
});

test('setup script on Windows: a .ps1 runs too, and wins over .cmd', { skip: process.platform !== 'win32' }, async () => {
  const d = repo(); const wt = tmp('wtps');
  try {
    fs.mkdirSync(path.join(wt, '.tasmeer'));
    fs.writeFileSync(path.join(wt, '.tasmeer', 'setup.ps1'), 'Write-Output ("ps1 port=" + $env:TM_PORT_BASE)\n');
    fs.writeFileSync(path.join(wt, '.tasmeer', 'setup.cmd'), '@echo cmd\r\n');
    const r = await W.runSetup(wt, { repo: d, env: { TM_PORT_BASE: '5130' } });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.match(r.output, /ps1 port=5130/);
  } finally { clean(d, wt); }
});
