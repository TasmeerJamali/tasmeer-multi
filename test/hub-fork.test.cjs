// Forking a chat in the hub (Dec 10, 2026; Tasmeer: "add option to fork the chats end to end please"). Each case runs a
// real hub in a child Node whose home is a copy of test/fixtures/home (made-up Claude chats), with the fake Claude and a
// made-up codex app-server that writes the copy's chat file the way Codex does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHAT = 'claude:' + MAIN;
const MAIN_TITLE = 'Plan the garden shed build';
const UUIDS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']; // the fixture chat's entries
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function inChild(body, { env: extra = {}, records = [], prefs = null, setup = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubfork-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  for (const r of records) fs.writeFileSync(path.join(data, 'mixed', r.id + '.json'), JSON.stringify(r));
  if (prefs) fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify(prefs));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // a signed-in main account off Windows (made up)
  const codexDay = path.join(home, '.codex', 'sessions', '2026', '12', '10'); fs.mkdirSync(codexDay, { recursive: true });
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  const mainFile = path.join(home, '.claude', 'projects', '-tmp-demo', MAIN + '.jsonl');
  if (setup) setup({ home, mainFile, codexDay });
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const menus = () => rec.filter(([c]) => c === '(menu)').map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const MAINFILE = ${JSON.stringify(mainFile)}; const ARGV = ${JSON.stringify(argvFile)}; const HOME = ${JSON.stringify(home)};
    const record = (key) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'mixed', key.slice(6) + '.json'), 'utf8')); } catch { return null; } };
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)); } catch { return []; } };
    const sessionFile = (sid) => { const r = path.join(HOME, '.claude', 'projects'); for (const d of fs.readdirSync(r)) { const f = path.join(r, d, sid + '.jsonl'); if (fs.existsSync(f)) return f; } return null; };
    const linesOf = (f) => fs.readFileSync(f, 'utf8').split('\\n').filter(Boolean).map((l) => JSON.parse(l));
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const prefsNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const mainBefore = fs.readFileSync(MAINFILE, 'utf8');
    const mainSame = () => fs.readFileSync(MAINFILE, 'utf8') === mainBefore;
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, FAKE_CODEX_FORK_DIR: codexDay, ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('forking a Claude chat: a new chat named "<name> (fork)" with the whole history beside it, opened at once; the original is untouched', () => {
  const got = inChild(`
    const r = await hub.handlers['fork-chat'](null, ${JSON.stringify(CHAT)});
    const sid = r && r.key ? r.key.slice(7) : null; const f = sid ? sessionFile(sid) : null;
    return { r, sid, sameDir: !!f && path.dirname(f) === path.dirname(MAINFILE), lines: f ? linesOf(f) : [], inList: listed(r && r.key), mainSame: mainSame(),
      selected: ev('select').pop(), viewKey: (ev('view').pop() || {}).key };`);
  assert.match(got.r.key || '', /^claude:/, JSON.stringify(got.r));
  assert.match(got.sid, ID); assert.notEqual(got.sid, MAIN);
  assert.equal(got.sameDir, true, 'beside the original, so it runs in the same folder');
  assert.equal(got.lines[0].customTitle, MAIN_TITLE + ' (fork)');
  assert.equal(got.lines.every((o) => !('sessionId' in o) || o.sessionId === got.sid), true, 'every line names the new chat');
  assert.deepEqual(got.lines.filter((o) => o.uuid).map((o) => o.uuid), UUIDS, 'the whole history');
  assert.equal(got.inList && got.inList.title, MAIN_TITLE + ' (fork)');
  assert.equal(got.mainSame, true);
  assert.equal(got.selected, got.r.key); assert.equal(got.viewKey, got.r.key);
});

test("the chat's menu has Fork, just after Side chat, and it forks", () => {
  const got = inChild(`
    await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)});
    const items = menus().pop(); const labels = items.map((i) => i.label).filter(Boolean);
    const n0 = ev('select').length; items.find((i) => i.label === 'Fork').click();
    await until(() => ev('select').length > n0, 10000, 'the fork to open');
    const k = ev('select').pop();
    return { labels, k, title: (listed(k) || {}).title, mainSame: mainSame() };`);
  assert.equal(got.labels.indexOf('Fork'), got.labels.indexOf('Side chat') + 1, got.labels.join(' | '));
  assert.match(got.k, /^claude:/); assert.notEqual(got.k, CHAT);
  assert.equal(got.title, MAIN_TITLE + ' (fork)'); assert.equal(got.mainSame, true);
});

