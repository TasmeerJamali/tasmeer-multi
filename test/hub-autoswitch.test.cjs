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

// a third Claude login, for the cases that pick between two targets (Dec 7: the account switcher's "move the chat to")
const C3 = { id: 'c-three', engine: 'claude', name: 'Claude three' };
function inChild(body, { usage = {}, prefs = {}, env: extra = {}, more = [] } = {}) {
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
  for (const [eng, id, file] of [['claude', 'c-two', '.credentials.json'], ['codex', 'x-two', 'auth.json'], ...more.filter((a) => !a.byok).map((a) => [a.engine, a.id, a.engine === 'claude' ? '.credentials.json' : 'auth.json'])]) {
    fs.mkdirSync(path.join(data, 'accounts', eng, id), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', eng, id, file), '{}');
  }
  for (const a of more.filter((x) => x.byok)) { fs.mkdirSync(path.join(data, 'accounts', a.engine, a.id), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', a.engine, a.id, 'byok-key'), 'sk-test-made-up-0123456789'); }
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ accounts: [...ACCOUNTS, ...more], usage: { ...ROOMY, ...usage }, ...prefs }));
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
    const runs = () => argvs().map((x) => (x.argv[0] === 'exec' || x.argv[0] === 'app-server' ? 'codex:' + short(x.env.CODEX_HOME) : 'claude:' + short(x.env.CLAUDE_CONFIG_DIR)));
    const lives = () => ev('live').filter((d) => d.key && d.key.startsWith('mixed:'));
    const ended = () => lives().some((d) => d.live === null || (d.live && d.live.done));
    const lastMenu = () => rec.filter(([c]) => c === '(menu)').pop()[1];
    // the settings file stops changing (its writes wait 250 ms): read it only then, never after a fixed pause
    const settled = async () => { const f = path.join(DATA, 'prefs.json'); let last = -1; let since = Date.now(); const t0 = Date.now();
      while (Date.now() - t0 < 8000) { let m = 0; try { m = fs.statSync(f).mtimeMs; } catch { /* not yet */ } if (m !== last) { last = m; since = Date.now(); } else if (Date.now() - since > 700) return; await wait(50); } };
    const mkey = () => (lives()[0] || {}).key;
    const userOf = (pred) => (lives().map((d) => d.live).filter(Boolean).find(pred) || {}).user || '';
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
    await settled();`;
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
    await settled();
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
    await settled();
    return state();`, { env: { FAKE_CODEX_EXEC_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['codex:main', 'codex:x-two']);
  assert.equal(got.chatAccount, 'x-two');
  assert.deepEqual(got.errors, []);
  assert.equal(got.moved.why, 'limit');
});

test('a reply that runs out partway carries on by itself on the account with room, from where it stopped (Dec 6: "no stoppage needed")', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMITSTEP] hello there');
    await until(() => argvs().length >= 2, 15000, 'the second run');
    await until(ended, 15000, 'the reply to end');
    await settled();
    return { ...state(), carryText: userOf((l) => l.moved && l.moved.carry) };`, { env: { TM_FAKE_LIMIT_FOR: 'main' } });
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
  assert.equal(got.chatAccount, 'c-two');
  assert.deepEqual(got.errors, [], 'no error to read, no button to press');
  assert.deepEqual(pick(got.moved, ['from', 'to', 'why', 'resent', 'carry']), { from: 'Claude', to: 'Claude two', why: 'limit', resent: true, carry: true });
  assert.match(got.carryText, /carry on from where you stopped/i, 'not the whole message again: what was done stays done');
  assert.doesNotMatch(got.carryText, /hello there/);
});

test('a reply that runs out while its agent still works: the agent is never stopped, and the chat carries on on the other account once it ends', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    const T0 = Date.now();
    await hub.handlers.send(null, 'new', '[BGLIMIT] hello there');
    await until(() => argvs().length >= 1, 10000, 'the first run');
    await until(() => argvs().length >= 2, 20000, 'the carry-on run');
    const startedAfterMs = Date.now() - T0;
    await until(ended, 15000, 'the reply to end');
    await settled();
    return { ...state(), startedAfterMs, stopped: ev('agent-live').some((d) => (d.tasks || []).some((t) => t.status === 'killed' || t.status === 'stopped')) };`,
  { env: { TM_FAKE_LIMIT_FOR: 'main', TM_FAKE_HELPER_MS: '2500' } });
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
  assert.ok(got.startedAfterMs >= 2300, 'the carry-on waited for the agent to finish (' + got.startedAfterMs + ' ms)');
  assert.equal(got.stopped, false);
  assert.equal(got.chatAccount, 'c-two');
  assert.equal(got.moved.carry, true);
});

