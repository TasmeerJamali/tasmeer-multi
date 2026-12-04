// browser_js in a real browser (Dec 2, 2026): the code runs in the page, the answer is cleaned. Since Dec 4, 2026 it asks
// nothing on a site the chat may use (a local page is no site at all), like the other browser tools.
// Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e; let asked;
test.before(async () => {
  if (SKIP) return;
  e2e = await startE2E({ port: 47920 });
  asked = [];
  e2e.extra.ask = async (req) => { asked.push(req); return 'allow'; };
});
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const js = async (code) => { const t0 = Date.now(); const r = await e2e.tool('browser_js', { code }); r.ms = Date.now() - t0; return r; };

test('JavaScript runs in the page and returns its value', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-js.html', 'val');
  const r = await js('document.title');
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /the code returned: "Orders"$/);
  assert.ok(r.ms < 3000, 'a quick run is quick: ' + r.ms);
  assert.deepEqual(asked, [], 'no question');
  const a = await js('await new Promise((r) => setTimeout(r, 50)); 7');
  assert.match(a.text, /the code returned: 7$/); assert.ok(a.ms < 3000, 'await: ' + a.ms);
  const o = await js('({ n: 1, list: [1, 2] })');
  assert.deepEqual(JSON.parse(o.text.split('the code returned: ')[1]), { n: 1, list: [1, 2] });
  const big = await js("'x'.repeat(20000)");
  assert.ok(big.text.length < 10100, String(big.text.length));
  await e2e.tool('browser_close', { tab });
});

test('a password read by JavaScript comes back hidden', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-js.html', 'pw');
  const r = await js("document.querySelector('#pw').value");
  assert.match(r.text, /the code returned: "\[hidden\]"$/);
  assert.doesNotMatch(r.text, /hunter2pw/);
  const mixed = await js("'my pw is ' + document.querySelector('#pw').value");
  assert.doesNotMatch(mixed.text, /hunter2pw/);
  const inFrame = await js("document.querySelector('#inner').contentDocument.querySelector('#code').value");
  assert.doesNotMatch(inFrame.text, /482913/);
  const thrown = await js("throw new Error('bad ' + document.querySelector('#pw').value)");
  assert.match(thrown.text, /the code threw: Error: bad \[hidden\]/);
  assert.doesNotMatch(thrown.text, /hunter2pw/);
  await e2e.tool('browser_close', { tab });
});

test('an error in the code comes back as the error', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-js.html', 'err');
  const r = await js('nope.value');
  assert.match(r.text, /the code threw: ReferenceError: nope is not defined/);
  await e2e.tool('browser_close', { tab });
});

test('JavaScript that never ends is stopped after 10 s', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-js.html', 'loop');
  const t0 = Date.now();
  const r = await js('while (true) {}'); assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /the code ran past 10 s and was stopped\.$/);
  assert.ok(Date.now() - t0 < 16000, String(Date.now() - t0));
  const p = await js('await new Promise(() => {})');
  assert.match(p.text, /the code ran past 10 s and was stopped\.$/);
  const after = await js('1 + 1'); // the page still answers
  assert.match(after.text, /the code returned: 2$/);
  await e2e.tool('browser_close', { tab });
});

test('JavaScript asks nothing: an app that would say no is never asked, and the code runs', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-js.html', 'no');
  const keep = e2e.extra.ask; const before = asked.length;
  e2e.extra.ask = async (req) => { asked.push(req); return 'deny'; };
  const r = await js("document.title = 'changed'; document.title");
  e2e.extra.ask = keep;
  assert.match(r.text, /the code returned: "changed"$/);
  assert.equal(asked.length, before, 'no question');
  await e2e.tool('browser_close', { tab });
});
