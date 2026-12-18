// The server's part of "reach you away from the desk" (Dec 18, 2026): the pairing check code, catching up after a
// reconnect, and the phone's push set-up over the socket. Real server in a child Node (test/helpers/server.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { startTestServer, post, sleep } = require('./helpers/server.cjs');
const { createAuth, checkCode } = require('../server/auth');

const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const isEv = (ch, pred = () => true) => (m) => m.t === 'ev' && m.ch === ch && pred(m.d);
async function ready(c) { await c.waitFor((m) => m.t === 'ready', 8000, 'ready'); return c; }
async function closedWith(c, ms = 5000) { const t0 = Date.now(); while (c.closed === null) { if (Date.now() - t0 > ms) throw new Error('never closed'); await sleep(20); } return c.closed; }
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-auth-'));
const cnValue = () => crypto.randomBytes(16).toString('base64url');

// ================= pairing check =================
test('a phone that sends its own value is not trusted until the same six digits are confirmed on the server', async () => {
  const srv = await startTestServer();
  try {
    const cn = cnValue(); const code = srv.pairCode();
    const r = await post(srv.port, '/api/pair', { code, name: 'Pixel', cn }); assert.equal(r.status, 200);
    const j = JSON.parse(r.body); assert.equal(j.pending, true); assert.ok(j.sn && j.deviceId && j.key);
    const phoneSees = checkCode(cn, j.sn); assert.match(phoneSees, /^\d{3} \d{3}$/);
    const auth = createAuth({ dataDir: srv.dataDir });
    assert.deepEqual(auth.pending().map((p) => p.check), [phoneSees], 'the server shows the very same digits');
    assert.equal(auth.devices().length, 0, 'not in the device list yet');
    // right key, not confirmed: the socket closes 4425 and nothing is exposed
    const c = await srv.client({ device: { deviceId: j.deviceId, key: j.key } });
    assert.equal(await closedWith(c), 4425); assert.ok(c.msgs.some((m) => m.t === 'denied' && m.why === 'pending')); assert.ok(!c.msgs.some((m) => m.t === 'ready' || m.t === 'ev'));
    // confirmed on the server: the same device gets in
    assert.equal(auth.confirm(j.deviceId), true);
    const ok = await ready(await srv.client({ device: { deviceId: j.deviceId, key: j.key } }));
    assert.equal(ok.msgs.some((m) => m.t === 'ready' && m.active), true);
    assert.equal(auth.devices().length, 1); assert.deepEqual(auth.pending(), []);
    await ok.close();
  } finally { await srv.stop(); }
});

test('refusing the check removes the phone: its key is no good any more', async () => {
  const srv = await startTestServer();
  try {
    const j = JSON.parse((await post(srv.port, '/api/pair', { code: srv.pairCode(), name: 'Stranger', cn: cnValue() })).body);
    assert.equal(createAuth({ dataDir: srv.dataDir }).remove(j.deviceId), true);
    const c = await srv.client({ device: { deviceId: j.deviceId, key: j.key } });
    assert.equal(await closedWith(c), 4401);
  } finally { await srv.stop(); }
});

test('a phone without its own value still pairs as before (older pages), and a malformed value is refused', async () => {
  const srv = await startTestServer();
  try {
    const old = JSON.parse((await post(srv.port, '/api/pair', { code: srv.pairCode(), name: 'Old' })).body); assert.equal(old.pending, undefined);
    const code = srv.pairCode();
    for (const bad of ['short', 'x'.repeat(65), 'has spaces and symbols!!', 42, {}]) assert.equal((await post(srv.port, '/api/pair', { code, name: 'X', cn: bad })).status, 403);
    assert.equal((await post(srv.port, '/api/pair', { code, name: 'X', cn: cnValue() })).status, 200, 'the code was not used up by the refusals');
  } finally { await srv.stop(); }
});

test('the check code needs both values: another phone value or server value gives other digits', () => {
  const a = cnValue(); const b = cnValue();
  assert.equal(checkCode(a, 's1'), checkCode(a, 's1'));
  assert.notEqual(checkCode(a, 's1'), checkCode(b, 's1')); assert.notEqual(checkCode(a, 's1'), checkCode(a, 's2'));
});

