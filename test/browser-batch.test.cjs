// browser_batch (Dec 2, 2026): a list of browser steps in one call, run in order through the same path as single
// calls, stopping at the first failure, with a budget of 25 steps and 120 s.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/browsers/tools.js');
const { BROWSER_TOOLS } = require('../src/browsers/schema.js');

const personal = { id: 'chrome:Default', label: "Chrome 'Personal'", browser: 'Chrome', profile: 'Personal', state: 'connected', allowed: true, paired: true, update: false };
const TAB = { id: 5, title: 'Orders', url: 'https://example.com/orders' };
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 7]).toString('base64');

function fakeHub(answers = {}) {
  const calls = [];
  return {
    calls,
    command: async (id, cmd, args, opts) => {
      calls.push({ id, cmd, args, timeoutMs: opts && opts.timeoutMs });
      const a = answers[cmd] ? answers[cmd](id, args, calls.length) : { tab: TAB };
      if (a instanceof Error) throw a;
      return a;
    },
  };
}
const ctx = (hub, extra = {}) => ({ hub, rows: [personal], run: {}, shotsDir: fs.mkdtempSync(path.join(os.tmpdir(), 'tm-batch-')), ...extra });
const readData = { tab: TAB, text: 'Hello page', cut: false, elements: [{ n: 1, kind: 'button', name: 'Save' }] };
const scroll = { tab: TAB, moved: true, scrollY: 1, scrollHeight: 2 };

test('a batch runs its steps in order and answers one line each', async () => {
  const hub = fakeHub({ click: () => ({ tab: TAB, target: 'button "Save"' }), type: () => ({ tab: TAB, typed: 3 }) });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [
    { tool: 'browser_type', args: { text: 'abc', name: 'Search' } },
    { tool: 'browser_click', args: { name: 'Save' } },
  ] });
  assert.deepEqual(hub.calls.map((c) => c.cmd), ['type', 'click']);
  const lines = r.text.split('\n');
  assert.equal(lines.length, 2, r.text);
  assert.match(lines[0], /^1\. .*typed 3 characters/);
  assert.match(lines[1], /^2\. .*clicked button "Save"/);
  assert.ok(!r.error);
});

test('a step takes the batch browser unless it names its own', async () => {
  const edge = { ...personal, id: 'edge:Default', label: "Edge 'Profile 1'", browser: 'Edge', profile: 'Profile 1' };
  const hub = fakeHub({ read: () => readData });
  const c = ctx(hub, { rows: [personal, edge] });
  await runTool(c, 'browser_batch', { browser: 'edge', steps: [{ tool: 'browser_read' }, { tool: 'browser_read', args: { browser: 'personal' } }] });
  assert.deepEqual(hub.calls.map((x) => x.id), ['edge:Default', 'chrome:Default']);
});

test('a batch stops at the first failure and says which steps did not run', async () => {
  const click = { tool: 'browser_click', args: { element: 9 } };
  const keys = { tool: 'browser_keys', args: { keys: 'Enter' } };
  const down = { tool: 'browser_scroll', args: { direction: 'down' } };
  const hub = fakeHub({ click: () => new Error('No element 9 on the page'), scroll: () => scroll });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [down, click, keys, keys] });
  assert.equal(hub.calls.length, 2);
  assert.match(r.error, /^1\. /);
  assert.ok(r.error.endsWith('Step 2 (browser_click) failed: No element 9 on the page. Steps 3-4 were not run.'), r.error);
  const one = await runTool(ctx(fakeHub({ click: () => new Error('Nope') })), 'browser_batch', { steps: [click, keys] });
  assert.equal(one.error, 'Step 1 (browser_click) failed: Nope. Step 2 was not run.');
  const last = await runTool(ctx(fakeHub({ click: () => new Error('Nope') })), 'browser_batch', { steps: [click] });
  assert.equal(last.error, 'Step 1 (browser_click) failed: Nope.');
});

test('a batch ending in a read carries the whole read', async () => {
  const hub = fakeHub({ click: () => ({ tab: TAB, target: 'link "Orders"' }), read: () => readData });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [{ tool: 'browser_click', args: { name: 'Orders' } }, { tool: 'browser_read' }] });
  const lines = r.text.split('\n');
  assert.match(lines[0], /^1\. /);
  assert.match(lines[1], /^2\. /);
  assert.ok(r.text.includes('Hello page') && r.text.includes('Save'), r.text);
  const mid = await runTool(ctx(fakeHub({ read: () => readData, scroll: () => scroll })), 'browser_batch', { steps: [{ tool: 'browser_read' }, { tool: 'browser_scroll', args: { direction: 'down' } }] });
  assert.ok(!mid.text.includes('Hello page'), 'only the last step is carried whole');
});

