// The Changes panel's git work on temporary repositories (Dec 18, 2026): the three views, untracked, binary and renamed
// files, many files, a huge file, not a repository, git missing, and the commit of the ticked files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const C = require('../src/changes');

const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-chg-'));
function repo({ commits = true } = {}) {
  const d = tmp(); g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'core.autocrlf', 'false'); g(d, 'config', 'user.name', 'T'); g(d, 'config', 'user.email', 't@example.com');
  if (commits) { fs.writeFileSync(path.join(d, 'a.txt'), 'one\ntwo\nthree\n'); fs.writeFileSync(path.join(d, 'b.txt'), 'b1\nb2\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'first'); }
  return d;
}
const w = (d, f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
const rm = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } };

test('uncommitted: a changed file shows its lines with numbers, +/- counts and its status', async () => {
  const d = repo();
  try {
    w(d, 'a.txt', 'one\nTWO\nthree\nfour\n');
    const r = await C.view(d, 'uncommitted');
    assert.equal(r.ok, true); assert.equal(r.files.length, 1);
    const f = r.files[0];
    assert.equal(f.path, 'a.txt'); assert.equal(f.status, 'M'); assert.equal(f.add, 2); assert.equal(f.del, 1);
    const lines = f.hunks.flatMap((h) => h.lines);
    assert.deepEqual(lines.find((l) => l[0] === '-'), ['-', 2, null, 'two']);
    assert.deepEqual(lines.filter((l) => l[0] === '+').map((l) => [l[2], l[3]]), [[2, 'TWO'], [4, 'four']]);
    assert.deepEqual(lines[0], [' ', 1, 1, 'one']);
    assert.deepEqual(r.stats, { files: 1, add: 2, del: 1 });
    assert.equal(r.repo.branch, 'main');
  } finally { rm(d); }
});

test('uncommitted: staged changes, deleted files and untracked files are all there', async () => {
  const d = repo();
  try {
    w(d, 'a.txt', 'one\ntwo\nthree\nstaged\n'); g(d, 'add', 'a.txt'); w(d, 'a.txt', 'one\ntwo\nthree\nstaged\nunstaged\n'); // staged, then more on top
    fs.unlinkSync(path.join(d, 'b.txt'));
    w(d, 'new/dir/c.txt', 'x\ny\n'); w(d, 'noeol.txt', 'last line without a newline');
    const r = await C.view(d, 'uncommitted');
    const by = Object.fromEntries(r.files.map((f) => [f.path, f]));
    assert.deepEqual(Object.keys(by).sort(), ['a.txt', 'b.txt', 'new/dir/c.txt', 'noeol.txt']);
    assert.equal(by['a.txt'].add, 2, 'index and working tree together, against HEAD');
    assert.equal(by['b.txt'].status, 'D'); assert.equal(by['b.txt'].del, 2);
    assert.equal(by['new/dir/c.txt'].untracked, true); assert.equal(by['new/dir/c.txt'].status, 'A'); assert.equal(by['new/dir/c.txt'].add, 2);
    assert.deepEqual(by['new/dir/c.txt'].hunks[0].lines[1], ['+', null, 2, 'y']);
    assert.deepEqual(by['noeol.txt'].hunks[0].lines.map((l) => l[0]), ['+', '\\']);
    assert.equal((await C.countChanges(d)).files, 4, 'the header badge counts the same files');
    const c = await C.countChanges(d); // the clean layout's header shows +n -n (Dec 21, 2026): the same lines the Uncommitted view adds up
    assert.deepEqual([c.add, c.del], [r.stats.add, r.stats.del], 'the badge counts the same lines');
    assert.ok(c.add > 0 && c.del > 0);
  } finally { rm(d); }
});

