// The project's exact state to Claude's cloud, and what changed there back (Dec 29, 2026; src/cloudcopy.js). Real git projects in the
// temp folder; "the cloud" is a clone that gets what Claude Code uploads: the commit, the branch and the changes of the copy.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const C = require('../src/cloudcopy');

const WHO = ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null'];
const g = (cwd, args, o = {}) => execFileSync('git', [...WHO, ...args], { cwd, encoding: 'utf8', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], ...o }).replace(/\s+$/, '');
const bash = (() => { if (process.platform !== 'win32') return 'bash'; const at = path.resolve(g(os.tmpdir(), ['--exec-path']), '..', '..', '..', 'bin', 'bash.exe'); return fs.existsSync(at) ? at : ''; })();
function clean(dir) { const all = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) all(p); else try { fs.chmodSync(p, 0o666); } catch { /* gone */ } } }; try { all(dir); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system's temp cleaning */ } }
function rig(t, { crlf = false } = {}) {
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-copy-'))); t.after(() => clean(tmp)); const pc = path.join(tmp, 'my shop ü'); fs.mkdirSync(pc); g(pc, ['init', '-q', '-b', 'main']); g(pc, ['config', 'core.autocrlf', String(crlf)]);
  const w = (rel, text, at = pc) => { const f = path.join(at, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  w('a.txt', 'one\ntwo\nthree\n'); w('src/deep/b.js', 'module.exports = 1;\n'); w('gone.txt', 'bye\n'); w('pic.bin', Buffer.from([0, 1, 2, 255, 254, 10, 13, 0])); w('.gitignore', 'secret.env\nnode_modules/\n'); w('same.txt', 'never touched\n'); g(pc, ['add', '-A']); g(pc, ['commit', '-q', '-m', 'one']); w('a.txt', 'one\ntwo\nthree\nfour\n'); g(pc, ['commit', '-qam', 'two']);
  if (crlf) { fs.rmSync(path.join(pc, 'a.txt')); fs.rmSync(path.join(pc, 'same.txt')); g(pc, ['checkout', '--', 'a.txt', 'same.txt']); }
  return { tmp, pc, w, copy: path.join(tmp, 'app', 'copies', 'shop-1') };
}
const messy = (r) => { r.w('a.txt', 'ONE\ntwo\nthree\nfour\n'); r.w('new part/ñ.txt', 'new here\n'); fs.rmSync(path.join(r.pc, 'gone.txt')); r.w('secret.env', 'KEY=1\n'); g(r.pc, ['add', 'a.txt']); r.w('a.txt', 'ONE\ntwo\nthree\nfour\nfive\n'); }; // staged, then changed again; a new file; a deleted one; one git ignores
const treeOf = (dir) => { const i = path.join(os.tmpdir(), 'tm-t-' + Math.random().toString(36).slice(2)); const env = { ...process.env, GIT_INDEX_FILE: i }; try { g(dir, ['read-tree', 'HEAD'], { env }); g(dir, ['add', '-A'], { env }); return g(dir, ['write-tree'], { env }); } finally { fs.rmSync(i, { force: true }); } };
function upload(r, name = 'vm') { // what Claude Code does with the folder: its commit and branch, and the changes git sees
  const vm = path.join(r.tmp, name); execFileSync('git', ['clone', '-q', '--no-local', '-c', 'core.autocrlf=false', r.copy, vm], { windowsHide: true, stdio: 'pipe' }); g(vm, ['remote', 'remove', 'origin']); const d = execFileSync('git', ['diff', '--binary', 'HEAD'], { cwd: r.copy, windowsHide: true, maxBuffer: 1e8 }); if (d.length) execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: vm, input: d, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); return vm;
}
const own = '.claude/settings.local.json'; // the app's own file in the copy: never on the PC
const listOf = (dir, tree) => g(dir, ['ls-tree', '-r', tree]).split('\n').filter((l) => !l.endsWith(own)); const same = (a, b, why) => assert.deepEqual(listOf(...a), listOf(...b), why); // [folder, tree]
const snap = (dir) => ({ status: g(dir, ['status', '--porcelain', '-uall']), head: g(dir, ['rev-parse', 'HEAD']), refs: g(dir, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes', 'refs/stash']), trees: g(dir, ['worktree', 'list']) });

describe('the copy, and the way back', { concurrency: 4 }, () => { // side by side: each has its own folder, and git starts slowly on Windows
for (const light of [true, false]) test(`make: the cloud gets the exact state, and the folder on the PC is not touched (${light ? 'light' : 'whole'} copy)`, async (t) => {
  const r = rig(t); messy(r); const before = snap(r.pc); const m = await C.make(r.pc, r.copy, { light }); assert.equal(m.error, undefined, m.error);
  assert.deepEqual([m.branch, m.head, m.changed, m.upload, m.history], ['main', before.head, 3, true, true]); same([r.pc, m.tree], [r.pc, treeOf(r.pc)]);
  const vm = upload(r); same([vm, treeOf(vm)], [r.pc, m.tree], 'the same files, byte for byte'); assert.equal(g(vm, ['log', '--format=%s']), 'two\none'); assert.equal(g(vm, ['branch', '--show-current']), 'main'); assert.equal(fs.readFileSync(path.join(vm, 'new part', 'ñ.txt'), 'utf8'), 'new here\n');
  assert.ok(!fs.existsSync(path.join(vm, 'gone.txt'))); assert.ok(!fs.existsSync(path.join(vm, 'secret.env')), 'what git ignores stays here'); assert.deepEqual(snap(r.pc), before);
  if (light) assert.ok(!fs.existsSync(path.join(r.copy, 'same.txt')), 'a file that did not change is not written');
});

test('make again: nothing of the last time is left, whatever happened in between', async (t) => {
  const r = rig(t); messy(r); await C.make(r.pc, r.copy, { light: true }); g(r.pc, ['add', '-A']); g(r.pc, ['checkout', '-q', '-b', 'feature/x']); g(r.pc, ['commit', '-q', '-m', 'three']); r.w('only now.txt', '1\n');
  const m = await C.make(r.pc, r.copy, { light: true }); assert.deepEqual([m.error, m.branch, m.changed], [undefined, 'feature/x', 1]); assert.equal(g(r.copy, ['for-each-ref', '--format=%(refname)', 'refs/heads']), 'refs/heads/feature/x'); { const v = upload(r); same([v, treeOf(v)], [r.pc, m.tree]); };
});

test('make: no commit yet, no branch, a password in the address of the project, nothing changed', async (t) => {
  const r = rig(t); g(r.pc, ['remote', 'add', 'origin', 'https://someone:tok3n@example.com/o/shop.git']); g(r.pc, ['checkout', '-q', '--detach']); const m = await C.make(r.pc, r.copy, { light: true });
  assert.deepEqual([m.error, m.changed, m.head], [undefined, 0, g(r.pc, ['rev-parse', 'HEAD'])]); assert.ok(m.branch); assert.equal(g(r.copy, ['remote', 'get-url', 'origin']), 'https://example.com/o/shop.git'); assert.ok(!fs.readFileSync(path.join(r.copy, '.git', 'config'), 'utf8').includes('tok3n')); { const v = upload(r); same([v, treeOf(v)], [r.pc, m.tree]); };
  const e = path.join(r.tmp, 'empty'); fs.mkdirSync(e); g(e, ['init', '-q', '-b', 'main']); r.w('x.txt', 'x\n', e); const c2 = path.join(r.tmp, 'app', 'copies', 'e'); const n = await C.make(e, c2, { light: true }); assert.equal(n.error, undefined, n.error); { const v = upload({ ...r, copy: c2 }, 'vm2'); same([v, treeOf(v)], [e, n.tree]); };
  assert.match((await C.make(path.join(r.tmp, 'app'), c2, {})).error, /not a git/); assert.match((await C.make(path.join(r.tmp, 'nowhere'), c2, {})).error, /./);
});

test('make: a long history is left out, and a project that is too big is said', async (t) => {
  const r = rig(t); for (let i = 0; i < 3; i += 1) { r.w('big.txt', noise(225).toString('base64')); g(r.pc, ['add', '-A']); g(r.pc, ['commit', '-q', '-m', 'big ' + i]); } r.w('a.txt', 'changed\n');
  const m = await C.make(r.pc, r.copy, { light: true, maxMb: 0.5 }); assert.deepEqual([m.error, m.history, m.changed], [undefined, false, 1]); assert.notEqual(m.head, g(r.pc, ['rev-parse', 'HEAD'])); const vm = upload(r); same([vm, treeOf(vm)], [r.pc, m.tree]); assert.equal(g(vm, ['rev-list', '--count', 'HEAD']), '1');
  const no = await C.make(r.pc, r.copy, { light: true, maxMb: 0.1 }); assert.equal(no.tooBig, 1); assert.match(no.error, /too big to go along, also without its pictures and videos/);
});

for (const light of [true, false]) test(`make: from a project that is too big its largest pictures and videos stay here, never code or text; after the way back they are as they were (${light ? 'light' : 'whole'} copy)`, { skip: bash ? false : 'no bash here' }, async (t) => {
  const r = rig(t); r.w('shots/big one ü.png', noise(400)); r.w('shots/film.MP4', noise(300)); r.w('shots/middle.png', noise(150)); r.w('shots/small.png', noise(20)); r.w('src/huge.ts', noise(200).toString('base64')); g(r.pc, ['add', '-A']); g(r.pc, ['commit', '-q', '-m', 'pictures']); r.w('a.txt', 'ONE\n'); r.w('shots/new.png', noise(250));
  const here = ['shots/big one ü.png', 'shots/film.MP4', 'shots/new.png']; const was = here.map((f) => fs.readFileSync(path.join(r.pc, f)).toString('hex')); const before = snap(r.pc); assert.deepEqual(await C.measure(r.pc, { maxMb: 0.6, roomMb: 0.5 }), { mb: 1, big: 2, bigMb: 1, tooBig: false }); assert.deepEqual(await C.measure(r.pc), { mb: 2, big: 0, bigMb: 0, tooBig: false });
  const m = await C.make(r.pc, r.copy, { light, maxMb: 0.6, roomMb: 0.5, ref: C.refFor('claude:x') }); assert.equal(m.error, undefined, m.error); assert.deepEqual([m.history, m.changed, m.big], [false, 1, { n: 3, mb: 1, where: ['shots (3)'] }]); const vm = upload(r); same([vm, treeOf(vm)], [r.pc, m.tree]); for (const f of here) assert.ok(!fs.existsSync(path.join(vm, f)), f); for (const f of ['shots/middle.png', 'shots/small.png', 'src/huge.ts']) assert.ok(fs.existsSync(path.join(vm, f)), f); assert.deepEqual(snap(r.pc), before);
  g(r.pc, ['reflog', 'expire', '--expire=now', '--all']); g(r.pc, ['gc', '-q', '--prune=now']); inVm(r, vm); r.w('shots/film.MP4', 'another film\n', vm); const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), { keep: path.join(r.tmp, 'app', 'theirs') }); assert.deepEqual([b.error, b.both], [undefined, ['shots/film.MP4']]); assert.ok(b.written.includes('late.txt') && b.removed.includes('src/deep/b.js')); assert.deepEqual(here.map((f) => fs.readFileSync(path.join(r.pc, f)).toString('hex')), was);
});

test('which names say that a file holds keys or a login', () => {
  const yes = ['.env', '.env.local', '.env.production.local', 'app/prod.env', '.npmrc', 'home/.git-credentials', 'id_rsa', 'k/id_ed25519', 'server.PEM', 'a.key', 'store.p12', 'clay.token', 'run/token', 'token-me.txt', 'cookies.txt', 'auth.json', '.x-auth-debug.json', 'client_secret_123.apps.example.com.json'.replace('example', 'web'), 'my-service-account.json', 'storageState.json', 'firebase-adminsdk-x1.json', 'standin-key', 'API keys', 'passwords.csv', '.auth/user.json', 'x/.aws/config', 'Secrets.yaml', '.claude/GITHUB_TOKENS.md', 'CONTENT_STUDIO_SECRETS.md', 'docs/secrets.md', 'Passwords.docx', 'logins.xlsx', 'api keys.md', 'KEYS.md', 'my creds.pdf'];
  const no = ['.env.example', '.env.sample', 'src/tokens.js', 'src/auth.ts', 'tokenizer.py', 'monkey.txt', 'keyboard.json', 'author.json', 'SCHEMA_DRIFT_RECOVERY.md', 'login.md', 'monkeys.md', 'a-long-report-about-token-cost-and-discipline-in-2026.md', 'environment.ts', 'src/cookie-banner.tsx', 'turkey', 'env.d.ts', 'secrets/index.ts', '274_may29_a_long_talk_about_secrets_and_config_and_the_client_id_and_more', 'credentials.template.json'];
  assert.deepEqual(yes.filter((f) => !C.holdsKeys(f)), []); assert.deepEqual(no.filter((f) => C.holdsKeys(f)), []);
});
const noise = (kb) => require('node:crypto').randomBytes(kb * 1024); // it does not get smaller by packing
const withKeys = (r) => { r.w('.env', 'KEY=1\n'); r.w('.env.example', 'KEY=\n'); r.w('run/token-me.txt', 'abc\n'); r.w('certs/Server.PEM', 'x\n'); r.w('src/tokens.js', 'export const blue = 1;\n'); r.w('a.txt', 'ONE\n'); };
test('make: files whose names say that they hold keys or a login stay here, new ones and changed ones', async (t) => {
  const r = rig(t); r.w('conf/secrets.json', '{"key":""}\n'); r.w('old.key', 'k\n'); g(r.pc, ['add', '-A', '-f']); g(r.pc, ['commit', '-q', '-m', 'three']); withKeys(r); r.w('conf/secrets.json', '{"key":"real"}\n'); fs.rmSync(path.join(r.pc, 'old.key')); g(r.pc, ['add', '.env']); const before = snap(r.pc);
  for (const [light, name] of [[true, 'vm'], [false, 'vm-whole']]) {
    const m = await C.make(r.pc, r.copy, { light }); assert.equal(m.error, undefined, m.error); assert.deepEqual([m.keys, m.changed], [['.env', 'certs/Server.PEM', 'conf/secrets.json', 'run/token-me.txt'], 4]); const vm = upload(r, name); same([vm, treeOf(vm)], [r.pc, m.tree]);
    for (const f of ['.env', 'certs/Server.PEM', 'run/token-me.txt', 'old.key']) assert.ok(!fs.existsSync(path.join(vm, f)), f); assert.equal(fs.readFileSync(path.join(vm, 'conf/secrets.json'), 'utf8'), '{"key":""}\n', 'as it is in the last commit'); for (const f of ['.env.example', 'src/tokens.js']) assert.ok(fs.existsSync(path.join(vm, f)), f);
  }
  assert.deepEqual(snap(r.pc), before); const e = path.join(r.tmp, 'empty'); fs.mkdirSync(e); g(e, ['init', '-q', '-b', 'main']); r.w('x.txt', 'x\n', e); r.w('.env.local', 'K=1\n', e); const c2 = path.join(r.tmp, 'app', 'copies', 'e'); const n = await C.make(e, c2, { light: true }); assert.deepEqual([n.error, n.keys], [undefined, ['.env.local']]); assert.ok(!fs.existsSync(path.join(upload({ ...r, copy: c2 }, 'vm2'), '.env.local')), 'a project without a commit too');
});

test('make: a new document with a key in it stays too; code and what git knows go; a git project inside the project does not travel, and is left alone', { skip: bash ? false : 'no bash here' }, async (t) => {
  const r = rig(t); const key = 'gh' + 'p_' + 'a1B2'.repeat(9); r.w('docs/guide.md', 'old\n'); g(r.pc, ['add', '-A']); g(r.pc, ['commit', '-q', '-m', 'three']); r.w('docs/guide.md', `now with ${key}\n`); r.w('notes/setup.md', `Use this:\n${key}\n`); r.w('notes/db.txt', 'postgres://me:' + 'Tr0ub4dor' + '@db.example.com/x\n'); r.w('src/fake.test.js', `const k = '${key}';\n`); r.w('notes/fine.md', 'a task-detail-panel-of-2026-with-many-words, sk-learn, password: ask me\n');
  const inner = path.join(r.pc, 'inner app'); fs.mkdirSync(inner); g(inner, ['init', '-q', '-b', 'main']); r.w('x.txt', 'x\n', inner); g(inner, ['add', '-A']); g(inner, ['commit', '-q', '-m', 'inner']);
  const m = await C.make(r.pc, r.copy, { light: true }); assert.equal(m.error, undefined, m.error); assert.deepEqual([m.keys, m.nested, m.changed], [['notes/db.txt', 'notes/setup.md'], ['inner app'], 3]); const vm = upload(r); same([vm, treeOf(vm)], [r.pc, m.tree]); assert.ok(!fs.existsSync(path.join(vm, 'inner app'))); assert.ok(fs.existsSync(path.join(vm, 'src/fake.test.js')) && fs.existsSync(path.join(vm, 'notes/fine.md')));
  inVm(r, vm); const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), {}); assert.deepEqual([b.error, b.both], [undefined, []]); assert.ok(b.written.includes('late.txt')); assert.equal(fs.readFileSync(path.join(inner, 'x.txt'), 'utf8'), 'x\n'); assert.match(fs.readFileSync(path.join(r.pc, 'notes/setup.md'), 'utf8'), /^Use this/);
});

test('make: the copy takes the tools away that wait for an OK nobody can give there; the folder on the PC never sees that file', { skip: bash ? false : 'no bash here' }, async (t) => {
  const L = '.claude/settings.local.json'; const r = rig(t); r.w('a.txt', 'ONE\n'); const m = await C.make(r.pc, r.copy, { light: true }); assert.deepEqual([m.error, m.changed, m.upload], [undefined, 1, true]); const vm = upload(r); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(vm, L), 'utf8')), { permissions: { deny: ['mcp__claude-code-remote'] } }); assert.ok(!fs.existsSync(path.join(r.pc, '.claude')));
  inVm(r, vm); r.w(L, '{"model":"x"}\n', vm); const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), {}); assert.deepEqual([b.error, b.both], [undefined, []]); assert.ok(!b.written.includes(L)); assert.ok(!fs.existsSync(path.join(r.pc, '.claude')));
  r.w(L, '{"env":{"A":"1"},"permissions":{"allow":["Bash"],"deny":["WebFetch"]}}\n'); g(r.pc, ['add', '-A', '-f']); g(r.pc, ['commit', '-q', '-m', 'mine']); const m2 = await C.make(r.pc, r.copy, { light: false }); assert.equal(m2.changed, 0); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(upload(r, 'vm2'), L), 'utf8')), { env: { A: '1' }, permissions: { allow: ['Bash'], deny: ['WebFetch', 'mcp__claude-code-remote'] } }); assert.match(fs.readFileSync(path.join(r.pc, L), 'utf8'), /^\{"env"/);
  const d = path.join(r.tmp, 'app', 'copies', 'none'); await C.empty(d); assert.match(g(d, ['show', 'HEAD:' + L]), /mcp__claude-code-remote/); assert.equal(g(d, ['status', '--porcelain']), '');
});

