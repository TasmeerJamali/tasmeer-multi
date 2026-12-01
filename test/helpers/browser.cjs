// For the browser tests that need a real browser (run only with TM_E2E=1): a small web server over
// test/fixtures, and Playwright's own Chromium (the build already on this PC), headless, so no window ever
// shows, with the app's extension loaded when a test asks for it.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FIXTURES = path.join(__dirname, '..', 'fixtures');

function serveFixtures(dir = FIXTURES) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/help') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>Help</title><h1>Help</h1><p>How to use the order desk.</p>'); return; }
      if (p === '/slow') { const ms = Math.min(10000, Number(new URL(req.url, 'http://x').searchParams.get('ms')) || 1000); setTimeout(() => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>Slow</title><h1>Slow page</h1><p>It took a while.</p>'); }, ms); return; } // answers after ms
      if (p === '/second') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>Second</title><h1>Second page</h1><a href="/browser-actions.html">Back to the actions page</a>'); return; }
      if (p === '/') p = '/browser-page.html';
      const f = path.join(dir, path.normalize(p).replace(/^[\\/]+/, ''));
      if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve({
      url: `http://127.0.0.1:${srv.address().port}`,
      close: () => new Promise((r) => { if (srv.closeAllConnections) srv.closeAllConnections(); srv.close(() => r()); }),
    }));
  });
}

// args: extra browser flags. viewport: null leaves the window as the browser made it (no Playwright size or scale override).
async function launch({ extensionDir, args: extra = [], viewport } = {}) {
  const { chromium } = require('playwright-core');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-chromium-'));
  const args = [...(extensionDir ? [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`] : []), ...extra];
  // channel 'chromium': the full Chromium in its new headless mode, which runs extensions (the old headless shell does not)
  const context = await chromium.launchPersistentContext(userDataDir, { channel: 'chromium', headless: true, args, ...(viewport === undefined ? {} : { viewport }) });
  const close = context.close.bind(context);
  context.close = async () => { await close(); try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* still locked: the temp folder is cleaned later */ } };
  return context;
}

module.exports = { serveFixtures, launch, FIXTURES };
