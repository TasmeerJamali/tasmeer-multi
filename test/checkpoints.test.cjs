// Checkpoints (Dec 18, 2026): snapshot and restore of a folder in temporary git repositories, redo, the refusals, pruning,
// and the exact "Last reply" diff. No app, no Electron: src/checkpoints.js and src/changes.js on their own.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const CP = require('../src/checkpoints');
const C = require('../src/changes');

const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();
const w = (d, rel, text) => { const p = path.join(d, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const r = (d, rel) => fs.readFileSync(path.join(d, rel), 'utf8');
const has = (d, rel) => fs.existsSync(path.join(d, rel));
function repo(files = { 'a.txt': 'one\n', 'src/b.js': 'let b = 1;\n', 'old/c.txt': 'cee\n' }) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cp-repo-')); g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'core.autocrlf', 'false'); // (a Windows git would turn LF into CRLF on the way back)
  for (const [k, v] of Object.entries(files)) w(d, k, v);
  g(d, 'add', '-A'); g(d, 'commit', '-q', '-m', 'first'); return fs.realpathSync(d);
}
const store = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cp-data-')), 'checkpoints.json');
const refs = (d) => g(d, 'for-each-ref', '--format=%(refname)', 'refs/tasmeer/checkpoints/').split('\n').filter(Boolean);

test('a checkpoint is a hidden ref and a record; tracked, untracked, deleted and renamed files are all in it', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  w(d, 'a.txt', 'one changed\n'); w(d, 'new/x.txt', 'brand new\n'); fs.unlinkSync(path.join(d, 'src/b.js')); fs.renameSync(path.join(d, 'old/c.txt'), path.join(d, 'old/c2.txt'));
  const before = g(d, 'status', '--porcelain');
  const t = await cp.take('claude:abc', d, { text: 'Fix the   login bug, then run the tests', pos: 'uuid-1' });
  assert.ok(t.record, JSON.stringify(t));
  assert.equal(t.record.n, 1); assert.equal(t.record.ref, 'refs/tasmeer/checkpoints/claude-abc/1'); assert.equal(t.record.pos, 'uuid-1');
  assert.equal(t.record.text, 'Fix the login bug, then run the tests'); assert.equal(t.record.kind, 'message');
  assert.equal(g(d, 'rev-parse', t.record.ref), t.record.sha);
  assert.equal(g(d, 'status', '--porcelain'), before, 'the real index and files are not touched');
  const files = g(d, 'ls-tree', '-r', '--name-only', t.record.sha).split('\n');
  assert.deepEqual(files.sort(), ['a.txt', 'new/x.txt', 'old/c2.txt']);
  assert.equal(g(d, 'show', t.record.sha + ':a.txt'), 'one changed');
});

test('rewind puts tracked, untracked, deleted and renamed files back, and removes files made since', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  w(d, 'a.txt', 'one changed\n'); w(d, 'keep/new.txt', 'new before\n'); fs.unlinkSync(path.join(d, 'src/b.js')); fs.renameSync(path.join(d, 'old/c.txt'), path.join(d, 'old/c2.txt'));
  const t = await cp.take('k', d, { text: 'm1' });
  // what a reply does afterwards
  w(d, 'a.txt', 'one WRONG\n'); w(d, 'keep/new.txt', 'edited\n'); w(d, 'src/b.js', 'came back wrong\n'); w(d, 'made/later/z.txt', 'z\n'); fs.renameSync(path.join(d, 'old/c2.txt'), path.join(d, 'old/c3.txt'));
  const res = await cp.restore('k', t.record.n, d);
  assert.equal(res.ok, true, JSON.stringify(res)); assert.equal(res.verified, true);
  assert.equal(r(d, 'a.txt'), 'one changed\n'); assert.equal(r(d, 'keep/new.txt'), 'new before\n');
  assert.equal(has(d, 'src/b.js'), false, 'a file deleted before the message stays deleted');
  assert.equal(has(d, 'made/later/z.txt'), false, 'a file made after is removed'); assert.equal(has(d, 'made'), false, 'and its emptied folders');
  assert.equal(has(d, 'old/c3.txt'), false); assert.equal(r(d, 'old/c2.txt'), 'cee\n');
  assert.equal((await CP.currentTree(d)).tree, t.record.tree, 'the folder is exactly the saved one');
});

