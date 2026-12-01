// The page reader the extension puts into a page (src/extension/page.js, Nov 30, 2026): the page as text plus a
// numbered list of what can be clicked or typed into, so a chat can say "click 3". A password's value never
// leaves the page, and a number read before the page changed is refused rather than clicking whatever took
// its place. Runs in Playwright's Chromium, only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { serveFixtures, launch } = require('./helpers/browser.cjs');

const SKIP = !process.env.TM_E2E;
const PAGE_JS = path.join(__dirname, '..', 'src', 'extension', 'page.js');
let ctx; let site;
test.before(async () => { if (SKIP) return; site = await serveFixtures(); ctx = await launch(); });
test.after(async () => { if (SKIP) return; await ctx.close(); await site.close(); });
async function fresh() {
  const page = await ctx.newPage();
  await page.goto(site.url + '/browser-page.html');
  await page.addScriptTag({ path: PAGE_JS });
  return page;
}
const read = (page, o) => page.evaluate((opts) => globalThis.__tmPage.read(opts), o || {});
const byName = (r, name) => r.elements.find((e) => e.name === name);

test('read lists the text and numbers what can be clicked or typed into', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  assert.equal(r.title, 'Orders');
  assert.ok(r.url.endsWith('/browser-page.html'));
  assert.match(r.text, /Order desk/);
  assert.equal(r.cut, false);
  assert.deepEqual(r.elements.map((e) => e.n), r.elements.map((_e, i) => i + 1), 'numbered 1, 2, 3...');
  const kinds = new Set(r.elements.map((e) => e.kind));
  for (const k of ['link', 'button', 'text box', 'password box', 'checkbox', 'select', 'text area']) assert.ok(kinds.has(k), k);
  assert.deepEqual({ kind: byName(r, 'Open the help page').kind, href: byName(r, 'Open the help page').href }, { kind: 'link', href: site.url + '/help' });
  assert.equal(byName(r, 'Search orders').kind, 'text box');
  assert.equal(byName(r, 'Password').kind, 'password box');
  assert.equal(byName(r, 'Send me a copy').kind, 'checkbox');
  assert.equal(byName(r, 'Size').kind, 'select');
  assert.equal(byName(r, 'Note').kind, 'text area');
  assert.equal(byName(r, 'Clicked 0').kind, 'button');
  // a second read numbers from 1 again
  assert.equal((await read(page)).elements[0].n, 1);
  await page.close();
});

test('a password field is listed but its value never leaves the page', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  assert.ok(!JSON.stringify(r).includes('hunter2'));
  assert.ok(!('value' in byName(r, 'Password')));
  await page.fill('#search', 'abc');
  assert.equal(byName(await read(page), 'Search orders').value, 'abc', 'other boxes do show what they hold');
  await page.close();
});

test('hidden things get no number', { skip: SKIP }, async () => {
  const page = await fresh();
  assert.equal(byName(await read(page), 'Hidden'), undefined);
  await page.close();
});

test('long text is cut and says so', { skip: SKIP }, async () => {
  const page = await fresh();
  await page.evaluate(() => { const p = document.createElement('p'); p.textContent = 'x'.repeat(20000); document.body.append(p); });
  const r = await read(page);
  assert.equal(r.cut, true);
  assert.ok(r.text.length <= 15000, String(r.text.length));
  await page.close();
});

test('locate finds the centre of a numbered element after scrolling it into view', { skip: SKIP }, async () => {
  const page = await fresh();
  const far = byName(await read(page), 'Far button');
  const l = await page.evaluate((n) => globalThis.__tmPage.locate(n), far.n);
  assert.equal(l.ok, true);
  const seen = await page.evaluate(({ x, y }) => ({ id: document.elementFromPoint(x, y)?.id, scrolled: scrollY > 0, inView: y > 0 && y < innerHeight }), l);
  assert.deepEqual(seen, { id: 'far', scrolled: true, inView: true });
  assert.match(l.desc, /Far button/);
  await page.close();
});

test('a number from before the page changed is refused', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.locate(999)), { ok: false, error: 'There is no element 999 on this page; read it again (browser_read).' });
  await page.evaluate(() => { document.body.innerHTML = '<p>Another page</p><button>Delete everything</button>'; });
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.locate(n), r.elements[0].n), { ok: false, error: 'The page changed since it was read; read it again (browser_read) for new numbers.' });
  await page.close();
});

const REFUSED = { ok: false, error: 'That is a password field: Tasmeer Multi never types into or reads password fields.' };
test('a password box in a web component, or shown as text, is still a password box', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  assert.equal(byName(r, 'Password, shown').kind, 'password box');
  assert.ok(!JSON.stringify(r).includes('hunter3'), 'a shown password is not read either');
  await page.locator('pw-box input').focus();
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { password: true });
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.prepareType(null, false)), REFUSED);
  await page.close();
});

test('typing needs something to type into', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  const none = { ok: false, error: 'Nothing to type into here: name a text box with "element" (a number from browser_read), or click into one first.' };
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.prepareType(n, false), byName(r, 'Clicked 0').n), none);
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.prepareType(null, false)), none);
  await page.close();
});

test('typing is refused in a password field', { skip: SKIP }, async () => {
  const page = await fresh();
  const r = await read(page);
  const pw = byName(r, 'Password').n; const search = byName(r, 'Search orders').n;
  const refused = { ok: false, error: 'That is a password field: Tasmeer Multi never types into or reads password fields.' };
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.prepareType(n, false), pw), refused);
  await page.focus('#pw');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.prepareType(null, false)), refused, 'the focused box is checked too');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { password: true });
  await page.fill('#search', 'old words');
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.prepareType(n, true), search), { ok: true });
  assert.deepEqual(await page.evaluate(() => ({ id: document.activeElement.id, picked: document.activeElement.selectionEnd - document.activeElement.selectionStart })), { id: 'search', picked: 9 });
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { password: false });
  await page.close();
});
