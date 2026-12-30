// Side chats in the hub (Dec 3, 2026). Each case runs a real hub in a child Node whose home is a copy of
// test/fixtures/home (two made-up Claude chats), with the fake Claude (it writes its chats there, and forks) and a
// made-up codex app-server; side chats are swept every 200 ms instead of every 30 s.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHAT = 'claude:' + MAIN;
const SECOND = '22222222-2222-4222-8222-222222222222'; // the fixture chat's last entry
const MAIN_TITLE = 'Plan the garden shed build';

function inChild(body, { env: extra = {}, records = [], looking = false, prefs = null } = {}) { // prefs: the app's settings as an earlier version left them
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubside-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  for (const r of records) fs.writeFileSync(path.join(data, 'mixed', r.id + '.json'), JSON.stringify(r));
  if (prefs) fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify(prefs));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // a signed-in main account off Windows (made up)
  const mainFile = path.join(home, '.claude', 'projects', '-tmp-demo', MAIN + '.jsonl');
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify: (o) => rec.push(['(notify)', { title: o.title, body: o.body }]), attention() {}, setTheme() {},
      isLooking: () => ${looking}, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const menus = () => rec.filter(([c]) => c === '(menu)').map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const MAINFILE = ${JSON.stringify(mainFile)}; const ARGV = ${JSON.stringify(argvFile)};
    const record = (key) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'mixed', key.slice(6) + '.json'), 'utf8')); } catch { return null; } };
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)); } catch { return []; } };
    const ended = (key) => { const l = ev('live').filter((d) => d.key === key); const i = l.findIndex((d) => d.live && !d.live.done); return i >= 0 && l.slice(i + 1).some((d) => !d.live || d.live.done); }; // a run started, then ended (opening a side chat sends a first 'nothing running')
    const sessionFile = (sid) => { const r = path.join(${JSON.stringify(home)}, '.claude', 'projects'); for (const d of fs.readdirSync(r)) { const f = path.join(r, d, sid + '.jsonl'); if (fs.existsSync(f)) return f; } return null; };
    const mainBefore = fs.readFileSync(MAINFILE, 'utf8');
    const mainSame = () => fs.readFileSync(MAINFILE, 'utf8') === mainBefore;
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, TM_SIDE_CHECK_MS: '200', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDE_MULTI_TEST_CONFIRM') delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  return out;
}
const near = (t, want, slack = 5000) => Math.abs(t - want) <= slack;

