// A real Tasmeer Multi server for tests (Dec 3, 2026): server/main.js in a child Node, on throwaway folders (home
// = a copy of test/fixtures/home, data, Claude's login file made up), with the fake Claude Code keeping its chat
// files like the real one. Plus a client that pairs and proves its key over the WebSocket like the phone does.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const ROOT = path.join(__dirname, '..', '..');
const FAKE = path.join(ROOT, 'test', 'fixtures', 'fake-claude.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startTestServer({ env = {}, reuse, port: fixedPort = 0 } = {}) {
  const tmp = reuse ? reuse.tmp : fs.mkdtempSync(path.join(os.tmpdir(), 'tm-srv-'));
  const home = path.join(tmp, 'home'); const dataDir = path.join(tmp, 'data');
  if (!reuse) {
    fs.cpSync(path.join(ROOT, 'test', 'fixtures', 'home'), home, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // the main Claude account counts as signed in off Windows
  }
  const script = `require(${JSON.stringify(path.join(ROOT, 'server', 'main.js'))}).startServer({ dataDir: ${JSON.stringify(dataDir)}, port: ${Number(fixedPort) || 0} }).then((s) => console.log('PORT ' + s.port), (e) => { console.error(e); process.exit(1); });`;
  const childEnv = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${FAKE}"`, TM_FAKE_HOME_WRITE: '1', ...env };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(process.execPath, ['-e', script], { env: childEnv, cwd: tmp, windowsHide: true });
  let log = '';
  const port = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('the server did not start:\n' + log)), 20000);
    const take = (d) => { log += d; const m = log.match(/PORT (\d+)/); if (m) { clearTimeout(t); resolve(Number(m[1])); } };
    child.stdout.on('data', take); child.stderr.on('data', take);
    child.on('exit', (c) => { clearTimeout(t); reject(new Error('the server exited (' + c + '):\n' + log)); });
  });
  const exited = new Promise((r) => child.on('exit', (code, sig) => r({ code, sig })));
  const srv = {
    tmp, home, dataDir, port, child, exited, log: () => log,
    pairCode() { const { createAuth } = require(path.join(ROOT, 'server', 'auth.js')); return createAuth({ dataDir }).newPairing().code; },
    async pair(name = 'test phone') {
      const code = srv.pairCode();
      const r = await post(port, '/api/pair', { code, name });
      if (r.status !== 200) throw new Error('pairing failed: ' + r.status + ' ' + r.body);
      return JSON.parse(r.body);
    },
    client: (o) => client(port, o),
    async stop(sig = 'SIGTERM') { if (child.exitCode === null && !child.killed) { if (process.platform === 'win32' && sig === 'SIGTERM') child.kill(); else child.kill(sig); } return Promise.race([exited, sleep(5000)]); },
  };
  return srv;
}

function post(port, p, obj, headers = {}) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(obj);
    const req = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { Host: `127.0.0.1:${port}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers } }, (res) => {
      let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: b }));
    });
    req.on('error', reject); req.end(body);
  });
}

// device: { deviceId, key } from pair(); badKey signs with a made-up key; origin overrides the Origin header
// resume: { epoch, last } as the phone sends it to catch up (Dec 18, 2026); c.epoch and c.lastN are what a phone would remember
async function client(port, { device, visible = true, view = null, origin, badKey = false, resume = null } = {}) {
  const msgs = []; const waiters = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { Origin: origin || `http://127.0.0.1:${port}` } });
  let closed = null; let nextId = 1; const rets = new Map();
  const c = {
    ws, msgs, device,
    get closed() { return closed; },
    epoch: null, get lastN() { return msgs.reduce((n, m) => (m.t === 'ev' && m.n > n ? m.n : n), 0); },
    send: (m) => ws.send(JSON.stringify(m)),
    call(m, ...a) { const id = nextId++; c.send({ t: 'call', id, m, a }); return new Promise((resolve) => rets.set(id, resolve)); },
    async waitFor(pred, ms = 8000, what = 'a message') {
      const hit = msgs.find(pred); if (hit) return hit;
      return new Promise((resolve, reject) => {
        const w = { pred, resolve }; waiters.push(w);
        setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); reject(new Error('timed out waiting for ' + what + '; got: ' + msgs.map((x) => x.t + (x.ch ? ':' + x.ch : x.kind ? ':' + x.kind : '')).join(' '))); } }, ms);
      });
    },
    ev: (ch) => msgs.filter((m) => m.t === 'ev' && m.ch === ch).map((m) => m.d),
    close: () => new Promise((r) => { if (ws.readyState === WebSocket.CLOSED) { r(); return; } ws.once('close', () => r()); ws.close(); }),
  };
  ws.on('message', (data) => {
    const m = JSON.parse(String(data));
    if (m.t === 'hello' && device) {
      const key = badKey ? crypto.randomBytes(32).toString('base64url') : device.key;
      const sig = crypto.createHmac('sha256', Buffer.from(key, 'base64url')).update('tm-auth-1\n' + m.nonce + '\n' + device.deviceId).digest('base64url');
      c.send({ t: 'auth', device: device.deviceId, sig, visible, view, ...(resume || {}) });
    }
    if (m.t === 'hello') c.epoch = m.epoch;
    if (m.t === 'ret' && rets.has(m.id)) { const r = rets.get(m.id); rets.delete(m.id); r(m); }
    msgs.push(m);
    for (const w of waiters.slice()) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  });
  ws.on('close', (code) => { closed = code; });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); ws.once('unexpected-response', (_req, res) => reject(new Error('refused: ' + res.statusCode))); });
  return c;
}

// a port nothing listens on now (for a server that must come back at the same address)
function freePort() { return new Promise((r) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }); }

module.exports = { startTestServer, post, sleep, freePort, client };
