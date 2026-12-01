// Console messages and requests in a real browser (Dec 2, 2026): capture starts at the first ask, secrets are hidden.
// Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47916 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);

test('console errors are captured from the first ask', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-devtools.html', 'console');
  const first = await tool('browser_console', {});
  assert.ok(first.text, JSON.stringify(first));
  assert.match(first.text, /capturing console messages from now \(\d\d:\d\d:\d\d\)\. Reload the page \(browser_nav, go: reload\)/);
  await tool('browser_click', { name: 'Log an error' });
  await tool('browser_click', { name: 'Log a note' });
  const r = await tool('browser_console', { errors_only: true });
  assert.match(r.text, /\[\d\d:\d\d:\d\d\] error: Boom 42 \(/);
  assert.doesNotMatch(r.text, /hello from the page/);
  const all = await tool('browser_console', { match: 'hello' });
  assert.match(all.text, /log: hello from the page/);
  assert.doesNotMatch(all.text, /Boom 42/);
  const cleared = await tool('browser_console', { clear: true });
  assert.match(cleared.text, /Boom 42/);
  assert.match((await tool('browser_console', {})).text, /No console messages/);
  await tool('browser_close', { tab });
});

test('network lists a failed request', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-devtools.html', 'net');
  await tool('browser_network', {});
  await tool('browser_click', { name: 'Fetch missing' });
  await tool('browser_wait', { seconds: 1 });
  const r = await tool('browser_network', { failed_only: true });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /GET \S+\/missing -> 404 /);
  assert.doesNotMatch(r.text, /browser-devtools\.html/);
  await tool('browser_close', { tab });
});

test('a token in a request address is hidden', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-devtools.html', 'tok');
  await tool('browser_network', {});
  await tool('browser_click', { name: 'Fetch with token' });
  await tool('browser_wait', { seconds: 1 });
  const r = await tool('browser_network', { match: '/api' });
  assert.match(r.text, /token=\[hidden\]&page=2/);
  assert.doesNotMatch(r.text, /abc123secret/);
  const c = await tool('browser_console', {});
  assert.doesNotMatch(c.text, /abc123secret/);
  await tool('browser_close', { tab });
});

test("the page's own password value is hidden in the console", { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-devtools.html', 'pw');
  await tool('browser_console', {});
  await tool('browser_click', { name: 'Log the password' });
  const r = await tool('browser_console', {});
  assert.match(r.text, /pw is \[hidden\]/);
  assert.doesNotMatch(r.text, /hunter2pw/);
  await tool('browser_close', { tab });
});

test('a password the page logged, then cleared from its box, is still hidden on a later ask', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-devtools.html', 'pwgone');
  await tool('browser_console', {}); // starts the capture; the box holds hunter2pw
  await tool('browser_click', { name: 'Log the password' });
  await page.fill('#pw', ''); // the page empties the box
  const r = await tool('browser_console', {});
  assert.match(r.text, /pw is \[hidden\]/);
  assert.doesNotMatch(r.text, /hunter2pw/);
  await tool('browser_close', { tab });
});

test('when the secret boxes cannot be read, the text is refused with a reason', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-devtools.html', 'refuse');
  await tool('browser_console', {});
  await tool('browser_click', { name: 'Log the password' });
  await e2e.sw.evaluate(() => { globalThis.__realInFrames = globalThis.inFrames; globalThis.inFrames = async () => { throw new Error('forced: frame not readable'); }; });
  try {
    const r = await tool('browser_console', {});
    assert.ok(r.error, JSON.stringify(r));
    assert.match(r.error, /console text cannot be shown safely right now.*password and code boxes could not be read.*forced: frame not readable/);
    assert.ok(!r.text);
    const n = await tool('browser_network', {});
    assert.ok(n.text, 'the first network ask only starts capturing, and shows no text');
  } finally { await e2e.sw.evaluate(() => { globalThis.inFrames = globalThis.__realInFrames; }); }
  const ok = await tool('browser_console', {});
  assert.match(ok.text, /pw is \[hidden\]/);
  await tool('browser_close', { tab });
});

test('an open dialog never makes a console ask hang: it answers at once with the dialog, and works after browser_dialog', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-devtools.html', 'dlg');
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d); }); // so Playwright does not answer it; the extension does
  try {
    await tool('browser_console', {}); // starts the capture
    page.evaluate(() => { setTimeout(() => confirm('Delete it?'), 0); }).catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    const t0 = Date.now();
    const r = await tool('browser_console', {});
    assert.ok(r.error, JSON.stringify(r));
    assert.match(r.error, /confirm/);
    assert.match(r.error, /Delete it\?/);
    assert.ok(Date.now() - t0 < 6000, `answered in ${Date.now() - t0} ms`);
    const a = await tool('browser_dialog', { accept: false });
    assert.match(a.text || '', /dismissed the confirm/);
    const ok = await tool('browser_console', {});
    assert.ok(ok.text, JSON.stringify(ok));
    await tool('browser_close', { tab });
  } finally { for (const d of dialogs) await d.dismiss().catch(() => {}); }
});