test('a step after browser_open acts on the new tab', async () => {
  const hub = fakeHub({ open: () => ({ tab: { id: 41, title: 'Example', url: 'https://example.com/' } }), read: (_id, a) => ({ ...readData, tab: { ...TAB, id: a.tab } }) });
  await runTool(ctx(hub), 'browser_batch', { steps: [{ tool: 'browser_open', args: { url: 'https://example.com' } }, { tool: 'browser_read' }] });
  assert.equal(hub.calls[1].args.tab, 41);
});

test('a step goes through the normal path: read: true and the upload file checks', async () => {
  const hub = fakeHub({ click: () => ({ tab: TAB, target: 'button "Go"' }), wait: () => ({ ready: true }), read: () => readData });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [{ tool: 'browser_click', args: { name: 'Go', read: true } }] });
  assert.deepEqual(hub.calls.map((c) => c.cmd), ['click', 'wait', 'read']);
  assert.match(r.text, /^1\. /);
  const bad = await runTool(ctx(fakeHub()), 'browser_batch', { steps: [{ tool: 'browser_upload', args: { files: ['C:\\nope\\missing.pdf'], name: 'Upload' } }] });
  assert.match(bad.error, /^Step 1 \(browser_upload\) failed: /);
});

test('a batch refuses browser_list, nested batches and more than 25 steps', async () => {
  const hub = fakeHub({ scroll: () => scroll });
  const c = ctx(hub);
  const sentence = 'browser_batch cannot run browser_list or another browser_batch.';
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_list' }] }), { error: sentence });
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_read' }, { tool: 'browser_batch', args: { steps: [] } }] }), { error: sentence });
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: Array.from({ length: 26 }, () => ({ tool: 'browser_read' })) }), { error: 'A batch takes at most 25 steps.' });
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_read' }, { tool: 'rm_rf' }] }), { error: 'Step 2: "rm_rf" is not a browser tool.' });
  for (const bad of [undefined, [], 'x']) assert.deepEqual(await runTool(c, 'browser_batch', { steps: bad }), { error: 'Give the steps to run ("steps": a list of { tool, args }).' });
  assert.equal(hub.calls.length, 0, 'nothing ran');
  const ok = await runTool(c, 'browser_batch', { steps: Array.from({ length: 25 }, () => ({ tool: 'browser_scroll', args: { direction: 'down' } })) });
  assert.ok(!ok.error, ok.error);
});

test('the steps a batch may run come from the schema', () => {
  const batch = BROWSER_TOOLS.find((t) => t.name === 'browser_batch');
  const allowed = batch.inputSchema.properties.steps.items.properties.tool.enum;
  const names = BROWSER_TOOLS.map((t) => t.name).filter((n) => n !== 'browser_list' && n !== 'browser_batch');
  assert.deepEqual(allowed, [...names, ...names.map((n) => n.slice('browser_'.length))]);
});

test('a batch that runs out of time stops', async () => {
  let now = 1000000;
  const hub = fakeHub({ scroll: () => scroll });
  const orig = hub.command;
  hub.command = async (...a) => { const r = await orig(...a); now += 121000; return r; }; // the first step takes 121 s
  const c = ctx(hub, { now: () => now });
  const down = { tool: 'browser_scroll', args: { direction: 'down' } };
  const r = await runTool(c, 'browser_batch', { steps: [down, down] });
  assert.equal(hub.calls.length, 1);
  assert.match(r.error, /^1\. /);
  assert.ok(r.error.endsWith('The batch ran out of time after step 1 (120 s in all).'), r.error);
});

test('screenshots in a batch come back as pictures', async () => {
  const hub = fakeHub({ shot: () => ({ tab: TAB, jpeg: JPEG, width: 10, height: 10, scale: 1 }), scroll: () => scroll });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [{ tool: 'browser_screenshot' }, { tool: 'browser_scroll', args: { direction: 'down' } }, { tool: 'browser_screenshot' }] });
  assert.equal(r.images.length, 2, JSON.stringify(r));
  for (const f of r.images) assert.ok(fs.existsSync(f));
  assert.notEqual(r.images[0], r.images[1]);
});

