// Web Push (Dec 18, 2026): the encryption against RFC 8291's published example (appendix A), the VAPID header, the
// endpoint rules, and the sending against a stand-in push service on 127.0.0.1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

process.env.TM_PUSH_ALLOW_LOOPBACK = '1';
const wp = require('../src/webpush');
const u = (s) => Buffer.from(s, 'base64url');

// RFC 8291, appendix A: the plaintext, both key pairs, the auth secret, the salt and the message on the wire
const V = {
  plain: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

test('encrypting gives exactly the message RFC 8291 publishes', () => {
  const out = wp.encrypt(V.plain, { keys: { p256dh: V.uaPublic, auth: V.auth } }, { asPrivate: u(V.asPrivate), salt: u(V.salt) });
  assert.equal(out.toString('base64url'), V.body);
});

test('the phone side opens the published message back to the text', () => {
  assert.equal(wp.decrypt(u(V.body), u(V.uaPrivate), u(V.uaPublic), u(V.auth)).toString(), V.plain);
});

test('every message gets a new key pair and salt, and a wrong auth secret cannot open it', () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
  const sub = { keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
  const a = wp.encrypt('hello', sub); const b = wp.encrypt('hello', sub);
  assert.notDeepEqual(a, b);
  assert.equal(wp.decrypt(a, ua.getPrivateKey(), ua.getPublicKey(), auth).toString(), 'hello');
  assert.throws(() => wp.decrypt(a, ua.getPrivateKey(), ua.getPublicKey(), crypto.randomBytes(16)));
});

test('encrypt refuses a message that does not fit one record and keys that are not a subscription', () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const sub = { keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
  assert.throws(() => wp.encrypt('x'.repeat(wp.MAX_PAYLOAD + 1), sub), /too long/);
  assert.equal(wp.encrypt('x'.repeat(wp.MAX_PAYLOAD), sub).length, 4096, 'a full message is exactly one 4096-byte record with its header');
  assert.throws(() => wp.encrypt('hi', { keys: { p256dh: 'AAAA', auth: 'AAAA' } }), /bad push subscription/);
});

test('the VAPID header is a signed ES256 token for the push service, valid under a day', () => {
  const keys = wp.makeKeys(); const pub = wp.publicRaw(keys).toString('base64url');
  const h = wp.vapidHeader(keys, 'https://fcm.googleapis.com/fcm/send/abc', 1_800_000_000_000);
  const claims = wp.verifyVapid(h, pub);
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.equal(claims.exp, 1_800_000_000 + 12 * 3600);
  assert.match(claims.sub, /^https:\/\//);
  assert.equal(wp.verifyVapid(h.replace(/t=\w/, 't=x'), pub), null, 'a changed token fails');
  assert.equal(wp.verifyVapid(h, wp.publicRaw(wp.makeKeys()).toString('base64url')), null, 'another key fails');
});

test('only https on a known push service is called (loopback only for tests)', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x', 'http://127.0.0.1:5555/p']) assert.equal(wp.endpointOk(ok), true, ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com.evil.example/x', 'https://user:pw@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'ftp://fcm.googleapis.com/x', 'not a url', 'http://10.0.0.5/x', 'http://localhost@evil.example/x']) assert.equal(wp.endpointOk(bad), false, bad);
  const saved = process.env.TM_PUSH_ALLOW_LOOPBACK; process.env.TM_PUSH_ALLOW_LOOPBACK = '0';
  assert.equal(wp.endpointOk('http://127.0.0.1:5555/p'), false, 'loopback is for tests only');
  process.env.TM_PUSH_ALLOW_LOOPBACK = saved;
});

function standIn(handler) {
  return new Promise((resolve) => {
    const calls = [];
    const srv = http.createServer((req, res) => {
      const chunks = []; req.on('data', (d) => chunks.push(d));
      req.on('end', () => { const c = { url: req.url, headers: req.headers, body: Buffer.concat(chunks) }; calls.push(c); const code = handler(c, calls.length); res.writeHead(code); res.end(); });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${srv.address().port}`, calls, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) }));
  });
}
const phone = () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
  return { ua, auth, keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
};
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-push-'));

test('the VAPID keys are made once, kept owner-only, and the same after a restart', () => {
  const dir = tmpDir();
  const a = wp.createPush({ dataDir: dir }); const b = wp.createPush({ dataDir: dir });
  assert.equal(a.publicKey(), b.publicKey());
  assert.equal(u(a.publicKey()).length, 65);
  const f = path.join(dir, 'push-vapid.json'); assert.ok(fs.existsSync(f));
  if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o077, 0);
});

test('a push goes to the stand-in service encrypted, signed, and the phone can read it', async () => {
  const dir = tmpDir(); const push = wp.createPush({ dataDir: dir }); const p = phone();
  const svc = await standIn(() => 201);
  try {
    assert.deepEqual(push.subscribe('dev1', { endpoint: svc.url + '/push/abc', keys: p.keys }), { ok: true });
    const r = await push.send({ title: 'Garden shed', body: 'Finished.', key: 'claude:1' });
    assert.deepEqual(r, [['dev1', 'sent']]);
    const c = svc.calls[0];
    assert.equal(c.url, '/push/abc'); assert.equal(c.headers['content-encoding'], 'aes128gcm'); assert.ok(Number(c.headers.ttl) > 0);
    assert.ok(wp.verifyVapid(c.headers.authorization, push.publicKey()), 'signed with this server\'s key');
    assert.deepEqual(JSON.parse(wp.decrypt(c.body, p.ua.getPrivateKey(), p.ua.getPublicKey(), p.auth).toString()), { title: 'Garden shed', body: 'Finished.', key: 'claude:1' });
    assert.ok(!c.body.toString('latin1').includes('Garden shed'), 'the text is not readable on the wire');
  } finally { await svc.close(); }
});

test('a subscription the push service calls gone (404 or 410) is removed; other failures keep it', async () => {
  const dir = tmpDir(); const push = wp.createPush({ dataDir: dir }); const p = phone();
  const codes = [410, 404, 500, 201]; const svc = await standIn((_c, n) => codes[n - 1]);
  try {
    for (const want of ['gone', 'gone', 'failed', 'sent']) {
      push.subscribe('dev1', { endpoint: svc.url + '/x', keys: p.keys });
      const r = await push.send({ title: 't', body: 'b' });
      assert.equal(r[0][1], want);
      assert.equal(push.has('dev1'), want !== 'gone', want);
    }
  } finally { await svc.close(); }
});

test('a subscription for an address the server must not call is refused, and one device keeps one subscription', () => {
  const push = wp.createPush({ dataDir: tmpDir() }); const p = phone();
  assert.match(push.subscribe('d', { endpoint: 'https://169.254.169.254/latest/meta-data', keys: p.keys }).error, /not one this server can use/);
  assert.match(push.subscribe('d', { endpoint: 'http://fcm.googleapis.com/x', keys: p.keys }).error, /not one/);
  assert.match(push.subscribe('d', { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'AA', auth: 'AA' } }).error, /not one/);
  push.subscribe('d', { endpoint: 'https://fcm.googleapis.com/x', keys: p.keys }); push.subscribe('d', { endpoint: 'https://fcm.googleapis.com/y', keys: p.keys });
  assert.equal(push.count(), 1);
});

test('a push service that never answers does not hang the sender, and a redirect is not followed', async () => {
  const p = phone();
  const push = wp.createPush({ dataDir: tmpDir(), timeoutMs: 300 });
  const hang = http.createServer(() => {}); await new Promise((r) => hang.listen(0, '127.0.0.1', r));
  push.subscribe('d', { endpoint: `http://127.0.0.1:${hang.address().port}/x`, keys: p.keys });
  assert.equal((await push.send({ title: 't' }))[0][1], 'failed');
  hang.closeAllConnections(); hang.close();
  const redir = http.createServer((_q, res) => { res.writeHead(302, { Location: 'http://169.254.169.254/' }); res.end(); }); await new Promise((r) => redir.listen(0, '127.0.0.1', r));
  push.subscribe('d', { endpoint: `http://127.0.0.1:${redir.address().port}/x`, keys: p.keys });
  assert.equal((await push.send({ title: 't' }))[0][1], 'failed');
  redir.closeAllConnections(); redir.close();
});
