// Quick wins in the hub (Dec 18, 2026): the undo toast, the prompt stash, keeping the PC awake and the context chip.
// Each case runs a real hub in a child Node whose home is a copy of test/fixtures/home (made-up Claude chats), with the
// fake Claude and the made-up codex app-server (like test/hub-fork.test.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const OTHER = '5f6e7d8c-9b0a-4c1d-8e2f-3a4b5c6d7e8f';
const CHAT = 'claude:' + MAIN; const CHAT2 = 'claude:' + OTHER;
const MAIN_TITLE = 'Plan the garden shed build';

function inChild(body, { env: extra = {}, prefs = null, setup = null, noKeepAwake = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubqw-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  const seed = { unreadFix1: true, bypassDefaulted: true, ...(prefs || {}) };
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify(seed));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // a signed-in main account off Windows (made up)
  const codexDay = path.join(home, '.codex', 'sessions', '2026', '12', '10'); fs.mkdirSync(codexDay, { recursive: true });
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  const mainFile = path.join(home, '.claude', 'projects', '-tmp-demo', MAIN + '.jsonl');
  if (setup) setup({ home, data, mainFile, codexDay });
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = []; const awakeCalls = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
      ${noKeepAwake ? '' : 'keepAwake: (on) => { awakeCalls.push(on); },'}
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const MAINFILE = ${JSON.stringify(mainFile)}; const ARGV = ${JSON.stringify(argvFile)}; const HOME = ${JSON.stringify(home)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)); } catch { return []; } };
    const linesOf = (f) => fs.readFileSync(f, 'utf8').split('\\n').filter(Boolean).map((l) => JSON.parse(l));
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const prefsNow = async () => { await wait(450); return JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')); };
    const toasts = () => ev('undo-toast');
    const hub = createAppHub({ root: DATA, host, opts: { where: ${noKeepAwake ? "'server'" : "'desktop'"}, browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE_CONFIG|CLAUDE_CODE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  if (out && out.threw) throw new Error(out.threw);
  return out;
}
const org = (op) => `await hub.handlers.organise(null, ${JSON.stringify(op)});`;

// ================= Undo =================
test('undo: unpin puts the chat back at its exact pin position; the toast says what was done', () => {
  const got = inChild(`
    ${org({ kind: 'pin', key: CHAT, on: false })}
    const t = toasts().slice(); const pinsAfter = (await prefsNow()).pinOrder;
    const r = await hub.handlers.undo(null, t[0].id);
    const p = await prefsNow();
    return { t, r, pinsAfter, pins: p.pinOrder, pinned: p.meta[${JSON.stringify(CHAT)}] };`,
  { prefs: { pinOrder: ['claude:x1', CHAT, 'claude:x2'], meta: { [CHAT]: { pin: true } } } });
  assert.equal(got.t.length, 1); assert.equal(got.t[0].text, `Unpinned "${MAIN_TITLE}"`); assert.equal(got.t[0].ms, 6000);
  assert.deepEqual(got.pinsAfter, ['claude:x1', 'claude:x2']);
  assert.equal(got.r, true); assert.deepEqual(got.pins, ['claude:x1', CHAT, 'claude:x2']); assert.equal(got.pinned.pin, true);
});

test('undo: pin, then undo, puts it back in its project', () => {
  const got = inChild(`
    ${org({ kind: 'pin', key: CHAT, on: true })}
    const t = toasts()[0]; await hub.handlers.undo(null, t.id);
    const p = await prefsNow(); return { text: t.text, pins: p.pinOrder, meta: p.meta[${JSON.stringify(CHAT)}] || null };`);
  assert.equal(got.text, `Pinned "${MAIN_TITLE}"`); assert.deepEqual(got.pins, []); assert.equal(got.meta, null);
});

test('undo: archive takes it off the pins and out of its folder; undo brings back the archive state, the pin spot and the folder spot', () => {
  const got = inChild(`
    ${org({ kind: 'archive', key: CHAT, on: true })}
    await wait(400);
    const t = toasts()[0]; const mid = { p: await prefsNow() }; mid.archived = !!(mid.p.meta[${JSON.stringify(CHAT)}] || {}).archived;
    const r = await hub.handlers.undo(null, t.id); await wait(400);
    const p = await prefsNow();
    return { text: t.text, mid: { archived: mid.archived, pins: mid.p.pinOrder, folder: mid.p.folders[0].order }, r, archived: !!(p.meta[${JSON.stringify(CHAT)}] || {}).archived, pins: p.pinOrder, folder: p.folders[0].order, meta: p.meta[${JSON.stringify(CHAT)}] };`,
  { prefs: { pinOrder: ['claude:x1', CHAT], meta: { [CHAT]: { pin: true } }, folders: [{ id: 'f1', name: 'Shed', order: [] }] } });
  assert.equal(got.text, `Archived "${MAIN_TITLE}"`);
  assert.equal(got.mid.archived, true); assert.deepEqual(got.mid.pins, ['claude:x1']);
  assert.equal(got.r, true); assert.equal(got.archived, false); assert.deepEqual(got.pins, ['claude:x1', CHAT]); assert.equal(got.meta.pin, true);
});

test('undo: a chat that was in a folder goes back to the same place in it after an archive', () => {
  const got = inChild(`
    ${org({ kind: 'archive', key: CHAT, on: true })}
    await hub.handlers.undo(null, toasts()[0].id); await wait(300);
    const p = await prefsNow(); return { folder: p.folders[0].order, meta: p.meta[${JSON.stringify(CHAT)}], archived: !!p.meta[${JSON.stringify(CHAT)}].archived };`,
  { prefs: { meta: { [CHAT]: { folder: 'f1' } }, folders: [{ id: 'f1', name: 'Shed', order: ['claude:a', CHAT, 'claude:b'] }] } });
  assert.deepEqual(got.folder, ['claude:a', CHAT, 'claude:b']); assert.equal(got.meta.folder, 'f1'); assert.equal(got.archived, false);
});

test('undo: unarchive says so, and undo archives it again', () => {
  const got = inChild(`
    ${org({ kind: 'archive', key: CHAT, on: false })}
    const t = toasts()[0]; await wait(300); const mid = !!((await prefsNow()).meta[${JSON.stringify(CHAT)}] || {}).archived;
    await hub.handlers.undo(null, t.id); await wait(300);
    return { text: t.text, mid, after: !!((await prefsNow()).meta[${JSON.stringify(CHAT)}] || {}).archived };`,
  { prefs: { meta: { [CHAT]: { archived: true } } } });
  assert.equal(got.text, `Unarchived "${MAIN_TITLE}"`); assert.equal(got.mid, false); assert.equal(got.after, true);
});

test('undo: moving to a folder, then back to its project, each undone exactly', () => {
  const got = inChild(`
    ${org({ kind: 'move', key: CHAT, to: 'f2', index: 0 })}
    const t1 = toasts()[0]; const mid = (await prefsNow());
    await hub.handlers.undo(null, t1.id);
    const back = await prefsNow();
    ${org({ kind: 'move', key: CHAT, to: 'project' })}
    const t2 = toasts()[1]; await hub.handlers.undo(null, t2.id);
    const again = await prefsNow();
    return { t1: t1.text, t2: t2.text, mid: mid.folders.map((f) => f.order), back: back.folders.map((f) => f.order), backMeta: back.meta[${JSON.stringify(CHAT)}].folder, again: again.folders.map((f) => f.order), againMeta: again.meta[${JSON.stringify(CHAT)}].folder };`,
  { prefs: { meta: { [CHAT]: { folder: 'f1' } }, folders: [{ id: 'f1', name: 'Garden', order: ['claude:a', CHAT, 'claude:b'] }, { id: 'f2', name: 'Shop', order: ['claude:z'] }] } });
  assert.equal(got.t1, `Moved "${MAIN_TITLE}" to "Shop"`); assert.equal(got.t2, `Moved "${MAIN_TITLE}" back to its project`);
  assert.deepEqual(got.mid, [['claude:a', 'claude:b'], [CHAT, 'claude:z']]);
  assert.deepEqual(got.back, [['claude:a', CHAT, 'claude:b'], ['claude:z']]); assert.equal(got.backMeta, 'f1');
  assert.deepEqual(got.again, got.back); assert.equal(got.againMeta, 'f1');
});

test('undo: star and unstar, in this list (a chat the Claude app does not list)', () => {
  const got = inChild(`
    ${org({ kind: 'star', key: CHAT, on: true })}
    const star = async () => !!((await prefsNow()).meta[${JSON.stringify(CHAT)}] || {}).star;
    const t = toasts()[0]; const mid = await star();
    await hub.handlers.undo(null, t.id); const after = await star();
    ${org({ kind: 'star', key: CHAT, on: true })}
    ${org({ kind: 'star', key: CHAT, on: false })}
    return { text: t.text, mid, after, texts: toasts().map((x) => x.text) };`);
  assert.equal(got.text, `Starred "${MAIN_TITLE}"`); assert.equal(got.mid, true); assert.equal(got.after, false);
  assert.deepEqual(got.texts.slice(1), [`Starred "${MAIN_TITLE}"`, `Unstarred "${MAIN_TITLE}"`]);
});

test('undo: a rename in Claude Code goes back to the old title, through the same path (the chat file)', () => {
  const got = inChild(`
    ${org({ kind: 'rename', key: CHAT, title: 'A better name' })}
    const t = toasts()[0]; await wait(300); const mid = listed(${JSON.stringify(CHAT)}).title;
    const r = await hub.handlers.undo(null, t.id); await wait(400);
    const titles = linesOf(MAINFILE).filter((o) => o.customTitle).map((o) => o.customTitle);
    return { text: t.text, mid, r, after: listed(${JSON.stringify(CHAT)}).title, titles };`);
  assert.equal(got.text, `Renamed "${MAIN_TITLE}" to "A better name"`); assert.equal(got.mid, 'A better name');
  assert.equal(got.r, true); assert.equal(got.after, MAIN_TITLE); assert.deepEqual(got.titles.slice(-2), ['A better name', MAIN_TITLE]);
});

test('undo: "mark all read" and its undo', () => {
  const got = inChild(`
    await hub.handlers['mark-all-read']();
    const t = toasts(); const mid = await prefsNow();
    await hub.handlers.undo(null, t[0].id);
    const after = await prefsNow();
    await hub.handlers['mark-all-read'](); await hub.handlers['mark-all-read']();
    return { texts: t.map((x) => x.text), mid: mid.unread, after: after.unread, n: toasts().length };`,
  { prefs: { unread: { [CHAT]: true, [CHAT2]: true } } });
  assert.deepEqual(got.texts, ['Marked every chat as read']); assert.deepEqual(got.mid, {});
  assert.deepEqual(got.after, { [CHAT]: true, [CHAT2]: true });
  assert.equal(got.n, 2, 'only the one that really cleared something offered an undo; the 3rd and 4th had nothing');
});

test('undo: one toast at a time. A new action replaces the old toast and its undo', () => {
  const got = inChild(`
    ${org({ kind: 'pin', key: CHAT, on: true })}
    ${org({ kind: 'star', key: CHAT2, on: true })}
    const [a, b] = toasts();
    const old = await hub.handlers.undo(null, a.id); const pinsKept = (await prefsNow()).pinOrder;
    const cur = await hub.handlers.undo(null, b.id); await wait(300);
    return { differ: a.id !== b.id, old, pinsKept, cur, starred: !!((await prefsNow()).meta[${JSON.stringify(CHAT2)}] || {}).star, again: await hub.handlers.undo(null, b.id) };`);
  assert.equal(got.differ, true); assert.equal(got.old, false, 'the replaced toast\'s undo does nothing'); assert.deepEqual(got.pinsKept, [CHAT]);
  assert.equal(got.cur, true); assert.equal(got.starred, false); assert.equal(got.again, false, 'one use only');
});

test('undo: the offer ends with the toast (6 s; here shortened)', () => {
  const got = inChild(`
    ${org({ kind: 'pin', key: CHAT, on: true })}
    const t = toasts()[0]; await wait(1700);
    return { ms: t.ms, late: await hub.handlers.undo(null, t.id), pins: (await prefsNow()).pinOrder };`, { env: { TM_UNDO_MS: '300' } });
  assert.equal(got.ms, 300); assert.equal(got.late, false); assert.deepEqual(got.pins, [CHAT]);
});

test('undo: nothing is offered for Delete permanently, for sending, for a reorder, or for an action that changes nothing', () => {
  const got = inChild(`
    await hub.handlers['delete-chat'](null, ${JSON.stringify(CHAT2)}); await wait(300);
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello'); await wait(1500);
    ${org({ kind: 'place', key: CHAT, order: [CHAT, CHAT2] })}
    ${org({ kind: 'archive', key: CHAT, on: false })}
    ${org({ kind: 'star', key: CHAT, on: false })}
    ${org({ kind: 'pin', key: CHAT, on: false })}
    await hub.handlers.organise(null, { kind: 'rename', key: ${JSON.stringify(CHAT)}, title: listed(${JSON.stringify(CHAT)}).title }); // its own name again
    return { toasts: toasts(), deleted: listed(${JSON.stringify(CHAT2)}) };`);
  assert.deepEqual(got.toasts, []); assert.equal(got.deleted, null, 'it really was deleted');
});

test('undo: a failed change (the chat is gone) offers nothing; undoing a chat deleted since says no', () => {
  const got = inChild(`
    ${org({ kind: 'pin', key: 'claude:nope', on: true })}
    ${org({ kind: 'pin', key: CHAT2, on: true })}
    const t = toasts()[0]; await hub.handlers['delete-chat'](null, ${JSON.stringify(CHAT2)}); await wait(300);
    return { n: toasts().length, r: await hub.handlers.undo(null, t.id) };`);
  assert.equal(got.n, 1); assert.equal(got.r, false);
});

test('undo: Codex archive and rename go through Codex\'s own calls, and undo calls them again with the old values', () => {
  const rollout = ({ codexDay }) => fs.writeFileSync(path.join(codexDay, 'rollout-2026-12-10T09-00-00-thread-7.jsonl'), [
    { timestamp: '2026-12-10T09:00:00.000Z', type: 'session_meta', payload: { id: 'thread-7', cwd: '/tmp/demo', timestamp: '2026-12-10T09:00:00.000Z' } },
    { timestamp: '2026-12-10T09:00:01.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Price the deck boards' }] } },
  ].map((o) => JSON.stringify(o)).join('\n') + '\n');
  const got = inChild(`
    ${org({ kind: 'archive', key: 'codex:thread-7', on: true })}
    ${org({ kind: 'rename', key: 'codex:thread-7', title: 'Deck prices' })}
    const [a, r] = toasts();
    await hub.handlers.undo(null, r.id); await hub.handlers.undo(null, a.id);
    return { texts: [a.text, r.text], calls: argvs().filter((x) => x.method && x.method.startsWith('thread/')).map((x) => [x.method, x.params]) };`, { setup: rollout });
  assert.deepEqual(got.texts, ['Archived "Price the deck boards"', 'Renamed "Price the deck boards" to "Deck prices"']);
  // the replaced archive toast cannot be undone: only the newest (the rename) can
  assert.deepEqual(got.calls, [['thread/archive', { threadId: 'thread-7' }], ['thread/name/set', { threadId: 'thread-7', name: 'Deck prices' }], ['thread/name/set', { threadId: 'thread-7', name: 'Price the deck boards' }]]);
});

