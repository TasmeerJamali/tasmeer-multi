// The page model through the extension, in a real browser (Dec 2, 2026): web components (also closed ones, which
// only the extension can open), clicks by name, browser_find, and boxes for one-time codes and cards that a chat
// never types into or reads. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47912 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);
const num = (text, name) => { const m = new RegExp(`\\[(\\d+)\\] [a-z ]+ "${name}"`).exec(text); assert.ok(m, `no element "${name}" in:\n${text}`); return Number(m[1]); };

test('a button inside a closed web component is clicked by name', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-model.html', 'closed');
  const r = await tool('browser_click', { name: 'Inside closed' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /clicked button "Inside closed"/);
  assert.equal(await page.evaluate(() => document.getElementById('closed').shadowRoot), null, 'it really is closed');
  const read = (await tool('browser_read')).text;
  assert.match(read, /"Closed clicked"/, 'the click reached the button, and the read sees inside the closed root');
  assert.match(read, /Closed component text/);
  await tool('browser_close', { tab });
});

test('a click by name that fits several things answers with the candidates', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-model.html', 'several');
  const r = await tool('browser_click', { name: 'Sav' });
  assert.match(r.error, /Several things match "Sav": \[\d+\] button "Save", \[\d+\] button "Save draft"\. Say which with "element"\./);
  assert.equal(await page.textContent('#save'), 'Save', 'nothing was clicked');
  const one = await tool('browser_click', { name: 'save' });
  assert.ok(one.text, JSON.stringify(one));
  assert.equal(await page.textContent('#save'), 'Saved', 'the exact name wins');
  assert.match((await tool('browser_click', { name: 'Nonesuch' })).error, /^Nothing called "Nonesuch" on this page; find it with browser_find or read the page \(browser_read\)\.$/);
  await tool('browser_close', { tab });
});

test('browser_find answers with numbers that click', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-model.html', 'find');
  const f = await tool('browser_find', { text: 'save draft' });
  assert.ok(f.text, JSON.stringify(f));
  assert.match(f.text, /Things to click or type into that match "save draft"/);
  const n = num(f.text, 'Save draft');
  const r = await tool('browser_click', { element: n });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#draft'), 'Draft saved');
  const lines = await tool('browser_find', { text: 'order' });
  assert.match(lines.text, /text box "Search orders"/);
  assert.match(lines.text, /^Order desk$/m);
  const buttons = await tool('browser_find', { text: 'save', kind: 'button' });
  assert.ok(!/text box/.test(buttons.text), buttons.text);
  assert.match((await tool('browser_find', { text: 'zzz nothing' })).text, /Nothing on this page matches "zzz nothing"/);
  await tool('browser_close', { tab });
});

test('typing into a one-time code box or a card box is refused', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-model.html', 'secret');
  const text = (await tool('browser_read')).text;
  assert.ok(!text.includes('123456') && !text.includes('4242424242424242'), 'neither value is read');
  assert.match(text, /code box "Verification code" \(never read\)/);
  assert.match(text, /card box "Card number" \(never read\)/);
  const CODE = 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.';
  const CARD = 'That is a card box: Tasmeer Multi never types or reads card numbers or codes; ask the user to type it.';
  assert.equal((await tool('browser_type', { element: num(text, 'Verification code'), text: 'x' })).error, CODE);
  assert.equal((await tool('browser_type', { name: 'Card number', text: 'x' })).error, CARD);
  await tool('browser_click', { name: 'Verification code' }); // clicking into one is fine
  assert.equal((await tool('browser_keys', { keys: 'a' })).error, CODE, 'keys are refused there too');
  assert.ok((await tool('browser_keys', { keys: 'Tab' })).text, 'Tab moves out of it');
  assert.equal(await page.inputValue('#otp'), '123456', 'nothing was typed');
  await tool('browser_close', { tab });
});

test('typing into a box named only by its id is refused', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-model.html', 'byid');
  const CODE = 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.';
  assert.equal((await tool('browser_type', { name: 'by id otpCode', text: 'x' })).error, CODE);
  assert.equal(await page.inputValue('#otpCode'), '901001', 'nothing was typed');
  await tool('browser_close', { tab });
});

test('reads never show the pointer or its tag', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-model.html', 'pointer');
  await tool('browser_click', { name: 'Clicked 0' });
  const r = (await tool('browser_read')).text;
  assert.match(r, /"Clicked 1"/);
  assert.ok(!r.includes('Claude'), 'no pointer tag in the read');
  assert.ok(!/tm-pointer/i.test(r), 'and not as a component');
  await tool('browser_close', { tab });
});
