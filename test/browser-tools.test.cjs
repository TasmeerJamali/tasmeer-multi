// What a chat's browser tool call does in the app (Nov 30, 2026): which browser it means (by name, or the one
// connected), which tab (the one this chat used last, else the active one), and what it reads back: words it
// can act on, a page as text plus numbered things to click, never a password, and screenshots as files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pickBrowser, runTool, formatRead, cleanShots } = require('../src/browsers/tools.js');

const row = (id, label, state, extra = {}) => ({ id, label, browser: label.split(' ')[0], profile: /'(.*)'/.exec(label)[1], state, allowed: true, paired: state !== 'new', update: false, ...extra });
const personal = row('chrome:Default', "Chrome 'Personal'", 'connected');
const work = row('chrome:Profile 1', "Chrome 'work.example.com'", 'closed');
const edge = row('edge:Default', "Edge 'Profile 1'", 'connected');
const TAB = { id: 5, title: 'Orders', url: 'https://example.com/orders' };

// The hub, faked: records each command and answers with answers[cmd](id, args), or throws what it returns as an Error.
function fakeHub(answers = {}) {
  const calls = [];
  return {
    calls,
    command: async (id, cmd, args, opts) => {
      calls.push({ id, cmd, args, timeoutMs: opts && opts.timeoutMs });
      const a = answers[cmd] ? answers[cmd](id, args) : { tab: TAB };
      if (a instanceof Error) throw a;
      return a;
    },
  };
}
const ctx = (rows, hub, extra = {}) => ({ hub, rows, run: {}, shotsDir: fs.mkdtempSync(path.join(os.tmpdir(), 'tm-shots-')), ...extra });

test('one connected browser is used without naming it', async () => {
  assert.equal(pickBrowser([personal, work]).row, personal);
  const hub = fakeHub();
  const r = await runTool(ctx([personal, work], hub), 'browser_read', {});
  assert.ok(r.text, JSON.stringify(r));
  assert.deepEqual(hub.calls[0], { id: 'chrome:Default', cmd: 'read', args: { tab: 'active' }, timeoutMs: 30000 });
});

test('several connected browsers must be named', async () => {
  const sentence = 'Several browsers are connected: Chrome \'Personal\', Edge \'Profile 1\'. Say which one with "browser".';
  assert.deepEqual(pickBrowser([personal, edge]), { error: sentence });
  const hub = fakeHub();
  assert.deepEqual(await runTool(ctx([personal, edge], hub), 'browser_read', {}), { error: sentence });
  assert.equal(hub.calls.length, 0);
  await runTool(ctx([personal, edge], hub), 'browser_read', { browser: 'edge' });
  assert.equal(hub.calls[0].id, 'edge:Default');
  assert.deepEqual(pickBrowser([personal, edge, work], 'chrome'), { error: '"chrome" fits more than one browser: Chrome \'Personal\', Chrome \'work.example.com\'. Say which one with "browser".' });
});

test('a closed browser says to open it first', () => {
  assert.deepEqual(pickBrowser([work]), { error: "Chrome 'work.example.com' is closed; open it first." });
  assert.deepEqual(pickBrowser([personal, work], 'work.example.com'), { error: "Chrome 'work.example.com' is closed; open it first." });
  assert.deepEqual(pickBrowser([work, { ...edge, state: 'closed' }]), { error: "None of the browsers are open (Chrome 'work.example.com', Edge 'Profile 1'); open one first." });
});

test('a switched-off browser and a paused browser say so', () => {
  const off = { ...personal, allowed: false };
  assert.deepEqual(pickBrowser([off], 'personal'), { error: "Chrome 'Personal' is switched off for chats; the user can switch it on in the Browsers panel." });
  assert.deepEqual(pickBrowser([off]), { error: "Chrome 'Personal' is switched off for chats; the user can switch it on in the Browsers panel." });
  const paused = { ...edge, state: 'paused' };
  const p = "Edge 'Profile 1' was disconnected from its Tasmeer Multi button in the browser; the user can click it and choose Connect.";
  assert.deepEqual(pickBrowser([paused], 'Edge'), { error: p });
  assert.deepEqual(pickBrowser([paused, work, off]), { error: p + " Chrome 'work.example.com' is closed; open it first." });
});

test('no browser plugged in says where to plug one in', () => {
  const none = 'No browser is plugged into Tasmeer Multi yet. The user can plug one in from the Browsers panel.';
  assert.deepEqual(pickBrowser([]), { error: none });
  const fresh = row('edge:Default', "Edge 'Profile 1'", 'new');
  assert.deepEqual(pickBrowser([fresh]), { error: none });
  assert.deepEqual(pickBrowser([fresh], 'Profile 1'), { error: "Edge 'Profile 1' is not plugged in yet; the user can connect it from the Browsers panel." });
});

test('names match the label, the profile name or the id, ignoring case', () => {
  const rows = [personal, edge, work];
  assert.equal(pickBrowser(rows, "chrome 'personal'").row, personal);
  assert.equal(pickBrowser(rows, 'PERSONAL').row, personal);
  assert.equal(pickBrowser(rows, '  Personal ').row, personal);
  assert.equal(pickBrowser(rows, 'EDGE:default').row, edge);
  assert.equal(pickBrowser(rows, 'Edge').row, edge); // the only Edge
  assert.deepEqual(pickBrowser(rows, 'Firefox'), { error: "No browser called \"Firefox\". The browsers are: Chrome 'Personal', Edge 'Profile 1', Chrome 'work.example.com'." });
});

test('the run keeps using the tab it opened', async () => {
  const hub = fakeHub({ open: () => ({ tab: { id: 41, title: 'Example', url: 'https://example.com/' }, loading: false }), read: (_id, a) => ({ tab: { ...TAB, id: a.tab }, text: '', cut: false, elements: [] }) });
  const c = ctx([personal], hub);
  const opened = await runTool(c, 'browser_open', { url: 'https://example.com' });
  assert.equal(opened.text, "Chrome 'Personal': opened tab 41: \"Example\" https://example.com/");
  assert.deepEqual(hub.calls[0], { id: 'chrome:Default', cmd: 'open', args: { url: 'https://example.com' }, timeoutMs: 50000 }); // a new tab: no tab sent
  assert.equal(c.run.browserTabs.get('chrome:Default'), 41);
  await runTool(c, 'browser_read', {});
  assert.deepEqual(hub.calls[1].args, { tab: 41 });
  await runTool(c, 'browser_read', { tab: 7 });
  assert.deepEqual(hub.calls[2].args, { tab: 7 });
  assert.equal(c.run.browserTabs.get('chrome:Default'), 7);
  await runTool(c, 'browser_click', { element: 3 });
  assert.deepEqual(hub.calls[3].args, { tab: 7, n: 3 });
});

