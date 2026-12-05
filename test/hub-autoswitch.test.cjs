// Auto-switch near a limit, in the hub (Dec 6, 2026; Tasmeer: "when 5 hour limit is at 2 percent, and weekly, it
// swtiches to other plan, (native obv, claude for claude codex for codex) make this end to end").
// Each case runs a real hub in a child Node with a copy of test/fixtures/home, two Claude and two Codex logins (made-up
// login files), the usage numbers the case gives them, the fake CLIs, and stand-in `claude` and `codex` first on PATH
// (the app's own limit checks land there and fail, so the numbers stay as given). Nothing here reaches a real CLI or a
// real account.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const NOW = Date.now(); const H = 3600e3;
const win = (label, used, hours = 2) => ({ label, used, resetsAt: NOW + hours * H, resetsText: '' });
const use = (...windows) => ({ at: NOW - 30e3, windows, status: '', extra: '' });
const ACCOUNTS = [
  { id: 'main-claude', engine: 'claude', name: 'Claude', main: true },
  { id: 'main-codex', engine: 'codex', name: 'Codex', main: true },
  { id: 'c-two', engine: 'claude', name: 'Claude two' },
  { id: 'x-two', engine: 'codex', name: 'Codex two' },
];
const ROOMY = {
  'main-claude': use(win('5-hour', 10), win('Weekly', 40, 50)), 'c-two': use(win('5-hour', 20), win('Weekly', 30, 70)),
  'main-codex': use(win('5-hour', 15), win('Weekly', 35, 60)), 'x-two': use(win('5-hour', 25), win('Weekly', 45, 80)),
};

function inChild(body, { usage = {}, prefs = {}, env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubauto-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const shims = path.join(tmp, 'bin'); const mark = path.join(tmp, 'real-cli-started');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(shims); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  for (const c of ['claude', 'codex']) {
    fs.writeFileSync(path.join(shims, c + '.cmd'), `@echo ${c} [%CLAUDE_CONFIG_DIR%%CODEX_HOME%] %*>> "${mark}"\r\n@exit /b 97\r\n`);
    fs.writeFileSync(path.join(shims, c), `#!/bin/sh\necho ${c} "[$CLAUDE_CONFIG_DIR$CODEX_HOME]" "$@" >> "${mark}"\nexit 97\n`, { mode: 0o755 });
  }
  // the logins (made up): the main ones in the home, the second ones in their own account folders
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  for (const [eng, id, file] of [['claude', 'c-two', '.credentials.json'], ['codex', 'x-two', 'auth.json']]) {
    fs.mkdirSync(path.join(data, 'accounts', eng, id), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', eng, id, file), '{}');
  }
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ accounts: ACCOUNTS, usage: { ...ROOMY, ...usage }, ...prefs }));
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { // an event is kept as the window gets it: a copy made when it is sent (IPC and the phone's socket do the same)
      emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const ARGV = ${JSON.stringify(argvFile)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => Array.isArray(x.argv)); } catch { return []; } };
    const short = (d) => (d ? d.replace(/.*[\\\\/]/, '') : 'main');
    const runs = () => argvs().map((x) => (x.argv[0] === 'exec' ? 'codex:' + short(x.env.CODEX_HOME) : 'claude:' + short(x.env.CLAUDE_CONFIG_DIR)));
    const lives = () => ev('live').filter((d) => d.key && d.key.startsWith('mixed:'));
    const ended = () => lives().some((d) => d.live === null || (d.live && d.live.done));
    const lastMenu = () => rec.filter(([c]) => c === '(menu)').pop()[1];
    const post = (port, body) => new Promise((res, rej) => { const req = http.request({ host: '127.0.0.1', port: Number(port), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }); req.on('error', rej); req.end(JSON.stringify(body)); });
    const state = () => {
      const p = JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
      const mk = Object.keys(p.chat || {}).find((k) => k.startsWith('mixed:'));
      const all = lives().map((d) => d.live).filter(Boolean);
      return { runs: runs(), chatAccount: mk ? p.chat[mk].accountId : null, last: p.lastAccount, draft: p.draft && p.draft.accountId, autoSwitch: p.autoSwitch,
        moved: (all.find((l) => l.moved) || {}).moved || null, errors: all.filter((l) => l.error).map((l) => l.error), suggest: all.some((l) => l.suggest) };
    };
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then(async (v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); await wait(150); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    PATH: shims + path.delimiter + process.env.PATH,
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`,
    TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ }
  return out;
}
const sendAndWait = (text, draft = 'main-claude') => `
    await hub.handlers['set-prefs'](null, 'new', { accountId: ${JSON.stringify(draft)} });
    await hub.handlers.send(null, 'new', ${JSON.stringify(text)});
    await until(() => argvs().length > 0, 10000, 'a run');
    await until(ended, 15000, 'the reply to end');
    await wait(400);`;
const pick = (o, keys) => (o ? Object.fromEntries(keys.map((k) => [k, o[k]])) : o);

test('a Claude chat whose account has 2% left of its 5-hour limit moves to the Claude account with room before the message goes', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 98), win('Weekly', 40, 50)) } });
  assert.deepEqual(got.runs, ['claude:c-two']);
  assert.equal(got.chatAccount, 'c-two', 'the chat keeps its new account');
  assert.equal(got.last.claude, 'c-two', 'new chats and helpers start there too');
  assert.equal(got.draft, 'c-two', 'the new-chat picker shows it');
  assert.deepEqual(pick(got.moved, ['from', 'to', 'why', 'window', 'left']), { from: 'Claude', to: 'Claude two', why: 'low', window: '5-hour', left: 2 });
  assert.deepEqual(got.errors, []);
});

test('the weekly limit counts the same way', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 5), win('Weekly', 99, 30)) } });
  assert.deepEqual(got.runs, ['claude:c-two']);
  assert.deepEqual(pick(got.moved, ['window', 'left']), { window: 'Weekly', left: 1 });
});

test('Codex for Codex: a GPT chat near its limit moves to the other Codex account', () => {
  const got = inChild(sendAndWait('hello there', 'main-codex') + 'return state();', { usage: { 'main-codex': use(win('5-hour', 10), win('Weekly', 98, 40)) } });
  assert.deepEqual(got.runs, ['codex:x-two']);
  assert.equal(got.chatAccount, 'x-two');
  assert.equal(got.last.codex, 'x-two');
  assert.equal(got.last.claude, 'main-claude', 'the Claude accounts are not touched');
  assert.deepEqual(pick(got.moved, ['from', 'to', 'window']), { from: 'Codex', to: 'Codex two', window: 'Weekly' });
});

test('3% left stays where it is', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 97), win('Weekly', 40, 50)) } });
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.chatAccount, 'main-claude');
  assert.equal(got.moved, null);
});

test('when no other account has room, the chat stays', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 99)), 'c-two': use(win('5-hour', 20), win('Weekly', 99, 70)) } });
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.moved, null);
});

test('switched off, nothing moves', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 100)) }, prefs: { autoSwitch: false } });
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.chatAccount, 'main-claude');
  assert.equal(got.moved, null);
});

test('a reply that fails on a limit before doing anything goes again by itself on the account with room; the error never shows', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMIT] hello there');
    await until(() => argvs().length >= 2, 15000, 'the second run');
    await until(ended, 15000, 'the reply to end');
    await wait(400);
    return state();`, { env: { TM_FAKE_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
  assert.equal(got.chatAccount, 'c-two');
  assert.deepEqual(got.errors, [], 'the window was not shown the limit error');
  assert.deepEqual(pick(got.moved, ['from', 'to', 'why', 'resent']), { from: 'Claude', to: 'Claude two', why: 'limit', resent: true });
});

test('the same for Codex', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-codex' });
    await hub.handlers.send(null, 'new', 'hello there');
    await until(() => argvs().length >= 2, 15000, 'the second run');
    await until(ended, 15000, 'the reply to end');
    await wait(400);
    return state();`, { env: { FAKE_CODEX_EXEC_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['codex:main', 'codex:x-two']);
  assert.equal(got.chatAccount, 'x-two');
  assert.deepEqual(got.errors, []);
  assert.equal(got.moved.why, 'limit');
});

test('a reply that fails on a limit after a step moves the chat but does not send it again; it says so, with no button to press', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMITSTEP] hello there');
    await until(() => lives().some((d) => d.live && d.live.done && d.live.error), 15000, 'the error');
    await wait(1500);
    return state();`, { env: { TM_FAKE_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['claude:main'], 'it was not sent again');
  assert.equal(got.chatAccount, 'c-two', 'the next message goes to the account with room');
  assert.match(got.errors[0], /hit your limit/);
  assert.deepEqual(pick(got.moved, ['from', 'to', 'why', 'resent']), { from: 'Claude', to: 'Claude two', why: 'limit', resent: false });
  assert.equal(got.suggest, false);
});

test('switched off, a limit error keeps the old button and moves nothing', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMIT] hello there');
    await until(() => lives().some((d) => d.live && d.live.done && d.live.error), 15000, 'the error');
    await wait(1000);
    return state();`, { prefs: { autoSwitch: false }, env: { TM_FAKE_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.chatAccount, 'main-claude');
  assert.equal(got.suggest, true);
  assert.equal(got.moved, null);
});

test('when every account runs out, it stops after each was tried once', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMIT] hello there');
    await until(() => lives().some((d) => d.live && d.live.done && d.live.error), 15000, 'the error');
    await wait(1500);
    return state();`, { env: { TM_FAKE_LIMIT_FOR: 'main,c-two' } });
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
  assert.match(got.errors.pop(), /hit your limit/);
});