test('undo: a chat the Claude app lists: its record is changed back through the same path (Windows)', { skip: process.platform !== 'win32' }, () => {
  const rec = ({ home }) => {
    const d = path.join(home, 'AppData', 'Local', 'Claude-Data', 'pkg', 'claude-code-sessions', 'acct'); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'local_abc.json'), JSON.stringify({ sessionId: 'local_abc', cliSessionId: MAIN, title: 'App title', isArchived: false, isStarred: false }));
  };
  const got = inChild(`
    const f = path.join(HOME, 'AppData', 'Local', 'Claude-Data', 'pkg', 'claude-code-sessions', 'acct', 'local_abc.json');
    const r = () => JSON.parse(fs.readFileSync(f, 'utf8'));
    ${org({ kind: 'archive', key: CHAT, on: true })} const t1 = toasts()[0]; const mid = r().isArchived; await hub.handlers.undo(null, t1.id); const a1 = r().isArchived;
    ${org({ kind: 'star', key: CHAT, on: true })} const t2 = toasts()[1]; const m2 = r().isStarred; await hub.handlers.undo(null, t2.id); const a2 = r().isStarred;
    ${org({ kind: 'rename', key: CHAT, title: 'Renamed in the hub' })} const t3 = toasts()[2]; const m3 = r().title; await hub.handlers.undo(null, t3.id); const a3 = r().title;
    const idx = JSON.parse(fs.readFileSync(path.join(path.dirname(f), 'archived-sessions.idx'), 'utf8')).archived;
    return { mid, a1, m2, a2, m3, a3, idx };`, { setup: rec });
  assert.deepEqual([got.mid, got.a1, got.m2, got.a2], [true, false, true, false]);
  assert.equal(got.m3, 'Renamed in the hub'); assert.equal(got.a3, 'App title' === got.a3 ? 'App title' : MAIN_TITLE, 'back to the title the list showed');
  assert.deepEqual(got.idx, [], "Claude's archive list says it is not archived");
});