test('look: what the panel says about a folder', async (t) => {
  const r = rig(t); messy(r); g(r.pc, ['remote', 'add', 'origin', 'git@github.com:someone/web-shop.git']); assert.deepEqual(await C.look(path.join(r.pc, 'src', 'deep')), { top: r.pc, name: 'web-shop', branch: 'main', changed: 3, many: 0 });
  g(r.pc, ['remote', 'remove', 'origin']); assert.equal((await C.look(r.pc)).name, 'my shop ü'); assert.equal((await C.look(r.tmp)).top, ''); assert.equal((await C.look('')).top, '');
});

test('empty: a chat without a project still has a place to start from', async (t) => {
  const r = rig(t); const d = path.join(r.tmp, 'app', 'copies', 'none'); const m = await C.empty(d); assert.equal(m.error, undefined, m.error); assert.equal(g(d, ['status', '--porcelain']), ''); assert.equal(g(d, ['rev-list', '--count', 'HEAD']), '1'); assert.deepEqual(await C.empty(d), m, 'made once');
});

// ---------- back ----------
const need = { skip: bash ? false : 'no bash here' };
const rowsFrom = (vm, m, { drop = -1, spoil = false } = {}) => { // what the cloud answers to the app's request: the script's own line, then each part
  const line = execFileSync(bash, ['-c', C.packScript(m.head).replace(/\/tmp\/tm-files/g, './.git/tm-files')], { cwd: vm, encoding: 'utf8', windowsHide: true }).trim(); const n = Number(/parts (\d+)/.exec(line)[1]); const rows = [{ who: 'user', text: 'x' }, { who: 'tool', name: 'Bash', text: '{}' }, { who: 'result', text: line }];
  for (let i = 0; i < n; i += 1) { if (i === drop) continue; let p = fs.readFileSync(path.join(vm, '.git', 'tm-files', 'p' + String(i).padStart(3, '0')), 'utf8'); if (spoil && i === 0) p = p.replace(/[A-Za-z]/, (c) => (c === 'Q' ? 'R' : 'Q')); rows.push({ who: 'tool', name: 'Bash', text: 'cat' }, { who: 'result', text: p }); } return rows;
};
const inVm = (r, vm) => { r.w('a.txt', 'ONE\ntwo\nthree\nfour\nfive\nfrom the cloud: ü €\n', vm); r.w('docs/cloud.md', '# new\n', vm); fs.rmSync(path.join(vm, 'src/deep/b.js')); fs.writeFileSync(path.join(vm, 'pic.bin'), Buffer.from([9, 0, 13, 10, 200, 1])); g(vm, ['add', '-A']); g(vm, ['commit', '-q', '-m', 'work']); r.w('late.txt', 'not committed\n', vm); };

