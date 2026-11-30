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
  // a second read keeps each element's number
  assert.equal(byName(await read(page), 'Clicked 0').n, byName(r, 'Clicked 0').n);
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
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { sensitive: 'password' });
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
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { sensitive: 'password' });
  await page.fill('#search', 'old words');
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.prepareType(n, true), search), { ok: true });
  assert.deepEqual(await page.evaluate(() => ({ id: document.activeElement.id, picked: document.activeElement.selectionEnd - document.activeElement.selectionStart })), { id: 'search', picked: 9 });
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { sensitive: null });
  await page.close();
});

// ---- the page model (Dec 2, 2026): web components, steady numbers, secret boxes, names, find ----
async function model(file = 'browser-model.html') {
  const page = await ctx.newPage();
  await page.goto(site.url + '/' + file);
  await page.addScriptTag({ path: PAGE_JS });
  return page;
}

test('numbers stay with their elements across reads', { skip: SKIP }, async () => {
  const page = await model();
  const first = await read(page);
  const n = byName(first, 'Clicked 0').n;
  await page.evaluate(() => { const b = document.createElement('button'); b.textContent = 'Brand new'; document.getElementById('count').before(b); });
  const second = await read(page);
  assert.equal(byName(second, 'Clicked 0').n, n, 'the old element keeps its number');
  assert.ok(byName(second, 'Brand new').n > Math.max(...first.elements.map((e) => e.n)), 'the new one gets a higher number');
  assert.equal((await page.evaluate((x) => globalThis.__tmPage.locate(x), n)).ok, true);
  await page.close();
});

test('open web components are read: their buttons get numbers and their text is listed', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  assert.equal(byName(r, 'Inside open').kind, 'button');
  const open = r.components.find((c) => c.text.includes('Open component text'));
  assert.ok(open, JSON.stringify(r.components));
  assert.match(open.host, /open-box/);
  const l = await page.evaluate((n) => globalThis.__tmPage.locate(n), byName(r, 'Inside open').n);
  assert.equal(l.ok, true);
  await page.close();
});

test('select boxes list their options and menus say whether they are open', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  assert.deepEqual(byName(r, 'Size').options, ['Small', 'Large']);
  assert.equal(byName(r, 'Menu').expanded, false);
  await page.click('#menu');
  assert.equal(byName(await read(page), 'Menu').expanded, true);
  await page.close();
});

test('one-time code and card boxes are listed but never read', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  assert.equal(byName(r, 'Verification code').kind, 'code box');
  assert.equal(byName(r, 'Card number').kind, 'card box');
  assert.ok(!('value' in byName(r, 'Verification code')) && !('value' in byName(r, 'Card number')));
  const all = JSON.stringify(r);
  assert.ok(!all.includes('123456') && !all.includes('4242424242424242'), 'neither value leaves the page');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.find('123456')), { elements: [], lines: [] }, 'find does not match them either');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.find('4242')), { elements: [], lines: [] });
  await page.close();
});

test('code and card boxes are found by id, name, aria-label and placeholder too, camelCase included', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  for (const title of ['by id otpCode', 'by id otpInput', 'by id mfaToken', 'by id smsOtp']) assert.equal(byName(r, title).kind, 'code box', title);
  assert.equal(byName(r, 'One-time code').kind, 'code box', 'placeholder only');
  for (const title of ['by id cardCVV', 'by name cvv']) assert.equal(byName(r, title).kind, 'card box', title);
  assert.equal(byName(r, 'Card number again').kind, 'card box', 'aria-label only');
  const all = JSON.stringify(r);
  for (const v of ['901001', '901002', '901003', '901004', '901005', '901006', '901007', '5105105105105100']) assert.ok(!all.includes(v), v + ' is never read');
  assert.deepEqual({ kind: byName(r, 'Zip code').kind, value: byName(r, 'Zip code').value }, { kind: 'text box', value: '90210' });
  await page.fill('#parcel', '12345');
  assert.deepEqual({ kind: byName(await read(page), 'Parcel number').kind, value: '12345' }, { kind: 'text box', value: '12345' });
  await page.close();
});