test('a side chat copies the settings, the mode too, and stays out of the chat list', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await wait(400);
    const main = ev('chat-prefs').filter((d) => d.key === ${JSON.stringify(CHAT)}).pop() || null;
    return { r, now: Date.now(), prefs: ev('chat-prefs').filter((d) => d.key === r.key).pop(), listed: ev('sessions').some((l) => l.some((s) => s.key === r.key)),
      sides: ev('sides').pop(), view: ev('side-view').filter(Boolean).pop(), mainPrefs: main };`);
  assert.ok(got.r.key && got.r.key.startsWith('mixed:'), JSON.stringify(got.r));
  assert.equal(got.prefs.mode, 'full', 'Bypass, like the main chat (Dec 31, 2026)');
  assert.equal(got.prefs.accountId, 'main-claude');
  assert.equal(got.listed, false, 'not in the chat list');
  const s = got.sides.find((x) => x.key === got.r.key);
  assert.equal(s.parent, CHAT); assert.equal(s.parentTitle, MAIN_TITLE);
  assert.ok(near(s.expiresAt, got.now + 30 * 60000), 'expires in 30 minutes');
  assert.equal(got.view.key, got.r.key);
  assert.match(JSON.stringify(got.view.items), /garden shed/, 'the main chat\'s messages show in it');
});

test('it may do what its main chat may: Bypass runs without a question, and an Ask or Edit chat gets a side chat of its kind', () => {
  const got = inChild(`
    const out = {}; const modes = {};
    for (const mode of ['full', 'edit', 'ask']) {
      await hub.handlers['set-prefs'](null, ${JSON.stringify(CHAT)}, { mode });
      const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30); out[mode] = ev('chat-prefs').filter((d) => d.key === r.key).pop().mode;
      const n = argvs().length; await hub.handlers.send(null, r.key, 'what next?'); await until(() => argvs().length > n, 15000, 'its run'); const a = argvs().pop().argv; modes[mode] = a[a.indexOf('--permission-mode') + 1]; await until(() => ended(r.key), 15000, 'the side reply');
    }
    return { out, modes };`);
  assert.deepEqual(got.out, { full: 'full', edit: 'edit', ask: 'ask' });
  assert.deepEqual(got.modes, { full: 'bypassPermissions', edit: 'acceptEdits', ask: 'default' });
});

test('side chats that were made before Dec 31, 2026 get the mode of their main chat, once', () => {
  const OLD = 'bbbbbbbbbbbb'; const side = (id) => ({ v: 1, id, created: Date.now(), cwd: '/tmp/demo', title: 'Side chat: x', sessions: {}, turns: [], forkOf: { claude: { from: MAIN, at: SECOND } }, side: { parent: CHAT, parentTitle: MAIN_TITLE, created: Date.now(), expiresAt: Date.now() + 3600e3 } });
  const run = (prefs) => inChild(`
    const k = 'mixed:bbbbbbbbbbbb'; hub.handlers['side-open'](null, k); await wait(300); const mode = ev('chat-prefs').filter((d) => d.key === k).pop().mode;
    await hub.handlers['set-prefs'](null, ${JSON.stringify(CHAT)}, { effort: '' }); await wait(700); const p = JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')); return { mode, saved: p.chat[k].mode, once: p.sideAsMain };`, { records: [side(OLD)], prefs });
  for (const mode of ['ask', 'edit']) assert.deepEqual(run({ chat: { ['mixed:' + OLD]: { accountId: 'main-claude', mode } } }), { mode: 'full', saved: 'full', once: true }, mode + ': Bypass could not be picked there');
  assert.deepEqual(run({ chat: { [CHAT]: { mode: 'edit' }, ['mixed:' + OLD]: { accountId: 'main-claude', mode: 'ask' } } }).mode, 'edit', 'its own main chat counts, not a fixed word');
  assert.deepEqual(run({ sideAsMain: true, chat: { ['mixed:' + OLD]: { accountId: 'main-claude', mode: 'ask' } } }).mode, 'ask', 'picked by the person since: it stays');
});

test('its first message forks the main chat at its last entry and leaves the main file alone', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await hub.handlers.send(null, r.key, 'what next?');
    await until(() => ended(r.key), 15000, 'the side reply');
    await until(() => [...ev('side-view').filter(Boolean), ...ev('side-append')].some((d) => d.key === r.key && JSON.stringify(d.items).includes('ANSWER what next?')), 8000, 'the answer beside');
    const m = record(r.key);
    const forkId = m.sessions.claude;
    return { forkId, argv: argvs().pop().argv, mainSame: mainSame(), forkFile: !!sessionFile(forkId),
      listedFork: ev('sessions').some((l) => l.some((s) => s.key === 'claude:' + forkId || s.key === r.key)) };`);
  const i = got.argv.indexOf('--resume');
  assert.deepEqual(got.argv.slice(i, i + 5), ['--resume', MAIN, '--fork-session', '--resume-session-at', SECOND]);
  assert.ok(got.forkId && got.forkId !== MAIN, 'its own session');
  assert.equal(got.forkFile, true);
  assert.equal(got.mainSame, true, 'the main chat\'s file is the same');
  assert.equal(got.listedFork, false, 'neither it nor its session is in the chat list');
});

test('time up: the side chat and its own session are deleted, the main chat is not', () => {
  const got = inChild(`
    const a = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 0.01);
    const b = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 0.01);
    await hub.handlers.send(null, a.key, 'quick one');
    await until(() => ((record(a.key) || {}).sessions || {}).claude, 15000, 'its own session');
    const forkId = record(a.key).sessions.claude;
    await until(() => ended(a.key), 15000, 'the reply');
    await until(() => ev('side-gone').filter((d) => d.why === 'expired').length >= 2, 8000, 'both gone');
    return { forkId, forkFile: forkId ? !!sessionFile(forkId) : 'no fork', recA: !!record(a.key), recB: !!record(b.key), mainSame: mainSame(),
      gone: ev('side-gone').map((d) => d.key).sort(), keys: [a.key, b.key].sort() };`);
  assert.ok(got.forkId, 'the side chat had its own session');
  assert.equal(got.forkFile, false, 'its own session is deleted');
  assert.equal(got.recA, false); assert.equal(got.recB, false);
  assert.deepEqual(got.gone, got.keys);
  assert.equal(got.mainSame, true, 'the main chat is untouched');
});

test('a reply running at the end of the time finishes first', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 0.005);
    await hub.handlers.send(null, r.key, '[STEP] go');
    await wait(1500);
    const goneWhileRunning = ev('side-gone').some((d) => d.key === r.key);
    const stillRunning = !ended(r.key);
    await until(() => ended(r.key), 15000, 'the reply');
    const t0 = Date.now();
    await until(() => ev('side-gone').some((d) => d.key === r.key && d.why === 'expired'), 4000, 'deleted after the reply');
    return { goneWhileRunning, stillRunning, after: Date.now() - t0 };`, { env: { TM_FAKE_STEP_MS: '3000' } });
  assert.equal(got.stillRunning, true, 'the reply was still running at 1.5 s');
  assert.equal(got.goneWhileRunning, false, 'not deleted mid-reply');
  assert.ok(got.after < 2500, 'deleted soon after the reply: ' + got.after + ' ms');
});

