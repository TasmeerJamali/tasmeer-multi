// A chat of 5,000 items (Dec 18, 2026): how long it takes to open and to scroll top to bottom, with the speed-up (finished turns far from
// the screen skip layout: content-visibility: auto) and without it (?nocv=1), and that your place holds still while earlier messages
// load, a reply streams in and the window is resized. The window is the demo (src/demo/mock.js: big-* states) in Playwright's headless
// Chromium, so it needs a real browser: it runs only with TM_E2E=1, like the other real-browser tests. It prints the numbers.
// The limits are generous (they catch a tenfold slowdown, not a slow PC).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RUN = process.env.TM_E2E === '1';
const APP = pathToFileURL(path.join(__dirname, '..', 'src', 'app.html')).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withPage(state, extra, fn) {
  const { launch } = require('./helpers/browser.cjs');
  const ctx = await launch({ viewport: { width: 1280, height: 860 } });
  try {
    const page = await ctx.newPage(); const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e && e.message || e).slice(0, 300)));
    await page.goto(`${APP}?demo=${state}&theme=dark${extra}`);
    await page.waitForFunction(() => window.__demoReady === true, null, { timeout: 120000 }); // functions, not strings: the page's policy forbids eval
    await sleep(300);
    return await fn(page, errors);
  } finally { await ctx.close(); }
}

const median = (xs) => { const s = xs.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pick = (runs, get) => median(runs.map(get));
const summary = (runs) => ({ openMs: pick(runs, (t) => t.openMs), dragSweepMs: pick(runs, (t) => t.sweep.totalMs), dragStepMs: pick(runs, (t) => t.sweep.meanMs), wheelMeanMs: pick(runs, (t) => t.wheel.meanMs), wheelP95Ms: pick(runs, (t) => t.wheel.p95Ms), relayoutMs: pick(runs, (t) => t.relayoutMs) });

test('5,000 items: open, scroll and re-flow times, with and without the speed-up (median of 3 runs each, taken in turns)', { skip: !RUN && 'needs a real browser: set TM_E2E=1', timeout: 600000 }, async () => {
  const on = []; const off = []; const errors = [];
  for (let i = 0; i < 3; i += 1) { // in turns, so a busy PC hurts both the same
    for (const [list, extra] of [[on, ''], [off, '&nocv=1']]) { const r = await withPage('big-open', extra, async (p, e) => ({ t: await p.evaluate(() => window.__bigTimes), e })); list.push(r.t); errors.push(...r.e); }
  }
  const sOn = summary(on); const sOff = summary(off);
  console.log('LONG-CHAT 5,000 items, median of 3, with the speed-up:    ' + JSON.stringify(sOn));
  console.log('LONG-CHAT 5,000 items, median of 3, without the speed-up: ' + JSON.stringify(sOff));
  console.log('LONG-CHAT one run with: ' + JSON.stringify(on[0]));
  assert.deepEqual(errors.filter((e) => /CHECK FAILED/.test(e)), [], errors.join(' | '));
  assert.ok(on.every((t) => t.items === 5000 && t.cv === true) && off.every((t) => t.cv === false));
  assert.equal(on[0].domNodes, off[0].domNodes, 'the page keeps every node, so find and copy still reach them');
  assert.ok(on[0].cvBlocks > 900, 'finished turns are marked: ' + on[0].cvBlocks);
  assert.ok(sOn.openMs < 20000, 'opening took ' + sOn.openMs + ' ms'); assert.ok(sOn.dragSweepMs < 30000, 'the scroll took ' + sOn.dragSweepMs + ' ms');
  assert.ok(sOn.openMs < sOff.openMs * 3 + 1500, 'the speed-up must not make opening slower: ' + sOn.openMs + ' vs ' + sOff.openMs);
  assert.ok(sOn.wheelMeanMs < 250 && sOn.relayoutMs < 5000, 'scrolling and re-flow stay usable: ' + JSON.stringify(sOn));
});

for (const state of ['big-prepend', 'big-stream', 'big-resize']) {
  test(state + ': your place holds still (reading position, bottom, width)', { skip: !RUN && 'needs a real browser: set TM_E2E=1', timeout: 240000 }, async () => {
    const errors = await withPage(state, '', async (_p, e) => e);
    assert.deepEqual(errors.filter((e) => /CHECK FAILED/.test(e)), [], errors.join('\n'));
  });
}

test('reading older messages: another window width, then more lines in the box, leave you where you are', { skip: !RUN && 'needs a real browser: set TM_E2E=1', timeout: 120000 }, async () => {
  await withPage('long', '', async (p) => {
    const fromEnd = () => p.evaluate(() => { const l = document.querySelector('#log'); return Math.round(l.scrollHeight - l.scrollTop - l.clientHeight); });
    for (const width of [1600, 1280, 1000]) { // wide: only the space beside the column changes, the column keeps its 736 px
      await p.setViewportSize({ width, height: 860 }); await sleep(300); const at = await p.evaluate(() => { const l = document.querySelector('#log'); l.scrollTop = l.scrollHeight; const r = l.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await sleep(150);
      await p.mouse.move(...at); await p.mouse.wheel(0, -700); await sleep(400); const up = await fromEnd(); assert.ok(up > 300, width + ' px: scrolled up, ' + up + ' px from the end');
      await p.click('#input'); for (const w of ['one', 'two', 'three']) { await p.keyboard.type(w); await p.keyboard.press('Shift+Enter'); } await sleep(300); const now = await fromEnd(); assert.ok(now >= up, width + ' px: ' + up + ' px from the end, after typing ' + now);
      await p.fill('#input', ''); await sleep(150);
    }
  });
});

test('the speed-up leaves what the page keeps alone: find and copy still see a turn far off the screen', { skip: !RUN && 'needs a real browser: set TM_E2E=1', timeout: 240000 }, async () => {
  await withPage('big-open', '', async (p) => {
    const r = await p.evaluate(() => { const blocks = [...document.querySelectorAll('#log > .msg.assistant.blk.cv')]; const far = blocks[3];
      const skipped = getComputedStyle(far).contentVisibility; const text = far.textContent;
      const range = document.createRange(); range.selectNodeContents(far); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      return { skipped, copied: sel.toString().length, text: text.length, far: window.find ? window.find('Done with turn 3.') : null, control: window.find ? (getSelection().removeAllRanges(), window.find('Done with turn 1000.')) : null }; });
    assert.equal(r.skipped, 'auto'); assert.ok(r.text > 40, 'its words are in the page'); assert.ok(r.copied > 40, 'and can be selected and copied: ' + r.copied);
    // window.find is the old page-script form of the browser's find, a different code path from Ctrl+F: in headless Chromium it does not reach a turn that is
    // not drawn (control: one that is drawn, found). So this only prints it; Ctrl+F itself must be tried by hand (Chromium documents that it opens skipped content).
    console.log('LONG-CHAT window.find: drawn turn ' + r.control + ', skipped turn ' + r.far);
  });
});
