// A GPT turn that can be joined (Dec 31, 2026, src/codexlive.js): run through `codex app-server`, against the fake Codex
// (test/fixtures/fake-codex.cjs; its header says what each [word] in a prompt does). Everything is made up: a home of its
// own, no real account, nothing reaches the real CLIs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src'); const FIX = path.join(__dirname, 'fixtures');
const FAKE = `node "${path.join(FIX, 'fake-codex.cjs')}"`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-live-'));
const home = path.join(tmp, 'home'); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
process.env.HOME = home; process.env.USERPROFILE = home;
fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
process.env.TM_CODEX_EXE = FAKE;
const engine = require('../src/engine.js');
const codexlive = require('../src/codexlive.js');
const shims = path.join(tmp, 'bin'); fs.mkdirSync(shims);
for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(shims, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(shims, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
process.env.PATH = shims + path.delimiter + process.env.PATH;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000, what = f) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await sleep(20); } };
test.after(async () => { await sleep(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ } });

const CODEX = { id: 'main-codex', engine: 'codex', name: 'Codex', main: true };
let n = 0;
function start(prompt, chat = {}, env = {}, acct = CODEX) {
  codexlive.reset();
  const argv = path.join(tmp, 'argv-' + (++n) + '.jsonl');
  const set = { TM_FAKE_ARGV_FILE: argv, ...env }; const keep = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]])); Object.assign(process.env, set);
  const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', model: 'gpt-demo', ...chat }, prompt }, (e) => events.push({ ...e, t: Date.now() }));
  const restore = () => { for (const [k, v] of Object.entries(keep)) if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  const log = () => { try { return fs.readFileSync(argv, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
  const calls = (m) => log().filter((x) => x.method === m);
  const of = (kind) => events.filter((e) => e.kind === kind);
  const done = async (ms) => { try { await until(() => of('done').length, ms, 'done of ' + prompt + ' ' + JSON.stringify(events)); } finally { restore(); } return of('done')[0]; };
  return { h, events, log, calls, of, done, words: () => of('text').filter((e) => !e.partial).map((e) => e.text), restore };
}
const chatFiles = () => { const out = []; const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(p); } }; walk(path.join(home, '.codex', 'sessions')); return out; };
const meta = (f) => JSON.parse(fs.readFileSync(f, 'utf8').split('\n')[0]).payload;

test('a new chat runs through the app server, is saved as the CLI\'s own kind of chat, and answers', async () => {
  const before = chatFiles();
  const r = start('hello', { effort: 'high' }); const end = await r.done();
  assert.ok(!end.error, end.error);
  assert.deepEqual(r.words(), ['ANSWER hello']);
  assert.ok(r.of('text').some((e) => e.partial && e.text === 'ANSWER'), 'the reply shows while it is written');
  const made = chatFiles().filter((f) => !before.includes(f)); assert.equal(made.length, 1);
  const m = meta(made[0]); assert.equal(m.source, 'exec', 'ChatGPT lists cli and vscode chats only: this stays as before'); assert.equal(m.originator, 'tasmeer-multi', 'it says who made it'); assert.equal(m.cwd, tmp);
  const head = JSON.parse(fs.readFileSync(made[0], 'utf8').split('\n')[0]); assert.equal(m.model_provider, 'openai', 'without it the real Codex refuses the file'); assert.deepEqual([m.history_mode, head.ordinal], ['paginated', 0], 'as codex exec writes it: without the number Codex 0.180.0 refuses the file');
  assert.equal(r.of('session')[0].id, m.id);
  assert.equal(r.calls('initialize')[0].params.clientInfo.name, 'tasmeer-multi');
  assert.equal(r.calls('thread/start').length, 0);
  const t = r.calls('thread/resume')[0].params;
  assert.deepEqual([t.threadId, t.cwd, t.model, t.sandbox, t.approvalPolicy], [m.id, tmp, 'gpt-demo', 'workspace-write', 'never']);
  const s = r.calls('turn/start')[0];
  assert.equal(s.params.effort, 'high'); assert.equal(s.argv[0], 'app-server'); assert.ok(s.argv.includes('sandbox_mode=workspace-write')); assert.ok(s.argv.includes('model_reasoning_effort=high'));
  assert.equal(r.calls('thread/unsubscribe').length, 1, 'the chat is let go, so the next turn can take it');
  await until(() => !r.h.alive(), 5000, 'the process ends');
});

test('a chat that is there already is resumed, with the mode, the speed, the browser tools and the notes', async () => {
  const before = chatFiles().length;
  const ask = start('one', { sessionId: 'sid-1', mode: 'ask', speed: 'priority', browserTools: true, bridge: { port: 5123, token: 'abc' }, notes: 'Prices are in pounds' }); assert.ok(!(await ask.done()).error);
  assert.equal(chatFiles().length, before, 'no new file');
  const t = ask.calls('thread/resume')[0].params; assert.deepEqual([t.threadId, t.sandbox, t.serviceTier], ['sid-1', 'read-only', 'priority']);
  assert.equal(ask.calls('turn/start')[0].params.serviceTier, 'priority');
  const argv = ask.calls('turn/start')[0].argv.join('\n');
  assert.match(argv, /mcp_servers\.tasmeer_multi\.command=/); assert.match(argv, /TM_BRIDGE_TOKEN='abc'/); assert.match(argv, /developer_instructions=.*Prices are in pounds/);
  const full = start('two', { sessionId: 'sid-1', mode: 'full' }); await full.done();
  assert.equal(full.calls('thread/resume')[0].params.sandbox, 'danger-full-access');
  assert.equal(full.calls('thread/resume')[0].params.serviceTier, undefined);
  const alone = start('three', { sessionId: 'sid-1', mode: 'full', unattended: true }); await alone.done();
  assert.equal(alone.calls('thread/resume')[0].params.sandbox, 'workspace-write', 'nobody watches: not Full access');
});

test('a key account: its service, its key in the environment only', async () => {
  const byok = require('../src/byok.js');
  const acct = { id: 'key-1', engine: 'codex', name: '', byok: { provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5' } };
  byok.saveKey(engine.accountDir(tmp, acct), 'sk-test-made-up-0123456789');
  const r = start('hi', { sessionId: 'sid-k', model: '' }, {}, acct); await r.done();
  const s = r.calls('turn/start')[0];
  assert.ok(s.argv.includes('model_provider=tm_byok')); assert.equal(r.calls('thread/resume')[0].params.modelProvider, 'tm_byok'); assert.equal(s.params.model, 'openai/gpt-5');
  assert.equal(s.env.TM_BYOK_KEY, 'sk-test-made-up-0123456789'); assert.ok(!s.argv.join(' ').includes('sk-test-made-up'));
});

test('a one-off helper (ephemeral) still runs with codex exec', async () => {
  const r = start('quick one', { ephemeral: true }); await r.done();
  assert.equal(r.log()[0].argv[0], 'exec'); assert.equal(r.h.say, undefined);
});

test('the steps of a turn show as they did, and another thread\'s words are left out', async () => {
  const r = start('[tools] go', { sessionId: 'sid-t' }); await r.done();
  assert.deepEqual(r.of('tool').map((e) => [e.name, e.detail]), [['Shell', 'npm test'], ['Edit', 'src/a.js'], ['mcp__tasmeer_multi__browser_open', 'https://example.com'], ['Web search', 'deck boards']]);
  assert.equal(r.of('tool-done').length, 3, 'the file change is done at once');
  assert.deepEqual(r.of('thinking').map((e) => e.text), ['Looking at the files']);
  assert.deepEqual(r.words(), ['ANSWER [tools] go']);
});

test('it rests, a message wakes it at once, and the same run answers it', async () => {
  const r = start('[sleep] watch the run', { sessionId: 'sid-s' }, { FAKE_CODEX_SLEEP_MS: '20000' });
  await until(() => r.of('rest').length, 15000, 'resting');
  const rest = r.of('rest')[0]; assert.ok(rest.until > Date.now() + 15000 && rest.until < Date.now() + 25000, String(rest.until));
  const id = r.h.say('and the banner', { now: false }); assert.ok(id);
  const end = await r.done(8000);
  assert.ok(!end.error, end.error); assert.equal(end.untaken, undefined);
  assert.deepEqual(r.of('said').map((e) => e.text), ['and the banner']);
  assert.equal(r.of('rest').pop().until, 0);
  assert.deepEqual(r.words(), ['ANSWER [sleep] watch the run GOT and the banner']);
  assert.equal(r.calls('turn/steer')[0].params.expectedTurnId, 'turn-1');
  assert.equal(r.h.say('too late'), false, 'the run is over: the app queues it');
});

test('a message sent before the turn has started is steered into it when it does', async () => {
  const r = start('[slow] one', { sessionId: 'sid-e' });
  assert.ok(r.h.say('early', { now: true }));
  const end = await r.done(); assert.equal(end.untaken, undefined);
  assert.deepEqual(r.words(), ['ANSWER [slow] one GOT early']); assert.equal(r.of('said').length, 1);
});

test('a new chat whose prepared file Codex will not have begins the official way, and can be joined from its first turn', async () => {
  const before = chatFiles(); const r = start('[slow] hello', {}, { FAKE_CODEX_REFUSE_FILE: '1' }); await new Promise((ok) => { const t = setInterval(() => { if (r.of('session').length) { clearInterval(t); ok(); } }, 10); });
  assert.ok(r.h.say('and this')); const end = await r.done(); assert.ok(!end.error, end.error); assert.equal(r.calls('thread/start').length, 1); assert.ok(!r.calls('thread/start')[0].params.ephemeral, 'it is kept'); assert.equal(r.of('joins').length, 0, 'not the old way, which nobody can join'); assert.ok(r.of('said').length, 'the words joined it');
  assert.deepEqual(chatFiles().filter((f) => !before.includes(f)), [], 'the refused file is gone');
});
test('a message the turn refuses is handed back, never lost', async () => {
  const r = start('[slow] two', { sessionId: 'sid-f' }, { FAKE_CODEX_STEER: 'refuse' });
  r.h.say('keep me');
  const end = await r.done();
  assert.deepEqual([...r.of('handback').flatMap((e) => e.untaken), ...(end.untaken || [])], ['keep me']);
  assert.deepEqual(r.words(), ['ANSWER [slow] two']);
});

test('stop: interrupted, "Stopped." as before, and the process ends', async () => {
  const r = start('[sleep] long', { sessionId: 'sid-x' }, { FAKE_CODEX_SLEEP_MS: '30000' });
  await until(() => r.of('rest').length, 15000, 'resting');
  r.h.stop();
  assert.equal(r.of('done')[0].error, 'Stopped.', 'at once, as with codex exec');
  await until(() => !r.h.alive(), 3500, 'the process ends by itself'); await r.done();
  assert.equal(r.calls('turn/interrupt').length, 1); assert.equal(r.calls('thread/unsubscribe').length, 1);
});

test('stop before the turn started hands back what was said', async () => {
  const r = start('[sleep] long', { sessionId: 'sid-y' });
  r.h.say('not read yet'); r.h.stop();
  const end = await r.done();
  assert.equal(end.error, 'Stopped.'); assert.deepEqual(end.untaken, ['not read yet']);
  await until(() => !r.h.alive(), 6000, 'the process ends');
});

test('a Codex that ignores the interrupt is killed after 4 seconds', async () => {
  const r = start('[stubborn] x', { sessionId: 'sid-z' });
  await until(() => r.calls('turn/start').length, 15000, 'started'); await sleep(200);
  const t0 = Date.now(); r.h.stop(); await r.done();
  await until(() => !r.h.alive(), 9000, 'killed');
  assert.ok(Date.now() - t0 >= 3500);
});

test('an active goal: the next turn starts by itself and is part of the same run', async () => {
  const r = start('[goal] first', { sessionId: 'sid-g' }); const end = await r.done();
  assert.ok(!end.error, end.error);
  assert.deepEqual(r.words(), ['ANSWER [goal] first', 'ANSWER [goal] second']);
  assert.equal(r.of('done').length, 1); assert.equal(r.calls('thread/unsubscribe').length, 1);
});

test('an active goal whose next turn never comes does not leave the run open', async () => {
  const r = start('[goalstall] x', { sessionId: 'sid-gs' }, { TM_TURN_GAP_MS: '400' }); const end = await r.done(8000);
  assert.ok(!end.error, end.error); assert.deepEqual(r.words(), ['ANSWER [goalstall] x']);
});

test('a question from the server is refused, and the turn goes on', async () => {
  const r = start('[ask] x', { sessionId: 'sid-q' }); const end = await r.done(8000);
  assert.ok(!end.error, end.error); assert.match(r.words()[0], /answered \{"decision":"decline"\}/);
});

test('a crash in the middle of a turn is said, and what was not read comes back', async () => {
  const r = start('[crash] x', { sessionId: 'sid-c' }); r.h.say('and this');
  const end = await r.done();
  assert.ok(end.error, 'an error'); const back = [...r.of('handback').flatMap((e) => e.untaken), ...(end.untaken || [])];
  assert.ok(back.includes('and this') || r.of('said').length === 1, 'taken or handed back, not lost: ' + JSON.stringify(r.events));
});

test('a used-up limit reads as a limit, so the chat can move to another account', async () => {
  const r = start('[limit] x', { sessionId: 'sid-l' }); const end = await r.done();
  assert.ok(engine.looksLikeLimit(end.error), end.error);
});

test('another program holds the chat for a moment: it is tried again', async () => {
  const busy = path.join(tmp, 'busy'); fs.writeFileSync(busy, '2');
  const r = start('again', { sessionId: 'sid-b' }, { FAKE_CODEX_BUSY_FILE: busy }); const end = await r.done();
  assert.ok(!end.error, end.error); assert.equal(r.calls('thread/resume').length, 3);
});

test('a server that does not come up in time (a busy PC): only this message goes through codex exec, the next one tries again; twice in a row is remembered', async () => {
  const env = { FAKE_CODEX_MUTE: '1', TM_CODEX_START_MS: '700' }; const one = start('slow one', {}, env); assert.ok(!(await one.done()).error); assert.deepEqual(one.words(), ['ANSWER slow one']); assert.equal(codexlive.usable(), true, 'one slow start says nothing about Codex');
  const go = async (prompt, set) => { Object.assign(process.env, set); const got = []; try { engine.run(tmp, { acct: CODEX, chat: { cwd: tmp, mode: 'edit', model: 'gpt-demo' }, prompt }, (e) => got.push(e)); await until(() => got.some((e) => e.kind === 'done'), 15000, prompt); } finally { for (const k of Object.keys(set)) delete process.env[k]; } return got; };
  const fine = await go('fine again', {}); assert.ok(!fine.some((e) => e.kind === 'joins'), 'it can be joined again'); await go('slow two', env); assert.equal(codexlive.usable(), true, 'a good one in between starts the count anew'); await go('slow three', env); assert.equal(codexlive.usable(), false);
});

for (const [name, env] of [['does not know the calls', { FAKE_CODEX_OLD: '1' }], ['has no app server', { FAKE_CODEX_NO_SERVER: '1' }]]) {
  test(`an older Codex that ${name}: the message goes through codex exec once, and that is remembered`, async () => {
    const before = chatFiles().length;
    const r = start('old one', {}, env); r.h.say('kept');
    const end = await r.done(); assert.ok(!end.error, end.error);
    assert.deepEqual(r.words(), ['ANSWER old one']);
    assert.equal(r.log().filter((x) => x.argv && x.argv[0] === 'exec').length, 1);
    assert.deepEqual([...r.of('handback').flatMap((e) => e.untaken), ...(end.untaken || [])], ['kept']);
    assert.equal(chatFiles().length, before, 'the file made ready for the app server is taken away again');
    assert.equal(r.h.say('no more'), false);
    // the next message of this start of the app goes straight to exec
    const argv = path.join(tmp, 'argv-next-' + (++n) + '.jsonl'); process.env.TM_FAKE_ARGV_FILE = argv; const events = [];
    engine.run(tmp, { acct: CODEX, chat: { cwd: tmp, mode: 'edit', model: 'gpt-demo' }, prompt: 'next' }, (e) => events.push(e));
    await until(() => events.some((e) => e.kind === 'done'), 15000, 'next'); delete process.env.TM_FAKE_ARGV_FILE;
    const log = fs.readFileSync(argv, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(log.map((x) => x.argv && x.argv[0]), ['exec']);
  });
}

test('a refused model is tried again with the next one, and the refused try\'s chat is hidden', async () => {
  fs.writeFileSync(path.join(home, '.codex', 'config.toml'), 'model = "gpt-no"\n');
  fs.writeFileSync(path.join(home, '.codex', 'models_cache.json'), JSON.stringify({ models: [{ slug: 'gpt-no', display_name: 'No', visibility: 'list' }, { slug: 'gpt-yes', display_name: 'Yes', visibility: 'list' }] }));
  const r = start('[slow] pick', { model: '' }, { FAKE_CODEX_REFUSE_MODEL: 'gpt-no' });
  r.h.say('carried');
  const end = await r.done();
  assert.ok(!end.error, end.error); assert.equal(r.of('retired').length, 1);
  assert.equal(r.of('model')[0].model, 'gpt-yes'); assert.equal(r.of('session').length, 1); assert.notEqual(r.of('session')[0].id, r.of('retired')[0].id);
  const all = [...r.words(), ...r.of('handback').flatMap((e) => e.untaken), ...(end.untaken || [])].join(' | ');
  assert.match(all, /carried/, 'what was typed meanwhile is not lost');
});

// ---------- through the hub ----------
function inChild(body, extra = {}) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-livehub-'));
  const h = path.join(t, 'home'); const data = path.join(t, 'data'); const bin = path.join(t, 'bin'); const argvFile = path.join(t, 'argv.jsonl');
  fs.cpSync(path.join(FIX, 'home'), h, { recursive: true }); fs.mkdirSync(bin); fs.mkdirSync(data); fs.mkdirSync(path.join(h, '.codex'), { recursive: true });
  for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(bin, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(bin, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
  fs.writeFileSync(path.join(h, '.claude', '.credentials.json'), '{}'); fs.writeFileSync(path.join(h, '.codex', 'auth.json'), '{}');
  fs.writeFileSync(path.join(h, '.codex', 'config.toml'), 'model = "gpt-demo"\n');
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, draft: { accountId: 'main-codex', mode: 'full', model: 'gpt-demo', cwd: t } }));
  const script = `
    const fs = require('fs');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 20000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what + ' ' + JSON.stringify(rec.filter(([c]) => c === 'live').slice(-3))); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const log = () => { try { return fs.readFileSync(${JSON.stringify(argvFile)}, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const lives = () => ev('live').filter((d) => d.key && d.key.startsWith('mixed:'));
    const last = () => (lives().pop() || {}).live;
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300);
      await hub.handlers.send(null, 'new', '[sleep] watch the run'); await until(() => lives().length, 20000, 'a chat'); const key = lives()[0].key;
      await until(() => last() && last().phase === 'resting', 20000, 'resting');
      ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); setTimeout(() => process.exit(0), 300); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: h, USERPROFILE: h, LOCALAPPDATA: path.join(h, 'AppData', 'Local'), APPDATA: path.join(h, 'AppData', 'Roaming'), PATH: bin + path.delimiter + process.env.PATH,
    TM_CLAUDE_EXE: `node "${path.join(FIX, 'fake-claude.cjs')}"`, TM_CODEX_EXE: FAKE, TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300', FAKE_CODEX_SLEEP_MS: '30000', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  try {
    const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
    if (out && out.threw) throw new Error(out.threw);
    return out;
  } finally { try { fs.rmSync(t, { recursive: true, force: true }); } catch { /* a fake still closing */ } }
}
const replies = `log().filter((x) => x.method === 'turn/start').length`;

test('hub: a message typed while GPT works joins that reply', () => {
  const got = inChild(`
    const until0 = last().until; const sent = await hub.handlers.send(null, key, 'and the banner');
    await until(() => !lives().pop().live, 20000, 'the end');
    const taken = lives().some((d) => d.live && (d.live.said || []).some((m) => m.text === 'and the banner' && m.taken));
    return { sent, taken, until0, starts: ${replies}, steers: log().filter((x) => x.method === 'turn/steer').length };`);
  assert.equal(got.sent, 'sent-in'); assert.equal(got.taken, true); assert.equal(got.starts, 1); assert.equal(got.steers, 1); assert.ok(got.until0 > 0);
});

test('hub: "Send now" joins too, and wakes it; nothing is stopped', () => {
  const got = inChild(`
    const sent = await hub.handlers['send-now'](null, key, 'now please');
    await until(() => !lives().pop().live, 20000, 'the end');
    return { sent, interrupts: log().filter((x) => x.method === 'turn/interrupt').length, starts: ${replies} };`);
  assert.deepEqual(got, { sent: 'sent-now', interrupts: 0, starts: 1 });
});

test('hub: with a setting changed since the reply started, the message waits and runs with the new one', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, key, { mode: 'ask' });
    const sent = await hub.handlers.send(null, key, 'read only now');
    const steers = log().filter((x) => x.method === 'turn/steer').length;
    await hub.handlers.stop(null, key);
    await until(() => ${replies} === 2, 20000, 'the waiting message goes');
    await until(() => !lives().pop().live, 20000, 'the end');
    return { sent, steers, sandbox: log().filter((x) => x.method === 'thread/resume').pop().params.sandbox };`, { FAKE_CODEX_SLEEP_MS: '30000' });
  assert.deepEqual(got, { sent: 'queued', steers: 0, sandbox: 'read-only' });
});
