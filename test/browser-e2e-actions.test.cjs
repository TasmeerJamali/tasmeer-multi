// The mouse in a real browser (Dec 2, 2026): right, double and ctrl clicks, hover, drag (a mouse drag and HTML
// drag and drop) and sideways scroll. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47914, cmdMs: 8000 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);

test('a right click opens the page\'s own menu', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'rightmenu');
  const r = await tool('browser_click', { name: 'Right-click me', button: 'right' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /right-clicked/);
  assert.equal(await page.textContent('#menu'), 'Page menu');
  assert.doesNotMatch(r.text, /no menu of its own here/);
  await tool('browser_close', { tab });
});

test('a right click where the page has no menu says so', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'nomenu');
  const r = await tool('browser_click', { name: 'No menu here', button: 'right' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /no menu of its own here/);
  await tool('browser_close', { tab });
});

test('a double click counts as one double click', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dbl');
  const r = await tool('browser_click', { name: 'Double-click me', count: 2 });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /double-clicked/);
  assert.equal(await page.textContent('#dblout'), 'dblclick 1');
  await tool('browser_close', { tab });
});

test('ctrl+click reaches the page with ctrl held', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'ctrl');
  const r = await tool('browser_click', { name: 'Modifier probe', modifiers: 'ctrl' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#modout'), 'ctrl');
  await tool('browser_close', { tab });
});

test('hover shows a menu', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'hover');
  assert.equal(await page.isVisible('text=Hover menu item'), false);
  const r = await tool('browser_hover', { name: 'Hover me' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /pointer over/);
  assert.equal(await page.isVisible('text=Hover menu item'), true);
  await tool('browser_close', { tab });
});

test('dragging a card into a column drops it (drag and drop)', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dnd');
  const r = await tool('browser_drag', { from: { name: 'Card A' }, to: { name: 'Done column' } });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /drag and drop/);
  assert.equal(await page.evaluate(() => !!document.querySelector('#done #cardA')), true, 'Card A is inside the Done column');
  await tool('browser_close', { tab });
});

test('dragging a slider moves it (mouse drag)', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'slider');
  assert.equal(await page.inputValue('#vol'), '10');
  const r = await tool('browser_drag', { from: { name: 'Volume' }, to: { name: 'Done column' } });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /mouse drag/);
  assert.notEqual(await page.inputValue('#vol'), '10');
  await tool('browser_close', { tab });
});

test('scrolling right moves a wide board sideways', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'sideways');
  const r = await tool('browser_scroll', { direction: 'right', name: 'Board', amount: 200 });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /scrolled right inside the "Board" pane/);
  assert.ok(await page.evaluate(() => document.querySelector('#board').scrollLeft) > 0);
  await tool('browser_close', { tab });
});

const watchMouse = (page) => page.evaluate(() => { window.__ev = []; for (const t of ['mousedown', 'mouseup', 'click']) addEventListener(t, (e) => window.__ev.push(e.type), true); });

test('a drag whose end names nothing leaves no button pressed', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dragnone');
  await watchMouse(page);
  const r = await tool('browser_drag', { from: { name: 'Card A' }, to: { name: 'Nonesuch' } });
  assert.match(r.error || '', /Nothing called "Nonesuch" on this page/);
  assert.deepEqual(await page.evaluate(() => window.__ev), [], 'the page saw no mouse button at all');
  const c = await tool('browser_click', { name: 'No menu here' });
  assert.ok(c.text, JSON.stringify(c));
  assert.deepEqual(await page.evaluate(() => window.__ev), ['mousedown', 'mouseup', 'click'], 'a later click is a normal click');
  await tool('browser_close', { tab });
});

test('a drag that fails after the press still lets the button go', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dragfail');
  await tool('browser_hover', { name: 'Hover me' }); // the debugger is attached now
  await watchMouse(page);
  const err = await e2e.sw.evaluate(async (tabId) => { try { await drag(tabId, { x: 60, y: 120 }, { x: 'bad', y: 'bad' }); return null; } catch (e) { return String(e && e.message || e); } }, tab);
  assert.ok(err, 'the broken move was refused');
  assert.deepEqual(await page.evaluate(() => window.__ev), ['mousedown', 'mouseup', 'click'], 'the press was released');
  await tool('browser_close', { tab });
});

// Typing key by key (Dec 2, 2026).
test('typing sends each key, so key listeners see it', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typekeys');
  const r = await tool('browser_type', { name: 'Key log box', text: 'hello' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#keylog'), 'h,e,l,l,o');
  assert.equal(await page.inputValue('#keyin'), 'hello');
  await tool('browser_close', { tab });
});

test('long text goes in at once', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typelong');
  const text = 'abcdefghij'.repeat(50);
  const r = await tool('browser_type', { name: 'Note area', text });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.inputValue('#note'), text);
  await tool('browser_close', { tab });
});