test('undo is reachable from the phone, and so are the stash calls (server/rpc.js ALLOWED)', () => {
  const { ALLOWED } = require('../server/rpc.js');
  for (const c of ['undo', 'stash-add', 'stash-pick', 'stash-drop']) assert.ok(ALLOWED.has(c), c);
  assert.ok(!ALLOWED.has('settings-menu'), "the keep-awake menu is the desktop's own");
  const multi = fs.readFileSync(path.join(SRC, 'net', 'multi.js'), 'utf8');
  for (const w of ["undo: 'undo'", "stashAdd: 'stash-add'", "stashPick: 'stash-pick'", "stashDrop: 'stash-drop'", "onUndoToast: 'undo-toast'", "onStash: 'stash'", "onContext: 'context'"]) assert.ok(multi.includes(w), w);
  const pre = fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8');
  for (const w of ["'undo'", "'stash-add'", "'stash-pick'", "'stash-drop'", "'undo-toast'", "'stash'", "'context'", "'settings-menu'"]) assert.ok(pre.includes(w), w);
});

// ================= Prompt stash =================
test('stash: parks a draft (words and files), lists it, brings it back above what is typed, and removes it', () => {
  const f = { path: 'C:\\tmp\\a.png', name: 'a.png', ext: 'PNG', size: 10 };
  const got = inChild(`
    const added = await hub.handlers['stash-add'](null, ${JSON.stringify(CHAT)}, { text: 'my parked words', files: [${JSON.stringify(f)}] });
    const empty = await hub.handlers['stash-add'](null, ${JSON.stringify(CHAT)}, { text: '   ', files: [] });
    const list = ev('stash').pop();
    const merged = await hub.handlers['stash-pick'](null, ${JSON.stringify(CHAT)}, list.items[0].id, 'typed since', []);
    const stillThere = ev('stash').pop().items.length;
    const dropped = await hub.handlers['stash-drop'](null, ${JSON.stringify(CHAT)}, list.items[0].id);
    const gone = ev('stash').pop().items.length;
    return { added, empty, list, merged, stillThere, dropped, gone, again: await hub.handlers['stash-drop'](null, ${JSON.stringify(CHAT)}, list.items[0].id), p: (await prefsNow()).stash || {} };`);
  assert.equal(got.added, true); assert.equal(got.empty, false);
  assert.equal(got.list.key, CHAT); assert.equal(got.list.items.length, 1); assert.equal(got.list.items[0].label, 'my parked words (1 file)');
  assert.deepEqual(got.merged, { text: 'my parked words\n\ntyped since', files: [f] });
  assert.equal(got.stillThere, 1, 'picking alone removes nothing: the window drops it once it has the words'); assert.equal(got.dropped, true); assert.equal(got.gone, 0);
  assert.equal(got.again, false); assert.deepEqual(got.p, {}, 'an empty stash leaves nothing in prefs');
});

