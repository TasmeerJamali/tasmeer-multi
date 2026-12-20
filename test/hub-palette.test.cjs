// The command palette through a real hub (Dec 18, 2026). Each case runs the hub in a child Node with a made-up home (as
// test/hub-schedules.test.cjs does). The main case is the one that matters: every palette action must call the SAME hub function as
// its menu item, so the case replaces each function in the hub's action table with a spy, clicks the menu item, runs the palette's
// action (src/ui/palette.js, loaded against a stand-in window) and compares what each one called.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHAT = 'claude:' + MAIN;

function inChild(body, { files = {}, caps = { files: false }, awake = true } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubpal-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  for (const [n, v] of Object.entries(files)) fs.writeFileSync(path.join(data, n), typeof v === 'string' ? v : JSON.stringify(v));
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = []; const opened = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath: (p) => opened.push(p), reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: ${JSON.stringify(caps)},
      ${awake ? 'keepAwake() {},' : ''} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const CHAT = ${JSON.stringify(CHAT)};
    const lastMenu = () => rec.filter(([c]) => c === '(menu)').pop()[1];
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"` };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a child still closing */ }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('each palette action calls the same hub function as its menu item, with the same arguments', () => {
  const got = inChild(`
    const log = [];
    for (const id of Object.keys(hub.actions)) hub.actions[id] = (...a) => { while (a.length && a[a.length - 1] === undefined) a.pop(); log.push([id, ...a.map((x) => (x === undefined ? null : x))]); };
    // the menus
    await hub.handlers['chat-menu'](null, CHAT); const chat = lastMenu();
    const byLabel = (items, label) => items.find((i) => i.label === label);
    const menuRun = {}; const run = (name, item) => { const n = log.length; item.click(); menuRun[name] = log.slice(n); };
    run('open', byLabel(chat, 'Open')); run('fork', byLabel(chat, 'Fork')); run('pin', byLabel(chat, 'Pin to top')); run('star', byLabel(chat, 'Star'));
    run('schedule', byLabel(chat, 'Schedule a message...')); run('rename', byLabel(chat, 'Rename...')); run('archive', chat.find((i) => /^Archive/.test(i.label || '')));
    run('export', byLabel(byLabel(chat, 'Export').submenu, 'Export as Markdown...')); run('side', byLabel(chat, 'Side chat').submenu.find((i) => i.label === '2 hours')); // Export is a submenu since Dec 20, 2026
    await hub.handlers['settings-menu'](); const set = lastMenu();
    run('schedules', byLabel(set, 'Schedules...')); run('unattended', byLabel(set, 'Unattended runs...')); run('reach', byLabel(set, 'Messages when you are away...'));
    run('keep-awake', set.find((i) => /^Keep this PC awake/.test(i.label || '')));
    // the palette: its own code, against a stand-in window whose act() goes into the real hub's 'act' call
    const UI = ${JSON.stringify(path.join(SRC, 'ui'))}; const clicks = [];
    global.window = { TMPaletteCore: require(UI + '/palette-core.js'), TMKeys: require(UI + '/keys.js'), addEventListener() {}, multi: {} };
    global.localStorage = { getItem: () => null, setItem() {} };
    global.document = { querySelector: (s) => (s === '#palette' || s === '#keysdlg' ? null : { click: () => clicks.push(s), hidden: s === '#changes', getClientRects: () => [1] }), addEventListener() {}, activeElement: null, contains: () => true };
    const calls = [];
    window.multi.act = async (id, key, arg) => { const r = await hub.handlers.act(null, id, key, arg); calls.push(r); return r; };
    window.multi.markAllRead = () => { clicks.push('markAllRead'); };
    require(path.join(UI, 'palette.js'));
    window.TMPalette.init({ isPhone: () => false, curKey: () => CHAT, session: (k) => ({ key: k, engine: 'claude', cwd: 'x', title: 'T' }), meta: () => ({}), titleOf: (s) => s.title, sessions: () => [], isSide: () => false,
      canKeepAwake: () => true, keeps: () => require(path.join(${JSON.stringify(SRC)}, 'sidechat.js')).KEEP, changesAvailable: () => true, where: () => '', folders: () => [], focusSearch() {}, openChat() {}, openFolder() {} });
    const acts = window.TMPalette.actions(); const palRun = {};
    for (const [name, title] of [['fork', 'Fork this chat'], ['pin', 'Pin this chat'], ['star', 'Star this chat'], ['schedule', 'Schedule a message in this chat'], ['rename', 'Rename this chat'], ['archive', 'Archive this chat'],
      ['export', 'Export this chat as Markdown'], ['side', 'Side chat, kept 2 hours'], ['schedules', 'Schedules'], ['unattended', 'Unattended runs'], ['reach', 'Messages when you are away'], ['keep-awake', 'Keep this PC awake while chats work']]) {
      const a = acts.find((x) => x.title === title); if (!a) { palRun[name] = 'NO ACTION ' + title; continue; }
      const n = log.length; await a.run(); palRun[name] = log.slice(n);
    }
    const titles = acts.map((a) => a.title);
    return { menuRun, palRun, calls, titles, clicks };`);
  for (const name of ['fork', 'pin', 'star', 'schedule', 'rename', 'archive', 'export', 'side', 'schedules', 'unattended', 'reach', 'keep-awake']) {
    assert.ok(Array.isArray(got.menuRun[name]) && got.menuRun[name].length === 1, name + ': the menu item called ' + JSON.stringify(got.menuRun[name]));
    assert.deepEqual(got.palRun[name], got.menuRun[name], name + ': the palette called ' + JSON.stringify(got.palRun[name]) + ', the menu ' + JSON.stringify(got.menuRun[name]));
  }
  assert.deepEqual(got.menuRun.side[0], ['side', CHAT, 120]); assert.deepEqual(got.menuRun.pin[0], ['pin', CHAT]);
  assert.deepEqual(got.menuRun.open[0], ['open', CHAT], 'the menu\'s Open uses the table too');
  assert.ok(got.calls.every((c) => c && c.ok), 'every palette call was accepted by the hub: ' + JSON.stringify(got.calls));
});