test('a reply still being written (a step with no result yet) is not copied', () => {
  const got = inChild(`
    const r = await hub.handlers['fork-chat'](null, ${JSON.stringify(CHAT)});
    return { lines: linesOf(sessionFile(r.key.slice(7))) };`, { setup: ({ mainFile }) => {
    const e = (o) => fs.appendFileSync(mainFile, JSON.stringify({ sessionId: MAIN, cwd: '/tmp/demo', isSidechain: false, timestamp: '2026-11-30T10:05:00.000Z', ...o }) + '\n');
    e({ type: 'user', uuid: 'u3', parentUuid: UUIDS[1], message: { role: 'user', content: 'Check the lumber prices' } });
    e({ type: 'assistant', uuid: 'a3', parentUuid: 'u3', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name: 'WebSearch', input: {} }] } });
  } });
  assert.deepEqual(got.lines.filter((o) => o.uuid).map((o) => o.uuid), UUIDS, 'up to the last finished reply');
});

test('a mixed chat forks both parts: Claude copied, Codex copied by Codex, its finished turns kept; the original stays as it was', () => {
  const t0 = Date.now() - 3600e3;
  const rec = { v: 1, id: 'bbbbbbbbbbbb', cwd: '/tmp/demo', title: 'Mixed demo', created: t0, sessions: { claude: MAIN, codex: 'thread-1' },
    turns: [{ at: t0 + 1000, engine: 'claude', account: 'me', user: 'q1', reply: 'r1', steps: [], stepCount: 0 }, { at: t0 + 2000, engine: 'codex', account: 'me', user: 'q2', reply: 'r2', steps: [], stepCount: 0 }] };
  const got = inChild(`
    // a turn still running (added after the start: the app marks one left pending in its file as cut off when it starts)
    require(${JSON.stringify(path.join(SRC, 'mixed.js'))}).get('bbbbbbbbbbbb').turns.push({ at: Date.now(), engine: 'claude', account: 'me', user: 'q3', reply: '', steps: [], stepCount: 0, pending: true });
    const r = await hub.handlers['fork-chat'](null, 'mixed:bbbbbbbbbbbb');
    const m = r.key ? record(r.key) : null;
    return { r, m, orig: record('mixed:bbbbbbbbbbbb'), claudeFile: m && sessionFile(m.sessions.claude), calls: argvs().filter((x) => x.method), inList: listed(r.key), mainSame: mainSame(),
      partsListed: (ev('sessions').pop() || []).filter((s) => s.key === 'claude:' + (m && m.sessions.claude) || s.key === 'codex:fork-9').length };`,
  { records: [rec], env: { FAKE_CODEX_TURNS: JSON.stringify([{ id: 't1', status: 'completed', startedAt: 1 }]), FAKE_CODEX_FORK_ID: 'fork-9' } });
  assert.match(got.r.key || '', /^mixed:/, JSON.stringify(got.r));
  assert.equal(got.m.title, 'Mixed demo (fork)'); assert.equal(got.inList && got.inList.title, 'Mixed demo (fork)');
  assert.equal(got.m.sessions.codex, 'fork-9'); assert.match(got.m.sessions.claude, ID); assert.notEqual(got.m.sessions.claude, MAIN);
  assert.ok(got.claudeFile, 'the Claude part was copied');
  assert.deepEqual(got.m.turns.map((t) => t.user), ['q1', 'q2'], 'the finished turns, not the pending one');
  assert.deepEqual(got.orig.sessions, rec.sessions); assert.equal(got.mainSame, true);
  const fork = got.calls.find((x) => x.method === 'thread/fork');
  assert.deepEqual({ threadId: fork.params.threadId, lastTurnId: fork.params.lastTurnId }, { threadId: 'thread-1', lastTurnId: 't1' });
  assert.equal(got.partsListed, 0, 'its parts show only inside it, not as chats of their own');
});

