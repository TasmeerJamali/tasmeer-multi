// Telegram and push in the hub (Dec 18, 2026): a real hub in a child Node (made-up home, the fake Claude Code), a stand-in
// Telegram API on 127.0.0.1 in this process. A chat that finishes, asks, or hits a limit while nobody looks sends one
// message that names the chat; nothing is sent when you look; the link works from the window's calls; the token never
// comes back out.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startFakeTelegram, TOKEN } = require('./helpers/fake-telegram.cjs');

const SRC = path.join(__dirname, '..', 'src');

// body runs inside the hub's child with: hub, rec (events), host, wait, until, listed(key), say(line) (prints a line the test can read)
function runChild(body, { fake, linked = false, looking = false, env: extra = {}, push = false, prefs = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubreach-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true }); fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, ...prefs }));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true }); fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  if (linked) fs.writeFileSync(path.join(data, 'telegram.json'), JSON.stringify({ token: TOKEN, bot: { id: 1, username: 'tm_test_bot' }, chat: { id: 4242, name: 'Test Person' }, linkedAt: 1 }));
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = []; const pushed = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => ${looking ? 'true' : 'false'}, signIn() {}, restart() {},
      clipboard: null, caps: { files: false }, ${push ? 'push: async (m) => { pushed.push(m); return { ok: true }; },' : ''}
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); while (!(await f())) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const listed = () => (ev('sessions').pop() || []);
    const say = (l) => process.stdout.write('SAY ' + l + '\\n');
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'server', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write('RESULT ' + JSON.stringify(v === undefined ? null : v) + '\\n'); process.exit(0); },
      (e) => { process.stdout.write('RESULT ' + JSON.stringify({ threw: String(e && e.stack || e) }) + '\\n'); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_REACH_MERGE_MS: '150', TM_TELEGRAM_POLL_S: '1', TM_TELEGRAM_RETRY_MS: '50',
    TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, ...(fake ? { TM_TELEGRAM_API: fake.url } : {}), ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE_CONFIG|CLAUDE_CODE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const child = spawn(process.execPath, ['-e', script], { env, windowsHide: true });
  const lines = []; let buf = ''; const listeners = [];
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); lines.push(l); for (const f of listeners) f(l); } });
  let err = ''; child.stderr.on('data', (d) => { err += d; });
  const done = new Promise((resolve, reject) => {
    const t = setTimeout(() => { child.kill(); reject(new Error('hub child timed out; stderr: ' + err.slice(-500))); }, 90000);
    child.on('exit', () => { clearTimeout(t); const r = lines.find((l) => l.startsWith('RESULT ')); if (!r) { reject(new Error('no result; stderr: ' + err.slice(-500))); return; } const o = JSON.parse(r.slice(7)); if (o && o.threw) reject(new Error(o.threw)); else resolve(o); });
  });
  return { done, onLine: (f) => listeners.push(f), data };
}
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)); } };

test('away: a question, a finished reply and a usage limit each send one Telegram message that names the chat', async (t) => {
  const fake = await startFakeTelegram().start(); t.after(() => fake.close());
  const ask = runChild(`
    await hub.handlers.send(null, 'new', '[ASK] which colour');
    await until(() => listed().some((s) => s.asking), 20000, 'the question');
    const q = listed().find((s) => s.asking);
    await wait(500); // past the merge window: the question goes out by itself
    await hub.handlers.answer(null, q.key, ev('live').filter((l) => l.key === q.key && l.live && l.live.ask).pop().live.ask.id, { answer: 'Red' });
    await until(() => !listed().find((s) => s.key === q.key).running, 20000, 'the reply to end');
    await wait(600);
    return { all: JSON.stringify(rec).includes('AAFakeToken') };`, { fake, linked: true });
  const r = await ask.done;
  assert.equal(r.all, false, 'the token never goes to the window');
  const sent = fake.sent();
  assert.equal(sent.length, 2, sent.join(' | '));
  assert.match(sent[0], /^".*which colour.*" needs your answer: Pick one$/i);
  assert.match(sent[1], /^".*which colour.*" finished\.$/i);
  assert.equal(fake.st.sent[0].chat_id, 4242);

  const fake2 = await startFakeTelegram().start(); t.after(() => fake2.close());
  await runChild(`
    await hub.handlers.send(null, 'new', '[LIMIT] hello there');
    await until(() => listed().some((s) => s.limited), 20000, 'the limit'); await wait(700); return true;`, { fake: fake2, linked: true, env: { TM_FAKE_LIMIT_FOR: 'main' } }).done;
  assert.equal(fake2.sent().length, 1, fake2.sent().join(' | '));
  assert.match(fake2.sent()[0], /^".*hello there.*" stopped: .* reached its usage limit\.$/i);
});