test('a tab the user closed falls back to the active tab', async () => {
  const hub = fakeHub({ read: (_id, a) => (a.tab === 41 ? new Error('Tab 41 is not open any more.') : { tab: { ...TAB, id: 77 }, text: 'x', cut: false, elements: [] }) });
  const c = ctx([personal], hub);
  c.run.browserTabs = new Map([['chrome:Default', 41]]); // the tab this chat used last, closed since
  const r = await runTool(c, 'browser_read', {});
  assert.ok(r.text && r.text.startsWith("Chrome 'Personal', tab 77:"), JSON.stringify(r));
  assert.deepEqual(hub.calls.map((x) => x.args.tab), [41, 'active']);
  assert.equal(c.run.browserTabs.get('chrome:Default'), 77);
  // a tab the chat named itself is not swapped for another one
  const named = await runTool(c, 'browser_read', { tab: 41 });
  assert.deepEqual(named, { error: 'Tab 41 is not open any more.' });
});

test('read shows the text and the numbered elements, never a password', async () => {
  const data = { tab: TAB, text: 'Order desk\nWelcome back', cut: true, elements: [
    { n: 1, kind: 'link', name: 'Open the help page', href: 'https://example.com/help' },
    { n: 2, kind: 'text box', name: 'Search orders', value: 'abc' },
    { n: 3, kind: 'password box', name: 'Password', value: 'hunter2' },
    { n: 4, kind: 'checkbox', name: 'Send me a copy', checked: true },
    { n: 5, kind: 'button', name: 'Save', disabled: true },
  ] };
  const out = (await runTool(ctx([personal], fakeHub({ read: () => data })), 'browser_read', {})).text;
  assert.equal(out, formatRead("Chrome 'Personal'", data));
  for (const line of [
    'Chrome \'Personal\', tab 5: "Orders" https://example.com/orders',
    'Order desk\nWelcome back',
    '(page text cut at 15,000 characters)',
    'Things to click or type into (numbers for browser_click and browser_type):',
    '[1] link "Open the help page" -> https://example.com/help',
    '[2] text box "Search orders" value "abc"',
    '[3] password box "Password" (never read)',
    '[4] checkbox "Send me a copy" (checked)',
    '[5] button "Save" (disabled)',
  ]) assert.ok(out.includes(line), line);
  assert.ok(!out.includes('hunter2'));
});

test('a screenshot answer without a picture fails clearly instead of saving an empty file', async () => {
  const c = ctx([personal], fakeHub({ shot: () => ({ tab: { ...TAB, id: 9 }, png: 'x', width: 1, height: 1 }) }));
  const r = await runTool(c, 'browser_screenshot', {});
  assert.equal(r.error, `${personal.label}: the browser's Tasmeer Multi extension sent no picture; it may be older than the app. Open its extensions page and click Reload on Tasmeer Multi.`);
  assert.ok(!r.image);
  assert.deepEqual(fs.existsSync(c.shotsDir) ? fs.readdirSync(c.shotsDir).filter((f) => /^shot-.*\.jpg$/.test(f)) : [], []);
});

test('a screenshot is saved as a .jpg and old ones of both kinds are cleaned', async () => {
  const c = ctx([personal], fakeHub({ shot: () => ({ tab: { ...TAB, id: 9 }, jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 7]).toString('base64'), width: 1280, height: 720, scale: 1 }) }));
  const now = new Date(2026, 10, 30, 14, 5, 9).getTime();
  const old = path.join(c.shotsDir, 'shot-20261128-090000-3.png'); fs.writeFileSync(old, 'x');
  const oldJpg = path.join(c.shotsDir, 'shot-20261128-090000-4.jpg'); fs.writeFileSync(oldJpg, 'x');
  const notes = path.join(c.shotsDir, 'notes.txt'); fs.writeFileSync(notes, 'x');
  for (const f of [old, oldJpg, notes]) fs.utimesSync(f, new Date(now - 2 * 86400000), new Date(now - 2 * 86400000));
  const r = await runTool({ ...c, now: () => now }, 'browser_screenshot', {});
  const file = path.join(c.shotsDir, 'shot-20261130-140509-9.jpg');
  assert.equal(r.image, file);
  assert.equal(r.text, `Screenshot of tab 9 "Orders" (1280x720), saved at ${file}. browser_click x and y are pixels in this picture.`);
  assert.deepEqual([...fs.readFileSync(file).subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.ok(!fs.existsSync(old) && !fs.existsSync(oldJpg), 'a 2-day-old screenshot, .png or .jpg, is gone');
  assert.ok(fs.existsSync(notes), 'only screenshots are cleared');
  assert.equal(cleanShots(path.join(c.shotsDir, 'missing'), now), 0);
});

test('browser_list shows each connected browser with its tabs and the others in one line', async () => {
  const rows = [personal, edge, work, row('chrome:Profile 3', "Chrome 'Side project'", 'paused'), row('chrome:Profile 4', "Chrome 'Spare'", 'connected', { allowed: false }), row('edge:Profile 2', "Edge 'Profile 2'", 'new')];
  const hub = fakeHub({ list: (id) => ({ tabs: id === 'chrome:Default' ? [
    { id: 12, title: 'Orders', url: 'https://example.com/orders', active: true, windowId: 1, grouped: false },
    { id: 15, title: 'Help', url: 'https://example.com/help', active: false, windowId: 1, grouped: true },
  ] : [] }) });
  const r = await runTool(ctx(rows, hub), 'browser_list', {});
  assert.equal(r.text, [
    "Chrome 'Personal':",
    '  tab 12: "Orders" https://example.com/orders (active)',
    '  tab 15: "Help" https://example.com/help (in the Tasmeer Multi group)',
    "Edge 'Profile 1':",
    '  no tabs open',
    "Chrome 'work.example.com': closed",
    "Chrome 'Side project': disconnected in the browser",
    "Chrome 'Spare': switched off",
    "Edge 'Profile 2': not plugged in",
  ].join('\n'));
  assert.deepEqual(hub.calls.map((x) => x.id), ['chrome:Default', 'edge:Default']);
});

test("the chat's engine rides along with every page command, not list, open or close", async () => {
  const who = { name: 'Claude', color: '#d97757' };
  const hub = fakeHub({ list: () => ({ tabs: [] }), wait: () => ({ tab: TAB, ready: true, waitedMs: 10 }), close: () => ({}), shot: () => ({ tab: TAB, jpeg: '', width: 1, height: 1, scale: 1 }) });
  const c = ctx([personal], hub, { who });
  for (const [tool, args] of [['browser_click', { element: 2 }], ['browser_type', { text: 'hi' }], ['browser_keys', { keys: 'Enter' }], ['browser_scroll', { direction: 'down' }],
    ['browser_read', {}], ['browser_open', { url: 'https://example.com' }], ['browser_screenshot', {}], ['browser_list', {}], ['browser_wait', {}], ['browser_close', { tab: 5 }]]) await runTool(c, tool, args);
  const carried = hub.calls.filter((x) => x.args && x.args.who).map((x) => x.cmd);
  assert.deepEqual(carried, ['click', 'type', 'keys', 'scroll', 'read', 'shot', 'wait']);
  assert.deepEqual(hub.calls[0].args.who, who);
});

