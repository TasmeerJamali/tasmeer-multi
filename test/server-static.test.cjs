// The server's static files (Dec 3, 2026): only the window's own files, the page rewritten for the server
// (its own security policy, the manifest, the build), and nothing else from the folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { createStatic } = require('../server/static.js');

const REAL_SRC = path.join(__dirname, '..', 'src');

// a small made-up src folder: the page (with its desktop policy), a few files that may be served, a few that may not
function fixture() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-static-'));
  const w = (rel, text) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), text); };
  w('app.html', '<!doctype html>\n<html><head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">\n<link rel="stylesheet" href="app.css">\n</head><body>\n<script src="net/multi.js"></script>\n<script src="app.js"></script>\n</body></html>\n');
  for (const f of ['app.css', 'app.js', 'markdown.js', 'agents.js', 'dropdown.js', 'group.js', 'demo/mock.js', 'ui/icons.js', 'net/multi.js', 'net/ui.js', 'net/sw.js', 'net/manifest.webmanifest', 'main.js', 'engine.js', 'hub/index.js', 'preload.js']) w(f, '/* ' + f + ' */');
  w('net/icons/icon-192.png', 'PNG');
  return d;
}
async function serve(srcDir, build = 'test-build') {
  const handle = createStatic({ srcDir, build });
  const srv = http.createServer((req, res) => { if (!handle(req, res)) { res.writeHead(404); res.end('not here'); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, port: srv.address().port };
}
function get(port, p, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject); req.end();
  });
}
const CSP = (host) => `default-src 'self'; connect-src 'self' wss://${host} ws://${host}; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

test("serves the app page with the server's policy", async () => {
  const { srv, port } = await serve(fixture());
  try {
    const r = await get(port, '/');
    assert.equal(r.status, 200);
    assert.match(r.headers['content-type'], /^text\/html/);
    assert.equal(r.headers['content-security-policy'], CSP(`127.0.0.1:${port}`));
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['referrer-policy'], 'no-referrer');
    assert.doesNotMatch(r.body, /http-equiv="Content-Security-Policy"/);
    assert.match(r.body, /<link rel="manifest" href="\/manifest\.webmanifest">/);
    assert.match(r.body, /<meta name="tm-build" content="test-build">/);
    assert.match(r.body, /<script src="net\/multi\.js"><\/script>/);
  } finally { srv.close(); }
});

test('the real page has the lines the rewrite needs', async () => {
  const { srv, port } = await serve(REAL_SRC);
  try {
    const r = await get(port, '/');
    assert.equal(r.status, 200);
    assert.doesNotMatch(r.body, /http-equiv="Content-Security-Policy"/);
    assert.match(r.body, /rel="manifest"/);
    assert.match(r.body, /net\/multi\.js/);
  } finally { srv.close(); }
});

test('serves the window files with their types', async () => {
  const { srv, port } = await serve(fixture());
  try {
    for (const [p, type] of [['/app.js', /javascript/], ['/app.css', /text\/css/], ['/ui/icons.js', /javascript/], ['/net/ui.js', /javascript/], ['/demo/mock.js', /javascript/], ['/net/icons/icon-192.png', /image\/png/], ['/manifest.webmanifest', /application\/manifest\+json/], ['/sw.js', /javascript/], ['/app.js?v=3', /javascript/]]) {
      const r = await get(port, p);
      assert.equal(r.status, 200, p);
      assert.match(r.headers['content-type'], type, p);
    }
  } finally { srv.close(); }
});

test('refuses everything outside the list', async () => {
  const { srv, port } = await serve(fixture());
  try {
    for (const p of ['/main.js', '/engine.js', '/hub/index.js', '/preload.js', '/..%2fpackage.json', '/net/../main.js', '/%2e%2e/package.json', '/net/%2e%2e/main.js', '/ui/../../package.json', '/net/icons/../../main.js', '//etc/passwd', '/app.html.bak']) {
      const r = await get(port, p);
      assert.equal(r.status, 404, p);
    }
  } finally { srv.close(); }
});

test('answers 304 to a matching ETag, and never lets the worker be cached', async () => {
  const { srv, port } = await serve(fixture());
  try {
    const first = await get(port, '/app.js');
    assert.ok(first.headers.etag, 'an ETag');
    assert.equal(first.headers['cache-control'], 'no-cache');
    const again = await get(port, '/app.js', { 'If-None-Match': first.headers.etag });
    assert.equal(again.status, 304);
    const sw = await get(port, '/sw.js');
    assert.equal(sw.headers['cache-control'], 'no-store');
  } finally { srv.close(); }
});

test('a bad Host header gets 400', async () => {
  const { srv, port } = await serve(fixture());
  try {
    for (const host of ['bad_host!', 'a b', 'x.example.com:99999999', 'x.example.com:0']) { // (an empty Host cannot be sent: Node's client fills its own in)
      const r = await get(port, '/', { Host: host });
      assert.equal(r.status, 400, JSON.stringify(host));
    }
  } finally { srv.close(); }
});