test('the badge counts lines in a repository with no commits yet, and a binary file adds none', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-chg-'));
  try {
    g(d, 'init', '-q', '-b', 'main'); w(d, 'a.txt', 'one\ntwo\n'); fs.writeFileSync(path.join(d, 'pic.bin'), Buffer.from([0, 1, 2, 0, 255]));
    g(d, 'add', 'a.txt'); w(d, 'b.txt', 'x\n');
    const r = await C.view(d, 'uncommitted'); const c = await C.countChanges(d);
    assert.equal(c.files, 3); assert.deepEqual([c.add, c.del], [3, 0]); assert.deepEqual([c.add, c.del], [r.stats.add, r.stats.del]);
  } finally { rm(d); }
});

test('the badge (asked every 6 s) sees a new file change: grown, or rewritten to the same size', async () => {
  const d = repo();
  try {
    w(d, 'n.txt', 'abcd\n'); fs.utimesSync(path.join(d, 'n.txt'), new Date(2026, 0, 1), new Date(2026, 0, 1));
    assert.equal((await C.countChanges(d)).add, 1);
    fs.appendFileSync(path.join(d, 'n.txt'), 'more\n');
    assert.equal((await C.countChanges(d)).add, 2, 'grown');
    w(d, 'n.txt', 'ab\ncd\nef'); fs.utimesSync(path.join(d, 'n.txt'), new Date(2026, 0, 2), new Date(2026, 0, 2)); // 8 bytes, three lines (the last with no newline)
    assert.equal((await C.countChanges(d)).add, 3, 'rewritten');
    w(d, 'n.txt', 'a\nb\nc\nd\n'); fs.utimesSync(path.join(d, 'n.txt'), new Date(2026, 0, 3), new Date(2026, 0, 3)); // 8 bytes again, four lines, a new time
    assert.equal((await C.countChanges(d)).add, 4, 'same size, new time');
  } finally { rm(d); }
});