test('a wait answers ready, or still not ready, never as an error', async () => {
  const ready = fakeHub({ wait: () => ({ tab: TAB, ready: true, waitedMs: 1400 }) });
  const r = await runTool(ctx([personal], ready), 'browser_wait', { text: 'Result is ready' });
  assert.equal(r.text, 'Chrome \'Personal\', tab 5: ready after 1.4 s. Now: "Orders" https://example.com/orders');
  assert.deepEqual(ready.calls[0], { id: 'chrome:Default', cmd: 'wait', args: { tab: 'active', text: 'Result is ready', seconds: 10 }, timeoutMs: 15000 });
  const late = fakeHub({ wait: () => ({ tab: TAB, ready: false, waitedMs: 1000 }) });
  const r2 = await runTool(ctx([personal], late), 'browser_wait', { text: 'never here', seconds: 1 });
  assert.deepEqual(r2, { text: 'Chrome \'Personal\', tab 5: still not ready after 1 s (no "never here" on the page yet).' });
  const capped = fakeHub({ wait: () => ({ tab: TAB, ready: true, waitedMs: 0 }) });
  await runTool(ctx([personal], capped), 'browser_wait', { seconds: 99 });
  assert.deepEqual([capped.calls[0].args.seconds, capped.calls[0].timeoutMs], [30, 35000]);
});

test('scroll aims at an element or a point and says when nothing moved', async () => {
  const moved = fakeHub({ scroll: () => ({ tab: TAB, moved: true, where: 'clickable "Log"', scrollY: 0, scrollHeight: 3400 }) });
  const r = await runTool(ctx([personal], moved), 'browser_scroll', { element: 4, direction: 'down' });
  assert.equal(r.text, 'Chrome \'Personal\', tab 5: scrolled down inside clickable "Log"; the page is 0 pixels down of 3400.');
  assert.deepEqual(moved.calls[0].args, { tab: 'active', direction: 'down', n: 4 });
  const still = fakeHub({ scroll: () => ({ tab: TAB, moved: false, where: 'the page', scrollY: 0, scrollHeight: 3400 }) });
  const r2 = await runTool(ctx([personal], still), 'browser_scroll', { direction: 'up' });
  assert.equal(r2.text, 'Chrome \'Personal\', tab 5: nothing scrolled there (the page); try another element or point.');
});

test('a wait that runs out says why: text missing, text there but still changing, or still loading', async () => {
  const say = async (data, args) => (await runTool(ctx([personal], fakeHub({ wait: () => ({ tab: TAB, ready: false, waitedMs: 1000, ...data }) })), 'browser_wait', args)).text;
  assert.equal(await say({ found: false, quiet: true }, { text: 'Total', seconds: 1 }), 'Chrome \'Personal\', tab 5: still not ready after 1 s (no "Total" on the page yet).');
  assert.equal(await say({ found: true, quiet: false }, { text: 'Total', seconds: 1 }), 'Chrome \'Personal\', tab 5: still not ready after 1 s ("Total" is on the page, but the page is still changing).');
  assert.equal(await say({ found: true, quiet: false }, { seconds: 1 }), 'Chrome \'Personal\', tab 5: still not ready after 1 s (the page is still loading or changing).');
});

test('a scroll over a frame says it cannot tell', async () => {
  const r = await runTool(ctx([personal], fakeHub({ scroll: () => ({ tab: TAB, moved: null, where: 'a frame', scrollY: 0, scrollHeight: 900 }) })), 'browser_scroll', { direction: 'down', x: 10, y: 10 });
  assert.equal(r.text, 'Chrome \'Personal\', tab 5: scrolled down over a frame; it cannot see inside to tell whether anything moved.');
});

test('an older extension says to click Reload', async () => {
  const hub = fakeHub({ read: () => new Error('unknown command read') });
  const r = await runTool(ctx([{ ...personal, update: true }], hub), 'browser_read', {});
  assert.deepEqual(r, { error: "unknown command read (Chrome 'Personal' has an older Tasmeer Multi extension; the user must click Reload on its extensions page.)" });
  const r2 = await runTool(ctx([personal], fakeHub({ read: () => new Error('Tab 5 is not open any more.') })), 'browser_read', {});
  assert.deepEqual(r2, { error: 'Tab 5 is not open any more.' });
});

test('a read lists web component text, options, states and secret boxes', () => {
  const data = {
    tab: TAB, text: 'Order desk', cut: false,
    elements: [
      { n: 1, kind: 'select', name: 'Size', value: 'Small', options: ['Small', 'Large'], moreOptions: 3 },
      { n: 2, kind: 'button', name: 'Menu', expanded: false },
      { n: 3, kind: 'button', name: 'Filters', expanded: true },
      { n: 4, kind: 'tab', name: 'Details', selected: true },
      { n: 5, kind: 'code box', name: 'Verification code', value: '123456' }, // whatever the data holds, it is never shown
      { n: 6, kind: 'card box', name: 'Card number', value: '4242424242424242' },
      { n: 7, kind: 'password box', name: 'Password', value: 'hunter2' },
    ],
    components: [{ host: 'open-box', text: 'Open component text' }],
    more: 12,
  };
  const out = formatRead("Chrome 'Personal'", data);
  assert.match(out, /^Text inside web components:\n- open-box: Open component text$/m);
  assert.match(out, /^\[1\] select "Size" value "Small" \(options: Small, Large, and 3 more\)$/m);
  assert.match(out, /^\[2\] button "Menu" \(collapsed\)$/m);
  assert.match(out, /^\[3\] button "Filters" \(expanded\)$/m);
  assert.match(out, /^\[4\] tab "Details" \(selected\)$/m);
  assert.match(out, /^\[5\] code box "Verification code" \(never read\)$/m);
  assert.match(out, /^\[6\] card box "Card number" \(never read\)$/m);
  assert.match(out, /^\[7\] password box "Password" \(never read\)$/m);
  assert.ok(!/123456|4242424242424242|hunter2/.test(out));
  assert.match(out, /12 more things on this page are not listed/);
  // a plain read keeps the lines it always had
  const plain = formatRead("Chrome 'Personal'", { tab: TAB, text: 'Hi', cut: false, elements: [{ n: 1, kind: 'button', name: 'Go' }] });
  assert.ok(!/web components|more things/.test(plain));
  assert.match(plain, /^\[1\] button "Go"$/m);
});

test('find answers list elements then lines', async () => {
  const hub = fakeHub({ find: () => ({ tab: TAB, elements: [{ n: 3, kind: 'text box', name: 'Search orders' }, { n: 9, kind: 'link', name: 'All orders', href: 'https://example.com/orders' }], lines: ['Order desk', 'Your order shipped'] }) });
  const r = await runTool(ctx([personal], hub), 'browser_find', { text: 'order', kind: 'link' });
  assert.deepEqual(hub.calls[0], { id: 'chrome:Default', cmd: 'find', args: { tab: 'active', text: 'order', kind: 'link' }, timeoutMs: 30000 });
  const lines = r.text.split('\n');
  assert.equal(lines[0], 'Chrome \'Personal\', tab 5: "Orders" https://example.com/orders');
  const iEl = lines.indexOf('[3] text box "Search orders"');
  const iLine = lines.indexOf('Order desk');
  assert.ok(iEl > 0 && iLine > iEl, r.text);
  assert.ok(lines.includes('[9] link "All orders" -> https://example.com/orders'));
  assert.ok(lines.includes('Your order shipped'));
  const none = await runTool(ctx([personal], fakeHub({ find: () => ({ tab: TAB, elements: [], lines: [] }) })), 'browser_find', { text: 'zzz' });
  assert.equal(none.text, 'Chrome \'Personal\', tab 5: Nothing on this page matches "zzz".');
  assert.deepEqual(await runTool(ctx([personal], fakeHub()), 'browser_find', {}), { error: 'Say what to find ("text").' });
});

