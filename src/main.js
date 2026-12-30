// Tasmeer Multi on the desktop: the window, native menus and dialogs, notifications and Windows voice.
// The app's brain (chats, runs, accounts, usage, organising) lives in src/hub/ and reaches the person through
// the host below; the server (server/) gives the same brain a host of its own for the phone.
const { app, BrowserWindow, ipcMain, dialog, shell, Notification, nativeTheme, clipboard, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const engine = require('./engine');
const voice = require('./voice');
const dictation = require('./dictation');
const { createAppHub } = require('./hub');

app.setName('Tasmeer Multi');
// Settings from when this app was called Claude Multi move over once.
(() => { try { const oldDir = path.join(app.getPath('appData'), 'Claude Multi'); const newDir = path.join(app.getPath('appData'), 'Tasmeer Multi'); if (!process.env.CLAUDE_MULTI_DATA && fs.existsSync(path.join(oldDir, 'prefs.json')) && !fs.existsSync(path.join(newDir, 'prefs.json'))) { fs.mkdirSync(newDir, { recursive: true }); fs.copyFileSync(path.join(oldDir, 'prefs.json'), path.join(newDir, 'prefs.json')); } } catch { /* first run */ } })();
if (process.env.CLAUDE_MULTI_DATA) app.setPath('userData', process.env.CLAUDE_MULTI_DATA);
if (!app.requestSingleInstanceLock()) app.quit();

const root = () => app.getPath('userData');
const APP_ICON = path.join(__dirname, '..', 'build', 'icon.ico'); // the window and taskbar icon (tools/make-icon.cjs draws it)
let win = null;
let powerBlock = null; // the id of the held powerSaveBlocker, while chats work

// Our own menu (Dec 20, 2026): the window draws it (src/ui/menu.js) in place of Windows' plain one. A menu goes to the
// window as plain items with ids (src/menu-model.js); the person's pick comes back on 'menu-pick' and runs here. One menu
// at a time: a new one replaces the one before, whose late pick is then ignored.
const menuModel = require('./menu-model');
let menuSeq = 0;
let menuOpen = null; // { seq, actions } of the menu on the screen
function showMenu(items) {
  if (!win || win.isDestroyed()) return;
  const { items: plain, actions } = menuModel.serialize(items);
  menuSeq += 1; menuOpen = { seq: menuSeq, actions };
  win.webContents.send('menu', { seq: menuSeq, items: plain });
}
ipcMain.handle('menu-pick', (_e, seq, id) => {
  if (!menuOpen || menuOpen.seq !== seq) return false;
  const { actions } = menuOpen; menuOpen = null;
  const r = menuModel.run(actions, id == null ? null : String(id));
  if (r && r.copy !== undefined) clipboard.writeText(r.copy); // "Copy chat id"
  return true;
});

// The desktop's answers to the hub's host actions (src/hub/index.js).
const desktopHost = {
  emit: (ch, d) => { if (win && !win.isDestroyed()) win.webContents.send(ch, d); },
  menu: showMenu,
  message: (opts) => dialog.showMessageBox(win, opts),
  async saveText(name, text) { // export: pick where, write it, show it in its folder
    const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { filePath: path.join(root(), 'export-test.md') } : await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'Markdown', extensions: ['md'] }] });
    if (r.canceled || !r.filePath) return;
    fs.writeFileSync(r.filePath, text);
    shell.showItemInFolder(r.filePath);
  },
  async pickFolder(defaultPath) {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath });
    return !r.canceled && r.filePaths[0] ? r.filePaths[0] : null;
  },
  openExternal: (url) => shell.openExternal(url),
  openPath: (p) => shell.openPath(p),
  reveal: (p) => shell.showItemInFolder(p),
  notify({ title, body, onClick }) { // a reply finished or a question waits, and you were not looking
    if (Notification.isSupported()) {
      const n = new Notification({ title, body });
      n.on('click', () => { win.show(); win.focus(); onClick(); });
      n.show();
    }
    if (win && !win.isFocused()) win.flashFrame(true);
  },
  attention({ waiting: q, done: n }) { if (win && !win.isDestroyed()) win.setTitle(q ? `Tasmeer Multi (${q} waiting for you)` : n ? `Tasmeer Multi (${n} done)` : 'Tasmeer Multi'); },
  setTheme: (t) => { nativeTheme.themeSource = t; },
  isLooking: () => !!(win && win.isFocused()),
  isShown: () => !!(win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()), // on the screen at all (Dec 22, 2026): nothing is counted for a window nobody can see
  signIn: (a) => engine.openSignIn(root(), a), // a console window where you sign in; your password never passes through the app
  restart: () => { app.relaunch(); app.exit(0); },
  // Keep the PC awake while a run or helper agent works (Dec 18, 2026): the hub tells; the server's host has no such method.
  keepAwake(on) {
    if (on && powerBlock == null) powerBlock = powerSaveBlocker.start('prevent-app-suspension');
    else if (!on && powerBlock != null) { try { powerSaveBlocker.stop(powerBlock); } finally { powerBlock = null; } }
  },
  clipboard,
  caps: { files: true },
};