test('the rewind saves the state it replaces first, and Redo puts it back', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const t = await cp.take('k', d, { text: 'm1' });
  w(d, 'a.txt', 'later work\n'); w(d, 'extra.txt', 'extra\n');
  const treeLater = (await CP.currentTree(d)).tree;
  const res = await cp.restore('k', t.record.n, d);
  assert.equal(res.ok, true); assert.equal(r(d, 'a.txt'), 'one\n'); assert.equal(has(d, 'extra.txt'), false);
  const kinds = cp.list('k').map((x) => x.kind); assert.deepEqual(kinds, ['message', 'rewind'], 'the state before the rewind is a checkpoint of its own');
  assert.equal(cp.list('k')[1].tree, treeLater);
  assert.ok(cp.redoOf('k') && cp.redoOf('k').n === t.record.n);
  const rd = await cp.redo('k', d);
  assert.equal(rd.ok, true, JSON.stringify(rd)); assert.equal(r(d, 'a.txt'), 'later work\n'); assert.equal(r(d, 'extra.txt'), 'extra\n');
  assert.equal((await CP.currentTree(d)).tree, treeLater); assert.equal(cp.redoOf('k'), null);
});

test('the next message makes a rewind final; its copy is still kept', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const t = await cp.take('k', d, { text: 'm1' }); w(d, 'a.txt', 'x\n');
  await cp.restore('k', t.record.n, d); assert.ok(cp.redoOf('k'));
  await cp.take('k', d, { text: 'm2' });
  assert.equal(cp.redoOf('k'), null); assert.equal((await cp.redo('k', d)).error, 'There is no rewind to undo.');
  assert.equal(cp.list('k').some((x) => x.kind === 'rewind'), true, 'the copy from before the rewind stays for 14 days');
});

test('Redo refuses when the folder changed after the rewind (it would overwrite newer work)', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const t = await cp.take('k', d, { text: 'm1' }); w(d, 'a.txt', 'x\n');
  await cp.restore('k', t.record.n, d); w(d, 'a.txt', 'typed by hand after the rewind\n');
  const rd = await cp.redo('k', d);
  assert.match(rd.error, /changed after the rewind/); assert.equal(rd.stale, true);
  assert.equal(r(d, 'a.txt'), 'typed by hand after the rewind\n');
});

test('a rewind that cannot save the current state first changes nothing', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const t = await cp.take('k', d, { text: 'm1' }); w(d, 'a.txt', 'work\n');
  // a broken index makes the first `git add` fail
  fs.writeFileSync(path.join(d, '.git', 'index'), 'not an index');
  const res = await cp.restore('k', t.record.n, d);
  assert.match(res.error || '', /nothing was changed/i); assert.equal(r(d, 'a.txt'), 'work\n');
});

test('refusals: not a git repository, another repository, a checkpoint that is gone', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cp-plain-'));
  const none = await cp.take('k', plain, { text: 'm' }); assert.equal(none.skipped, 'not a git repository'); assert.equal(cp.count('k'), 0);
  const t = await cp.take('k', d, { text: 'm1' });
  const a = await cp.restore('k', t.record.n, plain); assert.match(a.error, /not a git repository/);
  const other = repo(); const b = await cp.restore('k', t.record.n, other); assert.match(b.error, /another repository/);
  const c = await cp.restore('k', 99, d); assert.match(c.error, /not saved any more/);
  g(d, 'update-ref', '-d', t.record.ref); g(d, 'reflog', 'expire', '--expire=now', '--all'); g(d, 'gc', '-q', '--prune=now');
  const e = await cp.restore('k', t.record.n, d); assert.match(e.error, /cleaned that copy up/);
});