test('click, type and scroll can name what they mean', async () => {
  const hub = fakeHub();
  await runTool(ctx([personal], hub), 'browser_click', { name: 'Save' });
  assert.deepEqual(hub.calls[0].args, { tab: 'active', name: 'Save' });
  assert.deepEqual(await runTool(ctx([personal], fakeHub()), 'browser_click', {}), { error: 'Say what to click: "element" (a number from browser_read), "name" (what it says), or "x" and "y" (pixels in the last screenshot).' });
  await runTool(ctx([personal], hub), 'browser_type', { name: 'Search orders', text: 'abc' });
  assert.deepEqual(hub.calls[1].args, { tab: 'active', name: 'Search orders', text: 'abc' });
  await runTool(ctx([personal], hub), 'browser_scroll', { name: 'Log', direction: 'down' });
  assert.deepEqual(hub.calls[2].args, { tab: 'active', name: 'Log', direction: 'down' });
});

test('an old extension asked to find gets the Reload hint', async () => {
  const hub = fakeHub({ find: () => new Error('unknown command find') });
  const r = await runTool(ctx([{ ...personal, update: true }], hub), 'browser_find', { text: 'order' });
  assert.deepEqual(r, { error: "unknown command find (Chrome 'Personal' has an older Tasmeer Multi extension; the user must click Reload on its extensions page.)" });
});

test('a read lists each frame under its site, and its things say which frame they are in', () => {
  const out = formatRead("Chrome 'Personal'", {
    tab: TAB, text: 'Top text', cut: false,
    elements: [{ n: 1, kind: 'button', name: 'Go' }, { n: 2, kind: 'button', name: 'Pay', frame: 'pay.example.com' }],
    frames: [{ site: 'pay.example.com', text: 'Inside the pay frame', clickable: 1 }, { site: 'ads.example.net', text: '', clickable: 0 }],
  });
  assert.match(out, /^Frame \(pay\.example\.com\):\nInside the pay frame\n\(1 thing to click or type into in this frame, listed below\)$/m);
  assert.match(out, /^Frame \(ads\.example\.net\):\n\(no text in this frame\)$/m);
  assert.match(out, /^\[2\] button "Pay" \(in the pay\.example\.com frame\)$/m);
  assert.match(out, /^\[1\] button "Go"$/m);
});

test('a thing in a frame that cannot be located has no number and says to use a screenshot point', () => {
  const out = formatRead("Chrome 'Personal'", {
    tab: TAB, text: 'Top', cut: false,
    elements: [{ n: null, noNumber: true, kind: 'button', name: 'Hidden go', frame: 'ads.example.net' }],
    frames: [{ site: 'ads.example.net', text: 'Ad text', clickable: 0 }],
  });
  assert.match(out, /^- button "Hidden go" \(in the ads\.example\.net frame; not clickable by number; use a screenshot point\)$/m);
  assert.ok(!/\[null\]/.test(out));
});

test('click, hover and drag arguments are checked', async () => {
  const run = (tool, args) => runTool(ctx([personal], fakeHub()), tool, args);
  assert.deepEqual(await run('browser_click', { name: 'Save', button: 'back' }), { error: '"button" is left, right or middle.' });
  assert.deepEqual(await run('browser_click', { name: 'Save', count: 4 }), { error: '"count" is 1, 2 or 3.' });
  assert.deepEqual(await run('browser_click', { name: 'Save', modifiers: 'ctrl+hyper' }), { error: '"modifiers" are keys like "ctrl", "shift" or "ctrl+shift".' });
  assert.deepEqual(await run('browser_hover', {}), { error: 'Say what to hover over: "element" (a number from browser_read), "name" (what it says), or "x" and "y" (pixels in the last screenshot).' });
  const drag = { error: 'Say where to drag from and to ("from" and "to", each an element, a name or x and y).' };
  assert.deepEqual(await run('browser_drag', {}), drag);
  assert.deepEqual(await run('browser_drag', { from: { name: 'A' } }), drag);
  assert.deepEqual(await run('browser_drag', { from: { name: 'A' }, to: { x: 5 } }), drag);
  // good arguments go through: the element number becomes "n", the kinds are passed as they are
  const hub = fakeHub({ click: () => ({ tab: TAB, target: 'button "Save"', menu: 'none', done: { button: 'right', count: 2, modifiers: 10 } }), drag: () => ({ tab: TAB, from: 'card "A"', to: 'the point 5, 6', html5: true }) });
  const r = await runTool(ctx([personal], hub), 'browser_click', { name: 'Save', button: 'right', count: 2, modifiers: 'ctrl+shift' });
  assert.deepEqual(hub.calls[0].args, { tab: 'active', name: 'Save', button: 'right', count: 2, modifiers: 'ctrl+shift' });
  assert.match(r.text, /no menu of its own here/);
  assert.match(r.text, /right-double-clicked button "Save" with ctrl\+shift held/);
  const d = await runTool(ctx([personal], hub), 'browser_drag', { from: { element: 3 }, to: { x: 5, y: 6 } });
  assert.deepEqual(hub.calls[1].args, { tab: 'active', from: { n: 3 }, to: { x: 5, y: 6 } });
  assert.match(d.text, /drag and drop/);
});

test('a click is worded from what the extension says it did, and an old extension is not believed', async () => {
  const echo = (done) => fakeHub({ click: () => ({ tab: TAB, target: 'button "Save"', ...(done ? { done } : {}) }) });
  const said = await runTool(ctx([personal], echo({ button: 'left', count: 2, modifiers: 0 })), 'browser_click', { name: 'Save', count: 3 });
  assert.match(said.text, /^Chrome 'Personal', tab 5: double-clicked button "Save"\./, 'the echo wins over what was asked');
  const mid = await runTool(ctx([personal], echo({ button: 'middle', count: 1, modifiers: 0 })), 'browser_click', { name: 'Save', button: 'middle' });
  assert.match(mid.text, /middle-clicked button "Save"\./);
  const old = "Chrome 'Personal': the browser's Tasmeer Multi extension did not say what kind of click it made; it may be older than the app. Open its extensions page and click Reload on Tasmeer Multi.";
  for (const args of [{ name: 'Save', button: 'right' }, { name: 'Save', count: 2 }, { name: 'Save', modifiers: 'ctrl' }]) {
    assert.deepEqual(await runTool(ctx([personal], echo(null)), 'browser_click', args), { error: old }, JSON.stringify(args));
  }
  const plain = await runTool(ctx([personal], echo(null)), 'browser_click', { name: 'Save' });
  assert.equal(plain.text, "Chrome 'Personal', tab 5: clicked button \"Save\". Now: \"Orders\" https://example.com/orders");
  const left = await runTool(ctx([personal], echo(null)), 'browser_click', { name: 'Save', button: 'left', count: 1 });
  assert.match(left.text, /: clicked button "Save"\./, 'explicit defaults need no echo');
});

