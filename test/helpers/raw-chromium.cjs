// A Chromium launched plainly (Dec 2, 2026): spawned directly with --load-extension and --remote-debugging-port, not
// through Playwright, whose own session keeps every page drawing even when minimized. Its window starts off-screen.
// The browser is always killed by close(), and its temp profile removed.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client(url) {
  const ws = new WebSocket(url); let id = 0; const pend = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  return new Promise((resolve, reject) => {
    ws.on('error', reject);
    ws.on('open', () => resolve({
      send: (method, params = {}) => new Promise((res) => { id += 1; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); }),
      close: () => ws.close(),
    }));
  });
}

async function launchPlain({ extensionDir, url = 'about:blank' }) {
  const exe = require('playwright-core').chromium.executablePath();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-raw-'));
  const p = spawn(exe, [`--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--window-position=-3200,-3200', '--window-size=900,700',
    `--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`, url], { stdio: ['ignore', 'ignore', 'pipe'] });
  let buf = '';
  const wsUrl = await new Promise((res, rej) => {
    p.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) res(m[1]); });
    p.on('exit', () => rej(new Error('the browser exited early')));
    setTimeout(() => rej(new Error('no devtools address')), 15000);
  }).catch(async (e) => { try { p.kill(); } catch {} throw e; });
  const port = new URL(wsUrl).port;
  const clients = [];
  const get = async (p2) => (await fetch(`http://127.0.0.1:${port}${p2}`)).json();
  return {
    pages: async () => (await get('/json/list')).filter((t) => t.type === 'page'),
    // one CDP call on a page (by its devtools target id) or, without one, on the browser itself
    call: async (targetId, method, params) => {
      const c = await client(targetId ? `ws://127.0.0.1:${port}/devtools/page/${targetId}` : wsUrl);
      try { const m = await c.send(method, params); return m.result; } finally { c.close(); }
    },
    browserCall: async (method, params) => { const c = await client(wsUrl); try { return (await c.send(method, params)).result; } finally { c.close(); } },
    close: async () => {
      for (const c of clients) { try { c.close(); } catch {} }
      try { p.kill(); } catch {}
      await sleep(1500);
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* cleaned later */ }
    },
  };
}
module.exports = { launchPlain };