test('the palette presses the same buttons the window has for the rest (new chat, theme, usage, Changes...)', () => {
  const got = inChild(`
    const UI = ${JSON.stringify(path.join(SRC, 'ui'))}; const clicks = []; const marked = [];
    global.window = { TMPaletteCore: require(UI + '/palette-core.js'), TMKeys: require(UI + '/keys.js'), addEventListener() {}, multi: { markAllRead: () => marked.push(1), act: async () => ({ ok: true }) } };
    global.localStorage = { getItem: () => null, setItem() {} };
    global.document = { querySelector: (s) => (s === '#palette' || s === '#keysdlg' ? null : { click: () => clicks.push(s), hidden: s === '#changes', getClientRects: () => [1] }), addEventListener() {}, activeElement: null, contains: () => true };
    require(path.join(UI, 'palette.js'));
    const mk = (phone) => { window.TMPalette.init({ isPhone: () => phone, curKey: () => CHAT, session: (k) => ({ key: k, engine: 'claude', cwd: 'x', title: 'T' }), meta: () => ({}), titleOf: (s) => s.title, sessions: () => [], isSide: () => false,
      canKeepAwake: () => true, keeps: () => [], changesAvailable: () => true, where: () => '', folders: () => [], focusSearch: () => clicks.push('focusSearch'), openChat() {}, openFolder() {} }); return window.TMPalette.actions(); };
    const desk = mk(false); const out = {};
    for (const t of ['New chat', 'Switch theme', 'Check usage now', 'Open Settings', 'Show or hide the chat list', 'Open Changes', 'Stash the message you are typing', 'Search chats']) { const n = clicks.length; await desk.find((x) => x.title === t).run(); out[t] = clicks.slice(n); }
    await desk.find((x) => x.title === 'Mark all chats as read').run();
    const phone = mk(true); const n = clicks.length; await phone.find((x) => x.title === 'Open Settings').run(); out.phoneSettings = clicks.slice(n);
    return { out, marked: marked.length, phoneHas: phone.map((x) => x.title).filter((t) => /chat list|awake|Stash/.test(t)) };`);
  assert.deepEqual(got.out['New chat'], ['#new']); assert.deepEqual(got.out['Switch theme'], ['#theme']); assert.deepEqual(got.out['Check usage now'], ['#usage-refresh']);
  assert.deepEqual(got.out['Open Settings'], ['#settings-btn']); assert.deepEqual(got.out['Show or hide the chat list'], ['#side-toggle']); assert.deepEqual(got.out['Open Changes'], ['#changes-btn']);
  assert.deepEqual(got.out['Stash the message you are typing'], ['#stash-btn']); assert.deepEqual(got.out['Search chats'], ['focusSearch']);
  assert.equal(got.marked, 1); assert.deepEqual(got.out.phoneSettings, ['#phone-more'], 'on the phone Settings is the menu button'); assert.deepEqual(got.phoneHas, [], 'no desktop-only items on the phone');
});