test('typed counts come from the extension; an old extension keeps the length of the text; repeat is 1 to 50', async () => {
  const counted = await runTool(ctx([personal], fakeHub({ type: () => ({ tab: TAB, typed: 3, skipped: 1 }) })), 'browser_type', { text: 'a👍\nb' });
  assert.match(counted.text, /typed 3 characters \(left out 1 new line: a one-line box\)\./);
  const spaced = await runTool(ctx([personal], fakeHub({ type: () => ({ tab: TAB, typed: 300, skipped: 0, replaced: 2 }) })), 'browser_type', { text: 'x'.repeat(300) });
  assert.match(spaced.text, /typed 300 characters \(2 new lines became spaces: a one-line box\)\./);
  assert.doesNotMatch(spaced.text, /left out/);
  const one = await runTool(ctx([personal], fakeHub({ type: () => ({ tab: TAB, typed: 300, skipped: 0, replaced: 1 }) })), 'browser_type', { text: 'x'.repeat(300) });
  assert.match(one.text, /\(1 new line became a space: a one-line box\)/);
  const old = await runTool(ctx([personal], fakeHub({ type: () => ({ tab: TAB }) })), 'browser_type', { text: 'abcd' });
  assert.match(old.text, /typed 4 characters\./);
  assert.deepEqual(await runTool(ctx([personal], fakeHub()), 'browser_keys', { keys: 'Enter', repeat: 51 }), { error: '"repeat" is a whole number from 1 to 50.' });
  const rep = await runTool(ctx([personal], fakeHub()), 'browser_keys', { keys: 'Down', repeat: 3 });
  assert.match(rep.text, /pressed Down 3 times\./);
});

test('select, upload and nav arguments are checked and sent', async () => {
  const run = (tool, args, answers) => runTool(ctx([personal], fakeHub(answers)), tool, args);
  assert.deepEqual(await run('browser_select', { options: ['Large'] }), { error: 'Say which dropdown: "element" (a number from browser_read), or "name" (what it says).' });
  assert.deepEqual(await run('browser_select', { name: 'Size' }), { error: 'Say which option to choose ("options": the words an option shows).' });
  assert.deepEqual(await run('browser_nav', { go: 'sideways' }), { error: '"go" is back, forward or reload.' });
  const hub = fakeHub({ select: () => ({ tab: TAB, target: 'select "Size"', chosen: ['Large'] }), nav: () => ({ tab: TAB, loading: false }) });
  const s = await runTool(ctx([personal], hub, { who: { name: 'Claude' } }), 'browser_select', { name: 'Size', options: 'Large' });
  assert.deepEqual(hub.calls[0].args, { tab: 'active', name: 'Size', options: ['Large'], who: { name: 'Claude' } });
  assert.equal(s.text, "Chrome 'Personal', tab 5: chose \"Large\" in select \"Size\". Now: \"Orders\" https://example.com/orders");
  const n = await runTool(ctx([personal], hub), 'browser_nav', { go: 'back' });
  assert.deepEqual(hub.calls[1].args, { tab: 'active', go: 'back' });
  assert.match(n.text, /^Chrome 'Personal', tab 5: went back\. Now: "Orders"/);
  const f = await runTool(ctx([personal], hub), 'browser_nav', { go: 'forward' });
  assert.match(f.text, /went forward\./);
  const rl = await runTool(ctx([personal], hub), 'browser_nav', { go: 'reload' });
  assert.match(rl.text, /reloaded the page\./);
});

test('an upload is checked in the app first, then sent with the checked files', async () => {
  const f = path.join(os.tmpdir(), 'tm-upload-test-' + process.pid + '.txt');
  fs.writeFileSync(f, 'hello');
  try {
    assert.deepEqual(await runTool(ctx([personal], fakeHub()), 'browser_upload', { name: 'Upload a file', files: ['nope.txt'] }), { error: 'Give whole paths, like C:\\Users\\you\\file.pdf: "nope.txt" is not one.' });
    assert.deepEqual(await runTool(ctx([personal], fakeHub()), 'browser_upload', { files: [f] }), { error: 'Say which upload button: "element" (a number from browser_read), or "name" (what it says).' });
    const hub = fakeHub({ upload: () => ({ tab: TAB, target: 'button "Upload a file"', count: 1 }) });
    const r = await runTool(ctx([personal], hub), 'browser_upload', { name: 'Upload a file', files: [f] });
    assert.deepEqual(hub.calls[0].args, { tab: 'active', name: 'Upload a file', files: [f] });
    assert.match(r.text, /attached 1 file through button "Upload a file"\. Now: /);
    const no = await runTool(ctx([personal], fakeHub({ upload: () => new Error('file-access') })), 'browser_upload', { name: 'Upload a file', files: [f] });
    assert.deepEqual(no, { error: 'Uploading needs "Allow access to file URLs" for Tasmeer Multi in Chrome \'Personal\': open its extensions page, click Details on Tasmeer Multi and turn it on (once).' });
  } finally { fs.rmSync(f, { force: true }); }
});

test('a tab that an action opened is reported, and read: true brings the fresh page in the same answer', async () => {
  const opened = [{ id: 9, title: 'Second', url: 'https://example.com/second' }];
  const hub = fakeHub({
    click: () => ({ tab: TAB, target: 'link "Open"', opened }),
    wait: () => ({ tab: TAB, ready: true, waitedMs: 300 }),
    read: () => ({ tab: TAB, text: 'Fresh words', elements: [] }),
  });
  const a = await runTool(ctx([personal], hub), 'browser_click', { name: 'Open' });
  assert.match(a.text, /Now: "Orders" https:\/\/example\.com\/orders; it opened tab 9: "Second" https:\/\/example\.com\/second$/);
  assert.equal(hub.calls.length, 1, 'no read without read: true');
  const b = await runTool(ctx([personal], hub), 'browser_click', { name: 'Open', read: true });
  assert.deepEqual(hub.calls.slice(1).map((c) => c.cmd), ['click', 'wait', 'read']);
  assert.ok(!('read' in hub.calls[1].args), 'read: true stays in the app');
  assert.deepEqual(hub.calls[2].args, { tab: 5, quietMs: 300, seconds: 2 });
  assert.match(b.text, /it opened tab 9[^\n]*\n\nChrome 'Personal', tab 5: "Orders" https:\/\/example\.com\/orders\n\nFresh words/);
});