test('a step may leave off the browser_ prefix, and the refusals see through it', async () => {
  const hub = fakeHub({ scroll: () => scroll, click: () => ({ tab: TAB, target: 'button "Save"' }) });
  const c = ctx(hub);
  const r = await runTool(c, 'browser_batch', { steps: [{ tool: 'scroll', args: { direction: 'down' } }, { tool: 'click', args: { name: 'Save' } }] });
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['scroll', 'click']);
  assert.ok(!r.error, r.error);
  const sentence = 'browser_batch cannot run browser_list or another browser_batch.';
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'list' }] }), { error: sentence });
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'batch', args: { steps: [] } }] }), { error: sentence });
  assert.deepEqual(await runTool(c, 'browser_batch', { steps: [{ tool: 'nope' }] }), { error: 'Step 1: "nope" is not a browser tool.' });
  const failed = await runTool(ctx(fakeHub({ click: () => new Error('Nope') })), 'browser_batch', { steps: [{ tool: 'click', args: { element: 1 } }] });
  assert.equal(failed.error, 'Step 1 (browser_click) failed: Nope.');
  const enumNames = BROWSER_TOOLS.find((t) => t.name === 'browser_batch').inputSchema.properties.steps.items.properties.tool.enum;
  assert.ok(enumNames.includes('click') && enumNames.includes('browser_click') && !enumNames.includes('list') && !enumNames.includes('batch'));
});

test('a failed batch still carries the pictures of its earlier screenshot steps', async () => {
  const hub = fakeHub({ shot: () => ({ tab: TAB, jpeg: JPEG, width: 10, height: 10, scale: 1 }), click: () => new Error('No element 9 on the page.') });
  const r = await runTool(ctx(hub), 'browser_batch', { steps: [{ tool: 'browser_screenshot' }, { tool: 'browser_click', args: { element: 9 } }] });
  assert.equal(r.images.length, 1);
  assert.ok(fs.existsSync(r.images[0]));
  assert.ok(r.error.endsWith('Step 2 (browser_click) failed: No element 9 on the page.'), r.error);
  assert.ok(!r.error.includes('..'));
  let now = 5000000;
  const hub2 = fakeHub({ shot: () => ({ tab: TAB, jpeg: JPEG, width: 1, height: 1, scale: 1 }) });
  const orig = hub2.command; hub2.command = async (...a) => { const x = await orig(...a); now += 121000; return x; };
  const t = await runTool(ctx(hub2, { now: () => now }), 'browser_batch', { steps: [{ tool: 'browser_screenshot' }, { tool: 'browser_read' }] });
  assert.equal(t.images.length, 1);
  assert.match(t.error, /ran out of time after step 1/);
});

test('a batch whose click lands on an unapproved site stops before the next step', async () => {
  const OTHER = { id: 5, title: 'Other', url: 'https://other.example/x' };
  let moved = false;
  const hub = fakeHub({ where: () => ({ tab: moved ? OTHER : TAB }), click: () => { moved = true; return { tab: OTHER, target: 'link "Go"' }; }, read: () => ({ tab: OTHER, text: 'x', cut: false, elements: [] }) });
  const asked = [];
  const c = ctx(hub, { rows: [{ ...personal, askSites: true, sites: ['example.com'] }], ask: async (req) => { asked.push(req.site); return 'deny'; } });
  const r = await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_click', args: { name: 'Go' } }, { tool: 'browser_click', args: { name: 'Save' } }, { tool: 'browser_read' }] });
  assert.deepEqual(asked, ['other.example']);
  assert.match(r.error, /^1\. .*clicked/);
  assert.match(r.error, /Step 2 \(browser_click\) failed: The user did not allow other\.example for this chat\. Step 3 was not run\.$/);
  assert.deepEqual(hub.calls.map((x) => x.cmd), ['where', 'click', 'where']);
});

test('time spent waiting for the user does not count against the 120 s', async () => {
  let t = 0; const hub = fakeHub({ where: () => ({ tab: { ...TAB, url: 'https://new.example/' } }), scroll: () => scroll });
  const c = ctx(hub, { rows: [{ ...personal, askSites: true, sites: [] }], now: () => t, ask: async () => { t += 300000; return 'chat'; } });
  const r = await runTool(c, 'browser_batch', { steps: [{ tool: 'browser_scroll', args: { direction: 'down' } }, { tool: 'browser_scroll', args: { direction: 'down' } }] });
  assert.ok(!r.error, r.error);
});
