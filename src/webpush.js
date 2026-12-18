// Web Push to a closed phone app (Dec 18, 2026), written with Node's own crypto (no npm package).
// - VAPID keys (RFC 8292): a P-256 pair made once and kept in the data folder (push-vapid.json, owner only). The private
//   half never leaves that file; the public half goes to the phone so it can subscribe.
// - The message (RFC 8291, "aes128gcm" content coding of RFC 8188): encrypted for the one phone that subscribed, with a
//   fresh key pair and salt every time. The push service (Google, Apple, Mozilla, Microsoft) only carries the bytes.
// - Subscriptions: push-subs.json, one per paired device. A subscription the push service says is gone (404, 410) is
//   removed. The endpoint a phone gives is only ever called when it is https on a known push service (a paired phone
//   must not be able to make the server call any address it likes); tests set TM_PUSH_ALLOW_LOOPBACK=1 for a stand-in
//   on 127.0.0.1.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s || ''), 'base64url');
const RECORD_SIZE = 4096;
const MAX_PAYLOAD = 3993; // 4096 - header (86) - padding byte - tag (16), what one record holds

let SUBJECT = 'https://github.com/TasmeerJamali/tasmeer-multi';
try { const r = require('../package.json').repository; const u = String((r && r.url) || r || '').replace(/^git\+/, '').replace(/\.git$/, ''); if (/^https:\/\//.test(u)) SUBJECT = u; } catch { /* keep */ }

// ---------- RFC 8291: encrypt one message for one subscription ----------
// sub: { keys: { p256dh, auth } } (base64url, as the browser gives them). Test overrides: asPrivate (raw 32 bytes), salt (16).
function encrypt(payload, sub, { asPrivate, salt } = {}) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  if (body.length > MAX_PAYLOAD) throw new Error('push message too long');
  const uaPublic = unb64u(sub && sub.keys && sub.keys.p256dh); const authSecret = unb64u(sub && sub.keys && sub.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length !== 16) throw new Error('bad push subscription keys');
  const ecdh = crypto.createECDH('prime256v1');
  if (asPrivate) ecdh.setPrivateKey(Buffer.from(asPrivate)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(); // 65 bytes, uncompressed
  const secret = ecdh.computeSecret(uaPublic);
  const s = salt ? Buffer.from(salt) : crypto.randomBytes(16);
  const hkdf = (ikm, sa, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, sa, info, len));
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hkdf(secret, authSecret, keyInfo, 32);
  const cek = hkdf(ikm, s, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, s, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const record = Buffer.concat([cipher.update(Buffer.concat([body, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]); // 0x02: the last record
  const head = Buffer.alloc(21); s.copy(head, 0); head.writeUInt32BE(RECORD_SIZE, 16); head[20] = asPublic.length;
  return Buffer.concat([head, asPublic, record]);
}

// the same message opened by the phone (tests, and a check that what we send can be read)
function decrypt(message, uaPrivate, uaPublic, authSecret) {
  const m = Buffer.from(message); const salt = m.subarray(0, 16); const idlen = m[20]; const asPublic = m.subarray(21, 21 + idlen);
  const record = m.subarray(21 + idlen);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(Buffer.from(uaPrivate));
  const secret = ecdh.computeSecret(asPublic);
  const hkdf = (ikm, sa, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, sa, info, len));
  const ikm = hkdf(secret, Buffer.from(authSecret), Buffer.concat([Buffer.from('WebPush: info\0'), Buffer.from(uaPublic), asPublic]), 32);
  const cek = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(record.subarray(record.length - 16));
  const plain = Buffer.concat([d.update(record.subarray(0, record.length - 16)), d.final()]);
  let end = plain.length; while (end > 0 && plain[end - 1] === 0) end -= 1; // padding zeros, then the 0x02 delimiter
  return plain.subarray(0, end - 1);
}

// ---------- RFC 8292: the VAPID header ----------
function makeKeys() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  return { d: jwk.d, x: jwk.x, y: jwk.y };
}
const publicRaw = (k) => Buffer.concat([Buffer.from([4]), unb64u(k.x), unb64u(k.y)]);
function vapidHeader(keys, endpoint, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const part = (o) => b64u(JSON.stringify(o));
  const input = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: SUBJECT });
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: keys.d, x: keys.x, y: keys.y }, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${input}.${b64u(sig)}, k=${b64u(publicRaw(keys))}`;
}
function verifyVapid(header, publicKey) { // for tests: does the header check out against the public key
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(String(header));
  if (!m || m[4] !== publicKey) return null;
  const raw = unb64u(publicKey);
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) }, format: 'jwk' });
  const ok = crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, unb64u(m[3]));
  return ok ? JSON.parse(unb64u(m[2]).toString('utf8')) : null;
}

// ---------- which endpoints may be called ----------
const PUSH_HOSTS = ['googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com'];
function endpointOk(endpoint) {
  let u; try { u = new URL(String(endpoint)); } catch { return false; }
  if (u.username || u.password || String(endpoint).length > 1000) return false;
  if (process.env.TM_PUSH_ALLOW_LOOPBACK === '1' && u.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(u.hostname)) return true;
  if (u.protocol !== 'https:' || (u.port && u.port !== '443')) return false;
  const h = u.hostname.toLowerCase();
  return PUSH_HOSTS.some((d) => h === d || h.endsWith('.' + d));
}
function cleanSub(s) {
  const keys = s && s.keys;
  if (!s || typeof s.endpoint !== 'string' || !endpointOk(s.endpoint) || !keys || unb64u(keys.p256dh).length !== 65 || unb64u(keys.auth).length !== 16) return null;
  return { endpoint: s.endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) } };
}

// ---------- the store and the sender ----------
function writePrivate(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch { /* Windows */ }
  fs.renameSync(tmp, file);
}
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

function createPush({ dataDir, log = () => {}, timeoutMs = 10000 }) {
  const keyFile = path.join(dataDir, 'push-vapid.json'); const subFile = path.join(dataDir, 'push-subs.json');
  let keys = readJson(keyFile, null);
  if (!keys || !keys.d || !keys.x || !keys.y) { fs.mkdirSync(dataDir, { recursive: true }); keys = makeKeys(); writePrivate(keyFile, keys); } // once
  const subs = () => { const l = readJson(subFile, []); return Array.isArray(l) ? l : []; };
  const publicKey = () => b64u(publicRaw(keys));

  function subscribe(deviceId, sub) {
    const ok = cleanSub(sub); if (!ok) return { error: 'That push address is not one this server can use.' };
    writePrivate(subFile, [...subs().filter((s) => s.deviceId !== deviceId), { deviceId, ...ok, at: Date.now() }]);
    return { ok: true };
  }
  function unsubscribe(deviceId) { const l = subs(); if (l.some((s) => s.deviceId === deviceId)) writePrivate(subFile, l.filter((s) => s.deviceId !== deviceId)); }
  const has = (deviceId) => subs().some((s) => s.deviceId === deviceId);

  // one push to one subscription: 'sent', 'gone' (removed) or 'failed'
  async function sendTo(s, message) {
    let res;
    try {
      res = await fetch(s.endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { Authorization: vapidHeader(keys, s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'normal' },
        body: encrypt(JSON.stringify(message), s),
      });
    } catch (e) { log('push failed: ' + (e && e.name === 'TimeoutError' ? 'no answer' : String(e && e.message || e).slice(0, 100))); return 'failed'; }
    if (res.status === 404 || res.status === 410) { unsubscribe(s.deviceId); return 'gone'; }
    if (!res.ok) { log('push refused: ' + res.status); return 'failed'; }
    return 'sent';
  }
  // message: { title, body, key } to every device that subscribed (or the ones in `only`)
  async function send(message, only) {
    const out = [];
    for (const s of subs()) { if (only && !only.includes(s.deviceId)) continue; out.push([s.deviceId, await sendTo(s, message)]); }
    return out;
  }
  return { publicKey, subscribe, unsubscribe, has, send, count: () => subs().length };
}

module.exports = { encrypt, decrypt, vapidHeader, verifyVapid, makeKeys, publicRaw, endpointOk, cleanSub, createPush, MAX_PAYLOAD };