test('stash: kept in prefs across a restart, per chat, at most 20 (the oldest go), sent when the chat opens', () => {
  const first = inChild(`
    for (let i = 0; i < 23; i++) await hub.handlers['stash-add'](null, ${JSON.stringify(CHAT)}, { text: 'draft ' + i });
    await hub.handlers['stash-add'](null, ${JSON.stringify(CHAT2)}, { text: 'other chat' });
    return (await prefsNow()).stash;`);
  assert.equal(first[CHAT].length, 20); assert.equal(first[CHAT][0].text, 'draft 22'); assert.equal(first[CHAT][19].text, 'draft 3'); assert.equal(first[CHAT2].length, 1);
  const again = inChild(`
    await hub.handlers.open(null, ${JSON.stringify(CHAT)});
    const a = ev('stash').pop(); await hub.handlers.open(null, ${JSON.stringify(CHAT2)}); const b = ev('stash').pop();
    return { a: a.items.map((x) => x.label).slice(0, 2), an: a.items.length, b: b.items.map((x) => x.label) };`, { prefs: { stash: first } });
  assert.deepEqual(again.a, ['draft 22', 'draft 21']); assert.equal(again.an, 20); assert.deepEqual(again.b, ['other chat']);
});

test('stash: a bad call is refused and changes nothing', () => {
  const got = inChild(`
    const r = [await hub.handlers['stash-add'](null, 5, { text: 'x' }), await hub.handlers['stash-add'](null, ${JSON.stringify(CHAT)}, 'not an object'),
      await hub.handlers['stash-pick'](null, ${JSON.stringify(CHAT)}, 'nope', '', []), await hub.handlers['stash-drop'](null, null, 'x')];
    return { r, p: (await prefsNow()).stash || {} };`);
  assert.deepEqual(got.r, [false, false, null, false]); assert.deepEqual(got.p, {});
});