test('a side chat whose time ran out while the app was closed goes at the next start', () => {
  const rec = { v: 1, id: 'aaaaaaaaaaaa', cwd: '/tmp/demo', title: 'Side chat: ' + MAIN_TITLE, created: Date.now() - 3 * 3600e3, sessions: {}, turns: [],
    side: { parent: CHAT, parentTitle: MAIN_TITLE, created: Date.now() - 3 * 3600e3, expiresAt: Date.now() - 3600e3 }, forkOf: { claude: { from: MAIN, at: SECOND } } };
  const got = inChild(`
    await until(() => ev('side-gone').some((d) => d.key === 'mixed:aaaaaaaaaaaa'), 4000, 'the old side chat gone');
    return { rec: !!record('mixed:aaaaaaaaaaaa'), why: ev('side-gone')[0].why, mainSame: mainSame() };`, { records: [rec] });
  assert.equal(got.why, 'expired'); assert.equal(got.rec, false); assert.equal(got.mainSame, true);
});

test('deleting the main chat leaves its side chat working', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await hub.handlers.send(null, r.key, 'first');
    await until(() => ended(r.key), 15000, 'the first reply');
    await hub.handlers['delete-chat'](null, ${JSON.stringify(CHAT)});
    await wait(600);
    const mainGone = !fs.existsSync(MAINFILE);
    rec.length = 0;
    await hub.handlers.send(null, r.key, 'again');
    await until(() => ended(r.key), 15000, 'the second reply');
    await until(() => [...ev('side-view').filter(Boolean), ...ev('side-append')].some((d) => d.key === r.key && JSON.stringify(d.items).includes('ANSWER again')), 8000, 'the second answer');
    return { mainGone, side: (ev('sides').pop() || []).find((s) => s.key === r.key) || null };`, { env: { CLAUDE_MULTI_TEST_CONFIRM: '1' } });
  assert.equal(got.mainGone, true, 'the main chat was deleted');
  assert.ok(got.side, 'the side chat is still there');
  assert.equal(got.side.parentTitle, MAIN_TITLE);
});

test('change time moves the end; keep as a normal chat puts it in the list', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    const changed = await hub.handlers['side-set'](null, r.key, { minutes: 120 });
    const t = Date.now(); const ends = record(r.key).side.expiresAt;
    const kept = await hub.handlers['side-set'](null, r.key, { keep: true });
    await wait(500);
    const row = (ev('sessions').pop() || []).find((s) => s.key === r.key) || null;
    return { changed, kept, near2h: Math.abs(ends - (t + 120 * 60000)) < 5000, row, gone: ev('side-gone').pop(), side: record(r.key).side || null, sides: ev('sides').pop() };`);
  assert.equal(got.changed, true); assert.equal(got.near2h, true);
  assert.equal(got.kept, true);
  assert.ok(got.row && got.row.title.startsWith('Side chat: '), JSON.stringify(got.row));
  assert.equal(got.side, null);
  assert.deepEqual(got.gone && got.gone.why, 'kept');
  assert.ok(!got.sides.some((s) => s.key === got.row.key));
});

