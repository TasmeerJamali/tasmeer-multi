// Several chats at once and the new chat menu, in a real hub (Dec 20, 2026). Each case runs a hub in a child Node whose home
// is a copy of test/fixtures/home (two made-up Claude chats), with the fake Claude. The host records every menu (its raw
// items, clicks and all) and answers each question from a list (0 = Cancel, 1 = the action), so the questions are checked.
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

function inChild(body, { answers = [], prefs = null, setup = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubbulk-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, ...(prefs || {}) }));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const proj = path.join(home, '.claude', 'projects', '-tmp-demo');
  if (setup) setup({ home, data, proj });
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = []; const answers = ${JSON.stringify(answers)};
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: answers.length ? answers.shift() : 0 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const menus = () => ev('(menu)'); const asked = () => ev('(message)');
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const prefsNow = async () => { await wait(450); return JSON.parse(fs.readFileSync(path.join(${JSON.stringify(data)}, 'prefs.json'), 'utf8')); }; // prefs.json is written 250 ms after a change
    const archivedNow = async (keys) => { const p = await prefsNow(); return keys.map((k) => !!(p.meta[k] || {}).archived); };
    const PROJ = ${JSON.stringify(proj)};
    const find = (items, label) => (items || []).find((i) => i.label === label);
    const shape = (items) => (items || []).map((i) => i.type === 'separator' ? '-' : { label: i.label, icon: i.icon, danger: i.danger, head: i.head, sub: i.submenu ? shape(i.submenu) : undefined });
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_BG_GRACE_MS: '300' };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 })); }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('the chat menu: an icon on each item, Export folded into one submenu, Select starts picking, Delete permanently in red', () => {
  const got = inChild(`
    await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)});
    const items = menus().pop();
    find(items, 'Select').click(); await wait(50);
    return { shape: shape(items), select: ev('select-mode').pop() };`);
  const top = got.shape.filter((x) => x !== '-');
  for (const it of top) assert.ok(it.icon, 'an icon on ' + it.label);
  const exp = top.find((x) => x.label === 'Export');
  assert.ok(exp && exp.sub, 'Export is a submenu'); assert.deepEqual(exp.sub.map((x) => x.label).slice(0, 2), ['Export as Markdown...', 'Export as Markdown (secrets hidden)...']);
  assert.ok(!top.some((x) => /^Export as Markdown/.test(x.label)), 'not also at the top');
  const last = got.shape[got.shape.length - 1];
  assert.deepEqual([last.label, last.icon, last.danger], ['Delete permanently...', 'trash', true], 'Delete permanently, in red, last');
  assert.equal(top.filter((x) => x.danger).length, 1, 'only the one item that destroys is red');
  assert.deepEqual(got.select, { key: CHAT }, 'Select puts this chat in the picked set');
});

test('the menu for several chats: a heading with how many, the same actions for all of them, and Delete N chats in red at the bottom', () => {
  const got = inChild(`
    await hub.handlers.organise(null, { kind: 'new-folder', name: 'Work' }); await wait(50);
    await hub.handlers['chats-menu'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}, 'claude:gone']);
    const many = shape(menus().pop());
    await hub.handlers['chats-menu'](null, [${JSON.stringify(CHAT)}, 'claude:gone']);
    const one = shape(menus().pop());
    return { many, one };`);
  assert.deepEqual([got.many[0].label, got.many[0].head], ['2 chats', true], 'a chat no longer in the list is left out');
  const labels = got.many.map((x) => (x === '-' ? '-' : x.label));
  for (const l of ['Archive 2 chats', 'Move to folder', 'Pin 2 chats to top', 'Clear selection', 'Delete 2 chats permanently...']) assert.ok(labels.includes(l), l + ' in ' + labels.join(' | '));
  const move = got.many.find((x) => x.label === 'Move to folder');
  assert.deepEqual(move.sub.map((x) => (x === '-' ? '-' : x.label)), ['Work', '-', 'New folder...', 'Back to their projects']);
  const last = got.many[got.many.length - 1];
  assert.deepEqual([last.label, last.danger, last.icon], ['Delete 2 chats permanently...', true, 'trash']);
  assert.equal(got.one[0].label, 'Open', 'one chat left: its own menu');
});