test('a Codex chat forks through Codex and is named "<name> (fork)" in Codex\'s own list too', () => {
  const got = inChild(`
    const r = await hub.handlers['fork-chat'](null, 'codex:thread-7');
    await until(() => listed(r.key), 5000, 'the copy in the list');
    const index = fs.readFileSync(path.join(HOME, '.codex', 'session_index.jsonl'), 'utf8').trim().split('\\n').map((l) => JSON.parse(l));
    return { r, title: listed(r.key).title, index, calls: argvs().filter((x) => x.method === 'thread/fork') };`,
  { env: { FAKE_CODEX_TURNS: JSON.stringify([{ id: 'turn-2', status: 'completed', startedAt: 2 }, { id: 'turn-1', status: 'completed', startedAt: 1 }]), FAKE_CODEX_FORK_ID: 'fork-7' },
    setup: ({ codexDay }) => fs.writeFileSync(path.join(codexDay, 'rollout-2026-12-10T09-00-00-thread-7.jsonl'), [
      { timestamp: '2026-12-10T09:00:00.000Z', type: 'session_meta', payload: { id: 'thread-7', cwd: '/tmp/demo', timestamp: '2026-12-10T09:00:00.000Z' } },
      { timestamp: '2026-12-10T09:00:01.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Price the deck boards' }] } },
    ].map((o) => JSON.stringify(o)).join('\n') + '\n') });
  assert.equal(got.r.key, 'codex:fork-7', JSON.stringify(got.r));
  assert.equal(got.title, 'Price the deck boards (fork)');
  const last = got.index[got.index.length - 1];
  assert.deepEqual({ id: last.id, thread_name: last.thread_name }, { id: 'fork-7', thread_name: 'Price the deck boards (fork)' }, "Codex's own name list");
  assert.equal(got.calls[0].params.lastTurnId, 'turn-2', 'through its newest finished turn');
});

test("the fork keeps the chat's account, model and folder, placed just after it", () => {
  const got = inChild(`
    const r = await hub.handlers['fork-chat'](null, ${JSON.stringify(CHAT)});
    await wait(450); // the settings are written 250 ms after a change
    const p = prefsNow();
    return { r, chat: p.chat[r.key], meta: p.meta[r.key], order: p.folders[0].order };`,
  { prefs: { chat: { [CHAT]: { accountId: 'main-claude', mode: 'ask', model: 'claude-sonnet-test', effort: 'high' } }, meta: { [CHAT]: { folder: 'f1' } },
    folders: [{ id: 'f1', name: 'Shed', order: [CHAT, 'claude:5f6e7d8c-9b0a-4c1d-8e2f-3a4b5c6d7e8f'] }] } });
  assert.deepEqual({ mode: got.chat.mode, model: got.chat.model, effort: got.chat.effort, accountId: got.chat.accountId }, { mode: 'ask', model: 'claude-sonnet-test', effort: 'high', accountId: 'main-claude' });
  assert.equal(got.meta.folder, 'f1');
  assert.deepEqual(got.order, [CHAT, got.r.key, 'claude:5f6e7d8c-9b0a-4c1d-8e2f-3a4b5c6d7e8f']);
});

test('what cannot be forked gets a plain answer and nothing is written', () => {
  const got = inChild(`
    const before = fs.readdirSync(path.dirname(MAINFILE)).sort();
    const a = await hub.handlers['fork-chat'](null, 'new');
    const b = await hub.handlers['fork-chat'](null, 'claude:nope');
    const c = await hub.handlers['fork-chat'](null, 'claude:33333333-3333-4333-8333-333333333333');
    return { a, b, c, same: JSON.stringify(fs.readdirSync(path.dirname(MAINFILE)).sort()) === JSON.stringify(before) };`,
  { setup: ({ mainFile }) => fs.writeFileSync(path.join(path.dirname(mainFile), '33333333-3333-4333-8333-333333333333.jsonl'),
    JSON.stringify({ type: 'custom-title', customTitle: 'Only a name so far', sessionId: '33333333-3333-4333-8333-333333333333' }) + '\n') });
  assert.ok(got.a.error && !got.a.key); assert.ok(got.b.error && !got.b.key);
  assert.match(got.c.error || '', /nothing/i, JSON.stringify(got.c));
  assert.equal(got.same, true);
});
