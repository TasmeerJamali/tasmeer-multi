// Antigravity's local service: where Tasmeer Multi gets its one-time key (and ports) for the quota reads and
// the Gemini chats. Antigravity 2.35 (Nov 2026) stopped putting the key on the language server's start-up
// line; it writes it to ~/.gemini/antigravity/daemon/hub_<port>.json for local tools instead, and every read
// without it was refused (shown as "Antigravity is not running", with old numbers left up).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const agy = require('../src/agy.js');

function daemonDir(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-agy-daemon-'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(d, name), typeof body === 'string' ? body : JSON.stringify(body));
  return d;
}

test('the key from the start-up line, as older Antigravity passed it', () => {
  assert.deepEqual(agy.serviceKey('language_server.exe --csrf_token abc-1 --other x', 7, daemonDir({})), { csrf: 'abc-1', ports: [] });
  assert.equal(agy.serviceKey('language_server.exe --csrf_token=abc-2', 7, daemonDir({})).csrf, 'abc-2');
});

test("the key and ports from Antigravity's discovery file for the running server", () => {
  const dir = daemonDir({
    'hub_55607.json': { pid: 11, httpsPort: 55606, httpPort: 55607, lsVersion: '2.34.0', csrfToken: 'old-server' }, // a server that stopped
    'hub_63090.json': { pid: 13212, httpsPort: 63089, httpPort: 63090, lsVersion: '2.35.0', csrfToken: 'live-key' },
    'hub_1.json': 'not json',
    'notes.txt': 'x',
  });
  assert.deepEqual(agy.serviceKey('language_server.exe --standalone --subclient_type hub', 13212, dir), { csrf: 'live-key', ports: [63089, 63090] });
});

test('no key when neither the start-up line nor a discovery file has one for this server', () => {
  const dir = daemonDir({ 'hub_55607.json': { pid: 11, httpPort: 55607, csrfToken: 'someone-else' } });
  assert.deepEqual(agy.serviceKey('language_server.exe --standalone', 13212, dir), { csrf: '', ports: [] });
  assert.deepEqual(agy.serviceKey('language_server.exe', 13212, path.join(os.tmpdir(), 'tm-no-such-daemon-dir')), { csrf: '', ports: [] });
});

// Dec 2, 2026 (Tasmeer: "antigravity should be answering without antigravity opening"): a Gemini message used to
// open the whole Antigravity app, window and all, whenever its local service was not running. Antigravity's
// language server runs on its own: in desktop mode (not --headless, which keeps its own login file and asks for
// a new Google sign-in) it uses the login Antigravity saved in Windows. Checked live: started hidden, it signed
// in on the Pro plan and Gemini Flash Lite answered in 1.5 s, with no Antigravity process or window.
function fakeDeps(over = {}) {
  const calls = [];
  const d = {
    calls,
    find: async () => null,
    exists: () => true,
    version: async () => '2.35.0',
    spawn: (file, args, opts) => { calls.push({ spawn: { file, args, opts } }); return { pid: 4242, unref() {} }; },
    ownKey: (pid) => (pid === 4242 ? { csrf: 'k-from-file', ports: [1001, 1002] } : { csrf: '', ports: [] }),
    healthz: async (port) => port === 1002,
    signedIn: async () => true,
    kill: (pid) => calls.push({ kill: pid }),
    saveOwn: (pid) => calls.push({ saveOwn: pid }),
    clearOwn: () => calls.push({ clearOwn: true }),
    sleep: async () => {},
    openApp: () => calls.push({ openApp: true }),
    ...over,
  };
  return d;
}