test('read: true is accepted by click, hover, drag, type, keys, select and nav only', async () => {
  const cases = [['browser_click', { name: 'A' }], ['browser_hover', { name: 'A' }], ['browser_drag', { from: { name: 'A' }, to: { name: 'B' } }], ['browser_type', { text: 'x' }], ['browser_keys', { keys: 'Enter' }], ['browser_select', { name: 'A', options: ['B'] }], ['browser_nav', { go: 'reload' }]];
  for (const [tool, args] of cases) {
    const hub = fakeHub({ read: () => ({ tab: TAB, text: 'Fresh', elements: [] }) });
    const r = await runTool(ctx([personal], hub), tool, { ...args, read: true });
    assert.deepEqual(hub.calls.map((c) => c.cmd).slice(-2), ['wait', 'read'], tool);
    assert.match(r.text, /Fresh/, tool);
  }
  const { BROWSER_TOOLS } = require('../src/browsers/schema.js');
  const withRead = BROWSER_TOOLS.filter((t) => t.inputSchema.properties.read).map((t) => t.name).sort();
  assert.deepEqual(withRead, ['browser_click', 'browser_drag', 'browser_hover', 'browser_keys', 'browser_nav', 'browser_select', 'browser_type']);
});

test('a wait for text to go says what is still there', async () => {
  const hub = fakeHub({ wait: () => ({ tab: TAB, ready: false, waitedMs: 2000, found: true, still: true, quiet: true }) });
  const r = await runTool(ctx([personal], hub), 'browser_wait', { gone: 'Loading...', seconds: 2 });
  assert.deepEqual(hub.calls[0].args, { tab: 'active', gone: 'Loading...', seconds: 2 });
  assert.match(r.text, /"Loading\.\.\." is still on the page/);
});

// ---------- asking before a chat uses a new site (Dec 2, 2026) ----------
const NEWTAB = { id: 5, title: 'App', url: 'https://app.example.com/x' };
const askRow = (extra = {}) => ({ ...personal, askSites: true, sites: [], ...extra });
const siteHub = (more = {}) => fakeHub({ where: () => ({ tab: NEWTAB }), read: () => ({ tab: NEWTAB, text: 'Hello app', cut: false, elements: [] }), ...more });
function asker(answer) {
  const asked = []; const saved = [];
  return { asked, saved, ask: async (req) => { asked.push(req); return typeof answer === 'function' ? answer(req) : answer; }, allowAlways: (id, site) => saved.push([id, site]) };
}

test('browser_console and browser_network ask about a new site like any page read, and carry expectSite', async () => {
  const empty = { tab: NEWTAB, since: 1, fresh: false, entries: [] };
  for (const tool of ['browser_console', 'browser_network']) {
    const cmd = tool === 'browser_console' ? 'console' : 'network';
    const hub = siteHub({ [cmd]: () => empty }); const no = asker('deny');
    const r = await runTool(ctx([askRow()], hub, no), tool, {});
    assert.equal(r.error, 'The user did not allow app.example.com for this chat.', tool);
    assert.deepEqual(hub.calls.map((x) => x.cmd), ['where'], tool + ': nothing is read without the OK');
    const hub2 = siteHub({ [cmd]: () => empty }); const yes = asker('chat');
    await runTool(ctx([askRow()], hub2, yes), tool, {});
    assert.equal(yes.asked[0].site, 'app.example.com', tool);
    assert.deepEqual(hub2.calls.map((x) => x.cmd), ['where', cmd], tool);
    assert.equal(hub2.calls[1].args.expectSite, 'app.example.com', tool);
  }
});

test('a new site asks before reading, and "Allow for this chat" is remembered', async () => {
  const hub = siteHub(); const a = asker('chat'); const run = {};
  const c = (extra) => ctx([askRow()], hub, { run, ...a, who: { name: 'Claude' }, ...extra });
  const r = await runTool(c(), 'browser_read', {});
  assert.ok(r.text.includes('Hello app'), JSON.stringify(r));
  assert.equal(a.asked.length, 1);
  assert.deepEqual(a.asked[0], { kind: 'site', site: 'app.example.com', rowId: 'chrome:Default', label: "Chrome 'Personal'", who: 'Claude' });
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['where', 'read']);
  assert.equal(hub.calls[1].args.expectSite, 'app.example.com');
  assert.equal(hub.calls[1].args.tab, 5, 'the tab that was checked is the tab that is read');
  await runTool(c(), 'browser_read', {});
  assert.equal(a.asked.length, 1, 'the same chat is not asked again');
  assert.equal(a.saved.length, 0);
  await runTool(ctx([askRow()], hub, { run: {}, ...a }), 'browser_read', {});
  assert.equal(a.asked.length, 2, 'another chat asks again');
});

test('"Don\'t allow" refuses with a sentence', async () => {
  const hub = siteHub(); const a = asker('deny');
  const r = await runTool(ctx([askRow()], hub, a), 'browser_read', {});
  assert.equal(r.error, 'The user did not allow app.example.com for this chat.');
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['where']);
});

test('no answer is a no, in words', async () => {
  const hub = siteHub(); const a = asker({ answer: 'deny', reason: 'no answer' });
  const r = await runTool(ctx([askRow()], hub, a), 'browser_read', {});
  assert.equal(r.error, 'The user did not answer whether this chat may use app.example.com (asked for 10 minutes), so it is not allowed.');
});

test('"Always allow" is saved for that browser', async () => {
  const hub = siteHub(); const a = asker('always'); const run = {};
  const r = await runTool(ctx([askRow()], hub, { run, ...a }), 'browser_read', {});
  assert.ok(r.text.includes('Hello app'));
  assert.deepEqual(a.saved, [['chrome:Default', 'app.example.com']]);
  await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, { run: {}, ...a }), 'browser_read', {});
  assert.equal(a.asked.length, 1, 'a saved site is never asked');
});

test('browser_open asks before opening a new site', async () => {
  const hub = fakeHub({ open: () => ({ tab: NEWTAB }) }); const a = asker('deny');
  const r = await runTool(ctx([askRow()], hub, a), 'browser_open', { url: 'https://www.new.example/page' });
  assert.equal(r.error, 'The user did not allow new.example for this chat.');
  assert.equal(hub.calls.length, 0);
  const b = asker('chat');
  const ok = await runTool(ctx([askRow()], hub, b), 'browser_open', { url: 'new.example' });
  assert.equal(b.asked[0].site, 'new.example');
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['open']);
  assert.ok(ok.text.includes('opened tab 5'));
  const c = asker('deny');
  await runTool(ctx([askRow()], hub, c), 'browser_open', { url: 'http://localhost:3000/' });
  assert.equal(c.asked.length, 0, 'a local page never asks');
});

test('a browser with asking off never asks', async () => {
  const hub = siteHub(); const a = asker('deny');
  const r = await runTool(ctx([askRow({ askSites: false })], hub, a), 'browser_read', {});
  assert.ok(r.text.includes('Hello app'));
  assert.equal(a.asked.length, 0);
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['read'], 'no where either, and no expectSite');
  assert.equal(hub.calls[0].args.expectSite, undefined);
});

