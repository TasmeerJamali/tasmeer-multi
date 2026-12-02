// Pairing and device keys (Dec 3, 2026). A one-time code from the server's own terminal pairs a device, which
// gets a key it keeps; each later connection proves the key by signing a fresh challenge, so the key never travels
// again. Wrong codes and wrong signatures are limited. A clock is passed in, so the timings are exact.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createAuth } = require('../server/auth.js');

const MIN = 60e3;
function setup() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-auth-'));
  const clock = { t: Date.UTC(2026, 11, 3, 10, 0, 0) };
  const auth = createAuth({ dataDir, now: () => clock.t });
  return { dataDir, clock, auth };
}
const sign = (key, nonce, id) => crypto.createHmac('sha256', Buffer.from(key, 'base64url')).update('tm-auth-1\n' + nonce + '\n' + id).digest('base64url');

test('a pairing code has 8 letters and digits that cannot be confused, shown as XXXX-XXXX', () => {
  const { auth } = setup();
  for (let i = 0; i < 20; i += 1) assert.match(auth.newPairing().code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test('pairs once with the right code (any case, with or without the dash)', () => {
  const { auth } = setup();
  const { code } = auth.newPairing();
  const r = auth.pair(code.toLowerCase().replace('-', ''), '  Pixel 9   Pro  ');
  assert.match(r.deviceId, /^[0-9a-f]{12}$/);
  assert.equal(Buffer.from(r.key, 'base64url').length, 32);
  assert.deepEqual(auth.devices().map((d) => d.name), ['Pixel 9 Pro']);
  assert.deepEqual(auth.pair(code, 'second try'), { error: 'wrong' }, 'the code works once');
});

test('a new code replaces the one before', () => {
  const { auth } = setup();
  const first = auth.newPairing().code; auth.newPairing();
  assert.deepEqual(auth.pair(first, 'x'), { error: 'wrong' });
});

test('a code expires after 10 minutes', () => {
  const { auth, clock } = setup();
  const { code } = auth.newPairing();
  clock.t += 10 * MIN + 1;
  assert.deepEqual(auth.pair(code, 'late'), { error: 'expired' });
});

test('five wrong codes lock pairing for 15 minutes, then it works again', () => {
  const { auth, clock } = setup();
  const { code } = auth.newPairing();
  for (let i = 0; i < 5; i += 1) assert.deepEqual(auth.pair('AAAA-AAAA', 'guess'), { error: 'wrong' });
  assert.deepEqual(auth.pair(code, 'right but locked'), { error: 'locked' });
  clock.t += 15 * MIN + 1;
  const fresh = auth.newPairing().code;
  assert.ok(auth.pair(fresh, 'after the lock').deviceId);
});

test('verify accepts the right signature', () => {
  const { auth } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  const nonce = auth.challenge();
  assert.equal(Buffer.from(nonce, 'base64url').length, 32);
  assert.equal(auth.verify(d.deviceId, nonce, sign(d.key, nonce, d.deviceId)), true);
});

test('a wrong signature, a reused nonce, an old nonce and an unknown device are refused', () => {
  const { auth, clock } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  const n1 = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n1, sign('A'.repeat(43), n1, d.deviceId)), false, 'wrong key');
  const n2 = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n2, sign(d.key, n2, d.deviceId)), true);
  assert.equal(auth.verify(d.deviceId, n2, sign(d.key, n2, d.deviceId)), false, 'a nonce works once');
  const n3 = auth.challenge(); clock.t += 31e3;
  assert.equal(auth.verify(d.deviceId, n3, sign(d.key, n3, d.deviceId)), false, 'a nonce lasts 30 s');
  const n4 = auth.challenge();
  assert.equal(auth.verify('0123456789ab', n4, sign(d.key, n4, '0123456789ab')), false, 'unknown device');
  assert.equal(auth.verify(d.deviceId, 'made-up-nonce', sign(d.key, 'made-up-nonce', d.deviceId)), false, 'a nonce it never gave');
});

test('twenty failures shut verify for 60 s', () => {
  const { auth, clock } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  for (let i = 0; i < 20; i += 1) { const n = auth.challenge(); auth.verify(d.deviceId, n, 'bad'); }
  let n = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n, sign(d.key, n, d.deviceId)), false, 'shut even for the right key');
  clock.t += 60e3 + 1;
  n = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n, sign(d.key, n, d.deviceId)), true);
});

test('a removed device is refused and onRemoved fires', () => {
  const { auth } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  const gone = []; auth.onRemoved((id) => gone.push(id));
  assert.equal(auth.remove(d.deviceId), true);
  assert.deepEqual(gone, [d.deviceId]);
  const n = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n, sign(d.key, n, d.deviceId)), false);
  assert.equal(auth.remove(d.deviceId), false);
});

test('a device removed in the file by the command line is refused too', () => {
  const { auth, dataDir } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  fs.writeFileSync(path.join(dataDir, 'devices.json'), '[]');
  const n = auth.challenge();
  assert.equal(auth.verify(d.deviceId, n, sign(d.key, n, d.deviceId)), false);
});

test('devices() never shows a key, and touch() records when it was last used', () => {
  const { auth, clock } = setup();
  const d = auth.pair(auth.newPairing().code, 'phone');
  clock.t += 5 * MIN; auth.touch(d.deviceId);
  const [dev] = auth.devices();
  assert.deepEqual(Object.keys(dev).sort(), ['id', 'lastSeen', 'name', 'pairedAt']);
  assert.equal(dev.lastSeen, clock.t);
  assert.ok(!JSON.stringify(auth.devices()).includes(d.key));
});

test('the files hold no code, only its hash, and only the owner can read them', { skip: process.platform === 'win32' && 'file modes are POSIX' }, () => {
  const { auth, dataDir } = setup();
  const { code } = auth.newPairing();
  const pf = path.join(dataDir, 'pairing.json');
  assert.ok(!fs.readFileSync(pf, 'utf8').includes(code.replace('-', '')));
  assert.equal(fs.statSync(pf).mode & 0o777, 0o600);
  auth.pair(code, 'phone');
  assert.equal(fs.statSync(path.join(dataDir, 'devices.json')).mode & 0o777, 0o600);
});