for (const crlf of [false, true]) test(`back: every file the cloud changed, byte for byte${crlf ? ', with Windows line ends' : ''}`, need, async (t) => {
  const r = rig(t, { crlf }); messy(r); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); inVm(r, vm); const pack = C.readPack(rowsFrom(vm, m)); assert.equal(pack.error, undefined, pack.error);
  const staged = g(r.pc, ['diff', '--cached', '--name-only']); const b = await C.bringIn(r.pc, m, pack, { keep: path.join(r.tmp, 'app', 'theirs') }); assert.equal(b.error, undefined, b.error);
  assert.deepEqual([b.written.sort(), b.removed, b.both], [['a.txt', 'docs/cloud.md', 'late.txt', 'pic.bin'], ['src/deep/b.js'], []]); same([r.pc, treeOf(r.pc)], [vm, treeOf(vm)]); const nl = crlf ? '\r\n' : '\n';
  assert.equal(fs.readFileSync(path.join(r.pc, 'a.txt'), 'utf8'), ['ONE', 'two', 'three', 'four', 'five', 'from the cloud: ü €', ''].join(nl)); assert.deepEqual([...fs.readFileSync(path.join(r.pc, 'pic.bin'))], [9, 0, 13, 10, 200, 1]);
  assert.equal(g(r.pc, ['diff', '--cached', '--name-only']), staged, 'what you had staged stays staged'); assert.equal(fs.readFileSync(path.join(r.pc, 'secret.env'), 'utf8'), 'KEY=1\n'); assert.equal(g(r.pc, ['rev-parse', 'HEAD']), m.head);
});

