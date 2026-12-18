// Pairing and device keys (Dec 3, 2026).
// - Pairing: the server's own terminal makes a one-time code (`tasmeer-multi-server pair`): 8 letters and digits
//   that cannot be confused (no 0/O, 1/I/L), valid 10 minutes, kept only as a hash. The device sends it once over
//   HTTPS and gets an id and a 32-byte key, which it keeps.
// - Each connection: the server sends a fresh challenge (32 random bytes, valid 30 s, usable once) and the device
//   answers HMAC-SHA256(key, "tm-auth-1\n" + nonce + "\n" + deviceId). The key itself never travels again.
// - Limits: 5 wrong codes in 15 minutes lock pairing for 15 minutes; 20 failed proofs in 15 minutes shut every
//   proof for 60 s.
// - Pairing check (Dec 18, 2026, from Happy): a phone that sends a random value of its own with the code is not trusted yet.
//   The server adds its own random value; both sides derive the same 6 digits from the two values. The phone shows them,
//   the server's terminal shows them, and the phone is trusted only after the person confirms on the server that they match
//   (`tasmeer-multi-server pair` asks; `devices confirm <id>` does it later). Unconfirmed in 5 minutes: gone.
// - Files in dataDir, readable by the owner only (0600): pairing.json { codeHash, expires } and devices.json
//   [{ id, name, key, pairedAt, lastSeen }]. devices.json is read again on every proof, so a device removed by
//   `tasmeer-multi-server devices remove` is refused at once.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_MS = 10 * 60e3;
const NONCE_MS = 30e3;
const WINDOW_MS = 15 * 60e3;
const PAIR_TRIES = 5; const PAIR_LOCK_MS = 15 * 60e3;
const PROOF_TRIES = 20; const PROOF_LOCK_MS = 60e3;
const PENDING_MS = 5 * 60e3; const PENDING_MAX = 3;
const CN_RE = /^[A-Za-z0-9_-]{16,64}$/;

// the 6 digits both sides show: from the phone's value and the server's value, nothing else
function checkCode(cn, sn) {
  const h = crypto.createHash('sha256').update('tm-pair-check-1\n' + cn + '\n' + sn).digest();
  const n = String(h.readUInt32BE(0) % 1000000).padStart(6, '0');
  return n.slice(0, 3) + ' ' + n.slice(3);
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const tidy = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function writePrivate(file, data) { // whole file at once, owner-only
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch { /* Windows */ }
  fs.renameSync(tmp, file);
}
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }

function createAuth({ dataDir, now = Date.now }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const pairingFile = path.join(dataDir, 'pairing.json');
  const devicesFile = path.join(dataDir, 'devices.json');
  const nonces = new Map(); // nonce -> expiry
  let pairFails = []; let pairLockedUntil = 0;
  let proofFails = []; let proofShutUntil = 0;
  const removedFns = [];
  const devicesNow = () => { const d = readJson(devicesFile, []); return Array.isArray(d) ? d.filter((x) => !(x.pending && x.pendingUntil < now())) : []; }; // an unconfirmed phone past its 5 minutes is gone
  const recent = (list) => list.filter((t) => now() - t < WINDOW_MS);

  function newPairing() {
    let raw = '';
    for (const b of crypto.randomBytes(8)) raw += ALPHABET[b % ALPHABET.length];
    writePrivate(pairingFile, { codeHash: sha(raw), expires: now() + CODE_MS });
    return { code: raw.slice(0, 4) + '-' + raw.slice(4) };
  }

  function pair(code, name, cn) {
    if (now() < pairLockedUntil) return { error: 'locked' };
    const p = readJson(pairingFile, null);
    const given = tidy(code);
    const right = p && p.codeHash && given.length === 8 && crypto.timingSafeEqual(Buffer.from(sha(given)), Buffer.from(String(p.codeHash)));
    if (!right) {
      pairFails = recent([...pairFails, now()]);
      if (pairFails.length >= PAIR_TRIES) { pairLockedUntil = now() + PAIR_LOCK_MS; pairFails = []; }
      return { error: 'wrong' };
    }
    if (cn !== undefined && cn !== null && !(typeof cn === 'string' && CN_RE.test(cn))) return { error: 'bad' }; // a value that is not one: no pairing, the code stays valid
    const checked = typeof cn === 'string'; // a phone that sends its own value gets the check
    if (checked && devicesNow().filter((d) => d.pending).length >= PENDING_MAX) return { error: 'busy' }; // the code stays valid
    try { fs.unlinkSync(pairingFile); } catch { /* gone already */ } // a code works once
    if (now() > p.expires) return { error: 'expired' };
    const device = {
      id: crypto.randomBytes(6).toString('hex'),
      name: String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Device',
      key: crypto.randomBytes(32).toString('base64url'),
      pairedAt: now(), lastSeen: now(),
    };
    if (checked) Object.assign(device, { pending: true, pendingUntil: now() + PENDING_MS, cn, sn: crypto.randomBytes(16).toString('base64url') });
    writePrivate(devicesFile, [...devicesNow(), device]);
    return checked ? { deviceId: device.id, key: device.key, pending: true, sn: device.sn } : { deviceId: device.id, key: device.key };
  }

  function challenge() {
    for (const [n, exp] of nonces) if (exp < now()) nonces.delete(n);
    const nonce = crypto.randomBytes(32).toString('base64url');
    nonces.set(nonce, now() + NONCE_MS);
    return nonce;
  }

  // 'ok', or why not: 'locked' (too many failed proofs: try later), 'stale' (the challenge expired or was never
  // given: try again), 'unknown' (no such device: removed or never paired), 'bad' (the key does not match).
  // Only 'unknown' and 'bad' mean the device's key is no good; the others must never unpair a device.
  function check(deviceId, nonce, sig) {
    const exp = nonces.get(String(nonce));
    nonces.delete(String(nonce)); // usable once, whatever the answer
    if (now() < proofShutUntil) return 'locked';
    const dev = devicesNow().find((d) => d.id === deviceId);
    let why = 'ok';
    if (!exp || exp < now()) why = 'stale';
    else if (!dev) why = 'unknown';
    else {
      const want = crypto.createHmac('sha256', Buffer.from(dev.key, 'base64url')).update('tm-auth-1\n' + nonce + '\n' + deviceId).digest();
      let got = null; try { got = typeof sig === 'string' ? Buffer.from(sig, 'base64url') : null; } catch { got = null; }
      if (!got || got.length !== want.length || !crypto.timingSafeEqual(got, want)) why = 'bad';
      else if (dev.pending) return 'pending'; // the right key, but the person has not confirmed the check code yet: not a failure
    }
    if (why !== 'ok') {
      proofFails = recent([...proofFails, now()]);
      if (proofFails.length >= PROOF_TRIES) { proofShutUntil = now() + PROOF_LOCK_MS; proofFails = []; }
    }
    return why;
  }
  const verify = (deviceId, nonce, sig) => check(deviceId, nonce, sig) === 'ok';

  function touch(deviceId) {
    const list = devicesNow(); const d = list.find((x) => x.id === deviceId); if (!d) return;
    d.lastSeen = now(); writePrivate(devicesFile, list);
  }
  const devices = () => devicesNow().filter((d) => !d.pending).map(({ id, name, pairedAt, lastSeen }) => ({ id, name, pairedAt, lastSeen }));
  function remove(deviceId) {
    const list = devicesNow(); if (!list.some((d) => d.id === deviceId)) return false;
    writePrivate(devicesFile, list.filter((d) => d.id !== deviceId));
    for (const fn of removedFns) { try { fn(deviceId); } catch { /* a listener's own problem */ } }
    return true;
  }
  // phones waiting for the person's yes, with the digits to compare
  const pending = () => devicesNow().filter((d) => d.pending).map((d) => ({ id: d.id, name: d.name, check: checkCode(d.cn, d.sn), until: d.pendingUntil }));
  function confirm(deviceId) {
    const list = devicesNow(); const d = list.find((x) => x.id === deviceId && x.pending); if (!d) return false;
    delete d.pending; delete d.pendingUntil; delete d.cn; delete d.sn; d.pairedAt = now(); writePrivate(devicesFile, list); return true;
  }
  const has = (deviceId) => devicesNow().some((d) => d.id === deviceId);
  const onRemoved = (fn) => { removedFns.push(fn); };

  return { newPairing, pair, challenge, check, verify, touch, devices, pending, confirm, remove, has, onRemoved };
}

module.exports = { createAuth, ALPHABET, checkCode };