// ================= Keep the PC awake =================
test('awake: held while a run works, let go when it is idle; told once per change', () => {
  const got = inChild(`
    const before = awakeCalls.slice();
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello [STEP]');
    await until(() => awakeCalls.length >= 1, 5000, 'the hold');
    await until(() => awakeCalls.length >= 2, 10000, 'the release');
    await wait(7000);
    return { before, calls: awakeCalls.slice() };`, { env: { TM_FAKE_STEP_MS: '1500' } });
  assert.deepEqual(got.before, []); assert.deepEqual(got.calls, [true, false]);
});

test('awake: the switch is on by default, shown in the org event, and off means never held', () => {
  const on = inChild(`await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)}); return { org: ev('org').pop() };`);
  assert.equal(on.org.keepAwake, true); assert.equal(on.org.canKeepAwake, true);
  const off = inChild(`
    await hub.handlers.organise(null, { kind: 'keep-awake', on: false });
    const o = ev('org').pop();
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello [STEP]'); await wait(2500);
    return { o, calls: awakeCalls.slice(), saved: (await prefsNow()).keepAwake };`, { env: { TM_FAKE_STEP_MS: '800' } });
  assert.equal(off.o.keepAwake, false); assert.deepEqual(off.calls, []); assert.equal(off.saved, false);
});