test('back: a file that changed here too is left alone, and the cloud\'s version is kept beside', need, async (t) => {
  const r = rig(t); messy(r); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); inVm(r, vm); const pack = C.readPack(rowsFrom(vm, m)); r.w('a.txt', 'mine, since then\n'); r.w('late.txt', 'mine too\n'); r.w('docs/cloud.md', '# new\n'); const keep = path.join(r.tmp, 'app', 'theirs');
  const b = await C.bringIn(r.pc, m, pack, { keep }); assert.deepEqual([b.written.sort(), b.removed, b.both.sort()], [['docs/cloud.md', 'pic.bin'], ['src/deep/b.js'], ['a.txt', 'late.txt']]); assert.equal(fs.readFileSync(path.join(r.pc, 'a.txt'), 'utf8'), 'mine, since then\n'); assert.match(fs.readFileSync(path.join(keep, 'cloud', 'a.txt'), 'utf8'), /from the cloud/); assert.equal(fs.readFileSync(path.join(keep, 'before', 'a.txt'), 'utf8'), 'ONE\ntwo\nthree\nfour\nfive\n');
});

test('back: a file here that git does not see is never written over', need, async (t) => {
  const r = rig(t); fs.appendFileSync(path.join(r.pc, '.git', 'info', 'exclude'), 'late.txt\nsame here.txt\n'); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); inVm(r, vm); r.w('same here.txt', 'equal\n', vm); r.w('late.txt', 'mine, git ignores it\n'); r.w('same here.txt', 'equal\n'); const keep = path.join(r.tmp, 'app', 'theirs');
  const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), { keep }); assert.equal(b.error, undefined, b.error); assert.deepEqual(b.both, ['late.txt']); assert.equal(fs.readFileSync(path.join(r.pc, 'late.txt'), 'utf8'), 'mine, git ignores it\n'); assert.equal(fs.readFileSync(path.join(keep, 'cloud', 'late.txt'), 'utf8'), 'not committed\n'); assert.ok(b.written.includes('same here.txt'), 'it is there, as the cloud had it');
});