test('a repository with no commits yet works', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cp-empty-')); g(d, 'init', '-q', '-b', 'main'); g(d, 'config', 'core.autocrlf', 'false'); w(d, 'a.txt', 'first\n');
  const cp = CP.create({ file: store() }); const t = await cp.take('k', d, { text: 'm1' }); assert.ok(t.record, JSON.stringify(t));
  w(d, 'a.txt', 'second\n'); w(d, 'b.txt', 'b\n');
  const res = await cp.restore('k', t.record.n, d); assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(r(d, 'a.txt'), 'first\n'); assert.equal(has(d, 'b.txt'), false);
});

test('ignored files are never touched or saved; staged files are not lost from the copy', async () => {
  const d = repo({ 'a.txt': 'a\n', '.gitignore': 'node_modules/\n*.log\n' }); const cp = CP.create({ file: store() });
  w(d, 'node_modules/pkg/i.js', 'big\n'); w(d, 'x.log', 'log\n'); w(d, 'staged.txt', 's\n'); g(d, 'add', 'staged.txt');
  const t = await cp.take('k', d, { text: 'm1' });
  const files = g(d, 'ls-tree', '-r', '--name-only', t.record.sha).split('\n'); assert.ok(files.includes('staged.txt')); assert.ok(!files.some((f) => /node_modules|x\.log/.test(f)));
  w(d, 'node_modules/pkg/i.js', 'changed\n'); fs.unlinkSync(path.join(d, 'staged.txt')); w(d, 'a.txt', 'z\n');
  await cp.restore('k', t.record.n, d);
  assert.equal(r(d, 'node_modules/pkg/i.js'), 'changed\n'); assert.equal(r(d, 'staged.txt'), 's\n'); assert.equal(r(d, 'a.txt'), 'a\n');
});

test('"dedupe" skips a checkpoint when nothing changed since the newest one', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  await cp.take('k', d, { text: 'm1' });
  assert.equal((await cp.take('k', d, { text: 'step', kind: 'step', dedupe: true })).skipped, 'nothing changed');
  w(d, 'a.txt', 'changed\n');
  assert.ok((await cp.take('k', d, { text: 'step', kind: 'step', dedupe: true })).record);
  assert.equal(cp.count('k'), 2);
});

test('the records are in a file and come back after a restart; numbers keep counting', async () => {
  const d = repo(); const file = store();
  const one = CP.create({ file }); await one.take('k', d, { text: 'm1', pos: 'p1' }); await one.take('k', d, { text: 'm2', pos: 'p2' });
  const two = CP.create({ file }); assert.deepEqual(two.list('k').map((x) => [x.n, x.text, x.pos]), [[1, 'm1', 'p1'], [2, 'm2', 'p2']]);
  assert.equal((await two.take('k', d, { text: 'm3' })).record.n, 3);
});

test('pruning keeps the newest 50 and anything under 14 days, with a hard cap: count rule, age rule, hard cap, git refs and records agree', async () => {
  const d = repo(); let t = 2_000_000_000_000; const cp = CP.create({ file: store(), now: () => t });
  for (let i = 0; i < 6; i++) { t += 1000; await cp.take('k', d, { text: 'old ' + i }); }
  t += 15 * 86400e3; // the six are now 15 days old
  for (let i = 0; i < 4; i++) { t += 1000; await cp.take('k', d, { text: 'new ' + i }); }
  const a = await cp.prune({ keepCount: 2, keepMs: 14 * 86400e3, hardCap: 100 });
  assert.deepEqual([a.removed, a.kept], [6, 4], 'the 4 under 14 days stay even though only 2 are within the count');
  assert.equal(refs(d).length, 4); assert.deepEqual(cp.list('k').map((x) => x.text), ['new 0', 'new 1', 'new 2', 'new 3']);
  const b = await cp.prune({ keepCount: 2, keepMs: 14 * 86400e3, hardCap: 3 });
  assert.deepEqual([b.removed, b.kept], [1, 3], 'the hard cap bounds the age rule'); assert.equal(refs(d).length, 3);
  t += 15 * 86400e3; // now everything is old: only the newest 2 stay
  const c = await cp.prune({ keepCount: 2, keepMs: 14 * 86400e3, hardCap: 100 });
  assert.deepEqual([c.removed, c.kept], [1, 2]); assert.deepEqual(refs(d).length, 2);
  assert.equal((await cp.take('k', d, { text: 'after' })).record.n, 11, 'numbers are never reused');
});

