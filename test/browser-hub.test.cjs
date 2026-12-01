// The link between the app and the plugged-in browsers (Nov 30, 2026): a WebSocket on 127.0.0.1 that only the
// app's own extension, holding a known profile key, may open. Commands go to one browser and its answers (or
// its refusals, in its own words) come back; a browser that goes away fails what it was doing at once.
// The key itself never travels: the address names it by its id, and each side proves it holds the key by
// signing the other's random challenge (after review, Nov 30, 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const { WebSocket } = require('ws');
const { createHub, checkUpgrade } = require('../src/browsers/hub.js');

const EXT = 'abcdefghijklmnopabcdefghijklmnop';
const ORIGIN = 'chrome-extension://' + EXT;
const A = 'a'.repeat(64); const B = 'b'.repeat(64);
const kidOf = (k) => crypto.createHash('sha256').update(k).digest('hex').slice(0, 16);
const sign = (key, text) => crypto.createHmac('sha256', key).update(text).digest('hex');
const PAIRS = { [kidOf(A)]: { id: 'chrome:Default', key: A }, [kidOf(B)]: { id: 'edge:Default', key: B } };
const LABELS = { 'chrome:Default': "Chrome 'Personal'", 'edge:Default': "Edge 'Profile 1'" };
const opts = { extensionId: EXT, pairingFor: (kid) => PAIRS[kid] || null };
const makeHub = (ports = [47901]) => createHub({ ports, ...opts, labelFor: (id) => LABELS[id] || id });
const once = (em, ev) => new Promise((r) => em.once(ev, (...a) => r(a.length > 1 ? a : a[0])));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A browser, faked: connects the way the extension does (key id in the address, then the two proofs) and
// answers commands with answer(msg, ws). It resolves once the app has proven it holds the key.
// Both proofs name the port the link uses, so a program relaying them from another port gets nowhere.
function browser(port, key, { origin = ORIGIN, version = '1.0.0', answer, proof, signPort = port } = {}) {
  return new Promise((resolve, reject) => {
    const mine = crypto.randomBytes(16).toString('hex');
    const ws = new WebSocket(`ws://127.0.0.1:${port}/link?kid=${kidOf(key)}`, { origin });
    ws.on('unexpected-response', (_req, res) => reject(Object.assign(new Error('refused ' + res.statusCode), { status: res.statusCode })));
    ws.on('error', reject);
    ws.on('close', (code) => reject(Object.assign(new Error('closed ' + code), { code })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.t === 'challenge') ws.send(JSON.stringify({ t: 'hello', version, proof: proof || sign(key, `ext:${m.nonce}:${signPort}`), nonce: mine }));
      else if (m.t === 'welcome') { ws.appProven = m.proof === sign(key, `app:${mine}:${port}`); resolve(ws); }
      else if (m.t === 'cmd' && answer) answer(m, ws);
    });
  });
}
const ok = (m, ws, data) => ws.send(JSON.stringify({ t: 'res', id: m.id, ok: true, data }));
function busy(port) { return new Promise((r) => { const s = net.createServer(); s.listen(port, '127.0.0.1', () => r(s)); }); }

test('accepts the paired extension and reports hello with its version', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    assert.equal(port, 47901);
    const hello = once(h, 'hello');
    const ws = await browser(port, A, { version: '1.2.3' });
    assert.equal(ws.appProven, true, 'the app proved it holds the key too');
    assert.deepEqual(await hello, { id: 'chrome:Default', version: '1.2.3' });
    assert.equal(h.isConnected('chrome:Default'), true);
    assert.equal(h.versionOf('chrome:Default'), '1.2.3');
    assert.equal(h.isConnected('edge:Default'), false);
    assert.equal(h.versionOf('edge:Default'), null);
  } finally { await h.stop(); }
});

test('refuses a wrong origin, an unknown key and a non-local address', async () => {
  const up = (o) => checkUpgrade({ remoteAddress: '127.0.0.1', origin: ORIGIN, url: '/link?kid=' + kidOf(A), ...o }, opts);
  assert.deepEqual(up({}), { id: 'chrome:Default', key: A });
  assert.deepEqual(up({ remoteAddress: '::1' }), { id: 'chrome:Default', key: A });
  assert.deepEqual(up({ remoteAddress: '::ffff:127.0.0.1' }), { id: 'chrome:Default', key: A });
  assert.equal(up({ origin: 'https://evil.example' }), null);
  assert.equal(up({ origin: 'chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba' }), null);
  assert.equal(up({ origin: undefined }), null);
  assert.equal(up({ url: '/link?kid=' + kidOf('c'.repeat(64)) }), null);
  assert.equal(up({ url: '/link?key=' + A }), null, 'the key itself is never accepted in the address');
  assert.equal(up({ url: '/link' }), null);
  assert.equal(up({ url: '/other?kid=' + kidOf(A) }), null);
  assert.equal(up({ remoteAddress: '192.168.1.5' }), null);
  const h = makeHub(); const port = await h.start();
  try {
    await assert.rejects(browser(port, A, { origin: 'https://evil.example' }), (e) => e.status === 403);
    await assert.rejects(browser(port, 'c'.repeat(64)), (e) => e.status === 403);
    // the right key id but a wrong proof: dropped, never reported as connected
    let said = false; h.once('hello', () => { said = true; });
    await assert.rejects(browser(port, A, { proof: 'f'.repeat(64) }), (e) => e.code === 4003);
    // a proof made for another port (relayed by a program sitting on that port) is refused too
    await assert.rejects(browser(port, A, { signPort: port + 1 }), (e) => e.code === 4003);
    assert.equal(said, false);
    assert.equal(h.isConnected('chrome:Default'), false);
  } finally { await h.stop(); }
});

