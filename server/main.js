// The Tasmeer Multi server (Dec 3, 2026): the app's brain (src/hub) on an always-on Linux computer, reached by
// the phone over one WebSocket. It listens on 127.0.0.1 only; HTTPS and the private network come from
// `tailscale serve` in front of it (docs/server.md). Nothing is ever served on a public port.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, execFile } = require('child_process');
const { createAppHub } = require('../src/hub');
const { createStatic } = require('./static');
const { createAuth } = require('./auth');
const { createRpc } = require('./rpc');
const { createServerHost, okFolder } = require('./host');
const { createSignIns, LOGIN_COMMANDS } = require('./signin');
const { createFolders, ghStatus } = require('./folders');
const { createPush } = require('../src/webpush'); // pushes to a closed phone app (Dec 18, 2026)
const engine = require('../src/engine');

const LOGIN_FILE = { claude: '.credentials.json', codex: 'auth.json' };
// Signing in from the phone: each CLI's own login, for that account's folder (Claude Code and Codex) or the
// server's GitHub CLI. TM_LOGIN_FAKE (tests only, like TM_CLAUDE_EXE for runs) stands a made-up CLI in for all three.
function loginParts(root) {
  const loginFile = (kind, a) => (kind === 'gh' || !a ? null : path.join(engine.accountDir(root, a), LOGIN_FILE[kind]));
  const command = (kind, a) => {
    if (a && !a.main) engine.prepare(root, a); // the account's own folder, as on the desktop
    const env = kind === 'gh' ? { ...process.env } : engine.envFor(root, a);
    if (kind === 'gh') { delete env.GH_TOKEN; delete env.GITHUB_TOKEN; }
    if (process.env.TM_LOGIN_FAKE) return { cmd: process.execPath, args: [process.env.TM_LOGIN_FAKE], env: { ...env, FAKE_LOGIN_FIXTURE: path.join(process.env.TM_LOGIN_FAKE_DIR || '', kind + '.txt'), FAKE_LOGIN_FILE: loginFile(kind, a) || path.join(root, 'gh-signed-in') } };
    const [cmd, args] = LOGIN_COMMANDS[kind];
    return { cmd, args, env, shell: process.platform === 'win32' };
  };
  const who = (kind, a) => { if (kind === 'gh') return 'Signed in to GitHub.'; const e = engine.accountEmail(root, a); return e ? 'Signed in as ' + e : null; };
  const afterDone = (kind) => { if (kind === 'gh' && !process.env.TM_LOGIN_FAKE) execFile('gh', ['auth', 'setup-git'], { windowsHide: true }, () => {}); }; // git push over https uses it
  return { loginFile, command, who, afterDone };
}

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
  let signinsRef = null;
  const stop = () => { if (stopped) return; stopped = true; try { if (signinsRef) signinsRef.stopAll(); } catch { /* best effort */ } try { hub.closing(); } catch (e) { log('closing: ' + e.message); } try { hub.shutdown(); } catch (e) { log('shutdown: ' + e.message); } };
  const signins = createSignIns({ emit: (u) => rpc.tell('signin', u), ...loginParts(dataDir) });
  const folders = createFolders({ home: os.homedir() });
  const push = createPush({ dataDir, log });
  const host = createServerHost(rpc, {
    restart: () => { stop(); process.exit(75); }, // systemd starts it again (Restart=always)
    signIn: (a) => signins.start({ kind: a.engine, account: a, label: engine.accountEmail(dataDir, a) || a.name || '' }),
    validFolder: folders.valid,
    push: (m) => push.send({ title: m.title, body: m.body, key: m.key }), // the same events as Telegram, to every phone that allowed them
  });
  auth.onRemoved((id) => push.unsubscribe(id)); // an unpaired phone gets no more pushes
  hub = createAppHub({ root: dataDir, host, opts: { where: 'server', browsers: false } });
  rpc.attach(hub);
  signinsRef = signins;
  // a device taking over (back from the browser, or a reloaded page) sees each sign-in still running again, and
  // how a recent one ended
  rpc.onActive(() => { for (const u of signins.current()) rpc.tell('signin', { ...u, replay: true }); });
  rpc.method('signin-code', (_c, flow, code) => signins.code(flow, code));
  rpc.method('signin-cancel', (_c, flow) => signins.cancel(flow));
  rpc.method('gh-sign-in', () => signins.start({ kind: 'gh', label: 'GitHub' }));
  rpc.method('folders', async () => ({ ...folders.list(hub.recentFolders()), gh: await ghStatus() }));
  rpc.method('folder-create', (_c, name) => folders.create(name));
  rpc.method('folder-clone', (_c, url) => folders.clone(url, (line) => rpc.emit('folder-progress', { line })));
  rpc.method('gh-status', () => ghStatus());
  rpc.method('push-key', () => push.publicKey());
  rpc.method('push-subscribe', (c, sub) => push.subscribe(c.deviceId, sub));
  rpc.method('push-unsubscribe', (c) => { push.unsubscribe(c.deviceId); return true; });
  rpc.method('push-status', (c) => ({ on: push.has(c.deviceId) }));
  rpc.method('server-info', () => ({ build, hostname: os.hostname(), port: srv.address() && srv.address().port }));
  rpc.method('set-prefs', (_c, key, patch) => hub.handlers['set-prefs'](null, key, cleanPrefs(patch)));
  const whom = (to) => (Array.isArray(to) ? [to.filter((x) => typeof x === 'string').slice(0, 60)] : []); // in a jam: the chats it is for (Jan 1, 2027)
  rpc.method('send', (_c, key, text, _files, to) => hub.handlers.send(null, key, text, [], ...whom(to)));
  rpc.method('send-now', (_c, key, text, _files, to) => hub.handlers['send-now'](null, key, text, [], ...whom(to)));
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
        if (!body || typeof body !== 'object' || Array.isArray(body)) { sendJson(res, 400, { error: 'bad request' }); return; } // null, a list or a bare value (Dec 18, 2026 audit)
        const r = auth.pair(body.code, body.name, body.cn);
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