test('a rewind that can still be redone keeps its copy through pruning', async () => {
  const d = repo(); let t = 3_000_000_000_000; const cp = CP.create({ file: store(), now: () => t });
  const first = await cp.take('k', d, { text: 'm1' }); w(d, 'a.txt', 'x\n'); await cp.restore('k', first.record.n, d);
  const keep = cp.redoOf('k').ref; t += 40 * 86400e3;
  await cp.prune({ keepCount: 0, keepMs: 1, hardCap: 0 });
  assert.ok(refs(d).includes(keep)); assert.deepEqual(cp.list('k').map((x) => x.kind), ['rewind']);
});

test('records whose repository is gone are dropped without an error; "delete checkpoints" removes a whole chat\'s', async () => {
  const d = repo(); const e = repo(); const cp = CP.create({ file: store() });
  await cp.take('gone', d, { text: 'm' }); await cp.take('k', e, { text: 'm1' }); await cp.take('k', e, { text: 'm2' });
  fs.rmSync(d, { recursive: true, force: true });
  const p = await cp.prune({ keepCount: 0, keepMs: 0, hardCap: 0 }); assert.equal(p.removed, 3); assert.equal(p.errors, 0); assert.equal(refs(e).length, 0);
  await cp.take('k', e, { text: 'm3' }); await cp.take('k', e, { text: 'm4' });
  assert.equal(cp.count('k'), 2); assert.deepEqual(await cp.remove('k'), { removed: 2 }); assert.equal(cp.count('k'), 0); assert.equal(refs(e).length, 0);
});

test('a chat that started as "new" takes its real key; its records come with it', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  const t = await cp.take('new', d, { text: 'first message', tag: 'tag1' });
  assert.equal(cp.adopt('tag1', 'claude:real'), 1);
  assert.equal(cp.count('new'), 0); const l = cp.list('claude:real'); assert.equal(l.length, 1); assert.equal(l[0].key, 'claude:real'); assert.equal(g(d, 'rev-parse', l[0].ref), t.record.sha);
  assert.equal((await cp.take('claude:real', d, { text: 'second' })).record.n, 2);
});

test('which commands are risky: delete, reset, rebase, force-push; plain reads and builds are not', () => {
  const yes = ['rm -rf build', 'git reset --hard HEAD~1', 'git rebase main', 'git push --force origin x', 'git push -f', 'git clean -fd', 'Remove-Item -Recurse out', 'del /s /q tmp', 'git checkout -- .', 'git stash drop', 'find . -name "*.tmp" -delete', 'cd x && rm a.txt'];
  const no = ['git status', 'npm test', 'git push origin main', 'ls -la', 'cat rmdir.txt', 'git log --oneline', 'echo "reset the form"', 'node build.js', 'git checkout main'];
  for (const c of yes) assert.equal(CP.isRisky('Bash', c), true, c);
  for (const c of no) assert.equal(CP.isRisky('Bash', c), false, c);
  assert.equal(CP.isRisky('Edit', 'rm -rf x'), false, 'only shell steps');
  assert.equal(CP.isRisky('shell', 'rm -rf x'), true);
});

