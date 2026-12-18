// Local-server security audit (Dec 18, 2026; the lesson of Vibe Kanban's Dec 5 fixes: a local server must not trust a
// request just because it came from this PC). One test for each real finding of the audit; the audit's whole list,
// with what was checked and found fine, is in README.md ("Reach you away from the desk" > "Local servers: the audit").
//   1. the chat-tool bridge's key file was readable by other users of a shared server        (fixed: 0600)
//   2. the browsers' profile keys were saved readable by other users                           (fixed: 0600)
//   3. the bridge answered a request from a web page (an Origin header) or for a foreign Host  (fixed: refused)
//   4. the phone server answered 500 to a pairing body that was JSON but not an object        (fixed: 400)
//   5. the new Telegram and push files must never go into an export                           (fixed: listed)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { startTestServer, post } = require('./helpers/server.cjs');

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

// every file the code writes while `fn` runs, with the options it asked for
function spyWrites(fn) {
  const real = fs.writeFileSync; const seen = [];
  fs.writeFileSync = function spy(file, data, opts) { seen.push({ file: String(file), opts }); return real.apply(this, arguments); };
  try { fn(); } finally { fs.writeFileSync = real; }
  return seen;
}
const modeOf = (o) => (o && typeof o === 'object' ? o.mode : undefined);

test('1. the key file of a run (the bridge key) is written for its owner only', () => {
  const engine = require('../src/engine');
  const dir = tmp('tm-audit-'); const file = path.join(dir, 'runs', 'mcp-aabbccddeeff.json');
  const seen = spyWrites(() => engine.mcpConfigFile({ port: 4321, token: 'k'.repeat(36), file }));
  const w = seen.find((s) => s.file === file); assert.ok(w, 'the key file was written');
  assert.equal(modeOf(w.opts), 0o600, 'with owner-only permissions');
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o077, 0);
});

test('2. the browsers\' profile keys are saved for their owner only', () => {
  const setup = require('../src/browsers/setup.js');
  const f = path.join(tmp('tm-audit-'), 'browsers.json');
  const seen = spyWrites(() => setup.saveStore(f, { profiles: { 'chrome:Default': { id: 'chrome:Default', key: 'secret' } } }));
  const w = seen.find((s) => s.file.startsWith(f)); assert.ok(w);
  assert.equal(modeOf(w.opts), 0o600);
});

// a hub in a child with a run that waits (an open question), so its key file exists; then the bridge is asked in four ways
function bridgeProbe() {
  const root = tmp('tm-audit-hub-'); const home = path.join(root, 'home'); const data = path.join(root, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true }); fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true })); fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'hub', 'index.js'))});
    const rec = []; const host = { emit: (c, d) => rec.push([c, d]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null, openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'server', browsers: false } });
    const ask = (port, token, headers) => new Promise((resolve) => {
      const body = JSON.stringify({ token, tool: 'list_chats', args: {} });
      const req = http.request({ host: '127.0.0.1', port, path: '/tool', method: 'POST', headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body), ...headers } }, (res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: b.slice(0, 200), type: res.headers['content-type'], sniff: res.headers['x-content-type-options'] })); });
      req.on('error', (e) => resolve({ error: String(e.message) })); req.end(body);
    });
    hub.start();
    (async () => {
      await hub.handlers.init(); await wait(300);
      await hub.handlers.send(null, 'new', '[ASK] hold the run open');
      const dir = path.join(${JSON.stringify(data)}, 'runs'); let f = null;
      for (let i = 0; i < 400 && !f; i++) { await wait(50); try { f = fs.readdirSync(dir).find((x) => /^mcp-[0-9a-f]{12}\\.json$/.test(x)); } catch { /* not yet */ } }
      const env = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).mcpServers.tasmeer_multi.env;
      const port = Number(env.TM_BRIDGE_PORT); const token = env.TM_BRIDGE_TOKEN;
      return {
        plain: await ask(port, token, {}),
        page: await ask(port, token, { Origin: 'https://evil.example' }),
        nullOrigin: await ask(port, token, { Origin: 'null' }),
        foreignHost: await ask(port, token, { Host: 'evil.example' }),
        rebind: await ask(port, token, { Host: 'evil.example:' + port }),
        wrongKey: await ask(port, 'x'.repeat(36), {}),
        file: JSON.stringify(fs.statSync(path.join(dir, f)).mode & 0o777),
      };
    })().then((v) => { process.stdout.write('RESULT ' + JSON.stringify(v) + '\\n'); process.exit(0); }, (e) => { process.stdout.write('RESULT ' + JSON.stringify({ threw: String(e && e.stack || e) }) + '\\n'); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1' };
  for (const k of Object.keys(env)) if (/^(CLAUDE_CONFIG|CLAUDE_CODE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['-e', script], { env, windowsHide: true }); let out = ''; let err = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => { c.kill(); reject(new Error('timed out ' + err.slice(-300))); }, 60000);
    c.on('exit', () => { clearTimeout(t); const l = out.split('\n').find((x) => x.startsWith('RESULT ')); if (!l) { reject(new Error('no result ' + err.slice(-300))); return; } const v = JSON.parse(l.slice(7)); if (v.threw) reject(new Error(v.threw)); else resolve(v); });
  });
}