test('deleting several chats asks once, naming each; Cancel keeps them all; yes removes each history file and its side folder', () => {
  const got = inChild(`
    const before = [fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(OTHER + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN)}))];
    const no = await hub.handlers['delete-chats'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    const kept = [fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(OTHER + '.jsonl')}))];
    const yes = await hub.handlers['delete-chats'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    await wait(400);
    const after = [fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(OTHER + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN)}))];
    return { before, no, kept, yes, after, q: asked().map((m) => ({ message: m.message, detail: m.detail, buttons: m.buttons })), listed: [!!listed(${JSON.stringify(CHAT)}), !!listed(${JSON.stringify(CHAT2)})] };`,
  { answers: [0, 1], setup: ({ proj }) => { fs.mkdirSync(path.join(proj, MAIN, 'subagents'), { recursive: true }); fs.writeFileSync(path.join(proj, MAIN, 'subagents', 'a.jsonl'), '{}\n'); } });
  assert.deepEqual(got.before, [true, true, true]);
  assert.deepEqual(got.no, { deleted: 0, kept: 2 }, 'Cancel: nothing deleted'); assert.deepEqual(got.kept, [true, true]);
  assert.equal(got.q.length, 2, 'one question each time, not one per chat');
  assert.equal(got.q[0].message, 'Delete 2 chats permanently?');
  assert.match(got.q[0].detail, /Plan the garden shed build/); assert.match(got.q[0].detail, /cannot be undone/);
  assert.deepEqual(got.q[0].buttons, ['Cancel', 'Delete 2 chats']);
  assert.deepEqual(got.yes, { deleted: 2, kept: 0 });
  assert.deepEqual(got.after, [false, false, false], 'both files and the side folder are gone');
  assert.deepEqual(got.listed, [false, false], 'and out of the list');
});

test('a chat that is working right now is kept when several are deleted, and the question says so', () => {
  const got = inChild(`
    await hub.handlers.send(null, ${JSON.stringify(CHAT)}, '[ASK] which colour?');
    await until(() => (listed(${JSON.stringify(CHAT)}) || {}).asking, 20000, 'the chat to ask');
    const r = await hub.handlers['delete-chats'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    await wait(300);
    return { r, q: asked().map((m) => ({ message: m.message, detail: m.detail, buttons: m.buttons })),
      files: [fs.existsSync(path.join(PROJ, ${JSON.stringify(MAIN + '.jsonl')})), fs.existsSync(path.join(PROJ, ${JSON.stringify(OTHER + '.jsonl')}))] };`, { answers: [1] });
  assert.equal(got.q.length, 1);
  assert.equal(got.q[0].message, 'Delete 1 chat permanently?');
  assert.match(got.q[0].detail, /1 is working right now and will be kept/);
  assert.deepEqual(got.r, { deleted: 1, kept: 1 });
  assert.deepEqual(got.files, [true, false], 'the working chat is still there');
});

test('archiving several chats archives each, and one Undo brings them all back', () => {
  const got = inChild(`
    const r = await hub.handlers['archive-chats'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    const arch = await archivedNow([${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    const t = ev('undo-toast').pop();
    const u = await hub.handlers.undo(null, t.id);
    return { r, arch, text: t.text, u, back: await archivedNow([${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]), toasts: ev('undo-toast').length };`);
  assert.deepEqual(got.r, { ok: true, changed: 2 });
  assert.deepEqual(got.arch, [true, true]);
  assert.equal(got.text, 'Archived 2 chats'); assert.equal(got.toasts, 1, 'one toast for all of them');
  assert.equal(got.u, true); assert.deepEqual(got.back, [false, false]);
});

test('moving several chats to a folder from their menu moves each, with one Undo', () => {
  const got = inChild(`
    await hub.handlers.organise(null, { kind: 'new-folder', name: 'Work' }); await wait(50);
    await hub.handlers['chats-menu'](null, [${JSON.stringify(CHAT)}, ${JSON.stringify(CHAT2)}]);
    find(find(menus().pop(), 'Move to folder').submenu, 'Work').click(); await wait(150);
    const order = [...ev('org').pop().folders[0].order]; const t = ev('undo-toast').pop(); // a copy: the hub sends its own lists, which Undo changes
    const u = await hub.handlers.undo(null, t.id); await wait(100);
    return { order, text: t.text, after: [...ev('org').pop().folders[0].order] };`);
  assert.deepEqual(got.order.slice().sort(), [CHAT, CHAT2].sort());
  assert.equal(got.text, 'Moved 2 chats to "Work"');
  assert.deepEqual(got.after, [], 'Undo took both out again');
});
