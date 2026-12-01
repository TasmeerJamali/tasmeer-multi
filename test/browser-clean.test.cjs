// The cleaner for what a chat reads from a page's console, requests and (later) JavaScript answers (Dec 2, 2026):
// anything that looks like a secret becomes [hidden] before it leaves the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, cleanUrl } = require('../src/extension/clean.js');

test('bearer tokens, JWTs, API keys and private keys are hidden', () => {
  assert.equal(cleanText('Authorization: Bearer abc.DEF-123_xyz=='), 'Authorization: Bearer [hidden]');
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  assert.equal(cleanText(`got ${jwt} back`), 'got [hidden] back');
  for (const k of ['sk-abcdefghijklmnopqrstuv123', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789', 'xoxb-1234567890-abcdefghij', 'AKIAABCDEFGHIJKLMNOP', 'github_pat_11ABCDEFG0abcdefghijkl_mnopqrstuvwxyz']) {
    assert.equal(cleanText(`key ${k} end`), 'key [hidden] end', k);
  }
  assert.equal(cleanText('x -----BEGIN RSA PRIVATE KEY-----\nMIIabc\ndef\n-----END RSA PRIVATE KEY----- y'), 'x [hidden] y');
  assert.equal(cleanText('-----BEGIN PRIVATE KEY-----\nMIIabc cut off'), '[hidden]');
  assert.equal(cleanText('api_key=0123456789abcdefghij and password: "correcthorsebatterystaple"'), 'api_key=[hidden] and password: "[hidden]"');
  assert.equal(cleanText('GET https://x.test/api?token=abc123secret&page=2 failed'), 'GET https://x.test/api?token=[hidden]&page=2 failed');
});

test('secret-looking query values are hidden and others kept', () => {
  assert.equal(cleanUrl('/api?token=abc&page=2'), '/api?token=[hidden]&page=2');
  assert.equal(cleanUrl('https://x.test/a?Key=1&secret=2&password=3&auth=4&code=5&sig=6&q=ok#top'), 'https://x.test/a?Key=[hidden]&secret=[hidden]&password=[hidden]&auth=[hidden]&code=[hidden]&sig=[hidden]&q=ok#top');
  assert.equal(cleanUrl('https://x.test/cb#access_token=zzz&state=1'), 'https://x.test/cb#access_token=[hidden]&state=1');
  assert.equal(cleanUrl('https://user:pw@x.test/a'), 'https://[hidden]@x.test/a');
  assert.equal(cleanUrl('https://x.test/a?keyword=shoes&promo=1'), 'https://x.test/a?keyword=shoes&promo=1');
});

test("the page's own secret values are hidden", () => {
  assert.equal(cleanText('pw is hunter2pw today, again hunter2pw', ['hunter2pw']), 'pw is [hidden] today, again [hidden]');
  assert.equal(cleanText('a.b (c) [d]', ['a.b', '(c)', '[d]']), '[hidden] [hidden] [hidden]');
  assert.equal(cleanText('keep it', ['', null, undefined, 'ab']), 'keep it', 'empty and one- or two-character values are left alone');
});

test('ordinary text is untouched', () => {
  const t = 'Boom 42 at https://x.test/orders?page=2&sort=name (main.js:10) the key idea, a token of thanks';
  assert.equal(cleanText(t), t);
  assert.equal(cleanText(''), '');
  assert.equal(cleanText(undefined), '');
  assert.equal(cleanUrl('https://x.test/orders?page=2'), 'https://x.test/orders?page=2');
});

test('camelCase and joined query keys are hidden, ordinary ones kept', () => {
  const hid = (k) => cleanUrl(`/a?${k}=v1&page=2`) === `/a?${k}=[hidden]&page=2`;
  for (const k of ['apiKey', 'accessToken', 'clientSecret', 'authToken', 'sessionKey', 'apikey', 'sessionkey', 'API_KEY', 'X-Auth-Token', 'userPassword', 'smsCode', 'Sig']) assert.ok(hid(k), k);
  assert.equal(cleanUrl('/a?page=2&keyword=shoes&sort=name&q=1'), '/a?page=2&keyword=shoes&sort=name&q=1');
  assert.equal(cleanUrl('/a?apiKey=x'), '/a?apiKey=[hidden]', 'whatever the value\'s length');
});
