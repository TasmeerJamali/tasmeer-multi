// The browsers service the app runs (src/browsers/service.js, Nov 30, 2026): the rows of the Browsers panel,
// plugging a profile in, what the extension says (hello, gone, Disconnect, Cancel on the bar), and the chat tools
// on top. It never stops the app: without the ws package, or with every port taken, it says so and stays off.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createBrowsers } = require('../src/browsers/service.js');
const setup = require('../src/browsers/setup.js');

const SRC = path.join(__dirname, '..', 'src', 'extension');
const V = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8')).version; // the extension this app brings
const prof = (id, name, exe = 'C:\\b\\' + id.split(':')[0] + '.exe') => { const [browserKey, folder] = id.split(':'); return { id, browserKey, browser: { chrome: 'Chrome', edge: 'Edge' }[browserKey], folder, name, exe, extensionsUrl: browserKey + '://extensions/' }; };
const PROFILES = [prof('chrome:Default', 'Personal'), prof('chrome:Profile 1', 'work.example.com'), prof('edge:Default', 'Profile 1', null)];

// The hub, faked: tests make the extension say hello, go away, or press Disconnect / Cancel.
function hubs({ startError, answer } = {}) {
  const made = [];
  const make = (opts) => {
    const h = new EventEmitter(); h.opts = opts; h.live = new Map();
    h.start = async () => { if (startError) throw new Error(startError); return 47835; };
    h.stop = async () => {};
    h.isConnected = (id) => h.live.has(id);
    h.versionOf = (id) => h.live.get(id) || null;
    h.command = async (id, cmd, args) => (answer ? answer(id, cmd, args) : { tab: { id: 1, title: 'Orders', url: 'https://example.com/' } });
    h.hello = (id, version = V) => { h.live.set(id, version); h.emit('hello', { id, version }); };
    h.gone = (id) => { h.live.delete(id); h.emit('gone', { id }); };
    made.push(h); return h;
  };
  return { make, made };
}
function service({ hub = {}, loadWs, onStop, userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-svc-')) } = {}) {
  const clip = []; const launched = []; const changes = []; const h = hubs(hub);
  const s = createBrowsers({
    userData, srcExtDir: SRC, findProfiles: () => PROFILES,
    clipboard: { writeText: (t) => clip.push(t) }, launch: (exe, args) => launched.push([exe, args]),
    onChange: (st) => changes.push(st), onStop, log: () => {},
    loadWs: loadWs || (() => ({ WebSocketServer: function Fake() {} })), makeHub: h.make,
  });
  return { s, userData, clip, launched, changes, h };
}
const rowOf = (s, id) => s.state().rows.find((r) => r.id === id);

test('rows show every profile, not set up until its extension says hello', async () => {
  const { s, h } = service();
  await s.start();
  const st = s.state();
  assert.equal(st.note, '');
  assert.equal(st.codex, true);
  assert.deepEqual(st.rows.map((r) => [r.id, r.label, r.browser, r.profile, r.state, r.paired, r.allowed, r.update]), [
    ['chrome:Default', "Chrome 'Personal'", 'Chrome', 'Personal', 'new', false, true, false],
    ['chrome:Profile 1', "Chrome 'work.example.com'", 'Chrome', 'work.example.com', 'new', false, true, false],
    ['edge:Default', "Edge 'Profile 1'", 'Edge', 'Profile 1', 'new', false, true, false],
  ]);
  await s.connect('chrome:Default');
  assert.equal(rowOf(s, 'chrome:Default').state, 'new', 'still not set up: the extension has not said hello');
  h.made[0].hello('chrome:Default');
  assert.equal(rowOf(s, 'chrome:Default').state, 'connected');
});

test('connect makes the copy, copies its path and opens that profile on its extensions page', async () => {
  const { s, userData, clip, launched, h } = service();
  await s.start();
  const r = await s.connect('chrome:Default');
  const dir = setup.copyDirFor(userData, PROFILES[0]);
  assert.deepEqual(r, { path: dir, browser: 'Chrome', profile: 'Personal', extensionsUrl: 'chrome://extensions/', opened: true });
  const pairing = JSON.parse(fs.readFileSync(path.join(dir, 'pairing.json'), 'utf8'));
  assert.deepEqual(h.made[0].opts.pairingFor(pairing.kid), { id: 'chrome:Default', key: pairing.key }, 'the hub knows the new key by its id');
  assert.equal(pairing.label, "Chrome 'Personal'");
  assert.ok(fs.existsSync(path.join(dir, 'background.js')));
  assert.deepEqual(clip, [dir]);
  assert.deepEqual(launched, [['C:\\b\\chrome.exe', ['--profile-directory=Default', 'chrome://extensions/']]]);
  const e = await s.connect('edge:Default'); // no Edge program found: the steps say how to get there
  assert.equal(e.opened, false);
  assert.equal(launched.length, 1);
});

test('hello marks it connected and paired; closing marks it closed', async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-svc-'));
  const { s, h, changes } = service({ userData });
  await s.start();
  await s.connect('chrome:Default');
  h.made[0].hello('chrome:Default', '1.0.0');
  assert.deepEqual(changes.at(-1).rows.find((r) => r.id === 'chrome:Default').state, 'connected', 'the panel was told');
  const saved = setup.loadStore(path.join(userData, 'browsers.json')).profiles['chrome:Default'];
  assert.equal(saved.version, '1.0.0');
  assert.ok(saved.seenAt > 0);
  h.made[0].gone('chrome:Default');
  assert.deepEqual([rowOf(s, 'chrome:Default').state, rowOf(s, 'chrome:Default').paired], ['closed', true]);
  // the app remembers it after a restart
  const again = service({ userData });
  await again.s.start();
  assert.deepEqual([rowOf(again.s, 'chrome:Default').state, rowOf(again.s, 'chrome:Default').paired], ['closed', true]);
  // Disconnect in the browser's popup
  again.h.made[0].hello('chrome:Default');
  again.h.made[0].emit('bye', { id: 'chrome:Default', reason: 'paused' });
  again.h.made[0].gone('chrome:Default');
  assert.equal(rowOf(again.s, 'chrome:Default').state, 'paused');
});

