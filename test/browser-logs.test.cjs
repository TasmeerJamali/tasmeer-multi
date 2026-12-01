// The console and network capture (src/extension/logs.js), run in a plain node context with a stand-in for the worker's
// globals: what is kept is cleaned before it is cut, the page's secret values are remembered for the capture's life, an
// unreadable secret box means no text is shown, and a failed start leaves nothing held (Dec 2, 2026 fix round).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src', 'extension');
function worker({ boxes = [], enableFails = false } = {}) {
  const state = { boxes, boxesFail: false, enableFails, handler: null, touched: 0 };
  const ctx = vm.createContext({
    chrome: { debugger: { onEvent: { addListener: (f) => { state.handler = f; } } } },
    CAPTURE_TOUCH: () => { state.touched += 1; },
    guard: async () => ({}), attach: async () => false, touch: () => { state.touched += 1; },
    tabInfo: async (id) => ({ id, title: 'T', url: 'http://x.test/' }),
    cdp: async () => { if (state.enableFails) throw new Error('enable failed'); return {}; },
    inFrames: async () => { if (state.boxesFail) throw new Error('forced: frame not readable'); return [{ frameId: 0, result: state.boxes }]; },
    Date, Set, Map, Number, String, Array, JSON, Error, Promise, Math,
  });
  for (const f of ['clean.js', 'logs.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  const ask = (code) => vm.runInContext(code, ctx);
  const event = (method, params) => state.handler({ tabId: 1 }, method, params);
  const say = (...a) => event('Runtime.consoleAPICalled', { type: 'log', args: a.map((value) => ({ type: 'string', value })) });
  return { state, ctx, ask, event, say, consoleAsk: (o) => ask('consoleCmd')(1, o || {}), networkAsk: (o) => ask('networkCmd')(1, o || {}), isCapturing: () => ask('capturing')(1) };
}

test('text is cleaned before it is cut: a secret over the cut does not leak a prefix', async () => {
  const w = worker({ boxes: ['hunter2secretvalue'] });
  await w.consoleAsk(); // starts the capture and learns the box value
  w.say('x'.repeat(1990) + 'hunter2secretvalue tail');
  const stored = w.ask('captures').get(1).console.entries[0].text;
  assert.ok(!stored.includes('hunter2'), 'no prefix of the secret is kept');
  const r = await w.consoleAsk();
  assert.ok(!JSON.stringify(r).includes('hunter2'));
});

test('a value seen in a box earlier stays hidden after the box is cleared', async () => {
  const w = worker({ boxes: ['hunter2pw'] });
  await w.consoleAsk();
  w.say('pw is hunter2pw');
  w.state.boxes = []; // the page cleared the box
  const r = await w.consoleAsk();
  assert.match(r.entries[0].text, /^pw is \[hidden\]$/);
  w.event('Network.requestWillBeSent', { requestId: 'r1', timestamp: 1, type: 'Fetch', request: { url: 'http://x.test/a?hunter2pw', method: 'GET' } });
  const n = await w.networkAsk();
  assert.ok(n.fresh, 'the network capture starts on its own first ask');
  w.event('Network.requestWillBeSent', { requestId: 'r2', timestamp: 1, type: 'Fetch', request: { url: 'http://x.test/b?hunter2pw', method: 'GET' } });
  assert.ok(!JSON.stringify(await w.networkAsk()).includes('hunter2pw'));
});

test('when the secret boxes cannot be read, no text is shown', async () => {
  const w = worker({ boxes: ['hunter2pw'] });
  await w.consoleAsk();
  w.say('pw is hunter2pw');
  await w.networkAsk(); // its capture starts too
  w.state.boxesFail = true;
  await assert.rejects(w.consoleAsk(), /console text cannot be shown safely right now.*could not be read.*forced: frame not readable/);
  w.event('Network.requestWillBeSent', { requestId: 'r1', timestamp: 1, type: 'Fetch', request: { url: 'http://x.test/a', method: 'GET' } });
  await assert.rejects(w.networkAsk(), /network text cannot be shown safely right now/);
  w.state.boxesFail = false;
  assert.equal((await w.consoleAsk()).entries.length, 1, 'and once they can be read, the text is back');
});

test('a failed start leaves nothing captured', async () => {
  const w = worker({ enableFails: true });
  await assert.rejects(w.consoleAsk(), /enable failed/);
  assert.equal(w.isCapturing(), false);
  w.state.enableFails = false;
  assert.equal((await w.consoleAsk()).fresh, true);
  assert.equal(w.isCapturing(), true);
});
