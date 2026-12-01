// JavaScript dialogs in a real browser (Dec 2, 2026): a chat sees an alert, confirm, prompt or "Leave site?" at once
// and answers it with browser_dialog; a page frozen by a dialog never hangs a command. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47915, cmdMs: 8000 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } }
// Playwright dismisses a dialog on a page it watches unless something listens: the extension answers these ones
async function dialogsPage(tag, file = 'browser-dialogs.html') {
  const opened = await e2e.openFixture(file, tag);
  opened.dialogs = [];
  opened.page.on('dialog', (d) => { opened.dialogs.push(d); });
  return opened;
}

test('a click that opens a confirm says so', { skip: SKIP }, async () => {
  const { tab } = await dialogsPage('confirm-says');
  const r = await tool('browser_click', { name: 'Ask to confirm' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /a confirm opened: "Delete this order\?"\. Answer it with browser_dialog \(accept true or false\)\./);
  await tool('browser_dialog', { accept: false });
  await tool('browser_close', { tab });
});

test('another command while a dialog is open fails at once with what it says', { skip: SKIP }, async () => {
  const { tab } = await dialogsPage('failfast');
  await tool('browser_click', { name: 'Ask to confirm' });
  const t0 = Date.now();
  const r = await tool('browser_read', {});
  assert.equal(r.error, 'A confirm is open on the page: "Delete this order?". Answer it with browser_dialog (accept true or false).');
  assert.ok(Date.now() - t0 < 2000, `answered in ${Date.now() - t0} ms`);
  await tool('browser_dialog', { accept: false });
  await tool('browser_close', { tab });
});

test('browser_dialog accepts or dismisses', { skip: SKIP }, async () => {
  const { tab, page } = await dialogsPage('accept-dismiss');
  await tool('browser_click', { name: 'Ask to confirm' });
  const a = await tool('browser_dialog', { accept: true });
  assert.ok(a.text, JSON.stringify(a));
  assert.match(a.text, /accepted the confirm "Delete this order\?"\. Now: /);
  await until(async () => (await page.textContent('#out')) === 'confirmed', 3000, 'confirmed');
  await tool('browser_click', { name: 'Ask to confirm' });
  const d = await tool('browser_dialog', { accept: false });
  assert.match(d.text, /dismissed the confirm "Delete this order\?"\. Now: /);
  await until(async () => (await page.textContent('#out')) === 'cancelled', 3000, 'cancelled');
  await tool('browser_close', { tab });
});

test('an alert is answered too, and the page goes on', { skip: SKIP }, async () => {
  const { tab, page } = await dialogsPage('alert');
  const c = await tool('browser_click', { name: 'Show an alert' });
  assert.match(c.text, /an alert opened: "Order saved"/);
  const a = await tool('browser_dialog', { accept: true });
  assert.match(a.text, /accepted the alert "Order saved"/);
  await until(async () => (await page.textContent('#out')) === 'alert closed', 3000, 'the page to go on');
  await tool('browser_close', { tab });
});

test('a prompt gets the text', { skip: SKIP }, async () => {
  const { tab, page } = await dialogsPage('prompt');
  const c = await tool('browser_click', { name: 'Ask a question' });
  assert.match(c.text, /a prompt opened: "Who is this for\?"/);
  const a = await tool('browser_dialog', { accept: true, text: 'Rick' });
  assert.match(a.text, /accepted the prompt "Who is this for\?"/);
  await until(async () => (await page.textContent('#out')) === 'Rick', 3000, 'the answer');
  await tool('browser_close', { tab });
});

test('browser_dialog with nothing open says so', { skip: SKIP }, async () => {
  const { tab } = await dialogsPage('none');
  const r = await tool('browser_dialog', { accept: true });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /, tab \d+: no dialog was open\.$/);
  await tool('browser_close', { tab });
});

