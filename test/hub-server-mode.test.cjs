// The hub on a server (Dec 3, 2026): no Chrome for Claude, no Explorer items in the menus, and a full resync for
// a phone that (re)connects. Each case runs in a child Node whose home is a copy of test/fixtures/home (two
// made-up chats) and whose Claude Code is the fake one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const FAKE = path.join(__dirname, 'fixtures', 'fake-claude.cjs');
const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

function inChild(body, { where = 'server', files = false, env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubsrv-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // a signed-in main account off Windows (made up, read by nothing else)
  const script = `
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]),
      message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: ${files} },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: ${JSON.stringify(where)}, browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), TM_CLAUDE_EXE: `node "${FAKE}"`, ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  return JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 30000 }));
}
const labelsOf = (items) => items.flatMap((i) => [i.label, ...(i.submenu ? labelsOf(i.submenu) : [])]).filter(Boolean);

test('server mode hides the file items in the chat menu and copies the chat id on tap', () => {
  const items = inChild(`await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)}); const m = rec.find(([ch]) => ch === '(menu)'); return m ? m[1] : 'no menu';`);
  assert.ok(Array.isArray(items), JSON.stringify(items));
  const labels = labelsOf(items);
  assert.ok(!labels.includes('Show history file') && !labels.includes('Open folder it runs in'), labels.join(' | '));
  assert.deepEqual(items.find((i) => i.label === 'Copy chat id'), { label: 'Copy chat id', icon: 'copy', copy: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' });
});

test('desktop mode keeps every menu item', () => {
  const items = inChild(`await hub.handlers['chat-menu'](null, ${JSON.stringify(CHAT)}); return rec.find(([ch]) => ch === '(menu)')[1];`, { where: 'desktop', files: true });
  const labels = labelsOf(items);
  assert.ok(labels.includes('Show history file') && labels.includes('Open folder it runs in'), labels.join(' | '));
});

for (const [where, flag] of [['server', '--no-chrome'], ['desktop', '--chrome']]) {
  test(`${where} mode starts Claude with ${flag}`, () => {
    const argvFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-argv-')), 'argv.jsonl');
    const got = inChild(`
      await hub.handlers.open(null, 'new');
      await hub.handlers.send(null, 'new', 'hello');
      const f = ${JSON.stringify(argvFile)};
      for (let i = 0; i < 100; i += 1) { if (require('fs').existsSync(f)) return JSON.parse(require('fs').readFileSync(f, 'utf8').split('\\n')[0]).argv; await wait(100); }
      return 'never started';`, { where, files: where === 'desktop', env: { TM_FAKE_ARGV_FILE: argvFile } });
    assert.ok(Array.isArray(got), JSON.stringify(got));
    assert.ok(got.includes(flag), got.join(' '));
    assert.ok(!got.includes(flag === '--chrome' ? '--no-chrome' : '--chrome'), got.join(' '));
  });
}

test('resync re-sends the whole state, then the open chat', () => {
  const chans = inChild(`await wait(300); rec.length = 0; hub.resync(${JSON.stringify(CHAT)}); return rec.map(([ch, d]) => ch + (ch === 'view' ? ':' + d.key : ''));`);
  assert.deepEqual(chans.slice(0, 5), ['accounts', 'org', 'collapsed', 'commands', 'sessions']);
  assert.ok(chans.indexOf('view:' + CHAT) > 4, chans.join(' '));
});