test('back: the files with keys that stayed here are as they were, and one the cloud made under the same name is not written over them', need, async (t) => {
  const r = rig(t); withKeys(r); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); inVm(r, vm); r.w('.env', 'KEY=from the cloud\n', vm); const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), { keep: path.join(r.tmp, 'app', 'theirs') });
  assert.deepEqual([b.error, b.both], [undefined, ['.env']]); assert.equal(fs.readFileSync(path.join(r.pc, '.env'), 'utf8'), 'KEY=1\n'); assert.equal(fs.readFileSync(path.join(r.pc, 'run/token-me.txt'), 'utf8'), 'abc\n'); assert.ok(fs.existsSync(path.join(r.pc, 'certs/Server.PEM'))); assert.ok(b.written.includes('late.txt'));
});

test('a project with more new files than git is asked to take: those the chat worked on go along, with what lies beside them, and come back changed', need, async (t) => {
  const r = rig(t); const cp = require('../src/checkpoints'); const was = cp.LIMITS.maxNew; cp.LIMITS.maxNew = 25; t.after(() => { cp.LIMITS.maxNew = was; }); for (let i = 0; i < 30; i += 1) r.w(`pile/f${i}.txt`, `pile ${i}\n`); r.w('reports/x/build.cjs', '1\n'); r.w('reports/x/out.html', '<p>one</p>\n'); r.w('reports/y.html', 'other\n'); r.w('loose.txt', 'mine\n'); r.w('a.txt', 'ONE\n');
  const m = await C.make(r.pc, r.copy, { light: true, touched: () => new Set(['reports/x/build.cjs', 'loose.txt', 'a.txt']) }); assert.equal(m.error, undefined, m.error); assert.deepEqual([m.many, m.went, m.changed, m.left], [34, 3, 4, 31]); const vm = upload(r); same([vm, treeOf(vm)], [r.pc, m.tree]); const has = (f) => fs.existsSync(path.join(vm, f)); assert.deepEqual(['reports/x/build.cjs', 'reports/x/out.html', 'loose.txt', 'reports/y.html', 'pile/f3.txt'].map(has), [true, true, true, false, false]);
  r.w('reports/x/out.html', '<p>two</p>\n', vm); r.w('reports/x/more.html', 'new there\n', vm); r.w('pile/f3.txt', 'another\n', vm); r.w('loose.txt', 'from the cloud\n', vm); r.w('loose.txt', 'mine, since then\n'); const b = await C.bringIn(r.pc, m, C.readPack(rowsFrom(vm, m)), { keep: path.join(r.tmp, 'app', 'theirs') });
  assert.deepEqual([b.error, b.written.sort(), b.removed, b.both.sort()], [undefined, ['reports/x/more.html', 'reports/x/out.html'], [], ['loose.txt', 'pile/f3.txt']]); assert.equal(fs.readFileSync(path.join(r.pc, 'reports/x/out.html'), 'utf8'), '<p>two</p>\n'); assert.equal(fs.readFileSync(path.join(r.pc, 'loose.txt'), 'utf8'), 'mine, since then\n'); assert.equal(fs.readFileSync(path.join(r.pc, 'pile/f3.txt'), 'utf8'), 'pile 3\n'); assert.equal(fs.readdirSync(path.join(r.pc, 'pile')).length, 30);
  const went = await C.wentWith(r.pc, m); assert.deepEqual([...went(['pile/f1.txt', 'loose.txt', 'reports/x/out.html'])], ['loose.txt', 'reports/x/out.html']); const none = await C.make(r.pc, r.copy, { light: true }); assert.deepEqual([none.many, none.went], [35, 0]); cp.LIMITS.maxNew = was; const all = await C.make(r.pc, r.copy, { light: true, touched: () => { throw new Error('asked for nothing'); } }); assert.deepEqual([all.many, all.left], [0, 0]);
});

