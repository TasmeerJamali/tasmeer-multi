// Dot chats in the hub (Dec 11, 2026; Tasmeer: "i already have dot on my plan, can we access then from here? if yes then
// please make sure end to end"). Each case runs a real hub in a child Node whose home is a copy of test/fixtures/home,
// with a made-up ChatGPT sign-in in the main Codex account and a stand-in of ChatGPT's Dot service (fake-dots.cjs)
// started inside the child, on 127.0.0.1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const FAKE = path.join(__dirname, 'fixtures', 'fake-dots.cjs');
const KEY = 'dot:f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b';

function inChild(body, { looking = false, before = '', env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubdots-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), JSON.stringify({ OPENAI_API_KEY: null, tokens: { id_token: 'x.e30.y', access_token: 'tok-good', refresh_token: 'r', account_id: 'acct-1' } }));
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createFakeDots, ROOM, SHARED_ROOM, ME, DOT_USER } = require(${JSON.stringify(FAKE)});
    const rec = []; let LOOKING = ${looking ? 'true' : 'false'};
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async (name, text) => { rec.push(['(saved)', { name, text }]); }, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal(p) { rec.push(['(reveal)', p]); }, notify: (o) => rec.push(['(notify)', { title: o.title, body: o.body }]), attention() {}, setTheme() {},
      isLooking: () => LOOKING, signIn() {}, restart() {}, clipboard: null, caps: { files: true },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const views = (key) => ev('view').filter((v) => v.key === key);
    const appended = (key) => ev('append').filter((a) => a.key === key).flatMap((a) => a.items);
    const lives = (key) => ev('live').filter((l) => l.key === key).map((l) => l.live);
    const DATA = ${JSON.stringify(data)};
    const prefsNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const fake = createFakeDots();
    ${before}
    (async () => {
      process.env.TM_DOTS_API_BASE = await fake.listen();
      const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
      const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
      hub.start(); await hub.handlers.init(); await wait(300); // the app's own start-up children settle first (an exit mid-spawn trips libuv on Windows)
      ${body}
    })().then(async (v) => { await fake.close().catch(() => {}); await wait(150); process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      async (e) => { await fake.close().catch(() => {}); await wait(150); process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`,
    TM_DOT_LIST_MS: '300', TM_DOT_FOLLOW_MS: '150', TM_DOT_POLL_MS: '40', TM_DOT_QUIET_MS: '250', TM_DOT_WAIT_MS: '1500', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME; delete env.TM_DOTS_API_BASE;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test("a Codex account's Dots are chats in the list: named as in ChatGPT, under Dot, none being deleted", () => {
  const got = inChild(`
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    const all = (ev('sessions').pop() || []).filter((s) => s.engine === 'dot');
    return { all: all.map((s) => [s.key, s.title, s.cwd]), updated: listed(${JSON.stringify(KEY)}).updated, latest: Date.parse(fake.state.rooms[ROOM].messages[0].created_at) };`,
  { before: "fake.state.msg(ROOM, DOT_USER, 'Good morning.');" }); // there before the app starts
  assert.deepEqual(got.all, [['dot:f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', 'TAS', 'Dot'], ['dot:0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b', 'Team Dot', 'Dot']]);
  assert.equal(got.updated, got.latest, 'its time is its newest message');
});

test('opening a Dot shows its messages, new ones follow while it is open, and it is read in ChatGPT too', () => {
  const got = inChild(`
    fake.state.msg(ROOM, DOT_USER, 'Good morning. **Two** things today.'); fake.state.msg(ROOM, ME, 'what are they?');
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    hub.handlers.open(null, ${JSON.stringify(KEY)});
    await until(() => views(${JSON.stringify(KEY)}).length, 8000, 'its view');
    const v = views(${JSON.stringify(KEY)})[0];
    const later = fake.state.msg(ROOM, DOT_USER, 'First: the dentist at 3.');
    await until(() => appended(${JSON.stringify(KEY)}).some((i) => i.text === 'First: the dentist at 3.'), 8000, 'the new message');
    await until(() => fake.state.rooms[ROOM].last_read_at === later.created_at, 8000, 'read in ChatGPT');
    return { engine: v.engine, title: v.title, items: v.items.map((i) => [i.role, i.text]), error: v.error || null, chatPrefs: ev('chat-prefs').filter((p) => p.key === ${JSON.stringify(KEY)}).pop() };`, { looking: true });
  assert.equal(got.engine, 'dot'); assert.equal(got.title, 'TAS'); assert.equal(got.error, null);
  assert.deepEqual(got.items, [['assistant', 'Good morning. **Two** things today.'], ['user', 'what are they?']]);
  assert.equal(got.chatPrefs.dot, true, 'the window knows it is a Dot chat (no account, model or mode to pick)');
});

test("sending: the message goes at once, the Dot's answer shows, and the chat works until the Dot is quiet; you are told if elsewhere", () => {
  const got = inChild(`
    fake.state.reply = (text) => [{ text: 'Sure. Your day:', delayMs: 60 }, { text: '9 AM: gym.', delayMs: 120 }];
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    hub.handlers.open(null, ${JSON.stringify(KEY)});
    await until(() => views(${JSON.stringify(KEY)}).length, 8000, 'its view');
    const r = await hub.handlers.send(null, ${JSON.stringify(KEY)}, 'Plan my day');
    await until(() => lives(${JSON.stringify(KEY)}).some((l) => l && !l.done), 3000, 'it working');
    const working = lives(${JSON.stringify(KEY)}).find((l) => l && !l.done);
    const wasRunning = !!(listed(${JSON.stringify(KEY)}) || {}).running; const runFlags = ev('sessions').map((l) => (l.find((x) => x.key === ${JSON.stringify(KEY)}) || {}).running);
    await until(() => lives(${JSON.stringify(KEY)}).at(-1) === null, 8000, 'the run to end');
    await until(() => appended(${JSON.stringify(KEY)}).some((i) => i.text === '9 AM: gym.'), 8000, 'the answer in the chat');
    const posted = fake.state.requests.filter((q) => q.method === 'POST' && q.path.endsWith('/messages'));
    await until(() => (ev('sessions').pop() || []).find((s) => s.key === ${JSON.stringify(KEY)} && s.done), 3000, 'the done mark');
    await until(() => { try { return !!prefsNow().unread[${JSON.stringify(KEY)}]; } catch { return false; } }, 3000, 'the done mark saved'); // saves wait 250 ms
    return { runFlags, r, phase: working.phase, account: working.account, engine: working.engine, wasRunning, posted: posted.map((q) => q.body.content.text),
      items: appended(${JSON.stringify(KEY)}).map((i) => [i.role, i.text]), notes: ev('(notify)'), unread: !!prefsNow().unread[${JSON.stringify(KEY)}] };`);
  assert.equal(got.r, 'sent');
  assert.equal(got.phase, 'waiting'); assert.equal(got.account, 'TAS'); assert.equal(got.engine, 'dot'); assert.equal(got.wasRunning, true, 'running in the list: ' + JSON.stringify(got.runFlags));
  assert.deepEqual(got.posted, ['Plan my day']);
  assert.deepEqual(got.items, [['user', 'Plan my day'], ['assistant', 'Sure. Your day:'], ['assistant', '9 AM: gym.']]);
  assert.equal(got.notes.length, 1); assert.equal(got.notes[0].title, 'TAS'); assert.match(got.notes[0].body, /Sure\. Your day:/);
  assert.equal(got.unread, true, 'the done mark is saved');
});

test('a message the Dot sends by itself marks the chat and tells you once; one you read in ChatGPT already does not', () => {
  const got = inChild(`
    fake.state.msg(ROOM, DOT_USER, 'Earlier note.'); fake.state.rooms[ROOM].last_read_at = '2030-01-01T00:00:00Z';
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    await wait(700);
    const firstSight = { notes: ev('(notify)').length, done: !!listed(${JSON.stringify(KEY)}).done };
    fake.state.rooms[ROOM].last_read_at = null;
    fake.state.msg(ROOM, DOT_USER, 'Check-in: your flight moved to 6 PM.');
    await until(() => ev('(notify)').length, 8000, 'being told');
    await wait(900); // more list checks: no second notice
    const after = { notes: ev('(notify)'), done: !!(ev('sessions').pop() || []).find((s) => s.key === ${JSON.stringify(KEY)}).done };
    fake.state.msg(ROOM, DOT_USER, 'Read on the phone already.'); fake.state.rooms[ROOM].last_read_at = '2030-01-01T00:00:00Z';
    await wait(900);
    return { firstSight, after, finalNotes: ev('(notify)').length };`);
  assert.deepEqual(got.firstSight, { notes: 0, done: false }, 'what was there before is not news, and it was read');
  assert.equal(got.after.notes.length, 1); assert.equal(got.after.notes[0].title, 'TAS'); assert.match(got.after.notes[0].body, /flight moved/);
  assert.equal(got.after.done, true);
  assert.equal(got.finalNotes, 1, 'read in ChatGPT: no notice');
});

test('a Dot chat keeps only what fits it: no files, side chat, fork, history file or delete; export has its messages', () => {
  const got = inChild(`
    fake.state.msg(ROOM, DOT_USER, 'Hello from TAS.'); fake.state.msg(ROOM, ME, 'hi');
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    hub.handlers['chat-menu'](null, ${JSON.stringify(KEY)});
    const flat = (items) => items.flatMap((i) => [i, ...(i.submenu ? flat(i.submenu) : [])]); // Export is a submenu since Dec 20, 2026
    const menu = flat(rec.filter(([c]) => c === '(menu)').pop()[1]).filter((i) => i.label).map((i) => i.label);
    const withFile = await hub.handlers.send(null, ${JSON.stringify(KEY)}, 'look', [${JSON.stringify(__filename)}]);
    const msg = ev('(message)').pop();
    await hub.handlers['delete-chat'](null, ${JSON.stringify(KEY)});
    hub.handlers.reveal(null, ${JSON.stringify(KEY)});
    await hub.handlers['export-chat'](null, ${JSON.stringify(KEY)});
    await until(() => ev('(saved)').length, 8000, 'the export');
    const posts = fake.state.requests.filter((q) => q.method === 'POST').length;
    return { menu, withFile, msg: msg && msg.message, messagesAfterDelete: ev('(message)').length, reveals: ev('(reveal)').length, saved: ev('(saved)')[0], posts };`);
  for (const gone of ['Side chat', 'Fork', 'Show history file', 'Open folder it runs in', 'Delete permanently...']) assert.ok(!got.menu.includes(gone), gone);
  for (const kept of ['Open', 'Rename...', 'Archive', 'Export as Markdown...', 'Copy chat id']) assert.ok(got.menu.includes(kept), kept);
  assert.equal(got.withFile, 'refused'); assert.match(got.msg, /cannot open files/i);
  assert.equal(got.messagesAfterDelete, 1, 'delete asks nothing and does nothing');
  assert.equal(got.reveals, 0); assert.equal(got.posts, 0, 'nothing was sent');
  assert.match(got.saved.name, /^TAS\.md$/); assert.match(got.saved.text, /Hello from TAS\./); assert.match(got.saved.text, /## You\n\nhi/);
});

test('a sign-in that ran out is said in the chat, in plain words', () => {
  const got = inChild(`
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    fake.state.token = 'tok-renewed-elsewhere';
    hub.handlers.open(null, ${JSON.stringify(KEY)});
    await until(() => views(${JSON.stringify(KEY)}).length, 8000, 'its view');
    return views(${JSON.stringify(KEY)})[0];`);
  assert.equal(got.engine, 'dot'); assert.deepEqual(got.items, []);
  assert.match(got.error, /sign-in of this Codex account has run out/);
});

test("the Dots are still listed when ChatGPT refuses the rooms call (it only adds each Dot's newest message)", () => {
  const got = inChild(`
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    return (ev('sessions').pop() || []).filter((s) => s.engine === 'dot').map((s) => [s.key, s.title]).sort();`, // by age here: no newest messages
  { before: "fake.state.fail.push({ method: 'GET', path: new RegExp('^/messaging/rooms$'), status: 500, times: 1000 });" });
  assert.deepEqual(got, [['dot:f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', 'TAS'], ['dot:0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b', 'Team Dot']].sort());
});

test('a Dot list that fails (ChatGPT too slow) is logged and asked again soon, not a minute later', () => {
  const got = inChild(`
    await until(() => listed(${JSON.stringify(KEY)}), 8000, 'the Dot in the list');
    const lists = fake.state.requests.filter((q) => q.path === '/tbo').length;
    let log = ''; try { log = fs.readFileSync(path.join(DATA, 'usage.log'), 'utf8'); } catch { /* none */ }
    return { lists, logged: /Dot list for .*did not answer in time/.test(log) };`,
  { before: "fake.state.fail.push({ method: 'GET', path: new RegExp('^/tbo$'), slowMs: 1500, times: 1 });",
    env: { TM_DOTS_TIMEOUT_MS: '400', TM_DOT_LIST_MS: '60000', TM_DOT_RETRY_MS: '300' } });
  assert.equal(got.lists, 2, 'asked again after the failure');
  assert.equal(got.logged, true, 'the failure is in the log');
});