test('3. the bridge answers a request that has the run\'s key, and refuses a web page or a foreign Host even then', async () => {
  const r = await bridgeProbe();
  assert.equal(r.plain.status, 200, 'the run\'s own tools still work: ' + JSON.stringify(r.plain));
  assert.equal(r.wrongKey.status, 403, 'a wrong key is refused');
  for (const k of ['page', 'nullOrigin', 'foreignHost', 'rebind']) assert.equal(r[k].status, 403, k + ' is refused: ' + JSON.stringify(r[k]));
  assert.ok(!/"text"/.test(r.page.body), 'nothing of the chats comes back to a web page');
  assert.equal(r.plain.sniff, 'nosniff');
  if (process.platform !== 'win32') assert.equal(Number(r.file) & 0o077, 0, 'the run\'s key file is private');
});

test('4. a pairing body that is JSON but not an object is a bad request, not a server error', async () => {
  const srv = await startTestServer();
  try {
    const code = srv.pairCode();
    for (const body of [null, [], 'text', 12, true]) {
      const r = await new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const req = http.request({ host: '127.0.0.1', port: srv.port, path: '/api/pair', method: 'POST', headers: { Host: '127.0.0.1:' + srv.port, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, (res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: b })); });
        req.on('error', reject); req.end(data);
      });
      assert.equal(r.status, 400, JSON.stringify(body) + ' -> ' + r.status);
    }
    assert.equal((await post(srv.port, '/api/pair', { code, name: 'ok' })).status, 200, 'the code was not used up by the bad bodies');
    assert.ok(!/request failed/.test(srv.log()), 'nothing was logged as a crash: ' + srv.log().slice(-300));
  } finally { await srv.stop(); }
});

test('5. the Telegram token and the push keys are never in an export', () => {
  const { NEVER } = require('../server/export');
  for (const f of ['telegram.json', 'push-vapid.json', 'push-subs.json']) assert.ok(NEVER.includes(f), f + ' is excluded');
  if (process.platform === 'win32') return; // the tar below is GNU tar on the server
  const { exportArchive } = require('../server/export'); const { execFileSync } = require('node:child_process');
  const home = tmp('tm-audit-home-'); const data = path.join(home, '.tasmeer-multi', 'data'); fs.mkdirSync(path.join(home, '.claude', 'projects', 'p'), { recursive: true }); fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'prefs.json'), '{}'); fs.writeFileSync(path.join(home, '.claude', 'projects', 'p', 'chat.jsonl'), '{}\n');
  for (const f of ['telegram.json', 'push-vapid.json', 'push-subs.json']) fs.writeFileSync(path.join(home, '.claude', 'projects', 'p', f), 'SECRET'); // even inside a listed folder
  const out = path.join(home, 'x.tar.gz'); exportArchive({ home, dataDir: data, out });
  const list = execFileSync('tar', ['-tzf', out], { encoding: 'utf8' });
  for (const f of ['telegram.json', 'push-vapid.json', 'push-subs.json']) assert.ok(!list.includes(f), f + ' leaked into the export\n' + list);
});

test('3b. who may call a local server: a program asking for this PC by name, never a web page', () => {
  const { localCallOk } = require('../src/localguard');
  const ok = (headers) => localCallOk({ headers });
  assert.equal(ok({ host: '127.0.0.1:5000' }), true); assert.equal(ok({ host: 'localhost:5000' }), true); assert.equal(ok({ host: '[::1]:5000' }), true); assert.equal(ok({ host: '127.0.0.1' }), true);
  assert.equal(ok({ host: '127.0.0.1:5000', origin: 'https://evil.example' }), false); assert.equal(ok({ host: '127.0.0.1:5000', origin: 'null' }), false);
  assert.equal(ok({ host: '127.0.0.1:5000', 'sec-fetch-site': 'cross-site' }), false); assert.equal(ok({ host: '127.0.0.1:5000', 'sec-fetch-site': 'same-origin' }), false);
  for (const h of ['evil.example', 'evil.example:5000', '127.0.0.1.evil.example', 'localhost.evil.example:1', '127.0.0.1@evil.example', '', undefined, '10.0.0.5:80']) assert.equal(ok({ host: h }), false, String(h));
  assert.equal(localCallOkSafe(null), false);
  function localCallOkSafe(r) { try { return localCallOk(r); } catch { return false; } }
});