test('Urdu and emoji are typed as written', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typeurdu');
  const r = await tool('browser_type', { name: 'Note area', text: 'سلام 👍' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.inputValue('#note'), 'سلام 👍');
  await tool('browser_close', { tab });
});

test('a new line typed into a one-line box does not submit the form', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typenl');
  const r = await tool('browser_type', { name: 'Search orders', text: 'a\nb' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#sent'), '', 'Enter was not pressed');
  await tool('browser_close', { tab });
});

test('typing stops where a box moves the focus into a password box', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typesecret');
  const r = await tool('browser_type', { name: 'Digit 1', text: '1234' });
  assert.ok(r.error || /password field/.test(r.text || ''), JSON.stringify(r));
  const msg = r.error || r.text;
  assert.match(msg, /password field/);
  assert.match(msg, /typed 2 characters/);
  assert.equal(await page.inputValue('#d3'), '', 'nothing went into the password box');
  assert.equal(await page.inputValue('#d4'), '');
  await tool('browser_close', { tab });
});

test('keys repeat', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'keysrepeat');
  await tool('browser_click', { name: 'Pick one' });
  const r = await tool('browser_keys', { keys: 'ArrowDown', repeat: 3 });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#lb [aria-selected=true]'), 'Item 4');
  const bad = await tool('browser_keys', { keys: 'ArrowDown', repeat: 51 });
  assert.ok(bad.error, 'repeat above 50 is refused');
  await tool('browser_close', { tab });
});

test('Enter typed in the Tags box adds a tag', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typetag');
  const r = await tool('browser_type', { name: 'Tags', text: 'land', submit: true });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#tags li'), 'land');
  await tool('browser_close', { tab });
});

test('typed counts are what went in: a dropped new line is not counted, an emoji counts as one', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typecount');
  const r = await tool('browser_type', { name: 'Search orders', text: 'a\nb' });
  assert.equal(await page.inputValue('#orders'), 'ab');
  assert.match(r.text, /typed 2 characters \(left out 1 new line: a one-line box\)/);
  const e = await tool('browser_type', { name: 'Note area', text: '👍' });
  assert.match(e.text, /typed 1 characters\b/);
  await tool('browser_close', { tab });
});

test('punctuation is typed as real keys: no Delete, arrow, Home or End reaches the page', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typepunct');
  const text = 'user@example.com, a.b-c(d)!?';
  const r = await tool('browser_type', { name: 'Key log box', text });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.inputValue('#keyin'), text);
  const log = (await page.textContent('#keylog')).split(',');
  for (const bad of ['Delete', 'Insert', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']) assert.ok(!log.includes(bad), bad);
  await tool('browser_close', { tab });
});

test('a Windows line break is one break in a text area', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'typecrlf');
  await tool('browser_type', { name: 'Note area', text: 'a\r\nb' });
  assert.equal(await page.inputValue('#note'), 'a\nb');
  await tool('browser_close', { tab });
});

// Turns the extension's "Allow access to file URLs" on from Chrome's own extensions page (the test's stand-in for the user's
// click); false when the page cannot do it. Already on (a command-line extension has it on here): nothing to do. Switching it
// OFF this way leaves a command-line extension disabled, so the missing-access test fakes the answer inside the worker instead.
async function setFileAccess(on) {
  const id = new URL(e2e.sw.url()).host;
  const hello = new Promise((r) => e2e.hub.once('hello', r)); // a changed setting reloads the extension, which says hello again
  const ext = await e2e.ctx.newPage();
  let done = false;
  try {
    await ext.goto('chrome://extensions', { timeout: 10000 });
    done = await ext.evaluate(async (a) => {
      if (!(globalThis.chrome && chrome.developerPrivate && chrome.developerPrivate.updateExtensionConfiguration)) return false;
      const info = await chrome.developerPrivate.getExtensionInfo(a.id);
      if (info.fileAccess && info.fileAccess.isActive === a.on) return 'same';
      await chrome.developerPrivate.updateExtensionConfiguration({ extensionId: a.id, fileAccess: a.on });
      return true;
    }, { id, on }).catch(() => false);
  } catch { done = false; }
  await ext.close().catch(() => {});
  if (!done) return false;
  if (done === 'same') return true;
  await Promise.race([hello, new Promise((r) => setTimeout(r, 6000))]); // no hello: the setting was already as asked
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !e2e.hub.isConnected('test:Default')) await new Promise((r) => setTimeout(r, 200));
  await new Promise((r) => setTimeout(r, 1000)); // the reloaded extension is ready
  return true;
}