test('act: a made-up action, a chat that is gone, and keep-awake where it cannot be done are refused plainly; the rest is accepted', () => {
  const got = inChild(`
    return { bad: await hub.handlers.act(null, 'nope', CHAT), gone: await hub.handlers.act(null, 'pin', 'claude:ffffffff-0000-4000-8000-000000000000'), proto: await hub.handlers.act(null, 'constructor', CHAT), noKey: await hub.handlers.act(null, 'pin', ''),
      ok: await hub.handlers.act(null, 'schedules'), ask: ev('ask').pop(), awake: await hub.handlers.act(null, 'keep-awake') };`, { awake: false });
  assert.match(got.bad.error, /No such action/); assert.match(got.gone.error, /not in the list/); assert.match(got.proto.error, /No such action/); assert.match(got.noKey.error, /not in the list/);
  assert.deepEqual(got.ok, { ok: true }); assert.deepEqual(got.ask, { kind: 'schedules' }); assert.match(got.awake.error, /cannot be kept awake/);
});

test('pin, star and archive from the palette change the same saved state the menu changes, and toggling twice puts it back', () => {
  const got = inChild(`
    const meta = () => JSON.parse(JSON.stringify(((fs.existsSync(path.join(DATA, 'prefs.json')) ? JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')) : {}).meta || {})[CHAT] || {}));
    const save = async () => { await wait(500); return meta(); };
    await hub.handlers.act(null, 'pin', CHAT); const pinned = await save(); await hub.handlers.act(null, 'pin', CHAT); const unpinned = await save();
    await hub.handlers.act(null, 'star', CHAT); const starred = await save(); await hub.handlers.act(null, 'archive', CHAT); const archived = await save();
    await hub.handlers['chat-menu'](null, CHAT); const menu = lastMenu().map((i) => i.label).filter(Boolean);
    return { pinned, unpinned, starred, archived, menu };`);
  assert.equal(got.pinned.pin, true); assert.ok(!got.unpinned.pin); assert.equal(got.starred.star, true); assert.equal(got.archived.archived, true);
  assert.ok(got.menu.includes('Remove star') && got.menu.includes('Unarchive'), 'the menu reads the same state: ' + got.menu.join(' | '));
});

test('keybindings: the hub reads keybindings.json from the data folder and says what was wrong; no file means the built-ins', () => {
  const none = inChild(`return await hub.handlers.keybindings();`);
  assert.equal(none.exists, false); assert.deepEqual(none.notes, []); assert.equal(none.bindings.palette, 'Ctrl+Shift+P'); assert.equal(none.bindings.search, 'Ctrl+K'); assert.match(none.file, /keybindings\.json$/);
  const some = inChild(`return await hub.handlers.keybindings();`, { files: { 'keybindings.json': '{ "palette": "Ctrl+Shift+O", "zzz": "F1", "theme": "q" }' } });
  assert.equal(some.exists, true); assert.equal(some.bindings.palette, 'Ctrl+Shift+O'); assert.equal(some.notes.length, 2); assert.equal(some.bindings.theme, 'Ctrl+Shift+L');
  const broken = inChild(`return await hub.handlers.keybindings();`, { files: { 'keybindings.json': '{ nope' } });
  assert.equal(broken.notes.length, 1); assert.equal(broken.bindings.palette, 'Ctrl+Shift+P');
});

test('keybindings-open: makes an empty file and opens it on the computer that runs the app; on a server it says where the file is', () => {
  const desk = inChild(`const r = await hub.handlers['keybindings-open'](); return { r, opened, text: fs.readFileSync(path.join(DATA, 'keybindings.json'), 'utf8') };`, { caps: { files: true } });
  assert.deepEqual(desk.r, { ok: true }); assert.equal(desk.opened.length, 1); assert.match(desk.opened[0], /keybindings\.json$/); assert.equal(JSON.parse(desk.text) && Object.keys(JSON.parse(desk.text)).length, 0);
  const kept = inChild(`const r = await hub.handlers['keybindings-open'](); return { r, text: fs.readFileSync(path.join(DATA, 'keybindings.json'), 'utf8') };`, { caps: { files: true }, files: { 'keybindings.json': '{ "theme": null }' } });
  assert.equal(kept.text, '{ "theme": null }', 'an existing file is never overwritten');
  const server = inChild(`return { r: await hub.handlers['keybindings-open'](), made: fs.existsSync(path.join(DATA, 'keybindings.json')) };`);
  assert.match(server.r.error, /keybindings\.json/); assert.equal(server.made, false);
});

test('the phone may call the palette\'s three window calls, and the page names them', () => {
  const rpc = fs.readFileSync(path.join(__dirname, '..', 'server', 'rpc.js'), 'utf8'); const multi = fs.readFileSync(path.join(SRC, 'net', 'multi.js'), 'utf8'); const pre = fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8');
  for (const ch of ['act', 'keybindings', 'keybindings-open']) { assert.ok(rpc.includes("'" + ch + "'"), ch + ' is not allowed from the phone'); assert.ok(multi.includes("'" + ch + "'"), ch + ' is not in the phone page\'s calls'); assert.ok(pre.includes("'" + ch + "'"), ch + ' is not in the desktop preload'); }
});
