// When the header's "+12 -3" is counted again (Dec 22, 2026; src/reviewhub.js). Before: every 6 s whatever happened, so in a folder where
// git needs 7 s it never stopped. The counting itself is a stand-in here; the folder and the watching are real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const C = require('../src/changes.js');
const { createReviewHub } = require('../src/reviewhub.js');

const WATCHES = process.platform === 'win32' || process.platform === 'darwin'; // elsewhere a folder tree is not watched, so it is counted as if something had changed
function world({ took = 200, repo = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-when-')); if (repo) execFileSync('git', ['init', '-q', '-b', 'main', dir], { windowsHide: true }); fs.mkdirSync(path.join(dir, 'src'));
  const w = { dir, now: 1e12, n: 0, seen: true, view: 'claude:a', files: 1, tick: null, sent: [] }; const real = C.countChanges;
  C.countChanges = async () => { w.n += 1; w.now += took; return { repo: true, files: w.files, add: 1, del: 0, branch: 'main', upstream: '', top: dir }; };
  const hub = createReviewHub({ prefs: () => ({}), save() {}, usageLog() {}, handle: (n, f) => { w['h:' + n] = f; }, every: (f, ms) => { if (ms === 6000) w.tick = f; }, send: (c, x) => w.sent.push([c, x]), sessions: () => [{ key: 'claude:a', cwd: dir }, { key: 'claude:b', cwd: dir }], viewKey: () => w.view, itemsOf: () => [], now: () => w.now, visible: () => w.seen });
  w.hub = hub; w.pass = async (ms, step = 6000) => { const from = w.n; for (let t = 0; t < ms; t += step) { w.now += step; await w.tick(); } return w.n - from; }; w.settle = () => new Promise((r) => { setTimeout(r, 350); }); w.done = () => { hub.stopCounting(); C.countChanges = real; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); };
  return w;
}

test('what is done in a terminal and writes no file of the project shows at the next look: a first push, a rule for ignored files', async () => {
  const w = world(); const git = (...a) => execFileSync('git', ['-C', w.dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { windowsHide: true, encoding: 'utf8' }); const far = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-far-'));
  try {
    execFileSync('git', ['init', '-q', '--bare', far], { windowsHide: true }); fs.writeFileSync(path.join(w.dir, 'a.txt'), 'x'); git('add', '-A'); git('commit', '-q', '-m', 'one'); git('remote', 'add', 'origin', far); git('switch', '-q', '-c', 'feat');
    await w.pass(6000); await w.settle(); await w.pass(6000); await w.settle(); if (WATCHES) assert.equal(await w.pass(60000), 0, 'quiet');
    git('push', '-q', '-u', 'origin', 'feat'); assert.ok(await w.pass(6000) >= 1, 'git push -u: the branch is on the server now'); await w.settle(); await w.pass(6000);
    fs.mkdirSync(path.join(w.dir, '.git', 'info'), { recursive: true }); fs.appendFileSync(path.join(w.dir, '.git', 'info', 'exclude'), '*.log\n'); assert.ok(await w.pass(6000) >= 1, '.git/info/exclude: other files count now');
  } finally { w.done(); fs.rmSync(far, { recursive: true, force: true, maxRetries: 3 }); }
});

test('nothing changed: not counted again; a file written: counted at the next look', { skip: !WATCHES && 'folder trees are only watched on Windows and macOS' }, async () => {
  const w = world();
  try {
    assert.equal(await w.pass(6000), 1, 'the first look counts'); await w.settle(); assert.equal(await w.pass(60000), 0, 'a quiet minute starts no git');
    fs.writeFileSync(path.join(w.dir, 'src', 'a.txt'), 'x'); await w.settle(); w.files = 2; assert.equal(await w.pass(6000), 1); assert.equal(w.sent.filter(([c]) => c === 'changes-count').pop()[1].files, 2);
    await w.settle(); assert.equal(await w.pass(30000), 0); fs.mkdirSync(path.join(w.dir, 'new', 'deep'), { recursive: true }); fs.writeFileSync(path.join(w.dir, 'new', 'deep', 'b.txt'), 'x'); await w.settle(); assert.equal(await w.pass(6000), 1, 'a new folder too');
  } finally { w.done(); }
});

test('git\'s own changes count too: another branch, a commit, a fetch', { skip: !WATCHES && 'folder trees are only watched on Windows and macOS' }, async () => {
  const w = world();
  try { await w.pass(6000); await w.settle(); for (const f of ['index', 'FETCH_HEAD', 'HEAD']) { assert.equal(await w.pass(12000), 0, 'quiet before ' + f); fs.writeFileSync(path.join(w.dir, '.git', f), f === 'HEAD' ? 'ref: refs/heads/other\n' : 'changed ' + f); assert.equal(await w.pass(6000), 1, f); await w.settle(); } } finally { w.done(); }
});

test('a slow folder is counted seldom, however much changes in it', async () => {
  const w = world({ took: 4000 });
  try { let n = 0; for (let i = 0; i < 20; i += 1) { fs.writeFileSync(path.join(w.dir, 'src', 'busy.txt'), String(i)); n += await w.pass(6000); await new Promise((r) => { setTimeout(r, 30); }); } assert.ok(n >= 2 && n <= 3, n + ' counts of 4 s in 2 minutes of constant writing'); } finally { w.done(); }
});

test('a quick folder with constant changes is still counted every 6 s', async () => {
  const w = world({ took: 100 }); try { let n = 0; for (let i = 0; i < 5; i += 1) { fs.writeFileSync(path.join(w.dir, 'src', 'busy.txt'), String(i)); await w.settle(); n += await w.pass(6000); } assert.equal(n, 5); } finally { w.done(); }
});

test('a reply that ended, or opening the chat, counts at once even in a slow folder', async () => {
  const w = world({ took: 9000 });
  try { await w.pass(6000); assert.equal(await w.pass(12000), 0); w.hub.onRunEnd('claude:a'); assert.equal(await w.pass(6000), 1); w.hub.onRunEnd('claude:other'); assert.equal(await w.pass(6000), 0, 'another chat\'s reply'); w.hub.onOpen('claude:a'); await w.settle(); assert.equal(w.n, 3); } finally { w.done(); }
});

test('a folder that is no git project: looked at once, and again when it becomes one', async () => {
  const w = world({ repo: false }); try { assert.equal(await w.pass(6000), 1); await w.settle(); fs.writeFileSync(path.join(w.dir, 'src', 'a.txt'), 'x'); await w.settle(); assert.equal(await w.pass(60000), 0); execFileSync('git', ['init', '-q', w.dir], { windowsHide: true }); assert.equal(await w.pass(6000), 1); } finally { w.done(); }
});

test('the folder can be deleted while it is watched', async () => {
  const w = world(); try { await w.pass(6000); await w.settle(); fs.rmSync(w.dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); await w.settle(); assert.equal(fs.existsSync(w.dir), false); fs.mkdirSync(w.dir); assert.ok(fs.existsSync(w.dir), 'and made again under the same name'); } finally { w.done(); }
});

test('a window that is not on the screen counts nothing; back on the screen it does', async () => {
  const w = world(); try { w.seen = false; assert.equal(await w.pass(60000), 0); w.seen = true; assert.equal(await w.pass(6000), 1); } finally { w.done(); }
});