test('an older extension shows the update flag', async () => {
  const { s, h } = service();
  await s.start();
  await s.connect('chrome:Default');
  h.made[0].hello('chrome:Default', '0.9.0');
  assert.equal(rowOf(s, 'chrome:Default').update, true);
  h.made[0].hello('chrome:Default', V);
  assert.equal(rowOf(s, 'chrome:Default').update, false);
  h.made[0].hello('chrome:Default', `${Number(V.split('.')[0]) + 1}.0.0`);
  assert.equal(rowOf(s, 'chrome:Default').update, false, 'a newer one is not older');
});

test("Cancel on the browser's bar switches that browser off", async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-svc-'));
  const { s, h } = service({ userData });
  await s.start();
  await s.connect('chrome:Default');
  h.made[0].hello('chrome:Default');
  h.made[0].emit('canceled', { id: 'chrome:Default', tabId: 3 });
  assert.equal(rowOf(s, 'chrome:Default').allowed, false);
  assert.equal(setup.loadStore(path.join(userData, 'browsers.json')).profiles['chrome:Default'].allowed, false);
  assert.deepEqual(await s.tool({}, 'browser_read', {}), { error: "The user stopped Tasmeer Multi in Chrome 'Personal' (Cancel on the browser's bar), so it is switched off. Ask the user before using it again." });
  assert.deepEqual(await s.tool({}, 'browser_read', {}), { error: "Chrome 'Personal' is switched off for chats; the user can switch it on in the Browsers panel." });
  s.allow('chrome:Default', true);
  assert.equal(rowOf(s, 'chrome:Default').allowed, true);
  assert.match((await s.tool({}, 'browser_read', {})).text, /^Chrome 'Personal', tab 1:/, 'usable again once switched back on');
});

