// The app's brain without Electron (Dec 3, 2026): src/hub/index.js holds what src/main.js did, and talks to
// the outside only through a host (events out, menus, questions, folders, notifications). The desktop shell
// and the server shell each give their own host. Each case runs in a child Node with a fresh home and data folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const DESKTOP_ONLY = ['voice-type', 'speak-last', 'stop-speaking', 'menu-pick']; // Windows voice: stays in the desktop shell; menu-pick: our own menu's pick (Dec 20, 2026), run where the menu's clicks are kept (src/main.js)

// runs `body` (async JS ending in `return <value>`) with createAppHub, a recording host and fresh folders
function inChild(body) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hub-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.mkdirSync(home, { recursive: true }); fs.mkdirSync(data, { recursive: true });
  const script = `
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const DATA = ${JSON.stringify(data)};
    const rec = [];
    const recordingHost = () => ({
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; },
      saveText: async () => {}, pickFolder: async () => null, openExternal() {}, openPath() {}, reveal() {},
      notify() {}, attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {},
      clipboard: null, caps: { files: false },
    });
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.message || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming') };
  delete env.ELECTRON_RUN_AS_NODE;
  const out = execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 30000 });
  return JSON.parse(out);
}

test('the hub has no Electron in it', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(SRC, 'hub', 'index.js'), 'utf8'), /require\(['"]electron['"]\)/);
});

test('every window call has a hub handler or is desktop-only', () => {
  const channels = [...fs.readFileSync(path.join(SRC, 'preload.js'), 'utf8').matchAll(/ipcRenderer\.invoke\('([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(channels.length >= 38, `read the window calls from preload.js (${channels.length})`);
  const names = inChild(`return Object.keys(createAppHub({ root: DATA, host: recordingHost(), opts: { where: 'server', browsers: false } }).handlers);`);
  const missing = channels.filter((ch) => !names.includes(ch) && !DESKTOP_ONLY.includes(ch) && !ch.startsWith('talk')); // talk to type (Dec 30, 2026): the desktop's microphone and its engine, answered by src/main.js (test/talk-ui.test.cjs checks each)
  assert.deepEqual(missing, []);
});

test('events leave through host.emit', () => {
  const got = inChild(`
    const hub = createAppHub({ root: DATA, host: recordingHost(), opts: { where: 'server', browsers: false } });
    hub.start();
    const ok = await hub.handlers['set-prefs'](null, 'new', { mode: 'ask' });
    return { ok, prefs: rec.filter(([ch]) => ch === 'chat-prefs').map(([, d]) => d) };`);
  assert.equal(got.ok, true);
  assert.ok(got.prefs.some((d) => d.key === 'new' && d.mode === 'ask'), JSON.stringify(got.prefs));
});

test('one hub per process', () => {
  const got = inChild(`
    createAppHub({ root: DATA, host: recordingHost(), opts: { where: 'server', browsers: false } });
    try { createAppHub({ root: DATA, host: recordingHost(), opts: { where: 'server', browsers: false } }); return 'no error'; } catch (e) { return e.message; }`);
  assert.match(got, /one hub per process/);
});
