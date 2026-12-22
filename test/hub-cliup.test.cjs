// The app keeps Claude Code and Codex up to date by itself, through a real hub (Dec 22, 2026; src/cliup.js, src/hub/index.js).
// The hub runs in a child Node with a made-up home and a made-up npm folder first on PATH; npm is a stand-in and the newest
// versions are given (TM_CLI_LATEST): nothing here reaches a real CLI, a real account or the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src'); const FIX = path.join(__dirname, 'fixtures'); const WIN = process.platform === 'win32';
const NPM = path.join(FIX, 'fake-npm.cjs'); const PKG = { claude: '@anthropic-ai/claude-code', codex: '@openai/codex' };

function inChild(body, { prefs = {}, env: extra = {}, where = 'desktop', latest = { claude: '2.1.360', codex: '0.179.0' } } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubcli-')); const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const npm = path.join(tmp, 'npm'); const log = path.join(tmp, 'npm.log');
  fs.cpSync(path.join(FIX, 'home'), home, { recursive: true }); fs.mkdirSync(data); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, ...prefs }));
  for (const [k, v] of [['claude', '2.1.354'], ['codex', '0.179.0']]) execFileSync(process.execPath, [NPM, 'install', '-g', '--prefix', npm, `${PKG[k]}@${v}`], { windowsHide: true, env: { ...process.env, TM_FAKE_NPM: 'ok', TM_FAKE_NPM_LOG: '' } });
  const script = `
    const fs = require('fs'); const path = require('path'); const os = require('os'); os.freemem = () => 32 * 1024 ** 3; // the test computer's own memory is not the question
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))}); const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (m) => rec.push(['(menu)', m]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false }, keepAwake() {} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const DATA = ${JSON.stringify(data)};
    const until = async (f, what, ms = 20000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what + '; notes: ' + JSON.stringify(notes())); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d); const acct = (id) => ((ev('accounts').pop() || {}).accounts || []).find((a) => a.id === id) || {};
    const note = (id) => (acct(id).models || {}).note || ''; const notes = () => [...new Set(ev('accounts').map((d) => ((d.accounts.find((a) => a.id === 'main-claude') || {}).models || {}).note || ''))];
    const has = (k) => JSON.parse(fs.readFileSync(path.join(${JSON.stringify(path.join(npm, ...(WIN ? [] : ['lib']), 'node_modules'))}, ...(k === 'codex' ? ${JSON.stringify(PKG.codex)} : ${JSON.stringify(PKG.claude)}).split('/'), 'package.json'), 'utf8')).version;
    const calls = () => { try { return fs.readFileSync(${JSON.stringify(log)}, 'utf8').trim().split('\\n').filter(Boolean).length; } catch { return 0; } };
    const saved = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')); const item = () => (ev('(menu)').pop() || []).find((i) => /^Update Claude Code and Codex/.test(i.label || ''));
    const hub = createAppHub({ root: DATA, host, opts: { where: ${JSON.stringify(where)}, browsers: false } }); hub.start();
    (async () => { await hub.handlers.init(); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); setTimeout(() => process.exit(0), 200); }, (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(FIX, 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(FIX, 'fake-codex.cjs')}"`, TM_MODELS_EXE: `node "${path.join(FIX, 'fake-claude-models.cjs')}"`, TM_MODELS_FIRST_MS: '150',
    TM_NPM_EXE: `node "${NPM}"`, TM_FAKE_NPM_LOG: log, TM_CLI_LATEST: JSON.stringify(latest), TM_CLI_EVERY_MS: '300', TM_CLI_NO_ASK: '1', ...extra };
  const old = env.PATH || env.Path; for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|path$)/i.test(k)) delete env[k]; env.PATH = (WIN ? npm : path.join(npm, 'bin')) + path.delimiter + old;
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  try { const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch { /* a fake still closing */ } }
}

test('a new Claude Code goes in by itself, the picker says what is happening, and the lists are asked again', () => {
  const got = inChild(`
    await until(() => has('claude') === '2.1.360' && /updated/.test(note('main-claude')), 'the update'); await wait(500);
    return { notes: notes(), codex: note('main-codex'), calls: calls(), done: saved().cli.claude.done, log: fs.readFileSync(path.join(DATA, 'cli-updates.log'), 'utf8') };`);
  assert.ok(got.notes.some((n) => n === 'Getting Claude Code 2.1.360...'), got.notes.join(' | '));
  assert.equal(got.notes.pop(), 'Claude Code was updated to 2.1.360 by itself (before: 2.1.354).'); assert.equal(got.codex, '', 'Codex is the newest already');
  assert.equal(got.calls, 1); assert.deepEqual([got.done.from, got.done.to], ['2.1.354', '2.1.360']); assert.match(got.log, /claude 2\.1\.354 -> 2\.1\.360/);
});

test('switched off in the settings menu: nothing is downloaded, only the quiet line stays; switched on again it goes in', () => {
  const got = inChild(`
    await until(() => /is out/.test(note('main-claude')), 'the line'); await wait(1200); const off = { note: note('main-claude'), calls: calls(), has: has('claude') };
    await hub.handlers['settings-menu'](); const a = item(); a.click(); await until(() => has('claude') === '2.1.360', 'the update after the switch'); await wait(700);
    await hub.handlers['settings-menu'](); const b = item(); return { off, was: a.checked, now: b.checked, type: b.type, saved: saved().autoCli };`, { prefs: { autoCli: false } });
  assert.deepEqual(got.off, { note: 'Claude Code 2.1.360 is out, this computer has 2.1.354. New models can need it.', calls: 0, has: '2.1.354' });
  assert.deepEqual([got.was, got.now, got.type, got.saved], [false, true, 'checkbox', true]);
});

test('a version that is no good is said plainly and not downloaded over and over', () => {
  const got = inChild(`await until(() => /could not/.test(note('main-claude')), 'the reason'); await wait(1500); return { note: note('main-claude'), calls: calls(), has: has('claude'), tries: saved().cli.claude.tries };`, { env: { TM_FAKE_NPM: 'broken' } });
  assert.equal(got.note, 'Claude Code 2.1.360 is out, this computer has 2.1.354. It could not be installed: the new one does not start.');
  assert.equal(got.calls, 1); assert.equal(got.has, '2.1.354'); assert.equal(got.tries.n, 1);
});

test('the phone server leaves its copies to its installer and has no switch', () => {
  const got = inChild(`await until(() => /is out/.test(note('main-claude')), 'the line'); await wait(1200); await hub.handlers['settings-menu'](); return { calls: calls(), item: !!item(), has: has('claude') };`, { where: 'server' });
  assert.deepEqual(got, { calls: 0, item: false, has: '2.1.354' });
});