test('a local page is read without asking', async () => {
  const local = { id: 5, title: 'Dev', url: 'http://localhost:3000/' };
  const hub = fakeHub({ where: () => ({ tab: local }), read: () => ({ tab: local, text: 'Local', cut: false, elements: [] }) }); const a = asker('deny');
  const r = await runTool(ctx([askRow()], hub, a), 'browser_read', {});
  assert.ok(r.text.includes('Local'));
  assert.equal(a.asked.length, 0);
  assert.equal(hub.calls[1].args.expectSite, '', 'a page that never asks is still watched, so a move to a real site is refused');
});

test('a tab that moved to another site since the check is refused by the extension', async () => {
  const hub = siteHub({ read: () => new Error('The page moved to other.example; try again.') });
  const r = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, asker('chat')), 'browser_read', {});
  assert.equal(r.error, 'The page moved to other.example; try again.');
});

test('after a click moves to a new site, the read it brings waits for the OK', async () => {
  const OTHER = { id: 5, title: 'Other', url: 'https://other.example/y' };
  const hub = fakeHub({ where: () => ({ tab: NEWTAB }), click: () => ({ tab: OTHER, target: 'link "Go"' }), wait: () => ({ tab: OTHER, ready: true }), read: () => ({ tab: OTHER, text: 'Other site text', cut: false, elements: [] }) });
  const a = asker('deny');
  const r = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, a), 'browser_click', { name: 'Go', read: true });
  assert.equal(a.asked.length, 1);
  assert.equal(a.asked[0].site, 'other.example');
  assert.ok(r.text.includes('clicked'), 'the click happened and is reported');
  assert.ok(!r.text.includes('Other site text'), 'the page was not read');
  assert.ok(r.text.includes('The user did not allow other.example for this chat.'));
  assert.ok(!hub.calls.some((x) => x.cmd === 'read'));
  const b = asker('chat');
  const ok = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, b), 'browser_click', { name: 'Go', read: true });
  assert.ok(ok.text.includes('Other site text'));
});

test('a late navigation after the click: the read meets "page moved", asks for the new site, then reads', async () => {
  const OTHER = { id: 5, title: 'Other', url: 'https://other.example/y' };
  let wheres = 0;
  const moved = (a) => { if (a.expectSite !== (wheres > 1 ? 'other.example' : 'app.example.com')) throw new Error('The page moved to other.example; try again.'); };
  const hub = fakeHub({
    where: () => { wheres += 1; return { tab: wheres > 1 ? OTHER : NEWTAB }; },
    click: () => ({ tab: NEWTAB, target: 'link "Go"' }), // the click's reply is still on the old address
    wait: () => ({ tab: OTHER, ready: true }),
    read: () => ({ tab: OTHER, text: 'Other site text', cut: false, elements: [] }),
  });
  const base = hub.command;
  hub.command = async (id, cmd, args, opts) => { if ((cmd === 'wait' || cmd === 'read') && wheres <= 1 && args.expectSite === 'app.example.com') { hub.calls.push({ id, cmd, args }); throw new Error('The page moved to other.example; try again.'); } return base(id, cmd, args, opts); };
  const a = asker('deny');
  const r = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, a), 'browser_click', { name: 'Go', read: true });
  assert.equal(a.asked.length, 1);
  assert.equal(a.asked[0].site, 'other.example');
  assert.ok(!r.text.includes('Other site text'), 'not read without the OK');
  assert.ok(r.text.includes('The user did not allow other.example for this chat.'));
  const b = asker('chat'); wheres = 0;
  const ok = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, b), 'browser_click', { name: 'Go', read: true });
  assert.ok(ok.text.includes('Other site text'), ok.text);
  assert.equal(hub.calls.filter((x) => x.cmd === 'read').pop().args.expectSite, 'other.example');
});

test('console and network asks are sent in the extension\'s words and answered line by line', async () => {
  const at = new Date(2026, 11, 2, 9, 5, 7).getTime();
  const hub = fakeHub({
    console: () => ({ tab: TAB, since: at, fresh: false, entries: [{ t: at, level: 'error', text: 'Boom 42 token=abc', source: 'http://x.test/a.js:3' }, { t: at, level: 'log', text: 'Bearer abcdef123456 sent', source: 'console' }] }),
    network: () => ({ tab: TAB, since: at, fresh: false, entries: [{ t: at, method: 'GET', url: 'http://x.test/missing', status: 404, type: 'fetch', size: 9, ms: 12, failed: true }, { t: at, method: 'GET', url: 'http://x.test/api?token=abc123secret&page=2', status: undefined, type: 'xhr', failed: true, reason: 'ERR_FAILED' }] }),
  });
  const c = await runTool(ctx([personal], hub), 'browser_console', { errors_only: true, match: 'Boom', clear: true });
  assert.deepEqual(hub.calls[0].args, { tab: 'active', errorsOnly: true, match: 'Boom', clear: true });
  assert.match(c.text, /^Chrome 'Personal', tab 5: 2 console messages since 09:05:07, now cleared:\n\[09:05:07\] error: Boom 42 token=abc \(http:\/\/x\.test\/a\.js:3\)\n\[09:05:07\] log: Bearer \[hidden\] sent \(console\)$/);
  const n = await runTool(ctx([personal], hub), 'browser_network', { failed_only: true });
  assert.deepEqual(hub.calls[1].args, { tab: 'active', failedOnly: true });
  assert.match(n.text, /\[09:05:07\] GET http:\/\/x\.test\/missing -> 404 fetch 9 B 12 ms\n/);
  assert.match(n.text, /api\?token=\[hidden\]&page=2 -> failed: ERR_FAILED xhr - - ms$/);
  const first = await runTool(ctx([personal], fakeHub({ console: () => ({ tab: TAB, since: at, fresh: true, entries: [] }) })), 'browser_console', {});
  assert.equal(first.text, "Chrome 'Personal', tab 5: capturing console messages from now (09:05:07). Reload the page (browser_nav, go: reload) to see what it says while it starts.");
});

// ---------- where dialogs (Dec 2, 2026) meet the site gate and batches ----------
test('browser_dialog acts on the tab\'s current site like any acting tool: it asks first, and carries expectSite', async () => {
  const answered = { tab: NEWTAB, answered: true, type: 'confirm', message: 'Delete it?' };
  const hub = siteHub({ dialog: () => answered }); const no = asker('deny');
  const r = await runTool(ctx([askRow()], hub, no), 'browser_dialog', { accept: true });
  assert.equal(r.error, 'The user did not allow app.example.com for this chat.');
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['where'], 'nothing is answered without the OK');
  const hub2 = siteHub({ dialog: () => answered }); const yes = asker('chat');
  const ok = await runTool(ctx([askRow()], hub2, yes), 'browser_dialog', { accept: true });
  assert.match(ok.text, /accepted the confirm "Delete it\?"/);
  assert.deepEqual(hub2.calls.map((x) => x.cmd), ['where', 'dialog']);
  assert.equal(hub2.calls[1].args.expectSite, 'app.example.com');
});