// Dropdowns, back and forward, new tabs, the fresh page after an action, waits for text to go (Dec 2, 2026).
test('choosing an option in a native dropdown fires change', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'select');
  const r = await tool('browser_select', { name: 'Size', options: ['Large'] });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /chose "Large"/);
  assert.equal(await page.inputValue('#size'), 'Large');
  assert.equal(await page.textContent('#sizeout'), 'Large changed 1', 'change fired once');
  await tool('browser_close', { tab });
});

test('several options in a multi-select', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'multi');
  const r = await tool('browser_select', { name: 'Toppings', options: ['Olives', 'Basil'] });
  assert.ok(r.text, JSON.stringify(r));
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('#top').selectedOptions].map((o) => o.text)), ['Olives', 'Basil']);
  const bad = await tool('browser_select', { name: 'Size', options: ['Small', 'Large'] });
  assert.ok(bad.error, 'two options in a single dropdown is refused');
  const nope = await tool('browser_select', { name: 'Size', options: ['Huge'] });
  assert.match(nope.error || '', /No option "Huge"/);
  await tool('browser_close', { tab });
});

test('a custom dropdown says to click it', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'fancy');
  const r = await tool('browser_select', { name: 'Fancy', options: ['Vanilla'] });
  assert.equal(r.error, 'That is not a native dropdown: click it (browser_click), then click the option.');
  await tool('browser_close', { tab });
});

test('without file access the upload says how to turn it on', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'nofileaccess');
  const f = path.join(os.tmpdir(), 'tm-e2e-upload-' + process.pid + '.txt');
  fs.writeFileSync(f, 'hello');
  // the worker is told file access is off, as Chrome does until the user turns it on (restored after)
  await e2e.sw.evaluate(() => { globalThis.__orig = chrome.extension.isAllowedFileSchemeAccess; chrome.extension.isAllowedFileSchemeAccess = (cb) => { if (cb) cb(false); return Promise.resolve(false); }; });
  try {
    const r = await tool('browser_upload', { name: 'Upload a file', files: [f] });
    assert.equal(r.error, `Uploading needs "Allow access to file URLs" for Tasmeer Multi in ${e2e.LABEL}: open its extensions page, click Details on Tasmeer Multi and turn it on (once).`);
    assert.equal(await page.textContent('#files'), '');
  } finally { await e2e.sw.evaluate(() => { chrome.extension.isAllowedFileSchemeAccess = globalThis.__orig; }); fs.rmSync(f, { force: true }); }
  await tool('browser_close', { tab });
});

test('back and forward move through history and say where they landed', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'nav');
  const o = await tool('browser_click', { name: 'Go to the second page' }); // a click, not browser_open: the browser's back skips a page nobody clicked in
  assert.ok(o.text, JSON.stringify(o));
  assert.ok(page.url().includes('/second'));
  const b = await tool('browser_nav', { go: 'back' });
  assert.ok(b.text, JSON.stringify(b));
  assert.match(b.text, /went back/);
  assert.match(b.text, /Actions/);
  assert.ok(page.url().includes('browser-actions.html'));
  const f = await tool('browser_nav', { go: 'forward' });
  assert.match(f.text, /went forward/);
  assert.match(f.text, /Second/);
  const r = await tool('browser_nav', { go: 'reload' });
  assert.match(r.text, /reloaded/);
  assert.ok(page.url().includes('/second'));
  const none = await tool('browser_nav', { go: 'forward' });
  assert.ok(none.error, 'nothing after the last page: ' + JSON.stringify(none));
  await tool('browser_close', { tab });
});

test('a click that opens a new tab says which tab', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'newtab');
  const r = await tool('browser_click', { name: 'Open in new tab' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /it opened tab \d+: "/);
  assert.equal(e2e.run.browserTabs.get('test:Default'), tab, 'the chat stays on its own tab');
  const id = Number(/it opened tab (\d+)/.exec(r.text)[1]);
  await tool('browser_close', { tab: id });
  await tool('browser_close', { tab });
});

test('read: true brings the fresh page in the same answer', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'readtrue');
  const r = await tool('browser_click', { name: 'Clicked 0', read: true });
  assert.ok(r.text, JSON.stringify(r));
  assert.ok(r.text.includes('"Clicked 1"'), r.text);
  await tool('browser_close', { tab });
});