test('a missing ws package leaves the app working and says what to do', async () => {
  const { s, h } = service({ loadWs: () => { throw new Error("Cannot find module 'ws'"); } });
  await s.start(); // resolves: never throws
  assert.equal(s.state().note, 'Browsers need npm install in the app folder.');
  assert.deepEqual(await s.tool({}, 'browser_list', {}), { error: 'Browsers need npm install in the app folder.' });
  assert.equal(h.made.length, 0);
  assert.equal(s.inUse(), false);
  assert.equal(s.state().rows.length, 3, 'the panel still lists the profiles');
});

test('all ports in use: the panel note and the tools say so', async () => {
  const sentence = 'Browsers are off: ports 47835-47839 are all in use on this PC.';
  const { s } = service({ hub: { startError: sentence } });
  await s.start();
  assert.equal(s.state().note, sentence);
  assert.deepEqual(await s.tool({}, 'browser_read', {}), { error: sentence });
});

test('when the browsers cannot start, Claude in Chrome is not taken away', async () => {
  // a profile plugged in before, then the app starts without `ws` or without a free port
  const pairedBefore = () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-svc-'));
    setup.saveStore(path.join(userData, 'browsers.json'), { profiles: { 'chrome:Default': { key: 'a'.repeat(64), allowed: true, seenAt: 5, version: '1.0.0', pausedAt: null } } });
    return userData;
  };
  const noWs = service({ userData: pairedBefore(), loadWs: () => { throw new Error("Cannot find module 'ws'"); } });
  await noWs.s.start();
  assert.equal(noWs.s.inUse(), false, 'no ws: chats keep Claude in Chrome');
  const noPort = service({ userData: pairedBefore(), hub: { startError: 'Browsers are off: ports 47835-47839 are all in use on this PC.' } });
  await noPort.s.start();
  assert.equal(noPort.s.inUse(), false, 'no port: chats keep Claude in Chrome');
  const fine = service({ userData: pairedBefore() });
  await fine.s.start();
  assert.equal(fine.s.inUse(), true, 'working: a plugged-in browser is in use even while closed');
});

test('inUse only counts paired browsers that are switched on', async () => {
  const { s, h } = service();
  await s.start();
  assert.equal(s.inUse(), false);
  await s.connect('chrome:Default');
  assert.equal(s.inUse(), false, 'set up but never connected');
  h.made[0].hello('chrome:Default');
  assert.equal(s.inUse(), true);
  s.allow('chrome:Default', false);
  assert.equal(s.inUse(), false);
  s.allow('chrome:Default', true);
  h.made[0].gone('chrome:Default');
  assert.equal(s.inUse(), true, 'a closed but plugged-in browser still keeps Claude in Chrome off');
});

// Dec 4, 2026 (Tasmeer: "just work on them automatically"): a browser works on sites without asking unless the user turns
// "Ask before new sites" on for it.
test('asking is off by default (the tools work on sites by themselves) and sites are kept per browser', async () => {
  const { s, userData, h } = service();
  await s.start();
  h.made[0].hello('chrome:Default');
  assert.equal(rowOf(s, 'chrome:Default').askSites, false);
  assert.deepEqual(rowOf(s, 'chrome:Default').sites, []);
  await s.connect('chrome:Default'); await s.connect('chrome:Profile 1');
  s.allowSite('chrome:Default', 'app.example.com'); s.allowSite('chrome:Default', 'app.example.com'); s.allowSite('chrome:Default', 'b.example');
  assert.deepEqual(rowOf(s, 'chrome:Default').sites, ['app.example.com', 'b.example'], 'no duplicates');
  assert.deepEqual(rowOf(s, 'chrome:Profile 1').sites, []);
  s.forgetSite('chrome:Default', 'app.example.com');
  assert.deepEqual(rowOf(s, 'chrome:Default').sites, ['b.example']);
  s.setAskSites('chrome:Default', true);
  assert.equal(rowOf(s, 'chrome:Default').askSites, true);
  assert.equal(rowOf(s, 'chrome:Profile 1').askSites, false);
  const again = service({ userData });
  await again.s.start();
  assert.equal(rowOf(again.s, 'chrome:Default').askSites, true, 'kept across restarts');
  assert.deepEqual(rowOf(again.s, 'chrome:Default').sites, ['b.example']);
});

