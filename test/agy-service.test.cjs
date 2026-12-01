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