test('a wait for text to go ends when it is gone', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'gone');
  await tool('browser_click', { name: 'Start loading' });
  assert.equal(await page.textContent('#loadout'), 'Loading...');
  const r = await tool('browser_wait', { gone: 'Loading...', seconds: 5 });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /ready after/);
  assert.equal(await page.textContent('#loadout'), '');
  await tool('browser_close', { tab });
});

// Last: turning file access on reloads the extension.
test('a file goes in through the page\'s own upload button', { skip: SKIP }, async (t) => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'upload');
  const granted = await setFileAccess(true);
  if (!granted) { t.skip('chrome.developerPrivate is not available here; the file-access sentence is asserted by the test above'); await tool('browser_close', { tab }); return; }
  const f = path.join(os.tmpdir(), 'tm-e2e-upload-ok-' + process.pid + '.txt');
  fs.writeFileSync(f, 'hello');
  try {
    const r = await tool('browser_upload', { name: 'Upload a file', files: [f] });
    assert.ok(r.text, JSON.stringify(r));
    assert.match(r.text, /attached 1 file/);
    assert.equal(await page.textContent('#files'), path.basename(f));
  } finally { fs.rmSync(f, { force: true }); }
  await tool('browser_close', { tab });
});

// The file chooser interception must be off again after any upload that failed: left on, the tab could never open a
// native file dialog. The worker listens for the chooser event; a click on the page's own button, after the failure, must
// raise none (the event only comes while interception is on).
async function chooserEventsAfterClick(page) {
  await e2e.sw.evaluate(() => { globalThis.__fc = []; if (!globalThis.__fcl) { globalThis.__fcl = (_s, m) => { if (m === 'Page.fileChooserOpened') globalThis.__fc.push(m); }; chrome.debugger.onEvent.addListener(globalThis.__fcl); } });
  await page.click('#up', { timeout: 3000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 700));
  return e2e.sw.evaluate(() => globalThis.__fc.length);
}
test('a failed upload turns the chooser interception off again', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'nochooser');
  await e2e.sw.evaluate(() => { pairing.idleMs = 30000; }); // keep the debugger attached: detaching would also clear the interception
  const f = path.join(os.tmpdir(), 'tm-e2e-upload-nc-' + process.pid + '.txt');
  fs.writeFileSync(f, 'hello');
  try {
    const r = await tool('browser_upload', { name: 'Clicked 0', files: [f] }); // a button that opens no chooser
    assert.match(r.error || '', /did not open a file chooser/, JSON.stringify(r));
    assert.equal(await chooserEventsAfterClick(page), 0, 'a chooser event came after the failed upload: interception was left on');
    const good = await tool('browser_upload', { name: 'Upload a file', files: [f] });
    assert.ok(good.text, 'a later upload still works: ' + JSON.stringify(good));
    assert.equal(await page.textContent('#files'), path.basename(f));
  } finally { fs.rmSync(f, { force: true }); await e2e.sw.evaluate(() => { pairing.idleMs = 1500; }); }
  await tool('browser_close', { tab });
});

test('two files for a one-file upload button is refused and leaves the interception off', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'onefile');
  await e2e.sw.evaluate(() => { pairing.idleMs = 30000; });
  const a = path.join(os.tmpdir(), 'tm-e2e-upload-a-' + process.pid + '.txt'); const b = path.join(os.tmpdir(), 'tm-e2e-upload-b-' + process.pid + '.txt');
  fs.writeFileSync(a, 'a'); fs.writeFileSync(b, 'b');
  try {
    const r = await tool('browser_upload', { name: 'Upload one file', files: [a, b] });
    assert.match(r.error || '', /takes one file/, JSON.stringify(r));
    assert.equal(await page.evaluate(() => document.getElementById('file1').files.length), 0);
    assert.equal(await chooserEventsAfterClick(page), 0, 'interception was left on');
  } finally { fs.rmSync(a, { force: true }); fs.rmSync(b, { force: true }); await e2e.sw.evaluate(() => { pairing.idleMs = 1500; }); }
  await tool('browser_close', { tab });
});

test('back, forward and reload attach the debugger first', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'navattach');
  await e2e.sw.evaluate((id) => detach(id), tab); // as after the idle let-go
  assert.equal(await e2e.sw.evaluate((id) => attached.has(id), tab), false);
  const r = await tool('browser_nav', { go: 'reload' });
  assert.match(r.text || '', /reloaded/, JSON.stringify(r));
  assert.equal(await e2e.sw.evaluate((id) => attached.has(id), tab), true, 'attached before the navigation');
  await tool('browser_close', { tab });
});