test('the chat tool asks through the app and "Always allow" lands in the store', async () => {
  const { s, h } = service({ hub: { answer: () => ({ tab: { id: 1, title: 'App', url: 'https://app.example.com/' }, text: 'Hi', cut: false, elements: [] }) } });
  await s.start(); await s.connect('chrome:Default'); h.made[0].hello('chrome:Default');
  s.setAskSites('chrome:Default', true); // asking is off by default since Dec 4, 2026
  const asked = [];
  const r = await s.tool({}, 'browser_read', {}, { name: 'Claude' }, { ask: async (req) => { asked.push(req); return 'always'; } });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(asked[0].site, 'app.example.com');
  assert.deepEqual(rowOf(s, 'chrome:Default').sites, ['app.example.com']);
});

test('Stop names the chat that last used that tab', async () => {
  const stops = [];
  const { s, h } = service({ onStop: (ck) => stops.push(ck) });
  await s.start();
  await s.connect('chrome:Default');
  h.made[0].hello('chrome:Default');
  const who = { name: 'Claude', color: '#d97757' };
  await s.tool({}, 'browser_read', {}, who, { chatKey: 'chat-a' });
  await s.tool({}, 'browser_read', {}, who, { chatKey: 'chat-b' });
  h.made[0].emit('stop', { id: 'chrome:Default', tabId: 1 });
  assert.deepEqual(stops, ['chat-b'], 'the chat that used the tab last, not the first');
  await s.tool({}, 'browser_read', {}, who, { chatKey: 'chat-a' });
  h.made[0].emit('stop', { id: 'chrome:Default', tabId: 1 });
  assert.deepEqual(stops, ['chat-b', 'chat-a']);
  h.made[0].emit('stop', { id: 'chrome:Default', tabId: 77 });
  h.made[0].emit('stop', { id: 'edge:Default', tabId: 1 });
  assert.equal(stops.length, 2, 'a tab no chat used, or another browser, stops nothing');
});

test('removing an allowed site also takes it from chats that already used it', async () => {
  const { s, h } = service({ hub: { answer: () => ({ tab: { id: 1, title: 'App', url: 'https://app.example.com/' }, text: 'Hi', cut: false, elements: [] }) } });
  await s.start(); await s.connect('chrome:Default'); h.made[0].hello('chrome:Default');
  s.setAskSites('chrome:Default', true); // asking is off by default since Dec 4, 2026
  const runA = {}; const runB = {};
  await s.tool(runB, 'browser_read', { browser: 'chrome:Default' }, { name: 'Claude' }, { ask: async () => ({ answer: 'chat' }) });
  await s.tool(runA, 'browser_read', { browser: 'chrome:Default' }, { name: 'Claude' }, { ask: async () => ({ answer: 'always' }) });
  assert.ok(runB.sites['chrome:Default'].includes('app.example.com'), 'a chat that said "this chat" remembered it');
  assert.deepEqual(rowOf(s, 'chrome:Default').sites, ['app.example.com']);
  assert.ok(runA.sites && runA.sites['chrome:Default'].includes('app.example.com'), 'the chat remembered it');
  s.forgetSite('chrome:Default', 'app.example.com');
  assert.deepEqual(runA.sites['chrome:Default'], []);
  assert.deepEqual(runB.sites['chrome:Default'], []);
});