test('Last reply, exact: the copy from before the message against the folder now', async () => {
  const d = repo(); const cp = CP.create({ file: store() });
  w(d, 'a.txt', 'one\nbefore the message\n'); w(d, 'untouched.txt', 'u\n'); // already there when the message goes out
  const t = await cp.take('k', d, { text: 'm1' });
  w(d, 'a.txt', 'one\nbefore the message\nthe reply added this\n'); w(d, 'made.txt', 'new file\n'); fs.unlinkSync(path.join(d, 'src/b.js'));
  const now = await CP.currentTree(d);
  const v = await C.view(d, 'last', { exact: { from: t.record.sha, to: now.tree, at: t.record.at }, files: ['a.txt'] });
  assert.equal(v.ok, true); assert.ok(v.exact, 'says it is exact'); assert.match(v.note, /^Exact/);
  const by = Object.fromEntries(v.files.map((f) => [f.path, f]));
  assert.deepEqual(Object.keys(by).sort(), ['a.txt', 'made.txt', 'src/b.js'], 'only what changed since the copy: not the changes that were there before the message');
  assert.equal(by['a.txt'].add, 1); assert.equal(by['a.txt'].del, 0); assert.equal(by['made.txt'].status, 'A'); assert.equal(by['src/b.js'].status, 'D');
  const f = await C.fileView(d, 'last', 'a.txt', { exact: { from: t.record.sha, to: now.tree } }); assert.equal(f.ok, true); assert.equal(f.file.add, 1);
  const quiet = await C.view(d, 'last', { exact: { from: t.record.sha, to: t.record.tree } }); assert.equal(quiet.files.length, 0); assert.match(quiet.note, /Nothing in this folder has changed/);
});

test('saving is quick on a small repository', async () => {
  const d = repo(); for (let i = 0; i < 200; i++) w(d, 'f/' + i + '.txt', 'x' + i + '\n');
  g(d, 'add', '-A'); g(d, 'commit', '-q', '-m', 'many'); w(d, 'f/3.txt', 'changed\n'); w(d, 'n.txt', 'n\n');
  const cp = CP.create({ file: store() }); const t0 = Date.now(); const t = await cp.take('k', d, { text: 'm' }); const ms = Date.now() - t0;
  assert.ok(t.record); assert.ok(ms < 5000, 'took ' + ms + ' ms');
});

test('a folder with thousands of new files, or a huge new file, cannot bloat .git: tracked changes are saved, those new files are left out and counted', async () => {
  const d = repo(); const cp = CP.create({ file: store() }); const old = { ...CP.LIMITS };
  try {
    CP.LIMITS.maxNew = 3; CP.LIMITS.maxBytes = 50;
    w(d, 'a.txt', 'one changed\n');
    for (let i = 0; i < 5; i++) w(d, 'junk/f' + i + '.txt', 'x\n');
    const many = await cp.take('k', d, { text: 'many new files' });
    assert.equal(many.record.skipped, 5, JSON.stringify(many)); assert.deepEqual(g(d, 'ls-tree', '-r', '--name-only', many.record.sha).split('\n').sort(), ['a.txt', 'old/c.txt', 'src/b.js']);
    assert.equal(g(d, 'show', many.record.sha + ':a.txt'), 'one changed', 'tracked changes are still in it');
    fs.rmSync(path.join(d, 'junk'), { recursive: true }); w(d, 'small.txt', 'ok\n'); w(d, 'big.bin', 'y'.repeat(200));
    const big = await cp.take('k', d, { text: 'one big file' });
    assert.equal(big.record.skipped, 1); assert.ok(g(d, 'ls-tree', '-r', '--name-only', big.record.sha).split('\n').includes('small.txt')); assert.ok(!g(d, 'ls-tree', '-r', '--name-only', big.record.sha).split('\n').includes('big.bin'));
    // a rewind leaves the skipped files alone: they are in neither copy
    const res = await cp.restore('k', big.record.n, d); assert.equal(res.ok, true, JSON.stringify(res)); assert.equal(r(d, 'big.bin'), 'y'.repeat(200));
  } finally { Object.assign(CP.LIMITS, old); }
});