test('the menus: how long to keep a new one, and the side chat\'s own', () => {
  const got = inChild(`
    await hub.handlers['side-menu'](null, ${JSON.stringify(CHAT)});
    const keepMenu = menus().pop();
    keepMenu.find((i) => i.label === '2 hours').click();
    await until(() => ev('side-view').filter(Boolean).length > 0, 5000, 'the new side chat');
    const key = ev('side-view').filter(Boolean).pop().key;
    const ends = record(key).side.expiresAt;
    await hub.handlers['side-menu'](null, key);
    const own = menus().pop();
    await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)});
    const chatMenu = menus().pop();
    const sideItem = chatMenu.find((i) => i.label === 'Side chat');
    return { keepLabels: keepMenu.map((i) => i.label), firstEnabled: keepMenu[0].enabled, near2h: Math.abs(ends - (Date.now() + 120 * 60000)) < 8000,
      ownLabels: own.map((i) => i.label || i.type), changeTime: (own.find((i) => i.label === 'Change time').submenu || []).map((i) => i.label),
      chatSide: sideItem ? sideItem.submenu.map((i) => i.label) : null };`);
  assert.deepEqual(got.keepLabels, ['Keep this side chat for', '30 minutes', '2 hours', '1 day', '1 week']);
  assert.equal(got.firstEnabled, false);
  assert.equal(got.near2h, true);
  assert.deepEqual(got.ownLabels, ['Keep as a normal chat', 'Change time', 'separator', 'Delete now']);
  assert.deepEqual(got.changeTime, ['30 minutes', '2 hours', '1 day', '1 week']);
  assert.deepEqual(got.chatSide, ['30 minutes', '2 hours', '1 day', '1 week']);
});

test('a mixed chat with a Codex session is copied at once through codex app-server', () => {
  const t0 = Date.now() - 3600e3;
  const rec = { v: 1, id: 'bbbbbbbbbbbb', cwd: '/tmp/demo', title: 'Mixed demo', created: t0, sessions: { claude: MAIN, codex: 'thread-1' },
    turns: [{ at: t0 + 1000, engine: 'claude', account: 'me', user: 'q1', reply: 'r1', steps: [], stepCount: 0 }, { at: t0 + 2000, engine: 'codex', account: 'me', user: 'q2', reply: 'r2', steps: [], stepCount: 0 },
] }; // a turn still running is added below: the app marks a pending turn in a file as cut off when it starts
  const got = inChild(`
    require(${JSON.stringify(path.join(SRC, 'mixed.js'))}).get('bbbbbbbbbbbb').turns.push({ at: Date.now(), engine: 'claude', account: 'me', user: 'q3', reply: '', steps: [], stepCount: 0, pending: true });
    const r = await hub.handlers['side-new'](null, 'mixed:bbbbbbbbbbbb', 30);
    const m = r.key ? record(r.key) : null;
    return { r, sessions: m && m.sessions, forkOf: m && m.forkOf, turns: m && m.turns.length, calls: argvs().filter((x) => x.method) };`,
  { records: [rec], env: { FAKE_CODEX_TURNS: JSON.stringify([{ id: 't1', status: 'completed', startedAt: 1 }]), FAKE_CODEX_FORK_ID: 'fork-1' } });
  assert.ok(got.r.key, JSON.stringify(got.r));
  assert.equal(got.sessions.codex, 'fork-1');
  assert.equal(got.forkOf.claude.from, MAIN); assert.equal(got.forkOf.claude.at, SECOND);
  assert.equal(got.turns, 2, 'the finished turns, not the pending one');
  const fork = got.calls.find((x) => x.method === 'thread/fork');
  assert.deepEqual({ threadId: fork.params.threadId, lastTurnId: fork.params.lastTurnId }, { threadId: 'thread-1', lastTurnId: 't1' });
});

test('what cannot have a side chat', () => {
  const got = inChild(`
    const a = await hub.handlers['side-new'](null, 'new', 30);
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    const b = await hub.handlers['side-new'](null, r.key, 30);
    const c = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 0);
    return { a, b, c };`);
  assert.ok(got.a.error && !got.a.key); assert.ok(got.b.error && !got.b.key); assert.ok(got.c.error && !got.c.key);
});

// ---------- review fixes (Dec 3, 2026) ----------
const OTHER = 'claude:5f6e7d8c-9b0a-4c1d-8e2f-3a4b5c6d7e8f'; // the fixtures' second chat