test('a command goes to that browser and its answer comes back', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const edgeGot = [];
    await browser(port, A, { answer: (m, ws) => ok(m, ws, { got: m.cmd, args: m.args }) });
    await browser(port, B, { answer: (m) => edgeGot.push(m) });
    await sleep(50);
    assert.deepEqual(await h.command('chrome:Default', 'read', { tab: 5 }), { got: 'read', args: { tab: 5 } });
    assert.deepEqual(edgeGot, []);
    await h.stop();
    await assert.rejects(h.command('chrome:Default', 'read', { tab: 5 }), { message: "Chrome 'Personal' is not connected." });
  } finally { await h.stop(); }
});

test('an error from the browser comes back as its own sentence', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const sentence = 'That is a password field: Tasmeer Multi never types into or reads password fields.';
    await browser(port, A, { answer: (m, ws) => ws.send(JSON.stringify({ t: 'res', id: m.id, ok: false, error: sentence })) });
    await sleep(50);
    await assert.rejects(h.command('chrome:Default', 'type', { tab: 1, n: 4, text: 'x' }), { message: sentence });
  } finally { await h.stop(); }
});

test('a command times out with the browser named', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    await browser(port, A, { answer: () => {} });
    await sleep(50);
    await assert.rejects(h.command('chrome:Default', 'read', { tab: 1 }, { timeoutMs: 200 }), { message: "Chrome 'Personal' did not answer within 0.2 s." });
  } finally { await h.stop(); }
});

test('a browser that closes mid-command fails it at once', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    await browser(port, A, { answer: (_m, ws) => ws.terminate() });
    await sleep(50);
    const gone = once(h, 'gone');
    const t0 = Date.now();
    await assert.rejects(h.command('chrome:Default', 'open', { url: 'https://example.com' }), { message: "Chrome 'Personal' closed before it answered." });
    assert.ok(Date.now() - t0 < 1000, 'failed at once, not after the timeout');
    assert.deepEqual(await gone, { id: 'chrome:Default' });
    assert.equal(h.isConnected('chrome:Default'), false);
  } finally { await h.stop(); }
});

test('takes the next port when the first is busy', async () => {
  const s = await busy(47901); const h = makeHub([47901, 47902]);
  try { assert.equal(await h.start(), 47902); } finally { await h.stop(); s.close(); }
});

test('all ports busy: start fails with the sentence the panel shows', async () => {
  const s1 = await busy(47901); const s2 = await busy(47902); const h = makeHub([47901, 47902]);
  try { await assert.rejects(h.start(), { message: 'Browsers are off: ports 47901-47902 are all in use on this PC.' }); } finally { await h.stop(); s1.close(); s2.close(); }
});

test('answers pings with pong', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const ws = await browser(port, A);
    const msg = new Promise((r) => ws.once('message', (d) => r(String(d))));
    ws.send(JSON.stringify({ t: 'ping' }));
    assert.deepEqual(JSON.parse(await msg), { t: 'pong' });
  } finally { await h.stop(); }
});

test('a stop message from the extension becomes a stop event', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const ws = await browser(port, A);
    const stop = once(h, 'stop'); ws.send(JSON.stringify({ t: 'stop', tabId: 9 }));
    assert.deepEqual(await stop, { id: 'chrome:Default', tabId: 9 });
  } finally { await h.stop(); }
});

test('bye and canceled are reported', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const ws = await browser(port, A);
    const canceled = once(h, 'canceled'); ws.send(JSON.stringify({ t: 'canceled', tabId: 7 }));
    assert.deepEqual(await canceled, { id: 'chrome:Default', tabId: 7 });
    const bye = once(h, 'bye'); ws.send(JSON.stringify({ t: 'bye', reason: 'paused' }));
    assert.deepEqual(await bye, { id: 'chrome:Default', reason: 'paused' });
  } finally { await h.stop(); }
});

test('a second connection of the same profile replaces the first', async () => {
  const h = makeHub(); const port = await h.start();
  try {
    const first = await browser(port, A, { answer: (m, ws) => ok(m, ws, 'first') });
    const closed = once(first, 'close');
    await browser(port, A, { answer: (m, ws) => ok(m, ws, 'second') });
    await closed;
    await sleep(50);
    assert.equal(h.isConnected('chrome:Default'), true);
    assert.equal(await h.command('chrome:Default', 'list', {}), 'second');
  } finally { await h.stop(); }
});