test('uncommitted: a binary file, a binary new file and a renamed file', async () => {
  const d = repo();
  try {
    fs.writeFileSync(path.join(d, 'pic.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3, 0, 0, 9])); g(d, 'add', 'pic.png'); g(d, 'commit', '-q', '-m', 'pic');
    fs.writeFileSync(path.join(d, 'pic.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 7, 7, 7, 0, 0, 9, 9]));
    fs.writeFileSync(path.join(d, 'raw.bin'), Buffer.from([0, 1, 2, 3, 0]));
    fs.mkdirSync(path.join(d, 'lib')); g(d, 'mv', 'a.txt', 'lib/a-renamed.txt'); // git mv: staged rename
    const r = await C.view(d, 'uncommitted');
    const by = Object.fromEntries(r.files.map((f) => [f.path, f]));
    assert.equal(by['pic.png'].binary, true); assert.deepEqual(by['pic.png'].hunks, []);
    assert.equal(by['raw.bin'].binary, true); assert.equal(by['raw.bin'].untracked, true);
    const re = by['lib/a-renamed.txt'];
    assert.equal(re.status, 'R'); assert.equal(re.oldPath, 'a.txt'); assert.match(re.note, /Renamed, with no other change/);
    assert.equal(by['a.txt'], undefined, 'the old name is not listed on its own');
    // a rename with an edit keeps its lines
    w(d, 'lib/a-renamed.txt', 'one\ntwo\nthree\nmore\n');
    const r2 = await C.view(d, 'uncommitted'); const re2 = r2.files.find((f) => f.path === 'lib/a-renamed.txt');
    assert.equal(re2.status, 'R'); assert.equal(re2.add, 1);
  } finally { rm(d); }
});

test('uncommitted: a path with spaces and an accent, and a file named like a git option', async () => {
  const d = repo();
  try {
    w(d, 'my docs/café notes.txt', 'hello\n'); w(d, '-n', 'dash\n'); g(d, 'add', '--', 'my docs/café notes.txt'); w(d, 'my docs/café notes.txt', 'hello\nagain\n');
    const r = await C.view(d, 'uncommitted');
    assert.deepEqual(r.files.map((f) => f.path).sort(), ['-n', 'my docs/café notes.txt']);
    const f = await C.fileView(d, 'uncommitted', 'my docs/café notes.txt');
    assert.equal(f.ok, true); assert.equal(f.file.add, 2);
  } finally { rm(d); }
});

test('no changes, a repository with no commits, and a CRLF file', async () => {
  const d = repo();
  try {
    const r = await C.view(d, 'uncommitted'); assert.equal(r.ok, true); assert.deepEqual(r.files, []); assert.deepEqual(r.stats, { files: 0, add: 0, del: 0 });
    assert.equal((await C.countChanges(d)).files, 0);
    w(d, 'dos.txt', 'a\r\nb\r\n'); const r2 = await C.view(d, 'uncommitted'); assert.equal(r2.files[0].add, 2);
  } finally { rm(d); }
  const e = repo({ commits: false });
  try {
    w(e, 'first.txt', 'hello\n'); g(e, 'add', 'first.txt'); w(e, 'second.txt', 'two\n');
    const r = await C.view(e, 'uncommitted');
    assert.deepEqual(r.files.map((f) => [f.path, f.status]), [['first.txt', 'A'], ['second.txt', 'A']]);
    assert.equal(r.repo.hasCommits, false);
  } finally { rm(e); }
});

test('this branch: against the base recorded for a worktree chat, else the merge-base with the main branch', async () => {
  const d = repo();
  try {
    g(d, 'checkout', '-q', '-b', 'feature');
    w(d, 'f1.txt', 'one\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'f1');
    w(d, 'a.txt', 'one\ntwo\nthree\nbranch edit\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'f2');
    w(d, 'f3.txt', 'uncommitted too\n');
    g(d, 'checkout', '-q', 'main'); w(d, 'main-only.txt', 'm\n'); g(d, 'add', 'main-only.txt'); g(d, 'commit', '-q', '-m', 'main moved on'); g(d, 'checkout', '-q', 'feature');
    const r = await C.view(d, 'branch');
    assert.equal(r.ok, true);
    assert.deepEqual(r.files.map((f) => f.path), ['a.txt', 'f1.txt', 'f3.txt'], 'what the branch did, uncommitted work included; main\'s own commit is not part of it');
    const first = g(d, 'rev-list', '--max-parents=0', 'HEAD');
    const r2 = await C.view(d, 'branch', { base: first }); assert.deepEqual(r2.files.map((f) => f.path), ['a.txt', 'f1.txt', 'f3.txt']);
    const r3 = await C.view(d, 'branch', { base: g(d, 'rev-parse', 'HEAD~1') }); assert.deepEqual(r3.files.map((f) => f.path), ['a.txt', 'f3.txt'], 'a recorded base wins');
    const bad = await C.view(d, 'branch', { base: 'deadbeefdeadbeef' }); assert.equal(bad.files.length, 3, 'a recorded base that is gone falls back to the merge-base');
    g(d, 'checkout', '-q', 'main');
    const onMain = await C.view(d, 'branch'); assert.equal(onMain.ok, true); assert.deepEqual(onMain.files, []); assert.match(onMain.note, /main branch/);
  } finally { rm(d); }
});

test('last reply: the files the chat edited, with their changes now; outside files are counted, committed ones say so', async () => {
  const d = repo();
  try {
    w(d, 'a.txt', 'one\nTWO\nthree\n'); w(d, 'fresh.txt', 'new\n');
    const r = await C.view(d, 'last', { files: [path.join(d, 'a.txt'), 'fresh.txt', 'b.txt', 'gone.txt', path.join(os.tmpdir(), 'outside.txt'), path.join(d, 'a.txt')] });
    const by = Object.fromEntries(r.files.map((f) => [f.path, f]));
    assert.deepEqual(Object.keys(by).sort(), ['a.txt', 'b.txt', 'fresh.txt', 'gone.txt']);
    assert.equal(by['a.txt'].add, 1); assert.equal(by['fresh.txt'].untracked, true);
    assert.equal(by['b.txt'].status, 'same'); assert.match(by['b.txt'].note, /No uncommitted change/);
    assert.equal(by['gone.txt'].status, 'gone');
    assert.equal(r.outside.length, 1); assert.match(r.note, /exact snapshots of each reply come later/i);
    const none = await C.view(d, 'last', { files: [] }); assert.deepEqual(none.files, []); assert.match(none.note, /did not edit any files/);
    const out = await C.view(d, 'last', { files: [path.join(os.tmpdir(), 'x.txt')] }); assert.match(out.note, /outside this project/);
    assert.equal((await C.view(d, 'uncommitted')).files.length, 2, 'the other files stay out of "last reply" but are in "uncommitted"');
  } finally { rm(d); }
});

test('many files: all are listed and the lines are cut to a budget; a lazy file loads on its own', async () => {
  const d = repo();
  try {
    for (let i = 0; i < 60; i++) w(d, `many/f${String(i).padStart(2, '0')}.txt`, Array.from({ length: 120 }, (_, k) => `line ${k}`).join('\n') + '\n');
    const r = await C.view(d, 'uncommitted');
    assert.equal(r.files.length, 60); assert.equal(r.stats.files, 60); assert.equal(r.stats.add, 7200);
    const drawn = r.files.reduce((s, f) => s + f.hunks.reduce((t, h) => t + h.lines.length, 0), 0);
    assert.ok(drawn <= C.LIMITS.total, 'at most the budget of lines is sent at once: ' + drawn);
    const lazy = r.files.filter((f) => f.lazy); assert.ok(lazy.length > 0, 'files past the budget come without lines');
    assert.equal(lazy[0].lineCount, 120);
    const one = await C.fileView(d, 'uncommitted', lazy[0].path); assert.equal(one.file.hunks[0].lines.length, 120);
  } finally { rm(d); }
});

test('a huge file is cut, says how many lines are hidden, and "show all" gives them', async () => {
  const d = repo();
  try {
    w(d, 'big.txt', Array.from({ length: 1500 }, (_, k) => `row ${k}`).join('\n') + '\n');
    w(d, 'a.txt', 'one\ntwo\nthree\n' + Array.from({ length: 900 }, (_, k) => `tail ${k}`).join('\n') + '\n');
    const r = await C.view(d, 'uncommitted'); const big = r.files.find((f) => f.path === 'big.txt');
    assert.equal(big.add, 1500, 'the counts are the real ones'); assert.equal(big.cut, 1100); assert.equal(big.hunks[0].lines.length, C.LIMITS.perFile);
    const tracked = r.files.find((f) => f.path === 'a.txt'); assert.equal(tracked.cut, 503, 'a tracked file is cut the same way');
    const all = await C.fileView(d, 'uncommitted', 'big.txt'); assert.equal(all.file.hunks[0].lines.length, 1500); assert.equal(all.file.cut, undefined);
    const all2 = await C.fileView(d, 'uncommitted', 'a.txt'); assert.equal(all2.file.add, 900); assert.equal(all2.file.cut, undefined);
    const full = await C.view(d, 'uncommitted', { full: true }); assert.equal(full.files.every((f) => !f.cut && !f.lazy), true);
  } finally { rm(d); }
});

test('not a repository, no folder, and git missing say so in plain words', async () => {
  const d = tmp();
  try {
    const r = await C.view(d, 'uncommitted'); assert.equal(r.ok, false); assert.equal(r.state, 'no-repo'); assert.match(r.message, /not a git repository/);
    assert.deepEqual(await C.countChanges(d), { repo: false, state: 'no-repo' });
    const none = await C.view(path.join(d, 'nope'), 'uncommitted'); assert.equal(none.state, 'no-folder');
    const c = await C.commit(d, { message: 'x' }); assert.match(c.error, /not a git repository/);
    const prev = process.env.TM_GIT_EXE; process.env.TM_GIT_EXE = path.join(d, 'no-such-git');
    try { const m = await C.view(d, 'uncommitted'); assert.equal(m.state, 'no-git'); assert.match(m.message, /Git is not installed/); } finally { if (prev === undefined) delete process.env.TM_GIT_EXE; else process.env.TM_GIT_EXE = prev; }
  } finally { rm(d); }
});

test('git is run without a shell: a path full of shell characters is just a path', async () => {
  const d = repo();
  try {
    const nasty = 'a&b;c $(echo hi) `x` "q".txt';
    if (process.platform !== 'win32') w(d, nasty, 'z\n'); else w(d, 'a&b;c $(echo hi) x.txt', 'z\n');
    const r = await C.view(d, 'uncommitted'); assert.equal(r.files.length, 1); assert.equal(r.files[0].add, 1);
    const k = await C.commit(d, { message: 'odd name', files: [r.files[0].path], confirmMain: true }); assert.equal(k.ok, true);
    assert.equal(g(d, 'status', '--porcelain'), '');
  } finally { rm(d); }
});

test('commit: everything, or only the ticked files (a rename takes its old path along)', async () => {
  const d = repo();
  try {
    w(d, 'a.txt', 'one\nchanged\n'); w(d, 'b.txt', 'b1\nb2\nb3\n'); w(d, 'untracked.txt', 'u\n');
    const empty = await C.commit(d, { message: '   ', confirmMain: true }); assert.match(empty.error, /message/);
    const guard = await C.commit(d, { message: 'on main' }); assert.equal(guard.needsConfirm, 'main'); assert.equal(guard.branch, 'main');
    assert.equal(g(d, 'rev-list', '--count', 'HEAD'), '1', 'nothing was committed while the question is open');
    g(d, 'checkout', '-q', '-b', 'topic');
    const some = await C.commit(d, { message: 'Only a and the new file\n\nWith a body.', files: ['a.txt', 'untracked.txt'] });
    assert.equal(some.ok, true); assert.equal(some.count, 2); assert.equal(some.subject, 'Only a and the new file');
    assert.deepEqual(g(d, 'show', '--name-only', '--format=%s%n%b', 'HEAD').split('\n').filter(Boolean), ['Only a and the new file', 'With a body.', 'a.txt', 'untracked.txt']);
    assert.equal(g(d, 'status', '--porcelain'), 'M b.txt', 'the file that was not ticked is still waiting');
    // a rename, ticked by its new path
    g(d, 'mv', 'b.txt', 'b-new.txt'); w(d, 'other.txt', 'o\n');
    const ren = await C.view(d, 'uncommitted'); const rf = ren.files.find((f) => f.status === 'R'); assert.ok(rf, 'the rename shows as a rename');
    const k = await C.commit(d, { message: 'rename b', files: [rf.path, rf.oldPath] }); assert.equal(k.ok, true);
    assert.equal(g(d, 'status', '--porcelain'), '?? other.txt');
    assert.match(g(d, 'show', '--name-status', '--format=', 'HEAD'), /^R\d+\s+b\.txt\s+b-new\.txt/);
    const all = await C.commit(d, { message: 'everything else' }); assert.equal(all.ok, true); assert.equal(g(d, 'status', '--porcelain'), '');
    const nothing = await C.commit(d, { message: 'again' }); assert.match(nothing.error, /nothing to commit/i);
    const bad = await C.commit(d, { message: 'x', files: ['../outside.txt'] }); assert.match(bad.error, /not part of this project/);
  } finally { rm(d); }
});

test('commit in a repository with no commits yet, and a commit that other staged files must not join', async () => {
  const e = repo({ commits: false }); g(e, 'checkout', '-q', '-b', 'topic');
  try {
    w(e, 'one.txt', '1\n'); w(e, 'two.txt', '2\n');
    const r = await C.commit(e, { message: 'first of one', files: ['one.txt'] }); assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(g(e, 'show', '--name-only', '--format=', 'HEAD'), 'one.txt'); assert.equal(g(e, 'status', '--porcelain'), '?? two.txt');
  } finally { rm(e); }
  const d = repo(); g(d, 'checkout', '-q', '-b', 'topic');
  try {
    w(d, 'a.txt', 'x\n'); w(d, 'b.txt', 'y\n'); g(d, 'add', 'b.txt'); // b is staged by someone else
    const r = await C.commit(d, { message: 'just a', files: ['a.txt'] }); assert.equal(r.ok, true);
    assert.equal(g(d, 'show', '--name-only', '--format=', 'HEAD'), 'a.txt'); assert.equal(g(d, 'status', '--porcelain'), 'M  b.txt', 'b stays staged, not committed');
  } finally { rm(d); }
});

test('a missing git identity is explained', async () => {
  const d = repo(); g(d, 'checkout', '-q', '-b', 'topic'); const home = tmp();
  const keep = { ...process.env };
  try {
    w(d, 'a.txt', 'x\n'); execFileSync('git', ['config', '--unset', 'user.name'], { cwd: d }); execFileSync('git', ['config', '--unset', 'user.email'], { cwd: d });
    process.env.HOME = home; process.env.USERPROFILE = home; process.env.GIT_CONFIG_GLOBAL = path.join(home, 'none'); process.env.GIT_CONFIG_NOSYSTEM = '1'; process.env.GIT_AUTHOR_NAME = ''; delete process.env.GIT_AUTHOR_NAME; process.env.EMAIL = '';
    const r = await C.commit(d, { message: 'x' });
    // some machines can work out a name from the login: accept a commit, but an error must be the plain one
    if (r.error) assert.match(r.error, /does not know your name and email/);
  } finally { for (const k of ['HOME', 'USERPROFILE', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'EMAIL']) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } rm(d); rm(home); }
});

test('push: git push -u origin <branch>, never on the main branch without the extra yes', async () => {
  const origin = tmp(); g(origin, 'init', '-q', '--bare', '-b', 'main');
  const d = repo(); g(d, 'remote', 'add', 'origin', origin); g(d, 'push', '-q', 'origin', 'main');
  try {
    const guard = await C.push(d); assert.equal(guard.needsConfirm, 'main');
    g(d, 'checkout', '-q', '-b', 'topic'); w(d, 'n.txt', 'n\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'n');
    const before = await C.repoInfo(d); assert.equal(before.upstream, ''); assert.equal(before.branch, 'topic');
    const r = await C.push(d); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.branch, 'topic');
    assert.match(g(origin, 'branch', '--list'), /topic/);
    const after = await C.repoInfo(d); assert.equal(after.upstream, 'origin/topic'); assert.equal(after.ahead, 0);
    w(d, 'm.txt', 'm\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'm'); assert.equal((await C.repoInfo(d)).ahead, 1);
    // the remote moves on: a plain push is refused, in words
    const other = tmp(); g(other, 'clone', '-q', origin, 'c'); const c = path.join(other, 'c'); g(c, 'checkout', '-q', 'topic'); w(c, 'z.txt', 'z\n'); g(c, 'add', '.'); g(c, 'commit', '-q', '-m', 'z'); g(c, 'push', '-q');
    const refused = await C.push(d); assert.match(refused.error, /never forces/); rm(other);
    g(d, 'checkout', '-q', '-b', 'nowhere'); g(d, 'remote', 'remove', 'origin'); const none = await C.push(d); assert.match(none.error, /no remote called "origin"/);
    g(d, 'checkout', '-q', '--detach'); assert.match((await C.push(d)).error, /detached/);
  } finally { rm(d); rm(origin); }
});

test('diffText: the commit and the branch text the helper reads, cut when huge', async () => {
  const d = repo(); g(d, 'checkout', '-q', '-b', 'feat');
  try {
    assert.match((await C.diffText(d, 'commit')).error, /no changes/);
    w(d, 'a.txt', 'one\nTWO\nthree\n'); w(d, 'new.txt', 'n\n');
    const t = await C.diffText(d, 'commit'); assert.match(t.text, /\+TWO/); assert.match(t.text, /New files not in git yet: new\.txt/);
    g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'add things'); w(d, 'huge.txt', 'x'.repeat(50000) + '\n'); g(d, 'add', '.'); g(d, 'commit', '-q', '-m', 'huge');
    const b = await C.diffText(d, 'branch'); assert.match(b.text, /^Commits on this branch:\n- huge\n- add things/); assert.ok(b.text.length < 24100); assert.match(b.text, /the rest of the diff was cut/);
  } finally { rm(d); }
});