test('an unconfirmed phone is gone after five minutes, and only three can wait at once', () => {
  let at = 1_000_000; const dir = tmp(); const auth = createAuth({ dataDir: dir, now: () => at });
  const code = () => auth.newPairing().code;
  const a = auth.pair(code(), 'A', cnValue()); assert.equal(a.pending, true);
  at += 5 * 60e3 + 1; assert.deepEqual(auth.pending(), []); assert.equal(auth.check(a.deviceId, auth.challenge(), 'x'), 'unknown');
  const three = [1, 2, 3].map((i) => auth.pair(code(), 'P' + i, cnValue())); assert.ok(three.every((t) => t.pending));
  assert.equal(auth.pair(code(), 'P4', cnValue()).error, 'busy');
  assert.equal(auth.confirm(three[0].deviceId), true); assert.equal(auth.confirm(three[0].deviceId), false, 'only a waiting phone can be confirmed');
  assert.ok(auth.pair(code(), 'P4', cnValue()).pending, 'room again');
});

test('a wrong key on a waiting phone is a failure like any other, and the right key does not count as one', () => {
  const auth = createAuth({ dataDir: tmp() }); const a = auth.pair(auth.newPairing().code, 'A', cnValue());
  const sig = (key, nonce) => crypto.createHmac('sha256', Buffer.from(key, 'base64url')).update('tm-auth-1\n' + nonce + '\n' + a.deviceId).digest('base64url');
  let n = auth.challenge(); assert.equal(auth.check(a.deviceId, n, sig(crypto.randomBytes(32).toString('base64url'), n)), 'bad');
  n = auth.challenge(); assert.equal(auth.check(a.deviceId, n, sig(a.key, n)), 'pending');
});

// ================= catching up =================
test('a phone that comes back gets only the events it missed, not a full resync', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const one = await ready(await srv.client({ device: dev, view: CHAT }));
    await one.call('init'); await one.call('open', CHAT);
    await one.waitFor(isEv('sessions'), 8000, 'the list'); await sleep(300);
    assert.ok(one.epoch && one.msgs.filter((m) => m.t === 'ev').every((m) => Number.isInteger(m.n)), 'every event is numbered');
    const ns = one.msgs.filter((m) => m.t === 'ev').map((m) => m.n); assert.deepEqual(ns, [...ns].sort((a, b) => a - b), 'in order');
    const resume = { epoch: one.epoch, last: one.lastN };
    await one.close();
    // nothing missed: the phone is told it is caught up, and no list is sent again
    const same = await ready(await srv.client({ device: dev, view: CHAT, resume }));
    await same.waitFor((m) => m.t === 'caught-up', 5000, 'caught up'); await sleep(300);
    assert.equal(same.msgs.find((m) => m.t === 'ready').resumed, true); assert.equal(same.msgs.find((m) => m.t === 'caught-up').count, 0);
    assert.ok(!same.msgs.some((m) => m.t === 'ev' && (m.ch === 'sessions' || m.ch === 'accounts' || m.ch === 'org')), 'no resync');
    // something happens while it is away
    await same.call('organise', { kind: 'pin', key: CHAT, on: true });
    await same.waitFor(isEv('org'), 5000, 'the change'); const mid = { epoch: same.epoch, last: same.lastN };
    await same.call('organise', { kind: 'star', key: CHAT, on: true }); await sleep(400);
    const afterOrg = same.lastN; assert.ok(afterOrg > mid.last);
    await same.close();
    const back = await ready(await srv.client({ device: dev, view: CHAT, resume: mid }));
    await back.waitFor((m) => m.t === 'caught-up', 5000, 'caught up'); await sleep(200);
    const evs = back.msgs.filter((m) => m.t === 'ev');
    assert.ok(evs.length >= 1 && evs.every((m) => m.n > mid.last), 'only what it had not seen: ' + evs.map((m) => m.ch + ':' + m.n));
    assert.ok(!evs.some((m) => m.ch === 'view'), 'the chat is not re-sent');
    assert.equal(back.lastN, afterOrg, 'ends at the newest event');
    await back.close();
  } finally { await srv.stop(); }
});

test('catch-up is not used when it would be wrong: a number from another run, a number from the future, no number, or another device in between', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair(); const other = await srv.pair('second phone');
    const one = await ready(await srv.client({ device: dev, view: CHAT })); await one.call('init'); await sleep(300);
    const good = { epoch: one.epoch, last: one.lastN }; await one.close();
    const full = async (resume, d = dev) => { const c = await ready(await srv.client({ device: d, view: CHAT, resume })); await c.waitFor(isEv('sessions'), 5000, 'a full resync'); const r = c.msgs.find((m) => m.t === 'ready').resumed; await c.close(); return r; };
    assert.equal(await full({ epoch: 'someotherrun', last: good.last }), false, 'another run of the server');
    assert.equal(await full({ epoch: good.epoch, last: good.last + 100000 }), false, 'a number the server never sent');
    assert.equal(await full({ epoch: good.epoch, last: -3 }), false);
    assert.equal(await full({ epoch: good.epoch, last: 'abc' }), false);
    assert.equal(await full(null), false, 'a page that remembers nothing');
    // a second phone took charge in between: the first one must resync (its chat may have changed)
    const two = await ready(await srv.client({ device: other, view: CHAT })); await two.call('init'); await sleep(200); await two.close();
    assert.equal(await full({ epoch: good.epoch, last: good.last }), false, 'another device was in charge since');
  } finally { await srv.stop(); }
});

