// The server's static files (Dec 3, 2026): the window's own files from src/, and nothing else. A request is
// answered only when its path is one of the files listed at start (no path from the URL ever reaches the disk),
// so nothing outside the list (the app's server code, settings, the parent folder) can be fetched.
// The page itself is rewritten for the server: its security policy becomes a header (with the address of the
// server's own socket), and the web app manifest, the home-screen icon, the theme colour and the build are added
// (the phone compares the build with the server's after an update and offers a reload).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};
const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i; // a name or an IPv4 address, and a port
const TOP = ['app.css', 'app.js', 'schedui.js', 'memui.js', 'markdown.js', 'agents.js', 'dropdown.js', 'group.js'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// connect-src: the page's own socket. wss on the server's https address; ws for a local http test run (a https
// page cannot open ws anyway).
const csp = (host) => `default-src 'self'; connect-src 'self' wss://${host} ws://${host}; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

function goodHost(host) {
  if (!HOST_RE.test(host)) return false;
  const port = host.split(':')[1];
  return !port || (Number(port) > 0 && Number(port) <= 65535);
}

// srcDir: the folder holding app.html; build: what the server is (its version and commit)
function createStatic({ srcDir, build }) {
  const files = new Map(); // URL path -> file on disk
  const add = (url, file) => { try { if (fs.statSync(file).isFile()) files.set(url, file); } catch { /* not there (yet) */ } };
  for (const f of TOP) add('/' + f, path.join(srcDir, f));
  for (const f of ['load.js', 'mock.js', 'projects.js']) add('/demo/' + f, path.join(srcDir, 'demo', f)); // the page loads load.js, which asks for the demo itself only with ?demo= (Dec 22, 2026)
  const folder = (sub, re) => {
    let names = []; try { names = fs.readdirSync(path.join(srcDir, ...sub)); } catch { return; }
    for (const n of names) if (re.test(n)) add('/' + [...sub, n].join('/'), path.join(srcDir, ...sub, n));
  };
  folder(['ui'], /^[\w.-]+\.(js|css)$/); // scripts, and since Dec 21, 2026 the clean layout's stylesheets (one per region)
  folder(['net'], /^[\w.-]+\.js$/);
  folder(['net', 'icons'], /^[\w.-]+\.png$/);
  files.delete('/net/sw.js'); // the service worker answers for the whole site only from the top: /sw.js
  add('/sw.js', path.join(srcDir, 'net', 'sw.js'));
  add('/dictation/words.js', path.join(srcDir, 'dictation', 'words.js')); // the page loads it for talk to type (Dec 30, 2026), which only the desktop has
  add('/manifest.webmanifest', path.join(srcDir, 'net', 'manifest.webmanifest'));

  const page = () => {
    let t = fs.readFileSync(path.join(srcDir, 'app.html'), 'utf8');
    t = t.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n?/i, '');
    const extra = '<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/net/icons/apple-touch-icon.png">\n'
      + `<meta name="theme-color" content="#070709">\n<meta name="tm-build" content="${esc(build)}">\n`;
    return t.replace(/<\/head>/i, extra + '</head>');
  };

  // true when it answered; false leaves the request to the caller (the API, or a 404)
  return function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const host = String(req.headers.host || '');
    if (!goodHost(host)) { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Bad Host header'); return true; }
    let pathname; try { pathname = new URL(req.url, 'http://local').pathname; } catch { return false; }
    const isPage = pathname === '/' || pathname === '/app.html';
    const file = isPage ? null : files.get(pathname);
    if (!isPage && !file) return false;
    let body;
    try { body = isPage ? Buffer.from(page()) : fs.readFileSync(file); } catch { return false; }
    const etag = 'W/"' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20) + '"';
    const headers = {
      'Content-Type': isPage ? TYPES['.html'] : TYPES[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': csp(host), 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Cache-Control': pathname === '/sw.js' ? 'no-store' : 'no-cache', ETag: etag,
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}

module.exports = { createStatic, csp, goodHost };
