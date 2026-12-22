// Claude Code and Codex kept up to date by the app (Dec 22, 2026; src/cliup.js). Every case has a made-up npm folder in a
// temporary place and a stand-in for npm (test/fixtures/fake-npm.cjs): no real CLI, no download, no account.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const cliup = require('../src/cliup.js');

const WIN = process.platform === 'win32';
const NPM = path.join(__dirname, 'fixtures', 'fake-npm.cjs');
const CLAUDE = '@anthropic-ai/claude-code'; const CODEX = '@openai/codex';
const LOTS = () => 64 * 1024 ** 3;

// the stand-in's file writer, without running it as npm (it only acts when started with arguments)
function write(base, name, version) {
  execFileSync(process.execPath, [NPM, 'install', '-g', '--prefix', base, `${name}@${version}`], { env: { ...process.env, TM_FAKE_NPM: 'ok', TM_FAKE_NPM_LOG: '' }, windowsHide: true });
  const dir = path.join(base, ...(WIN ? [] : ['lib']), 'node_modules', ...name.split('/')); fs.rmSync(path.join(dir, 'note.txt'), { force: true }); return dir;
}
function world(kinds = [CLAUDE], version = '2.1.354') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm cliup ')); const npm = path.join(tmp, 'npm global'); const live = {}; for (const k of kinds) live[k] = write(npm, k, version);
  const log = path.join(tmp, 'npm.log'); const bin = WIN ? npm : path.join(npm, 'bin'); const base = WIN ? npm : path.join(npm, 'lib');
  const env = { ...process.env, TM_NPM_EXE: `node "${NPM}"`, TM_FAKE_NPM_LOG: log }; for (const k of Object.keys(env)) if (/^path$/i.test(k)) delete env[k]; env.PATH = bin + path.delimiter + path.dirname(process.execPath) + path.delimiter + (WIN ? process.env.SystemRoot + '\\System32' : '/usr/bin:/bin');
  const says = (cmd) => { try { return execFileSync(cmd, ['--version'], { env, shell: true, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return 'exit ' + e.status; } };
  const left = () => { try { return fs.readdirSync(path.join(base, '.tasmeer-multi')); } catch { return []; } };
  return { tmp, npm, live, env, says, left, calls: () => { try { return fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).length; } catch { return 0; } }, done: () => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
const go = (w, kind, version, o = {}) => cliup.update(kind, version, { env: { ...w.env, ...(o.mode ? { TM_FAKE_NPM: o.mode } : {}) }, freeMem: LOTS, freeDisk: LOTS, ...o });

test('it finds the copy npm installed, with its version; any other program of that name is not its to touch', () => {
  const w = world([CLAUDE, CODEX]);
  try {
    const c = cliup.locate('claude', w.env); assert.equal(c.version, '2.1.354'); assert.equal(fs.realpathSync(c.live), fs.realpathSync(w.live[CLAUDE])); assert.equal(cliup.locate('codex', w.env).version, '2.1.354');
    const other = path.join(w.tmp, 'other'); fs.mkdirSync(other); fs.writeFileSync(path.join(other, WIN ? 'claude.exe' : 'claude'), 'x', { mode: 0o755 });
    assert.equal(cliup.locate('claude', { ...w.env, PATH: other + path.delimiter + w.env.PATH }), null, 'the first one on PATH is the one the app runs');
    assert.equal(cliup.locate('claude', { ...w.env, PATH: other + 'nothing' }), null); assert.equal(cliup.locate('gemini', w.env), null);
    if (WIN) { fs.writeFileSync(path.join(w.npm, 'claude.exe'), 'x'); assert.equal(cliup.locate('claude', w.env), null, 'claude.exe beside claude.cmd is the one Windows starts'); }
  } finally { w.done(); }
});

test('a new version is downloaded beside the live one, tested, put in place, and nothing is left behind', async () => {
  const w = world(); const steps = []; const asked = [];
  try {
    const r = await go(w, 'claude', '2.1.360', { onStep: (s) => steps.push(s), check: async (kind, bin) => { asked.push([kind, fs.existsSync(bin.file), w.says('claude')]); return ''; } });
    assert.deepEqual([r.ok, r.from, r.to], [true, '2.1.354', '2.1.360']); assert.equal(w.says('claude'), '2.1.360 (Claude Code)');
    assert.deepEqual(steps, ['download', 'test', 'switch']); assert.deepEqual(asked, [['claude', true, '2.1.354 (Claude Code)']], 'the new one is asked while the old one is still in place');
    assert.equal(fs.readFileSync(path.join(w.live[CLAUDE], 'note.txt'), 'utf8'), 'new'); assert.deepEqual(w.left(), []);
    const again = await go(w, 'claude', '2.1.360'); assert.equal(again.ok && again.same, true); assert.equal(w.calls(), 1, 'nothing to do: nothing is downloaded');
  } finally { w.done(); }
});

for (const [mode, why] of [['fail', /npm.*No matching version/i], ['wrong-version', /version/i], ['broken', /start/i]]) test('a new version that is no good never goes live: ' + mode, async () => {
  const w = world();
  try { const r = await go(w, 'claude', '2.1.360', { mode }); assert.ok(!r.ok && !r.wait); assert.match(r.why, why); assert.equal(w.says('claude'), '2.1.354 (Claude Code)'); assert.deepEqual(w.left(), []); } finally { w.done(); }
});

test('one that does not answer the way the app talks to it never goes live', async () => {
  const w = world();
  try { const r = await go(w, 'claude', '2.1.360', { check: async () => 'it gave no model list' }); assert.ok(!r.ok); assert.match(r.why, /no model list/); assert.equal(w.says('claude'), '2.1.354 (Claude Code)'); assert.deepEqual(w.left(), []); } finally { w.done(); }
});

test('one that stops working once it is in place: the old one goes back', async () => {
  const w = world();
  try { const r = await go(w, 'claude', '2.1.360', { mode: 'breaks-in-place' }); assert.ok(!r.ok); assert.match(r.why, /went back/); assert.equal(w.says('claude'), '2.1.354 (Claude Code)'); assert.deepEqual(w.left(), []); } finally { w.done(); }
});

test('short of memory or disk: it waits, and downloads nothing', async () => {
  const w = world();
  try {
    const m = await go(w, 'claude', '2.1.360', { freeMem: () => 5e8 }); assert.ok(m.wait && !m.ok); assert.match(m.why, /memory/);
    const d = await go(w, 'claude', '2.1.360', { freeDisk: () => 5e8 }); assert.ok(d.wait && !d.ok); assert.match(d.why, /disk/);
    assert.equal(w.calls(), 0); assert.equal(w.says('claude'), '2.1.354 (Claude Code)');
  } finally { w.done(); }
});

test('a folder it cannot write to is said once, not tried for ever', async () => {
  const w = world();
  try { fs.writeFileSync(path.join(cliup.locate('claude', w.env).base, '.tasmeer-multi'), 'in the way'); const r = await go(w, 'claude', '2.1.360'); assert.equal(r.cannot, true); assert.match(r.why, /may not change/); assert.equal(w.calls(), 0); assert.equal(w.says('claude'), '2.1.354 (Claude Code)'); } finally { w.done(); }
});

// a program that really runs from inside the live folder, as a chat's Claude Code does
function runningIn(dir, seconds) {
  const exe = path.join(dir, 'bin', WIN ? 'runner.exe' : 'runner'); fs.copyFileSync(WIN ? path.join(process.env.SystemRoot, 'System32', 'PING.EXE') : fs.realpathSync('/bin/sleep'), exe); if (!WIN) fs.chmodSync(exe, 0o755);
  const c = spawn(exe, WIN ? ['-n', String(seconds + 1), '127.0.0.1'] : [String(seconds)], { windowsHide: true, stdio: 'ignore' }); const ended = new Promise((r) => { c.on('close', (code) => r(code)); });
  return { ended, up: new Promise((r) => { setTimeout(r, 700); }) };
}

test('a chat at work keeps its old Claude Code until it ends; the old copy is deleted after that', async () => {
  const w = world();
  try {
    const p = runningIn(w.live[CLAUDE], 6); await p.up;
    const r = await go(w, 'claude', '2.1.360'); assert.equal(r.ok, true, r.why); assert.equal(w.says('claude'), '2.1.360 (Claude Code)');
    assert.equal(w.left().length, 1, 'the old copy stays while it runs'); cliup.sweep('claude', w.env); assert.equal(w.left().length, 1);
    const old = path.join(cliup.locate('claude', w.env).base, '.tasmeer-multi', w.left()[0]); for (const f of ['package.json', path.join('bin', 'claude.js')]) assert.ok(fs.existsSync(path.join(old, f)), 'whole: ' + f);
    assert.equal(await p.ended, 0, 'and it ran to its end'); await new Promise((r2) => { setTimeout(r2, 400); }); cliup.sweep('claude', w.env); assert.deepEqual(w.left(), []);
  } finally { w.done(); }
});

test('while Windows or a virus scanner still holds the fresh copy, the live one is not touched', { skip: !WIN && 'only Windows holds a folder this way' }, async () => {
  const w = world(); let held = null;
  try { // a program with the new copy as its working folder holds it, as a scan of the fresh download does
    const check = async (kind, bin) => { held = spawn('ping.exe', ['-n', '4', '127.0.0.1'], { cwd: path.dirname(bin.file), windowsHide: true, stdio: 'ignore' }); await new Promise((r) => { setTimeout(r, 500); }); return ''; };
    const p = go(w, 'claude', '2.1.360', { check }); await new Promise((r) => { setTimeout(r, 1800); }); assert.equal(w.says('claude'), '2.1.354 (Claude Code)', 'the old one answers meanwhile');
    const r = await p; assert.equal(r.ok, true, r.why); assert.equal(w.says('claude'), '2.1.360 (Claude Code)'); assert.equal(w.calls(), 1);
  } finally { if (held) held.kill(); w.done(); }
});

test('Codex goes in between two replies: it waits while one runs, and does not download again', async () => {
  const w = world([CODEX], '0.179.0');
  try {
    const p = runningIn(w.live[CODEX], 5); await p.up;
    const r = await go(w, 'codex', '0.180.0'); assert.ok(r.wait && !r.ok); assert.match(r.why, /running/); assert.equal(w.says('codex'), 'codex-cli 0.179.0');
    await p.ended; await new Promise((r2) => { setTimeout(r2, 400); });
    const again = await go(w, 'codex', '0.180.0'); assert.equal(again.ok, true, again.why); assert.equal(w.says('codex'), 'codex-cli 0.180.0'); assert.equal(w.calls(), 1); assert.deepEqual(w.left(), []);
  } finally { w.done(); }
});

test('a start file that changed goes along with it', { skip: !WIN && 'npm makes start files on Windows only' }, async () => {
  const w = world();
  try { const r = await go(w, 'claude', '2.1.360', { mode: 'other-launcher' }); assert.equal(r.ok, true, r.why); assert.match(fs.readFileSync(path.join(w.npm, 'claude.cmd'), 'utf8'), /rem new/); assert.equal(w.says('claude'), '2.1.360 (Claude Code)'); } finally { w.done(); }
});

test('the power went out in the middle of the switch: the next start puts the old one back', async () => {
  const w = world();
  try {
    const base = cliup.locate('claude', w.env).base; const old = path.join(base, '.tasmeer-multi', 'old-claude-2.1.354-1'); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.renameSync(w.live[CLAUDE], old);
    assert.equal(cliup.locate('claude', w.env), null); assert.equal(cliup.repair('claude', w.env), true); assert.equal(w.says('claude'), '2.1.354 (Claude Code)'); assert.equal(cliup.repair('claude', w.env), false);
  } finally { w.done(); }
});

test('only the two known packages and plain version numbers ever reach npm', async () => {
  const w = world();
  try { for (const [k, v] of [['claude', '2.1.360 & calc'], ['claude', 'latest'], ['claude', '2.2.0-beta.1'], ['claude', ''], ['other', '1.0.0']]) assert.deepEqual(await go(w, k, v), { why: 'not a version this app installs' }, k + ' ' + v); assert.equal((await go(w, 'claude', '2.1.300')).same, true, 'never back to an older one'); assert.equal(w.calls(), 0); } finally { w.done(); }
});