test('at 2% left while the chat still has an agent working: the message goes into that run at once, nothing waits and nothing stops; the move comes once it is free', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[BG][RATE99] start a helper');
    await until(() => lives().some((d) => d.live && /LAUNCHED/.test(d.live.text || '')) || ended(), 10000, 'the helper to launch');
    await until(() => !hub.handlers['agent-liveness'] || ev('agent-live').some((d) => (d.tasks || []).length), 5000, 'the helper to show');
    const k = mkey();
    const r2 = await hub.handlers.send(null, k, 'second message');
    await until(() => ev('queue').some((d) => d.key === k) || lives().filter((d) => d.live === null).length >= 2, 10000, 'the second answer');
    const queuedNote = (ev('queue').filter((d) => d.key === k).pop() || { items: [] }).items.map((i) => i.note).join(' ');
    const runsAfterSecond = runs();
    await until(() => ev('agent-live').some((d) => d.key === k && !(d.tasks || []).length), 15000, 'the helper to end');
    await wait(1500); // the process ends after its helper (grace 300 ms) and its own turn
    await hub.handlers.send(null, k, 'third message');
    await until(() => argvs().length >= 2, 15000, 'a run on the other account');
    await until(ended, 15000, 'the reply to end');
    await settled();
    return { r2, queuedNote, runsAfterSecond, ...state() };`, { env: { TM_FAKE_HELPER_MS: '1500' } });
  assert.notEqual(got.r2, 'queued', 'it did not wait');
  assert.equal(got.queuedNote, '');
  assert.deepEqual(got.runsAfterSecond, ['claude:main'], 'the second message went into the live run on the same account');
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two'], 'the third message started on the account with room');
  assert.equal(got.chatAccount, 'c-two');
});

test('a passing 429 (not a used-up plan) moves nothing and keeps the old button', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[E429] hello there');
    await until(() => lives().some((d) => d.live && d.live.done && d.live.error), 15000, 'the error');
    await wait(800);
    await settled();
    return state();`);
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.chatAccount, 'main-claude');
  assert.equal(got.last.claude, 'main-claude', 'new chats and helpers stay where they were');
  assert.equal(got.moved, null);
  assert.equal(got.suggest, true);
});

test('an account you picked while the reply ran is kept when that reply then runs out on the old one', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[LIMITSTEP] hello there');
    await until(() => argvs().length >= 1 && mkey(), 10000, 'the run');
    await hub.handlers['set-prefs'](null, mkey(), { accountId: 'c-two' }); // you pick c-two while it works
    await until(() => lives().some((d) => d.live && d.live.done && d.live.error), 15000, 'the error');
    await wait(1200);
    await settled();
    return state();`, { env: { TM_FAKE_LIMIT_FOR: 'main', TM_FAKE_LIMIT_DELAY_MS: '1500' } });
  assert.deepEqual(got.runs, ['claude:main'], 'nothing was sent for you: you chose where the next message goes');
  assert.equal(got.chatAccount, 'c-two');
  assert.equal(got.moved, null);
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
    const before = box.checked; const label = box.label; box.click(); await settled();
    hub.handlers['account-menu'](null, 'x-two');
    const after = lastMenu().find((x) => x.type === 'checkbox').checked;
    return { label, before, after, saved: JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')).autoSwitch };`);
  assert.match(got.label, /near a limit/);
  assert.equal(got.before, true);
  assert.equal(got.after, false);
  assert.equal(got.saved, false);
});

// Dec 7, 2026, 1:36 AM PKT (live): a chat on an account at 99% kept going in its live process and then stopped with "You've
// hit your org's monthly spend limit": nothing moved. These pin the stop's words, and when a busy chat moves.
for (const tag of ['[SPEND]', '[SPENDOK]']) {
  test(`the org's monthly spend limit stop moves the chat and sends again (${tag === '[SPEND]' ? 'end flagged as an error' : 'end not flagged'})`, () => {
    const got = inChild(`
      await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
      await hub.handlers.send(null, 'new', '${tag} hello there');
      await until(() => argvs().length >= 2, 15000, 'the second run');
      await until(ended, 15000, 'the reply to end');
      await settled();
      return state();`, { env: { TM_FAKE_LIMIT_FOR: 'main' } });
    assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
    assert.equal(got.chatAccount, 'c-two');
    assert.deepEqual(got.errors, []);
    assert.deepEqual(pick(got.moved, ['from', 'to', 'why', 'resent']), { from: 'Claude', to: 'Claude two', why: 'limit', resent: true });
  });
}