test('awake: turning the switch off while held lets go at once; the settings menu is a checkbox', () => {
  const got = inChild(`
    await hub.handlers['settings-menu']();
    const menu = rec.filter(([c]) => c === '(menu)').pop()[1];
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello [STEP]'); await until(() => awakeCalls[0] === true, 5000, 'the hold');
    menu[0].click(); await until(() => awakeCalls.length === 2, 5000, 'the release');
    return { item: { label: menu[0].label, type: menu[0].type, checked: menu[0].checked }, calls: awakeCalls.slice(), on: ev('org').pop().keepAwake };`, { env: { TM_FAKE_STEP_MS: '3000' } });
  assert.deepEqual(got.item, { label: 'Keep this PC awake while chats work', type: 'checkbox', checked: true });
  assert.deepEqual(got.calls, [true, false]); assert.equal(got.on, false);
});

// ================= Compact list (the clean layout, Dec 21, 2026) =================
test('compact list: off by default, a checkbox second in the settings menu, remembered, told to the window in the org event', () => {
  const got = inChild(`
    const first = ev('org').pop();
    await hub.handlers['settings-menu']();
    const menu = rec.filter(([c]) => c === '(menu)').pop()[1];
    const item = menu.find((i) => i.label === 'Compact list');
    const before = { type: item.type, checked: item.checked };
    item.click(); await wait(200);
    const on = ev('org').pop().compactList; const saved = (await prefsNow()).compactList;
    await hub.handlers['settings-menu']();
    const again = rec.filter(([c]) => c === '(menu)').pop()[1].find((i) => i.label === 'Compact list').checked;
    await hub.handlers.organise(null, { kind: 'compact-list', on: false });
    return { before, on, saved, again, off: ev('org').pop().compactList, first: !!(first && first.compactList) };`);
  assert.deepEqual(got.before, { type: 'checkbox', checked: false });
  assert.equal(got.on, true); assert.equal(got.saved, true); assert.equal(got.again, true); assert.equal(got.off, false);
});