test('a GPT helper with no account named goes to the Codex account with room, not one that is nearly out', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[STEP] work a while');
    await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 10000, 'claude started with its tools');
    const a = argvs().find((x) => x.argv.includes('--mcp-config'));
    const cfg = JSON.parse(fs.readFileSync(a.argv[a.argv.indexOf('--mcp-config') + 1], 'utf8'));
    const env = cfg.mcpServers.tasmeer_multi.env;
    const r = await post(env.TM_BRIDGE_PORT, { token: env.TM_BRIDGE_TOKEN, tool: 'run_agent', args: { task: 'say hi', engine: 'codex' } });
    return { r, ...state() };`, { usage: { 'main-codex': use(win('5-hour', 20), win('Weekly', 99, 50)) }, env: { TM_FAKE_STEP_MS: '8000' } });
  assert.ok(!got.r.error, JSON.stringify(got.r));
  assert.deepEqual(got.runs, ['claude:main', 'codex:x-two']);
});

test('the switch is in each plan account\'s menu, on by default; turning it off is kept', () => {
  const got = inChild(`
    hub.handlers['account-menu'](null, 'main-claude');
    const box = lastMenu().find((x) => x.type === 'checkbox');
    const before = box.checked; const label = box.label; box.click(); await wait(400);
    hub.handlers['account-menu'](null, 'x-two');
    const after = lastMenu().find((x) => x.type === 'checkbox').checked;
    return { label, before, after, saved: JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')).autoSwitch };`);
  assert.match(got.label, /2% left/);
  assert.equal(got.before, true);
  assert.equal(got.after, false);
  assert.equal(got.saved, false);
});