test('at 2% left while the chat\'s process is only idling (no agents): the next message starts on the account with room at once', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[RATE99] hello there');
    await until(ended, 10000, 'the first reply');
    const k = mkey();
    const r2 = await hub.handlers.send(null, k, 'second message'); // well inside the idle wait (TM_BG_GRACE_MS)
    await until(() => argvs().length >= 2, 10000, 'a run on the other account');
    await until(() => lives().filter((d) => d.live === null).length >= 2, 10000, 'the second reply');
    await settled();
    return { r2, ...state() };`, { env: { TM_BG_GRACE_MS: '8000' } });
  assert.equal(got.r2, 'sent', 'it did not wait');
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two']);
  assert.equal(got.chatAccount, 'c-two');
  assert.equal(got.moved && got.moved.why, 'low');
});

test('out of usage (0% left) while agents still run in the old process: the message moves now and waits only for that process, never sent into it', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[BG][RATE100] start a helper');
    await until(ended, 10000, 'the helper to launch');
    await until(() => ev('agent-live').some((d) => (d.tasks || []).length), 5000, 'the helper to show');
    const k = mkey();
    const r2 = await hub.handlers.send(null, k, 'second message');
    const note = ((ev('queue').filter((d) => d.key === k).pop() || { items: [] }).items[0] || {}).note || '';
    await until(() => argvs().length >= 2, 15000, 'the run on the other account');
    await until(() => lives().filter((d) => d.live === null).length >= 2, 15000, 'its reply');
    await settled();
    return { r2, note, ...state() };`, { env: { TM_FAKE_HELPER_MS: '1500' } });
  assert.equal(got.r2, 'queued');
  assert.match(got.note, /out of usage/);
  assert.deepEqual(got.runs, ['claude:main', 'claude:c-two'], 'never sent into the used-up account');
  assert.equal(got.chatAccount, 'c-two');
});

// Dec 7, 2026 (Tasmeer: "a slider asking us when to swithc and whcih whcih account to ... tucked isnide theAccount
// switcher"): an account's own rule, set from the account switcher (the "auto-switch" call).
test('an account\'s own rule: at 20% left of its 5-hour, its chats move to the account picked for it, not the one with the most room', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { more: [C3],
    usage: { 'main-claude': use(win('5-hour', 81), win('Weekly', 40, 50)), 'c-two': use(win('5-hour', 5), win('Weekly', 5, 70)), 'c-three': use(win('5-hour', 40), win('Weekly', 30, 70)) },
    prefs: { autoSwitchRules: { 'main-claude': { fiveHour: 20, weekly: 2, to: 'c-three' } } } });
  assert.deepEqual(got.runs, ['claude:c-three']);
  assert.equal(got.chatAccount, 'c-three');
  assert.deepEqual(pick(got.moved, ['from', 'to', 'window', 'left']), { from: 'Claude', to: 'Claude three', window: '5-hour', left: 19 });
});

test('above its own line (21% left of a 20% rule) the chat stays', () => {
  const got = inChild(sendAndWait('hello there') + 'return state();', { usage: { 'main-claude': use(win('5-hour', 79), win('Weekly', 40, 50)) },
    prefs: { autoSwitchRules: { 'main-claude': { fiveHour: 20, weekly: 2, to: 'any' } } } });
  assert.deepEqual(got.runs, ['claude:main']);
  assert.equal(got.moved, null);
});

test('the switcher saves a rule and the on/off; it keeps values in range and refuses a target of another kind, a key account, or itself; the window gets them', () => {
  const KEY = { id: 'c-key', engine: 'claude', name: 'Key', byok: { provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-x' } };
  const got = inChild(`
    const ok = await hub.handlers['auto-switch'](null, { account: 'main-claude', rule: { fiveHour: 99, weekly: 3, to: 'c-two' } });
    const codexTarget = await hub.handlers['auto-switch'](null, { account: 'main-claude', rule: { to: 'x-two' } });
    const keyTarget = await hub.handlers['auto-switch'](null, { account: 'main-claude', rule: { to: 'c-key' } });
    const self = await hub.handlers['auto-switch'](null, { account: 'main-claude', rule: { to: 'main-claude' } });
    const keyRule = await hub.handlers['auto-switch'](null, { account: 'c-key', rule: { fiveHour: 10 } });
    const off = await hub.handlers['auto-switch'](null, { on: false });
    await settled();
    const p = JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const org = ev('org').pop() || {};
    return { ok, codexTarget, keyTarget, self, keyRule, off, saved: p.autoSwitchRules, on: p.autoSwitch, orgAuto: org.autoSwitch };`, { more: [KEY] });
  assert.equal(got.ok.ok, true);
  assert.deepEqual(got.saved, { 'main-claude': { fiveHour: 50, weekly: 3, to: 'c-two' } }, 'kept in range; the refused ones changed nothing');
  for (const r of [got.codexTarget, got.keyTarget, got.self, got.keyRule]) assert.ok(r.error, JSON.stringify(r));
  assert.equal(got.on, false);
  assert.deepEqual(got.orgAuto, { on: false, rules: { 'main-claude': { fiveHour: 50, weekly: 3, to: 'c-two' } }, range: { fiveHour: [0, 50], weekly: [0, 25] }, defaults: { fiveHour: 2, weekly: 2, to: 'any' } });
});