test('awake: a host with no keepAwake (the phone server) works as before and shows no switch', () => {
  const got = inChild(`
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello'); await wait(1500);
    await hub.handlers['settings-menu']();
    const menu = rec.filter(([c]) => c === '(menu)').pop();
    return { org: ev('org').pop() || null, labels: menu ? menu[1].map((i) => i.label) : [], reply: listed(${JSON.stringify(CHAT)}).running };`, { noKeepAwake: true });
  // Dec 18, 2026 (round 2): the settings menu also holds "Messages when you are away..." (Telegram, phone push), so a
  // host that cannot keep the PC awake still has the menu: only the keep-awake switch must be missing from it
  assert.ok(!got.labels.includes('Keep this PC awake while chats work'), got.labels.join(' | ')); assert.equal(got.reply, false);
  assert.ok(!got.org || got.org.canKeepAwake === false);
});

test("awake: the server's own host (phone) says it has nothing to keep awake, and ignores the call", () => {
  const { createServerHost } = require('../server/host.js');
  const h = createServerHost({ emit() {}, ask() {}, tell() {}, activeVisible: () => true });
  assert.equal(h.caps.awake, false); assert.equal(h.keepAwake(true), undefined); assert.equal(typeof h.keepAwake, 'function');
});

// ================= Context nearly full =================
const claudeUsage = (n) => ({ input_tokens: 3, cache_read_input_tokens: n - 3003, cache_creation_input_tokens: 3000, output_tokens: 40 });
const addUsageReply = (usage, model = 'claude-opus-4-5') => ({ mainFile }) => fs.appendFileSync(mainFile, JSON.stringify({ type: 'assistant', uuid: 'cc-1', parentUuid: '22222222-2222-4222-8222-222222222222', timestamp: '2026-11-30T10:09:00.000Z', sessionId: MAIN, cwd: '/tmp/demo', isSidechain: false,
  message: { role: 'assistant', model, content: [{ type: 'text', text: 'A long answer.' }], usage } }) + '\n');

test('context: an idle Claude chat shows its last reading when it is opened (86 % of 200,000)', () => {
  const got = inChild(`await hub.handlers.open(null, ${JSON.stringify(CHAT)}); return ev('context').pop();`, { setup: addUsageReply(claudeUsage(172000)) });
  assert.equal(got.key, CHAT); assert.equal(got.tokens, 172000); assert.equal(got.window, 200000);
  assert.deepEqual(got.chip, { pct: 86, level: 'quiet', text: 'Context 86% full', compact: false });
});

test('context: from 90 % the chip is amber and has Compact (Claude); under 80 % there is no chip', () => {
  const hot = inChild(`await hub.handlers.open(null, ${JSON.stringify(CHAT)}); return ev('context').pop();`, { setup: addUsageReply(claudeUsage(190000)) });
  assert.deepEqual(hot.chip, { pct: 95, level: 'warn', text: 'Context 95% full', compact: true });
  const cool = inChild(`await hub.handlers.open(null, ${JSON.stringify(CHAT)}); return ev('context').pop();`, { setup: addUsageReply(claudeUsage(100000)) });
  assert.equal(cool.chip, null); assert.equal(cool.tokens, 100000);
  const none = inChild(`await hub.handlers.open(null, ${JSON.stringify(CHAT)}); return ev('context').pop();`);
  assert.equal(none.chip, null); assert.equal(none.tokens, 0);
});

test('context: a model set to [1m] has a 1,000,000 window: the same 172,000 tokens is no warning', () => {
  const got = inChild(`await hub.handlers.open(null, ${JSON.stringify(CHAT)}); return ev('context').pop();`,
    { setup: addUsageReply(claudeUsage(172000)), prefs: { chat: { [CHAT]: { accountId: 'main-claude', model: 'opus[1m]' } } } });
  assert.equal(got.window, 1000000); assert.equal(got.chip, null);
});