test('looking at the app: nothing is sent', async (t) => {
  const fake = await startFakeTelegram().start(); t.after(() => fake.close());
  await runChild(`
    await hub.handlers.send(null, 'new', 'plain hello');
    await until(() => listed().some((s) => /plain hello/.test(s.title || '')) && !listed().some((s) => s.running), 20000, 'the reply'); await wait(700); return true;`, { fake, linked: true, looking: true }).done;
  assert.equal(fake.sent().length, 0);
});

test('not linked: nothing is sent and nothing breaks', async (t) => {
  const fake = await startFakeTelegram().start(); t.after(() => fake.close());
  const r = await runChild(`
    await hub.handlers.send(null, 'new', 'plain hello');
    await until(() => listed().some((s) => /plain hello/.test(s.title || '')) && !listed().some((s) => s.running), 20000, 'the reply'); await wait(500);
    return await hub.handlers['reach-status'](null);`, { fake }).done;
  assert.equal(r.telegram.state, 'off'); assert.equal(fake.st.calls.length, 0);
});

test('the window links Telegram: token, code, /start, status, test message, unlink; the token never comes back', async (t) => {
  const fake = await startFakeTelegram().start(); t.after(() => fake.close());
  const run = runChild(`
    const out = {};
    out.bad = await hub.handlers['telegram-token'](null, 'nope');
    out.waiting = await hub.handlers['telegram-token'](null, ${JSON.stringify(TOKEN)});
    say('CODE ' + out.waiting.telegram.code);
    await until(async () => (await hub.handlers['reach-status'](null)).telegram.state === 'linked', 20000, 'the link');
    out.linked = await hub.handlers['reach-status'](null);
    out.test = await hub.handlers['telegram-test'](null);
    out.unlinked = await hub.handlers['telegram-unlink'](null);
    out.again = await hub.handlers['telegram-link'](null);
    out.events = ev('reach').map((s) => s.telegram.state);
    out.leakAt = ''; out.leak = JSON.stringify([out, rec]).includes('AAFakeToken');
    return out;`, { fake });
  run.onLine((l) => { const m = /^SAY CODE (\S+)/.exec(l); if (m) fake.say('/start ' + m[1]); });
  const o = await run.done;
  assert.match(o.bad.error, /does not look like a bot token/);
  assert.equal(o.waiting.telegram.state, 'waiting'); assert.equal(o.waiting.telegram.bot, '@tm_test_bot');
  assert.equal(o.linked.telegram.state, 'linked'); assert.equal(o.linked.telegram.chat, 'Test Person');
  assert.deepEqual(o.test, { ok: true });
  assert.equal(o.unlinked.telegram.state, 'token'); assert.equal(o.again.telegram.state, 'waiting');
  assert.ok(o.events.includes('linked') && o.events.includes('waiting'), 'the window is told when the state changes: ' + o.events);
  assert.equal(o.leak, false, 'the token is in no result and no event: ' + o.leakAt);
  assert.ok(fake.sent().some((s) => /^Test message from Tasmeer Multi/.test(s)));
  assert.equal(JSON.parse(fs.readFileSync(path.join(run.data, 'telegram.json'), 'utf8')).token, TOKEN, 'it is kept in the data folder');
});

test('on a server the phone push gets the same events (host.push), merged the same way', async (t) => {
  const r = await runChild(`
    await hub.handlers.send(null, 'new', 'plain hello');
    await until(() => pushed.length > 0, 20000, 'the push');
    hub.notify({ kind: 'schedule', key: null, title: 'Nightly tests', detail: 'finished: 12 passed.' });
    await until(() => pushed.length > 1, 20000, 'the second push');
    return { pushed, status: await hub.handlers['reach-status'](null) };`, { push: true }).done;
  assert.match(r.pushed[0].title, /plain hello/); assert.equal(r.pushed[0].body, 'Finished.'); assert.match(r.pushed[0].key, /^(claude|mixed):/);
  assert.equal(r.pushed[1].title, 'Nightly tests'); assert.equal(r.pushed[1].text, 'Scheduled run "Nightly tests" finished: 12 passed.');
  assert.equal(r.status.canPush, true);
});

test('the desktop has no phone push: nothing to call, and the status says so', async () => {
  const r = await runChild('return await hub.handlers[\'reach-status\'](null);').done;
  assert.equal(r.canPush, false);
});