test('a card expiry dropdown is listed but its choice is never read', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  const e = byName(r, 'Expiry month');
  assert.equal(e.kind, 'card box');
  assert.ok(!('value' in e) && !('options' in e));
  const all = JSON.stringify(r);
  assert.ok(!all.includes('March') && !all.includes('January'), 'neither the chosen month nor the options are read');
  assert.equal(byName(r, 'Size').kind, 'select', 'other dropdowns are unchanged');
  await page.close();
});

test('focus in a code or card box is reported and typing there is refused', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  await page.focus('#otp');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { sensitive: 'code' });
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.prepareType(null, false)), { ok: false, error: 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.' });
  await page.focus('#card');
  assert.deepEqual(await page.evaluate(() => globalThis.__tmPage.focusInfo()), { sensitive: 'card' });
  assert.deepEqual(await page.evaluate((n) => globalThis.__tmPage.prepareType(n, false), byName(r, 'Card number').n), { ok: false, error: 'That is a card box: Tasmeer Multi never types or reads card numbers or codes; ask the user to type it.' });
  await page.close();
});

test('a long number in an ordinary box is read', { skip: SKIP }, async () => {
  const page = await model();
  await page.fill('#parcel', '4242424242424242');
  const e = byName(await read(page), 'Parcel number');
  assert.deepEqual({ kind: e.kind, value: e.value }, { kind: 'text box', value: '4242424242424242' });
  await page.close();
});

test('byName prefers the exact name and lists several', { skip: SKIP }, async () => {
  const page = await model();
  const r = await read(page);
  const by = (name) => page.evaluate((x) => globalThis.__tmPage.byName(x), name);
  assert.deepEqual(await by('Save'), { ok: true, n: byName(r, 'Save').n });
  assert.deepEqual(await by('  sAVE  DRAFT '), { ok: true, n: byName(r, 'Save draft').n }, 'case and spaces are ignored');
  const many = await by('Sav');
  assert.equal(many.ok, false);
  assert.equal(many.error, `Several things match "Sav": [${byName(r, 'Save').n}] button "Save", [${byName(r, 'Save draft').n}] button "Save draft". Say which with "element".`);
  assert.deepEqual(await by('Nonesuch'), { ok: false, error: 'Nothing called "Nonesuch" on this page; find it with browser_find or read the page (browser_read).' });
  await page.close();
});

test('find returns matching elements and lines', { skip: SKIP }, async () => {
  const page = await model();
  const f = await page.evaluate(() => globalThis.__tmPage.find('order'));
  assert.ok(f.elements.some((e) => e.name === 'Search orders' && e.kind === 'text box'), JSON.stringify(f));
  assert.ok(f.lines.includes('Order desk'), JSON.stringify(f));
  const only = await page.evaluate(() => globalThis.__tmPage.find('save', 'button'));
  assert.deepEqual(only.elements.map((e) => e.name), ['Save', 'Save draft']);
  const inside = await page.evaluate(() => globalThis.__tmPage.find('component text'));
  assert.ok(inside.lines.some((l) => /Open component text/.test(l)), 'text inside web components is found too');
  assert.equal((await page.evaluate((x) => globalThis.__tmPage.locate(x), only.elements[0].n)).ok, true, 'a found number clicks');
  await page.close();
});

test('a page with thousands of elements in web components reads within a second', { skip: SKIP }, async () => {
  const page = await model('browser-big.html');
  const t = await page.evaluate(() => { const t0 = performance.now(); const r = globalThis.__tmPage.read(); return { ms: performance.now() - t0, listed: r.elements.length, more: r.more, comps: r.components.length }; });
  assert.ok(t.ms < 1000, `the read took ${Math.round(t.ms)} ms`);
  assert.equal(t.listed, 300);
  assert.ok(t.more > 0, 'the rest is counted');
  assert.ok(t.comps > 0);
  await page.close();
});