test('a side chat whose main chat went before its first message says why it cannot answer', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await hub.handlers['delete-chat'](null, ${JSON.stringify(CHAT)});
    await wait(500);
    const before = argvs().filter((x) => x.argv).length;
    const sent = await hub.handlers.send(null, r.key, 'hello?');
    await wait(500);
    const err = ev('live').filter((d) => d.key === r.key && d.live && d.live.error).pop();
    return { sent, err: err ? err.live.error : null, started: argvs().filter((x) => x.argv).length - before };`, { env: { CLAUDE_MULTI_TEST_CONFIRM: '1' } });
  assert.equal(got.sent, 'refused');
  assert.match(got.err || '', /copied from is gone/);
  assert.equal(got.started, 0, 'no Claude run started');
});

test('a side reply read in the open panel brings no notification', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30); // it opens beside the chat
    await hub.handlers.send(null, r.key, 'quick');
    await until(() => ended(r.key), 15000, 'the reply');
    await wait(300);
    return { notes: rec.filter(([c]) => c === '(notify)').length };`, { looking: true });
  assert.equal(got.notes, 0);
});

test('a device back on another chat does not get this chat\'s side panel; back on this chat it does', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await wait(200);
    const n0 = ev('side-view').length;
    hub.resync(${JSON.stringify(OTHER)});
    await wait(300);
    const other = ev('side-view').slice(n0).filter(Boolean).length;
    await hub.handlers['side-open'](null, r.key); // its own device opens it again
    const n1 = ev('side-view').length;
    hub.resync(${JSON.stringify(CHAT)});
    await wait(300);
    const same = ev('side-view').slice(n1).filter((d) => d && d.key === r.key);
    return { other, same: same.length, again: same.length ? same[0].again : null };`);
  assert.equal(got.other, 0, 'not sent to a device on another chat');
  assert.equal(got.same, 1, 'sent again to a device on its chat');
  assert.equal(got.again, true, 'marked as sent again');
});

test('a side chat whose file cannot be removed yet stays out of sight and goes at a later sweep', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await hub.handlers.send(null, r.key, 'hello');
    await until(() => ((record(r.key) || {}).sessions || {}).claude, 15000, 'its own session');
    await until(() => ended(r.key), 15000, 'the reply');
    const forkId = record(r.key).sessions.claude; const file = sessionFile(forkId);
    fs.rmSync(file); fs.mkdirSync(file); fs.writeFileSync(path.join(file, 'held'), 'x'); // held: it cannot be removed yet
    const del = await hub.handlers['side-delete'](null, r.key);
    await wait(800);
    const held = { recordStays: !!record(r.key), gone: ev('side-gone').filter((d) => d.key === r.key).length,
      listed: ev('sessions').some((l) => l.some((s) => s.key === r.key || s.key === 'claude:' + forkId)), sides: (ev('sides').pop() || []).some((s) => s.key === r.key) };
    fs.rmSync(file, { recursive: true, force: true }); fs.writeFileSync(file, ''); // let go
    await until(() => !record(r.key), 5000, 'deleted at a later sweep');
    return { del, held, fileGone: !fs.existsSync(file), goneEvents: ev('side-gone').filter((d) => d.key === r.key).length };`);
  assert.deepEqual(got.del, { ok: true, pending: true });
  assert.equal(got.held.recordStays, true, 'its record stays, so nothing shows its copy');
  assert.equal(got.held.gone, 1, 'the panel was told at once');
  assert.equal(got.held.listed, false); assert.equal(got.held.sides, false);
  assert.equal(got.fileGone, true); assert.equal(got.goneEvents, 1, 'told once');
});

test('a copy that comes back under the main chat\'s own id is never kept, and the side chat stops', () => {
  const got = inChild(`
    const r = await hub.handlers['side-new'](null, ${JSON.stringify(CHAT)}, 30);
    await hub.handlers.send(null, r.key, 'hello');
    await until(() => ended(r.key), 15000, 'the reply');
    const err = ev('live').filter((d) => d.key === r.key && d.live && d.live.error).pop();
    return { own: (record(r.key) || {}).sessions || {}, err: err ? err.live.error : null };`, { env: { TM_FAKE_FORK_KEEP_ID: '1' } });
  assert.ok(!got.own.claude, 'no session of its own: ' + JSON.stringify(got.own));
  assert.match(got.err || '', /did not make a copy/);
});