test('typing with submit into a form that asks to confirm answers at once with the dialog, and browser_dialog answers it', { skip: SKIP }, async () => {
  const { tab, page, dialogs } = await dialogsPage('submit-confirm');
  try {
    const t0 = Date.now();
    const r = await tool('browser_type', { name: 'Note', text: 'hello', submit: true });
    assert.ok(r.text, JSON.stringify(r));
    assert.match(r.text, /a confirm opened: "Send this form\?"\. Answer it with browser_dialog \(accept true or false\)\./);
    assert.ok(Date.now() - t0 < 6000, `answered in ${Date.now() - t0} ms`);
    await sleep(2500); // past idleMs (1.5 s) and the answer is still heard: the debugger is kept while a dialog is open
    const a = await tool('browser_dialog', { accept: true });
    assert.match(a.text || '', /accepted the confirm "Send this form\?"/);
    await until(async () => (await page.textContent('#out')) === 'sent', 3000, 'the form to go on');
    await tool('browser_close', { tab });
  } finally { for (const d of dialogs) await d.dismiss().catch(() => {}); }
});

test('browser_dialog needs to know whether to accept', { skip: SKIP }, async () => {
  const r = await tool('browser_dialog', {});
  assert.equal(r.error, 'Say whether to accept the dialog ("accept": true or false).');
});

test('leaving a page that asks "Leave site?" reports it', { skip: SKIP }, async () => {
  const { tab, page, dialogs } = await dialogsPage('leave', 'browser-page.html');
  try {
    await page.goto(`${e2e.site.url}/browser-leave.html?t=leave2`);
    await tool('browser_click', { name: 'Edit the form' }); // the page must have been used, or the browser does not ask
    const r = await tool('browser_nav', { go: 'back' });
    assert.ok(r.text, JSON.stringify(r));
    assert.match(r.text, /a beforeunload opened: "Leave site\?"\. Answer it with browser_dialog \(accept true or false\)\./);
    const a = await tool('browser_dialog', { accept: true });
    assert.match(a.text, /accepted the beforeunload/);
    await until(() => page.url().includes('browser-page.html'), 5000, 'the page to be left');
    // Playwright still counts the beforeunload as open (the extension answered it, not Playwright), and closing the browser then fails
    // (bisected Dec 2, 2026: the extension is not involved; the browser is fine when Playwright's own answer, a harmless protocol error, comes first)
    for (const d of dialogs) await d.dismiss().catch(() => {});
    await tool('browser_close', { tab });
  } finally { for (const d of dialogs) await d.dismiss().catch(() => {}); } // answered by the extension already: this only stops the browser's shutdown waiting on it
});

test('a page blocked by a dialog opened while not attached says it is not answering, and that only the user can answer it', { skip: SKIP }, async () => {
  const { tab, page, dialogs } = await dialogsPage('blocked');
  try {
    await tool('browser_read', {});
    await sleep(2500); // past idleMs (1.5 s): the debugger lets go, so nothing hears the dialog open
    page.evaluate(() => { setTimeout(() => alert('Session expired'), 0); }).catch(() => {});
    await sleep(500);
    const t0 = Date.now();
    const r = await tool('browser_read', {});
    assert.equal(r.error, 'The page is not answering: it may be showing a dialog that Tasmeer Multi did not see open (the user can answer it in the browser window) or be busy.');
    assert.ok(Date.now() - t0 < 6000, `answered in ${Date.now() - t0} ms`);
    // a debugger that comes later is never told of the dialog, and the browser then refuses to answer it for it: said so
    const a = await tool('browser_dialog', { accept: true });
    assert.match(a.error || '', /opened while Tasmeer Multi was not watching it/);
    await dialogs[0].accept(); // the user answers it in the browser window
    const again = await tool('browser_read', {});
    assert.ok(again.text, JSON.stringify(again));
    await tool('browser_close', { tab });
  } finally { for (const d of dialogs) await d.dismiss().catch(() => {}); } // a dialog left open would hold the browser's shutdown up
});