test('context: a run reports its numbers live (the fake Claude puts usage on its reply), and the chip follows', () => {
  const got = inChild(`
    await hub.handlers.open(null, ${JSON.stringify(CHAT)});
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'hello [CTX:184000]');
    await until(() => ev('context').some((c) => c.tokens === 184000), 15000, 'the live reading');
    return ev('context').filter((c) => c.tokens).pop();`);
  assert.equal(got.key, CHAT); assert.equal(got.window, 200000); assert.equal(got.chip.pct, 92); assert.equal(got.chip.compact, true);
});

test('context: /compact is sent as the next message, Claude compacts, and the chip goes away', () => {
  const got = inChild(`
    await hub.handlers.open(null, ${JSON.stringify(CHAT)});
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, 'fill it [CTX:190000]');
    await until(() => ev('context').some((c) => c.chip && c.chip.compact), 15000, 'the warning');
    await until(() => !runsNow(), 10000, 'the reply to end');
    const r = await hub.handlers.send(null, ${JSON.stringify(CHAT)}, '/compact');
    await until(() => ev('context').pop().chip === null, 15000, 'the chip to go');
    await wait(500);
    const lines = []; const pr = path.join(HOME, '.claude', 'projects'); for (const d of fs.readdirSync(pr)) { const f = path.join(pr, d, '${MAIN}.jsonl'); if (fs.existsSync(f)) lines.push(...linesOf(f)); }
    return { r, last: ev('context').pop(), boundary: lines.some((o) => o.type === 'system' && o.subtype === 'compact_boundary'),
      users: lines.filter((o) => o.type === 'user').map((o) => o.message.content).filter((t) => typeof t === 'string').slice(-2) };
    function runsNow() { const s = listed(${JSON.stringify(CHAT)}); return s && s.running; }`);
  assert.equal(got.r, 'sent'); assert.equal(got.last.chip, null); assert.ok(got.last.tokens < 20000, 'what is left after compacting'); assert.equal(got.boundary, true);
  assert.equal(got.users[1], '/compact');
});

test('context: Codex reads its token_count events from the rollout (the context window comes with them); no Compact for Codex', () => {
  const rollout = ({ codexDay }) => fs.writeFileSync(path.join(codexDay, 'rollout-2026-12-10T09-00-00-thread-7.jsonl'), [
    { timestamp: '2026-12-10T09:00:00.000Z', type: 'session_meta', payload: { id: 'thread-7', cwd: '/tmp/demo', timestamp: '2026-12-10T09:00:00.000Z' } },
    { timestamp: '2026-12-10T09:00:01.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Price the deck boards' }] } },
    { timestamp: '2026-12-10T09:00:02.000Z', type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { total_tokens: 400000 }, last_token_usage: { input_tokens: 240000, cached_input_tokens: 100000, output_tokens: 1000, total_tokens: 241000 }, model_context_window: 258400 } } },
    { timestamp: '2026-12-10T09:00:03.000Z', type: 'event_msg', payload: { type: 'token_count', info: null } },
  ].map((o) => JSON.stringify(o)).join('\n') + '\n');
  const got = inChild(`await hub.handlers.open(null, 'codex:thread-7'); return ev('context').pop();`, { setup: rollout });
  assert.equal(got.engine, 'codex'); assert.equal(got.window, 258400); assert.equal(got.tokens, 241000);
  assert.deepEqual(got.chip, { pct: 93, level: 'warn', text: 'Context 93% full', compact: false });
});

test('context: a chat that grows while it is open updates the chip (the file is followed)', () => {
  const got = inChild(`
    await hub.handlers.open(null, ${JSON.stringify(CHAT)});
    const first = ev('context').pop();
    fs.appendFileSync(MAINFILE, JSON.stringify({ type: 'assistant', uuid: 'cc-9', parentUuid: 'x', timestamp: '2026-11-30T11:00:00.000Z', sessionId: '${MAIN}', cwd: '/tmp/demo', isSidechain: false,
      message: { role: 'assistant', model: 'claude-opus-4-5', content: [{ type: 'text', text: 'More.' }], usage: { input_tokens: 3, cache_read_input_tokens: 178000, cache_creation_input_tokens: 10 } } }) + '\\n');
    await until(() => ev('context').pop().tokens > 0, 8000, 'the follow loop');
    return { first, now: ev('context').pop() };`);
  assert.equal(got.first.chip, null); assert.equal(got.first.tokens, 0); assert.equal(got.now.chip.text, 'Context 89% full');
});