test('back: what a chat without a project made there gets a folder of its own', need, async (t) => {
  const r = rig(t); const d = path.join(r.tmp, 'app', 'copies', 'none'); const m = await C.empty(d); const vm = upload({ ...r, copy: d }, 'vm3'); r.w('report ü.md', '# hello\n', vm); r.w('data/x.csv', '1,2\n', vm); const to = path.join(r.tmp, 'from the cloud'); const u = await C.unpack(d, C.readPack(rowsFrom(vm, m)), to); assert.equal(u.error, undefined, u.error); assert.deepEqual([u.written.sort(), u.folder], [['data/x.csv', 'report ü.md'], to]); assert.equal(fs.readFileSync(path.join(to, 'report ü.md'), 'utf8').trim(), '# hello');
  assert.equal(C.folderFor(r.pc), C.folderFor(r.pc)); assert.notEqual(C.folderFor(r.pc), C.folderFor(r.tmp)); assert.match(C.refFor('claude:x'), /^refs\/tasmeer\/cloud\/[0-9a-f]{10}$/);
});

test('back: nothing changed; a part that is missing; a part that is damaged; another project', need, async (t) => {
  const r = rig(t); messy(r); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); const none = C.readPack(rowsFrom(vm, m)); const s = await C.bringIn(r.pc, m, none, {}); assert.deepEqual([s.error, s.written, s.removed, s.both], [undefined, [], [], []]);
  r.w('noise.bin', require('node:crypto').randomBytes(16000), vm); assert.equal(C.readPack(rowsFrom(vm, m, { drop: 1 })).missing, true); assert.match(C.readPack(rowsFrom(vm, m, { spoil: true })).error, /damaged/); assert.equal(C.readPack([{ who: 'result', text: 'hello' }]).missing, true);
  const ok = C.readPack(rowsFrom(vm, m)); const other = rig(t); assert.match((await C.bringIn(other.pc, m, { ...ok, base: '1234567890123456789012345678901234567890' }, {})).error, /./); assert.match(C.packScript(m.head), new RegExp(m.head)); assert.throws(() => C.packScript('x; rm -rf /'));
});

test('back: too much to print is said, not printed', need, async (t) => {
  const r = rig(t); const m = await C.make(r.pc, r.copy, { light: true }); const vm = upload(r); r.w('huge.bin', require('node:crypto').randomBytes(400 * 1024), vm); const line = execFileSync(bash, ['-c', C.packScript(m.head).replace(/\/tmp\/tm-files/g, './.git/tm-files')], { cwd: vm, encoding: 'utf8', windowsHide: true }).trim(); const p = C.readPack([{ who: 'result', text: line }]); assert.ok(p.tooMuch > 400, JSON.stringify(p).slice(0, 200));
});
});