test('Gemini with Antigravity closed: its service starts hidden, and the Antigravity window does not open', async () => {
  const d = fakeDeps(); const waits = [];
  const s = await agy.ensureService((m) => waits.push(m), d);
  assert.equal(d.calls.filter((c) => c.openApp).length, 0, 'the Antigravity app is not opened');
  const sp = d.calls.filter((c) => c.spawn).map((c) => c.spawn);
  assert.equal(sp.length, 1);
  assert.match(sp[0].file, /resources[\\/]bin[\\/]language_server\.exe$/);
  assert.ok(!sp[0].args.includes('--headless'), 'desktop mode, so it uses the login saved in Windows');
  for (const f of ['--standalone', '--subclient_type', '--app_data_dir']) assert.ok(sp[0].args.includes(f), f);
  assert.equal(sp[0].args[sp[0].args.indexOf('--app_data_dir') + 1], 'antigravity', 'the same chats folder as the app');
  assert.equal(sp[0].args[sp[0].args.indexOf('--override_ide_version') + 1], '2.35.0');
  assert.deepEqual([sp[0].opts.windowsHide, sp[0].opts.detached, sp[0].opts.stdio], [true, true, 'ignore']);
  const key = sp[0].opts.env.ANTIGRAVITY_SERVER_CSRF_TOKEN;
  assert.ok(key && key.length >= 32, 'a fresh key, in the environment');
  assert.ok(!sp[0].args.some((a) => a.includes(key)), 'never on the command line');
  assert.equal(sp[0].opts.env.AGY_REQUIRE_AUTHENTICATED_UI_BOOTSTRAP, '1');
  assert.deepEqual(d.calls.filter((c) => c.saveOwn), [{ saveOwn: 4242 }], 'remembered as the one this app started');
  assert.deepEqual({ pid: s.pid, address: s.address, csrf: s.csrf }, { pid: 4242, address: 'localhost:1002', csrf: 'k-from-file' });
  assert.ok(!waits.some((m) => /Opening Antigravity/.test(m)));
});

test('Antigravity already running: its own service is used and nothing is started', async () => {
  const d = fakeDeps({ find: async () => ({ pid: 9, address: 'localhost:5', csrf: 'app' }) });
  const s = await agy.ensureService(() => {}, d);
  assert.equal(s.pid, 9);
  assert.deepEqual(d.calls, []);
});

test('no Google login saved: the hidden service is stopped and Antigravity opens so you can sign in', async () => {
  let opened = false;
  const d = fakeDeps({ signedIn: async () => false, find: async () => (opened ? { pid: 77, address: 'localhost:7', csrf: 'app' } : null) });
  d.openApp = () => { opened = true; d.calls.push({ openApp: true }); };
  const waits = [];
  const s = await agy.ensureService((m) => waits.push(m), d);
  assert.ok(d.calls.some((c) => c.kill === 4242), 'the hidden service is stopped');
  assert.ok(d.calls.some((c) => c.clearOwn));
  assert.equal(d.calls.filter((c) => c.openApp).length, 1);
  assert.ok(waits.some((m) => /sign in/i.test(m)), waits.join(' | '));
  assert.equal(s.pid, 77);
});

test('an older Antigravity without the bundled service: it opens the app as before', async () => {
  const d = fakeDeps({ exists: (p) => !/language_server\.exe$/.test(p) });
  let opened = false; d.openApp = () => { opened = true; d.calls.push({ openApp: true }); };
  d.find = async () => (opened ? { pid: 5, address: 'localhost:6', csrf: 'x' } : null);
  const s = await agy.ensureService(() => {}, d);
  assert.equal(d.calls.filter((c) => c.spawn).length, 0);
  assert.equal(s.pid, 5);
});

test("when the app's own service and a hidden one both run, the app's is used", () => {
  const own = { pid: 1, parent: 'electron.exe' }; const app = { pid: 2, parent: 'Antigravity.exe' };
  assert.equal(agy.pickService([own, app]).pid, 2);
  assert.equal(agy.pickService([own]).pid, 1);
  assert.equal(agy.pickService([]), null);
});

test('the hidden service stops only when nothing of Gemini is at work', () => {
  assert.equal(agy.idleStop({ ownPid: 0, active: 0, running: false }), false, 'none started by this app');
  assert.equal(agy.idleStop({ ownPid: 7, active: 1, running: false }), false, 'a reply is being followed');
  assert.equal(agy.idleStop({ ownPid: 7, active: 0, running: true }), false, 'a chat is still running in Antigravity');
  assert.equal(agy.idleStop({ ownPid: 7, active: 0, running: false }), true);
});

test('the idle stop never stops a process that only got the same number later', () => {
  const at = Date.parse('2026-12-02T20:00:00Z');
  assert.equal(agy.stillOwn('language_server|' + (at + 800), at), true);
  assert.equal(agy.stillOwn('language_server|' + (at + 3 * 3600e3), at), false, 'same name, started hours later: the number was reused');
  assert.equal(agy.stillOwn('notepad|' + (at + 800), at), false);
  assert.equal(agy.stillOwn('', at), false, 'gone');
});