const hub = createAppHub({ root: root(), host: desktopHost, opts: { where: 'desktop', browsers: true } });
for (const [name, fn] of Object.entries(hub.handlers)) ipcMain.handle(name, fn);
// Windows voice: typing by voice and reading the last reply aloud (desktop only).
ipcMain.handle('voice-type', () => { if (win) { win.show(); win.focus(); } setTimeout(() => voice.startVoiceTyping(), 120); });
// Talk to type (Dec 30, 2026; src/dictation): the voice is written down on this PC by an engine of our own. Only where that engine runs; elsewhere the
// window falls back to Windows' voice typing. The sound comes from the window (src/ui/talk.js) and goes to one child process, nowhere else.
const talk = dictation.supported() ? dictation.createTalk({ dir: path.join(root(), 'talk'), send: (d) => desktopHost.emit('talk', d), names: () => hub.talkNames(), restMs: 60000 }) : null; if (talk) voice.hush(() => talk.on()); // no reply is read aloud into the open microphone
function talkMenu({ mics = [], mic = '', windows = false } = {}) { // right-click on the microphone
  const say = (d) => desktopHost.emit('talk', d); const taught = talk ? talk.taught() : []; const st = talk ? talk.status() : { state: 'never' };
  showMenu([...mics.map((m) => ({ label: m.label, type: 'radio', checked: m.id === mic, click: () => say({ t: 'mic', id: m.id }) })), ...(mics.length ? [{ type: 'separator' }] : []),
    ...(taught.length ? [{ label: 'Words you taught it', icon: 'note', submenu: taught.slice(0, 40).map((w) => ({ label: `Forget "${w}"`, click: () => talk.forget(w) })) }] : []),
    { label: 'Use Windows voice typing', type: 'checkbox', checked: windows, click: () => say({ t: 'windows', on: !windows }) },
    ...(st.state === 'ready' ? [{ type: 'separator' }, { label: `Remove the voice engine (${st.mb} MB)`, icon: 'trash', danger: true, click: () => talk.remove() }] : [])]);
}
for (const [name, fn] of Object.entries({
  'talk-status': () => (talk ? talk.status() : { state: 'never', mb: 0 }), 'talk-get': () => talk.get(), 'talk-get-stop': () => talk.stopGetting(), 'talk-start': (about) => talk.start(String(about || '').slice(-40000)), 'talk-split': (id) => talk.split(id), 'talk-stop': (id) => talk.stop(id), 'talk-cancel': (id) => talk.cancel(id),
  'talk-learn': (said, sent) => (talk ? talk.learn(String(said || ''), String(sent || '')) : []), 'talk-forget': (word) => talk.forget(String(word || '')), 'talk-menu': talkMenu, 'talk-mic-settings': () => shell.openExternal('ms-settings:privacy-microphone'),
})) ipcMain.handle(name, (_e, ...a) => fn(...a));
ipcMain.on('talk-pcm', (_e, id, pcm) => { if (talk && pcm instanceof Float32Array && pcm.length <= 16000) talk.pcm(id, pcm); });
ipcMain.handle('speak-last', (_e, key) => { if (voice.isSpeaking()) { voice.stopSpeaking(); return false; } hub.readLastReply(key); return true; });
ipcMain.handle('stop-speaking', () => voice.stopSpeaking());

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    ...(hub.windowBounds.get() || { width: 1320, height: 880 }), show: !process.env.CLAUDE_MULTI_SHOT, minWidth: 760, minHeight: 480, title: 'Tasmeer Multi', ...(fs.existsSync(APP_ICON) ? { icon: APP_ICON } : {}),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#070709' : '#fcfcfb', autoHideMenuBar: true, // DESIGN.md --bg
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: true },
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'app.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // a file dropped where nothing takes it must never replace the app
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); } });
  win.webContents.on('context-menu', (_e, p) => { // text: spelling, cut, copy, paste, in our own menu too (Dec 20, 2026)
    const wc = win.webContents; const f = p.editFlags || {};
    const items = [];
    if (p.misspelledWord) p.dictionarySuggestions.slice(0, 5).forEach((s) => items.push({ label: s, click: () => wc.replaceMisspelling(s) }));
    if (items.length) items.push({ type: 'separator' });
    if (p.isEditable) {
      items.push({ label: 'Cut', icon: 'cut', accel: 'Ctrl+X', enabled: !!f.canCut, click: () => wc.cut() },
        { label: 'Copy', icon: 'copy', accel: 'Ctrl+C', enabled: !!f.canCopy, click: () => wc.copy() },
        { label: 'Paste', icon: 'paste', accel: 'Ctrl+V', enabled: !!f.canPaste, click: () => wc.paste() },
        { type: 'separator' }, { label: 'Select all', accel: 'Ctrl+A', click: () => wc.selectAll() });
    } else if (p.selectionText) items.push({ label: 'Copy', icon: 'copy', accel: 'Ctrl+C', click: () => wc.copy() });
    if (items.length) showMenu(items);
  });
  const remember = () => { if (!win.isMaximized() && !win.isMinimized()) hub.windowBounds.set(win.getBounds()); };
  win.on('resize', remember); win.on('move', remember);
  win.on('focus', () => { win.flashFrame(false); hub.focused(); }); // back at the window: fresh numbers
  win.on('close', () => { voice.stopSpeaking(); if (talk) talk.end(); hub.closing(); });

  if (process.env.CLAUDE_MULTI_SHOT) { // test hook: run page steps, then screenshot and quit
    const [out, wait] = process.env.CLAUDE_MULTI_SHOT.split('|');
    win.webContents.on('console-message', (e, level, message) => { const lv = e.level ?? level; if (lv === 3 || lv === 'error') console.log('RENDERER-ERROR', e.message ?? message); });
    win.webContents.once('did-finish-load', () => {
      (process.env.CLAUDE_MULTI_STEPS || '').split('||').filter(Boolean)
        .forEach((js, i) => setTimeout(() => win.webContents.executeJavaScript(js).then((v) => { if (v !== undefined) console.log('STEP', i, JSON.stringify(v)); }).catch((e) => console.error('step', e.message)), 2000 + i * 2500));
      setTimeout(async () => { fs.writeFileSync(out, (await win.webContents.capturePage()).toPNG()); app.exit(0); }, Number(wait || 5000));
    });
  }
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { hub.start(); createWindow(); });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { if (talk) talk.end(); hub.shutdown(); });
