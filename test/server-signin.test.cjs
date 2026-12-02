// Signing an account in from the phone (Dec 3, 2026): the server runs the CLI's own login over plain pipes (the
// spike showed every CLI shows its link and takes a paste that way) and passes on only the link, the device code
// and how far it got. Real CLI output (sanitized, from the spike) feeds the parser; a made-up CLI stands in for the
// login itself, so nobody signs in to anything here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseLogin, createSignIns } = require('../server/signin.js');

const FIX = path.join(__dirname, 'fixtures', 'signin');
const FAKE = path.join(__dirname, 'fixtures', 'fake-login.cjs');
const read = (k) => fs.readFileSync(path.join(FIX, k + '.txt'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(50); } }

test("parseLogin finds the link and the code in each CLI's real output", () => {
  const c = parseLogin('claude', read('claude'));
  assert.equal(new URL(c.url).host, 'claude.ai'); assert.equal(new URL(c.url).pathname, '/oauth/authorize'); assert.equal(c.wantsPaste, true);
  const x = parseLogin('codex', read('codex'));
  assert.equal(x.url, 'https://auth.openai.com/codex/device'); assert.equal(x.code, 'ABCD-EFGH'); assert.ok(!x.wantsPaste);
  const g = parseLogin('gh', read('gh'));
  assert.equal(g.url, 'https://github.com/login/device'); assert.equal(g.code, 'ABCD-EFGH');
});

test('parseLogin drops links to any other place', () => {
  assert.equal(parseLogin('claude', 'visit: https://claude.ai.evil.example/oauth/authorize?x=1\nPaste code here if prompted >').url, undefined);
  assert.equal(parseLogin('codex', 'https://evil.example/codex/device\n   WXYZ-1234').url, undefined);
  assert.equal(parseLogin('gh', 'Open this URL: https://github.com/attacker/repo  code: ABCD-EFGH').url, undefined);
});

function setup(extraEnv = {}, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-signin-'));
  const loginFile = path.join(dir, 'acct', '.credentials.json');
  const emitted = [];
  const signins = createSignIns({
    emit: (u) => emitted.push(u),
    command: (kind) => ({ cmd: process.execPath, args: [FAKE], env: { ...process.env, FAKE_LOGIN_FIXTURE: path.join(FIX, kind + '.txt'), FAKE_LOGIN_FILE: loginFile, ...extraEnv } }),
    loginFile: () => loginFile,
    timeoutMs: opts.timeoutMs,
  });
  return { dir, loginFile, emitted, signins };
}
const steps = (emitted) => emitted.map((u) => u.step);

test('a pasted code reaches the CLI and the account turns signed in', async () => {
  const { emitted, signins, loginFile } = setup({ FAKE_LOGIN_PASTE: '1' });
  const flow = signins.start({ kind: 'claude', account: { id: 'acct-2', engine: 'claude', name: 'Second' }, label: 'Second' });
  const link = await until(() => emitted.find((u) => u.step === 'link' && u.paste), 5000, 'the link');
  assert.equal(link.flow, flow); assert.equal(new URL(link.url).host, 'claude.ai');
  assert.equal(signins.code(flow, '  GOOD#STATE  '), true);
  await until(() => emitted.find((u) => u.step === 'done'), 5000, 'done');
  assert.ok(fs.existsSync(loginFile));
});

test("a wrong code shows the CLI's error, and a new flow can start again", async () => {
  const { emitted, signins } = setup({ FAKE_LOGIN_PASTE: '1' });
  const acct = { id: 'acct-2', engine: 'claude', name: 'Second' };
  const flow = signins.start({ kind: 'claude', account: acct });
  await until(() => emitted.find((u) => u.step === 'link'), 5000, 'the link');
  signins.code(flow, 'NOT#RIGHT');
  const e = await until(() => emitted.find((u) => u.step === 'error'), 5000, 'the error');
  assert.match(e.message, /wasn't accepted/);
  const again = signins.start({ kind: 'claude', account: acct });
  assert.notEqual(again, flow);
  await until(() => emitted.filter((u) => u.step === 'link').length === 2, 5000, 'a second link');
  signins.cancel(again);
});

test('a pasted code must look like a code', async () => {
  const { emitted, signins } = setup({ FAKE_LOGIN_PASTE: '1' });
  const flow = signins.start({ kind: 'claude', account: { id: 'a', engine: 'claude' } });
  await until(() => emitted.find((u) => u.step === 'link'), 5000, 'the link');
  assert.equal(signins.code(flow, 'two words'), false);
  assert.equal(signins.code(flow, 'x'.repeat(513)), false);
  assert.equal(signins.code(flow, 'line\nbreak'), false);
  assert.equal(signins.code('no-such-flow', 'GOOD#STATE'), false);
  signins.cancel(flow);
});

test('a device-code login shows the code and finishes on its own', async () => {
  const { emitted, signins, loginFile } = setup({ FAKE_LOGIN_WAIT: '600' });
  signins.start({ kind: 'codex', account: { id: 'acct-3', engine: 'codex' } });
  const link = await until(() => emitted.find((u) => u.step === 'link'), 5000, 'the link');
  assert.equal(link.code, 'ABCD-EFGH'); assert.equal(link.url, 'https://auth.openai.com/codex/device'); assert.ok(!link.paste);
  await until(() => emitted.find((u) => u.step === 'done'), 5000, 'done');
  assert.ok(fs.existsSync(loginFile));
});

test('the flow ends when it takes too long, and cancel ends it at once', async () => {
  const { emitted, signins } = setup({ FAKE_LOGIN_HANG: '1' }, { timeoutMs: 400 });
  signins.start({ kind: 'gh', account: null });
  const e = await until(() => emitted.find((u) => u.step === 'error'), 5000, 'the time limit');
  assert.match(e.message, /too long/);
  const f2 = signins.start({ kind: 'gh', account: null });
  await until(() => emitted.filter((u) => u.step === 'link').length >= 2, 5000, 'the second link');
  assert.equal(signins.cancel(f2), true);
  assert.equal(signins.code(f2, 'GOOD#STATE'), false, 'nothing left to answer');
});

test('one flow per account: starting again ends the one before', async () => {
  const { emitted, signins } = setup({ FAKE_LOGIN_HANG: '1' });
  const acct = { id: 'acct-4', engine: 'codex' };
  const f1 = signins.start({ kind: 'codex', account: acct });
  await until(() => emitted.find((u) => u.flow === f1 && u.step === 'link'), 5000, 'the first link');
  const f2 = signins.start({ kind: 'codex', account: acct });
  assert.equal(signins.code(f1, 'GOOD#STATE'), false, 'the first one is gone');
  signins.cancel(f2);
});

test('nothing but the link, the code and the step reaches the phone', async () => {
  const { emitted, signins } = setup({ FAKE_LOGIN_PASTE: '1' });
  const flow = signins.start({ kind: 'claude', account: { id: 'a', engine: 'claude' } });
  await until(() => emitted.find((u) => u.step === 'link'), 5000, 'the link');
  signins.code(flow, 'GOOD#STATE');
  await until(() => emitted.find((u) => u.step === 'done'), 5000, 'done');
  const all = JSON.stringify(emitted);
  assert.ok(!all.includes('sk-ant'), 'no token');
  for (const u of emitted) for (const k of Object.keys(u)) assert.ok(['flow', 'kind', 'label', 'step', 'url', 'code', 'paste', 'message'].includes(k), 'unexpected field ' + k);
});
