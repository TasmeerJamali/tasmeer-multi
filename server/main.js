// The Tasmeer Multi server (Dec 3, 2026): the app's brain (src/hub) on an always-on Linux computer, reached by
// the phone over one WebSocket. It listens on 127.0.0.1 only; HTTPS and the private network come from
// `tailscale serve` in front of it (docs/server.md). Nothing is ever served on a public port.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createAppHub } = require('../src/hub');
const { createStatic } = require('./static');
const { createAuth } = require('./auth');
const { createRpc } = require('./rpc');
const { createServerHost, okFolder } = require('./host');

// What a phone may set (the desktop's own window never needs these checks): a folder inside the home folder, one
// of the three modes, and no attached files (phase 1: the phone sends none, so a path never comes from it).
const MODES = new Set(['ask', 'edit', 'full']);
function cleanPrefs(patch) {
  const p = { ...(patch && typeof patch === 'object' ? patch : {}) };
  if ('cwd' in p && !okFolder(p.cwd)) delete p.cwd;
  if ('mode' in p && !MODES.has(p.mode)) delete p.mode;
  return p;
}

const ROOT = path.join(__dirname, '..');

// what this server is: the package version and, in a git checkout, its commit
function buildId() {
  let v = '0.0.0'; try { v = require(path.join(ROOT, 'package.json')).version || v; } catch { /* keep */ }
  try { if (fs.existsSync(path.join(ROOT, '.git'))) return v + '+' + execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', windowsHide: true, timeout: 5000 }).trim(); } catch { /* not a checkout */ }
  return v;
}

function readBody(req, max = 4096) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', (d) => { b += d; if (b.length > max) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => resolve(b)); req.on('error', reject);
  });
}
const sendJson = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(obj)); };

async function startServer({ dataDir, port = 7878, srcDir = path.join(ROOT, 'src'), log = (s) => console.error(s) } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const build = buildId();
  const auth = createAuth({ dataDir });
  const rpc = createRpc({ auth, build, log });
  let hub = null; let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; try { hub.closing(); } catch (e) { log('closing: ' + e.message); } try { hub.shutdown(); } catch (e) { log('shutdown: ' + e.message); } };
  const host = createServerHost(rpc, { restart: () => { stop(); process.exit(75); } }); // systemd starts it again (Restart=always)
  hub = createAppHub({ root: dataDir, host, opts: { where: 'server', browsers: false } });
  rpc.attach(hub);
  rpc.method('server-info', () => ({ build, hostname: os.hostname(), port: srv.address() && srv.address().port }));
  rpc.method('set-prefs', (_c, key, patch) => hub.handlers['set-prefs'](null, key, cleanPrefs(patch)));
  rpc.method('send', (_c, key, text) => hub.handlers.send(null, key, text, []));
  rpc.method('send-now', (_c, key, text) => hub.handlers['send-now'](null, key, text, []));
  hub.start();
  hub.handlers.init(); // the usage checks and timers start with the server, not with the first phone

  const files = createStatic({ srcDir, build });
  const srv = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      if (url.pathname === '/api/health' && req.method === 'GET') { sendJson(res, 200, { ok: true, build }); return; }
      if (url.pathname === '/api/pair' && req.method === 'POST') {
        // JSON only: a page on another site cannot send JSON here without asking first (which this server never allows)
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) { sendJson(res, 415, { error: 'json only' }); return; }
        let body = {}; try { body = JSON.parse(await readBody(req)); } catch { sendJson(res, 400, { error: 'bad request' }); return; }
        const r = auth.pair(body.code, body.name);
        if (r.error) { sendJson(res, 403, { error: r.error }); return; }
        sendJson(res, 200, r); return;
      }
      if (files(req, res)) return;
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found');
    } catch (e) { log('request failed: ' + (e && e.stack || e)); if (!res.headersSent) { res.writeHead(500); res.end(); } }
  });
  rpc.listen(srv);
  await new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(port, '127.0.0.1', resolve); });
  const onSignal = () => { stop(); srv.close(); process.exit(0); };
  process.once('SIGTERM', onSignal); process.once('SIGINT', onSignal);
  return { port: srv.address().port, build, close: () => { stop(); srv.close(); }, hub, auth, rpc };
}

module.exports = { startServer, buildId };