test('a command the open dialog refuses gives the dialog sentence, not a site ask, on an allowed site', async () => {
  const sentence = 'A confirm is open on this page: "Delete it?". Answer it with browser_dialog first.';
  const hub = siteHub({ click: () => new Error(sentence) }); const a = asker('deny');
  const r = await runTool(ctx([askRow({ sites: ['app.example.com'] })], hub, a), 'browser_click', { name: 'Save' });
  assert.equal(r.error, sentence);
  assert.equal(a.asked.length, 0);
});

test('browser_dialog can be a step of a batch', async () => {
  const hub = fakeHub({ dialog: () => ({ tab: TAB, answered: true, type: 'alert', message: 'Hi' }) });
  const r = await runTool(ctx([personal], hub), 'browser_batch', { steps: [{ tool: 'browser_dialog', args: { accept: true } }] });
  assert.ok(!r.error, JSON.stringify(r));
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['dialog']);
});

// ---------- JavaScript, asked every time (Dec 2, 2026) ----------
test('JavaScript asks every time and runs only when allowed', async () => {
  const JSTAB = { id: 5, title: 'Orders', url: 'https://app.example.com/orders' };
  const mk = (answer) => { const hub = fakeHub({ where: () => ({ tab: JSTAB }), js: () => ({ tab: JSTAB, value: '"Orders"' }) }); return { hub, a: asker(answer) }; };
  { // no: nothing is sent to the page
    const { hub, a } = mk('deny');
    const r = await runTool(ctx([askRow()], hub, { ...a, who: { name: 'Claude' } }), 'browser_js', { code: 'document.title' });
    assert.equal(r.error, 'The user did not allow this JavaScript.');
    assert.deepEqual(hub.calls.map((x) => x.cmd), ['where']);
    assert.deepEqual(a.asked[0], { kind: 'js', code: 'document.title', site: 'app.example.com', rowId: 'chrome:Default', label: "Chrome 'Personal'", who: 'Claude' });
  }
  { // yes: it runs, and the next run asks again
    const { hub, a } = mk('allow'); const run = {};
    const c = () => ctx([askRow()], hub, { run, ...a, who: { name: 'Claude' } });
    const r = await runTool(c(), 'browser_js', { code: 'document.title' });
    assert.equal(r.text, `Chrome 'Personal', tab 5: the code returned: "Orders"`);
    assert.deepEqual(hub.calls.map((x) => x.cmd), ['where', 'js']);
    assert.equal(hub.calls[1].args.code, 'document.title');
    assert.equal(hub.calls[1].args.expectSite, 'app.example.com');
    await runTool(c(), 'browser_js', { code: '1+1' });
    assert.equal(a.asked.length, 2, 'asked again');
  }
  { // asking about sites off for this browser does not skip the JavaScript ask
    const { hub, a } = mk('deny');
    const r = await runTool(ctx([askRow({ askSites: false })], hub, a), 'browser_js', { code: '1' });
    assert.equal(r.error, 'The user did not allow this JavaScript.'); assert.equal(a.asked.length, 1);
  }
  { // nobody to ask: refused, never run
    const hub = fakeHub({ js: () => ({ tab: JSTAB, value: '1' }) });
    const r = await runTool(ctx([personal], hub), 'browser_js', { code: '1' });
    assert.equal(r.error, 'The user did not allow this JavaScript.'); assert.equal(hub.calls.length, 0);
  }
  { // answers
    const run = async (data) => { const hub = fakeHub({ where: () => ({ tab: JSTAB }), js: () => data }); return runTool(ctx([askRow()], hub, asker('allow')), 'browser_js', { code: 'x' }); };
    assert.equal((await run({ tab: JSTAB, error: 'ReferenceError: x is not defined' })).text, `Chrome 'Personal', tab 5: the code threw: ReferenceError: x is not defined`);
    assert.equal((await run({ tab: JSTAB, timedOut: true })).text, `Chrome 'Personal', tab 5: the code ran past 10 s and was stopped.`);
    assert.equal((await run({ tab: JSTAB })).text, `Chrome 'Personal', tab 5: the code returned: undefined`);
  }
  assert.equal((await runTool(ctx([askRow()], fakeHub(), asker('allow')), 'browser_js', { code: '  ' })).error, 'Say what JavaScript to run ("code").');
});

test('a JavaScript OK does not approve the site for other tools', async () => {
  const JSTAB = { id: 5, title: 'Orders', url: 'https://app.example.com/orders' };
  const hub = fakeHub({ where: () => ({ tab: JSTAB }), js: () => ({ tab: JSTAB, value: '1' }), read: () => ({ tab: JSTAB, text: 'Hello', cut: false, elements: [] }) });
  const kinds = []; const run = {};
  const ask = async (req) => { kinds.push(req.kind); return req.kind === 'js' ? 'allow' : 'deny'; };
  const c = () => ctx([askRow()], hub, { run, ask });
  await runTool(c(), 'browser_js', { code: '1' });
  assert.deepEqual(run.sites || {}, {});
  const r = await runTool(c(), 'browser_read', {});
  assert.deepEqual(kinds, ['js', 'site']);
  assert.equal(r.error, 'The user did not allow app.example.com for this chat.');
});

test('a batch pauses its clock while a JavaScript ask waits', async () => {
  const JSTAB = { id: 5, title: 'Orders', url: 'https://app.example.com/orders' };
  const hub = fakeHub({ where: () => ({ tab: JSTAB }), js: () => ({ tab: JSTAB, value: '2' }) });
  const c = ctx([askRow({ askSites: false })], hub, asker('allow'));
  const r = await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_js', args: { code: '1+1' } }] });
  assert.ok(r.text && /the code returned: 2/.test(r.text), JSON.stringify(r));
});

test('browser_open says "in the background" or "showed" only as the extension says it did', async () => {
  const tab = { id: 41, title: 'Example', url: 'https://example.com/' };
  const say = async (reply, args) => (await runTool(ctx([personal], fakeHub({ open: () => reply })), 'browser_open', { url: 'https://example.com', ...args })).text;
  assert.equal(await say({ tab, loading: false, background: true }, {}), "Chrome 'Personal': opened tab 41 in the background: \"Example\" https://example.com/");
  assert.equal(await say({ tab, loading: false, background: false }, { show: true }), "Chrome 'Personal': opened and showed tab 41: \"Example\" https://example.com/");
  assert.equal(await say({ tab, loading: false }, {}), "Chrome 'Personal': opened tab 41: \"Example\" https://example.com/"); // no echo: no claim
  assert.equal(await say({ tab, loading: false }, { show: true }), "Chrome 'Personal': opened tab 41: \"Example\" https://example.com/");
});

test('an older extension (no echo, row.update) gets the Reload hint on browser_open and no false claim', async () => {
  const tab = { id: 41, title: 'Example', url: 'https://example.com/' };
  const t = (await runTool(ctx([{ ...personal, update: true }], fakeHub({ open: () => ({ tab, loading: false }) })), 'browser_open', { url: 'https://example.com' })).text;
  assert.ok(!t.includes('in the background'), t);
  assert.ok(t.endsWith("has an older Tasmeer Multi extension, so the tab may have come to the front; the user must click Reload on its extensions page.)"), t);
});