test('beyond the buffer (more than 500 events) the phone gets the full resync', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const one = await ready(await srv.client({ device: dev, view: CHAT })); await one.call('init'); await sleep(300);
    const old = { epoch: one.epoch, last: one.lastN }; await one.close();
    const two = await ready(await srv.client({ device: dev, view: CHAT })); await two.call('init');
    for (let i = 0; i < 260; i++) await two.call('organise', { kind: 'pin', key: CHAT, on: i % 2 === 0 }); // each makes a few events
    await sleep(300); assert.ok(two.lastN - old.last > 500, 'more than 500 events went by: ' + (two.lastN - old.last)); await two.close();
    const back = await ready(await srv.client({ device: dev, view: CHAT, resume: old }));
    await back.waitFor(isEv('sessions'), 8000, 'the full resync');
    assert.equal(back.msgs.find((m) => m.t === 'ready').resumed, false); assert.ok(!back.msgs.some((m) => m.t === 'caught-up'));
    await back.close();
  } finally { await srv.stop(); }
});

// ================= push set-up =================
test('the phone gets the server\'s public push key, can subscribe, and an unpaired phone loses its subscription', async () => {
  const srv = await startTestServer({ env: { TM_PUSH_ALLOW_LOOPBACK: '1' } });
  try {
    const dev = await srv.pair(); const c = await ready(await srv.client({ device: dev }));
    const key = (await c.call('push-key')).v; assert.equal(Buffer.from(key, 'base64url').length, 65);
    assert.equal((await c.call('push-key')).v, key, 'the same key every time');
    assert.deepEqual((await c.call('push-status')).v, { on: false });
    const bad = await c.call('push-subscribe', { endpoint: 'https://169.254.169.254/x', keys: { p256dh: 'AA', auth: 'AA' } });
    assert.match(bad.v.error, /not one this server can use/);
    const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
    assert.deepEqual((await c.call('push-subscribe', sub)).v, { ok: true }); assert.deepEqual((await c.call('push-status')).v, { on: true });
    const file = path.join(srv.dataDir, 'push-vapid.json'); assert.ok(fs.existsSync(file));
    // the private key is never offered over the socket
    for (const m of ['push-key', 'push-status']) assert.ok(!JSON.stringify((await c.call(m)).v).includes(JSON.parse(fs.readFileSync(file, 'utf8')).d));
    assert.deepEqual((await c.call('push-unsubscribe')).v, true); assert.deepEqual((await c.call('push-status')).v, { on: false });
  } finally { await srv.stop(); }
});

// ================= the command line =================
test('the command line shows a waiting phone with its digits, trusts it on "devices confirm", and refuses on "devices remove"', () => {
  const { spawnSync } = require('node:child_process');
  const dir = tmp(); const auth = createAuth({ dataDir: dir });
  const a = auth.pair(auth.newPairing().code, 'Pixel 9', cnValue()); const b = auth.pair(auth.newPairing().code, 'Stranger', cnValue());
  const run = (...args) => { const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'server', 'cli.js'), ...args], { env: { ...process.env, TM_DATA: dir }, encoding: 'utf8', windowsHide: true }); return r.stdout + r.stderr; };
  const out = run('devices');
  assert.match(out, new RegExp(a.deviceId + '  Pixel 9  WAITING for you: check code ' + auth.pending().find((p) => p.id === a.deviceId).check.replace(' ', ' ')));
  assert.ok(!out.includes(a.key) && !out.includes(a.sn), 'no key or secret value is printed');
  assert.match(run('devices', 'confirm', a.deviceId), /Trusted Pixel 9/);
  assert.match(run('devices', 'confirm', a.deviceId), /No phone is waiting/);
  assert.match(run('devices', 'remove', b.deviceId), /Removed Stranger/);
  assert.deepEqual(auth.devices().map((d) => d.name), ['Pixel 9']); assert.deepEqual(auth.pending(), []);
  // `pair` without a keyboard does not wait: it prints the code and says what to run
  const p = run('pair'); assert.match(p, /Pairing code: [A-Z2-9]{4}-[A-Z2-9]{4}/); assert.match(p, /devices confirm/);
});
