// How fast the browser tools are (Dec 1, 2026): times each chat tool on a real page, through the same path a chat
// uses (the app's hub, the extension in a headless Chromium, the page). Prints the median and the slowest of N
// runs per tool, the size of a page read in characters, and the size of a screenshot. No window shows.
//   node tools/browser-bench.cjs [runs]        (default 8 runs per tool)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { serveFixtures, launch } = require('../test/helpers/browser.cjs');
const { writeCopy, extensionId, kidOf } = require('../src/browsers/setup.js');
const { createHub } = require('../src/browsers/hub.js');
const { runTool } = require('../src/browsers/tools.js');

const RUNS = Number(process.argv[2]) || 8;
const SRC = path.join(__dirname, '..', 'src', 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const PORT = 47931; const ID = 'bench:Default'; const LABEL = "Chromium 'Bench'";
const WHO = { name: 'Claude', color: '#d97757' };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

(async () => {
  const site = await serveFixtures();
  const shotsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-bench-shots-'));
  const key = crypto.randomBytes(32).toString('hex');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-bench-ext-'));
  writeCopy({ srcDir: SRC, destDir: copy, pairing: { key, label: LABEL, ports: [PORT], idleMs: 30000, cmdMs: 25000 } });
  const hub = createHub({ ports: [PORT], extensionId: extensionId(manifest.key), pairingFor: (kid) => (kid === kidOf(key) ? { id: ID, key } : null), labelFor: () => LABEL });
  await hub.start();
  const hello = new Promise((r) => hub.once('hello', r));
  const ctx = await launch({ extensionDir: copy });
  await hello;
  const run = {};
  const rows = () => [{ id: ID, label: LABEL, browser: 'Chromium', profile: 'Bench', state: hub.isConnected(ID) ? 'connected' : 'closed', allowed: true, paired: true, update: false }];
  const tool = (name, args = {}) => runTool({ hub, rows: rows(), run, shotsDir, who: WHO }, name, args);
  const results = [];
  async function time(label, fn, runs = RUNS) {
    const ms = [];
    let last;
    for (let i = 0; i < runs; i += 1) { const t0 = performance.now(); last = await fn(i); ms.push(performance.now() - t0); if (last && last.error) throw new Error(`${label}: ${last.error}`); }
    results.push({ label, median: Math.round(median(ms)), max: Math.round(Math.max(...ms)) });
    return last;
  }
  try {
    await time('open (new tab, local page)', async (i) => tool('browser_open', { url: `${site.url}/browser-page.html?b=${i}` }));
    const read = await time('read', async () => tool('browser_read'));
    // a click changes the button's name, so each click gets a fresh read first (not timed)
    const clickMs = [];
    for (let i = 0; i < RUNS; i += 1) {
      const t = (await tool('browser_read')).text; const n = Number(/\[(\d+)\] button "Clicked \d+"/.exec(t)[1]);
      const t0 = performance.now(); const r = await tool('browser_click', { element: n }); clickMs.push(performance.now() - t0);
      if (r.error) throw new Error(`click: ${r.error}`);
    }
    results.push({ label: 'click (element)', median: Math.round(median(clickMs)), max: Math.round(Math.max(...clickMs)) });
    const fresh = await tool('browser_read');
    const box = Number(/\[(\d+)\] text box "Search orders"/.exec(fresh.text)[1]);
    await time('type (element, 20 chars, clear)', async () => tool('browser_type', { element: box, text: 'twenty characters ok', clear: true }));
    await time('keys ("End")', async () => tool('browser_keys', { keys: 'End' }));
    await time('scroll (page)', async (i) => tool('browser_scroll', { direction: i % 2 ? 'up' : 'down', amount: 300 }));
    await time('wait (quiet page)', async () => tool('browser_wait', { seconds: 5 }));
    const shot = await time('screenshot', async () => tool('browser_screenshot'));
    const shotBytes = fs.statSync(shot.image).size;
    const list = await time('list', async () => tool('browser_list'));
    // the turn saving: the same form, the old way (a tool call per step) and the new way (one read, then one batch)
    const steps = [
      { tool: 'browser_type', args: { name: 'Search orders', text: 'order 1042', clear: true } },
      { tool: 'browser_type', args: { name: 'Note', text: 'Please call before delivery' } },
      { tool: 'browser_click', args: { name: 'Save' } },
      { tool: 'browser_wait', args: { seconds: 5 } },
      { tool: 'browser_read' },
    ];
    const flow = { old: [], batch: [] }; let oldCalls = 0; let batchCalls = 0;
    for (let i = 0; i < RUNS; i += 1) {
      for (const way of ['old', 'batch']) {
        await tool('browser_open', { url: `${site.url}/browser-page.html?f=${way}${i}` });
        const t0 = performance.now(); let calls = 0; let r;
        r = await tool('browser_read'); calls += 1; if (r.error) throw new Error(`form flow: ${r.error}`);
        if (way === 'old') {
          for (const st of steps) { r = await tool(st.tool, st.args); calls += 1; if (r.error) throw new Error(`form flow (old): ${r.error}`); }
          oldCalls = calls;
        } else {
          r = await tool('browser_batch', { steps }); calls += 1; if (r.error) throw new Error(`form flow (batch): ${r.error}`);
          batchCalls = calls;
        }
        flow[way].push(performance.now() - t0);
      }
    }
    console.log(`\nTasmeer Multi browser tools, ${RUNS} runs each, headless Chromium, extension ${manifest.version}, ${new Date().toISOString()}`);
    for (const r of results) console.log(`${r.label.padEnd(34)} median ${String(r.median).padStart(5)} ms   slowest ${String(r.max).padStart(5)} ms`);
    console.log(`form flow, old way (read, type, type, click, wait, read)   ${oldCalls} tool calls  median ${Math.round(median(flow.old))} ms`);
    console.log(`form flow, new way (read, then one batch ending in a read)  ${batchCalls} tool calls  median ${Math.round(median(flow.batch))} ms`);
    console.log(`read size: ${read.text.length} characters (${fresh.text.split('\n').filter((l) => /^\[\d+\]/.test(l)).length} elements)`);
    console.log(`screenshot: ${shotBytes} bytes, ${/\((\d+x\d+)\)/.exec(shot.text)[1]}`);
    console.log(`list size: ${list.text.length} characters`);
  } finally {
    await ctx.close(); await hub.stop(); await site.close();
    fs.rmSync(shotsDir, { recursive: true, force: true }); fs.rmSync(copy, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
