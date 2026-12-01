// The final fix wave for the extension (Dec 2, 2026): scrolling inside a closed shadow root, a long text with new lines in a
// one-line box, a focus check that cannot run, Disconnect during a command, and a popup window or a late tab that must not
// take the person's screen. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47922, idleMs: 60000, cmdMs: 8000 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } }
const activeTab = () => e2e.sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return t.id; });

test('a pane inside a closed shadow root scrolls and says it moved', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-fixext.html', 'closed-pane');
  const r = await tool('browser_scroll', { name: 'Pane button', direction: 'down', amount: 150 });
  assert.ok(r.text, JSON.stringify(r));
  assert.doesNotMatch(r.text, /nothing scrolled/, r.text);
  assert.match(r.text, /scrolled down/);
  assert.equal(await page.evaluate(() => document.getElementById('host').getBoundingClientRect().height > 0), true);
  await tool('browser_close', { tab });
});

test('long text with new lines in a one-line box does not submit the form, and the new lines become spaces', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-fixext.html', 'long-lines');
  const text = 'x'.repeat(250) + '\nsecond line\nthird';
  const r = await tool('browser_type', { name: 'One line box', text });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.inputValue('#one'), 'x'.repeat(250) + ' second line third');
  assert.equal(await page.textContent('#log'), '', 'the form was not submitted');
  assert.match(r.text, /2 new lines became spaces: a one-line box/, r.text);
  assert.doesNotMatch(r.text, /left out/, r.text);
  await tool('browser_close', { tab });
});

test('a focus check that cannot run stops the typing and the keys', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-fixext.html', 'cannot-check');
  await tool('browser_click', { name: 'One line box' });
  const out = await e2e.sw.evaluate(async (t) => {
    const orig = chrome.scripting.executeScript;
    chrome.scripting.executeScript = () => Promise.reject(new Error('the page went away'));
    const got = {};
    try { await typeText(t, 'abc'); got.type = 'typed'; } catch (e) { got.type = e.message; }
    try { await keys(t, { keys: 'x' }); got.keys = 'pressed'; } catch (e) { got.keys = e.message; }
    chrome.scripting.executeScript = orig;
    return got;
  }, tab);
  assert.match(out.type, /could not check/, JSON.stringify(out));
  assert.match(out.keys, /could not check/, JSON.stringify(out));
  assert.equal(await page.inputValue('#one'), '', 'nothing was typed');
  await tool('browser_close', { tab });
});

// ---------- a popup window and a late tab never take the person's screen ----------
async function personFront(tag) {
  const front = await e2e.ctx.newPage();
  await front.goto(`${e2e.site.url}/browser-page.html?t=${tag}`);
  await front.bringToFront();
  const id = await until(async () => { const id = await activeTab(); return (await e2e.sw.evaluate(async (i) => (await chrome.tabs.get(i)).url, id)).includes(`t=${tag}`) ? id : 0; }, 5000, 'the front tab');
  return { front, id };
}
const windowOf = (id) => e2e.sw.evaluate(async (i) => (await chrome.tabs.get(i)).windowId, id);

test('a popup window that a click opens gives the screen back and is reported', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('pop-front');
  const personWin = await windowOf(before);
  const { tab } = await e2e.openFixture('browser-fixext.html', 'pop-bg');
  // Playwright's headless browser has no real window focus (getLastFocused stays on the popup whatever is asked), so the
  // test records what the extension asks Chrome to do: the persons window must be asked to take the focus back.
  await e2e.sw.evaluate(() => { globalThis.__asked = []; const orig = chrome.windows.update; globalThis.__origUpdate = orig; chrome.windows.update = (id, info) => { globalThis.__asked.push([id, info]); return orig.call(chrome.windows, id, info); }; });
  const r = await tool('browser_click', { tab, name: 'Open popup' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /it opened tab \d+: /, r.text);
  const id = Number(/it opened tab (\d+)/.exec(r.text)[1]);
  assert.notEqual(await windowOf(id), personWin, 'it is a window of its own');
  await sleep(800);
  const asked = await e2e.sw.evaluate(() => { chrome.windows.update = globalThis.__origUpdate; return globalThis.__asked; });
  assert.ok(asked.some(([w, info]) => w === personWin && info.focused === true), 'the persons window was asked to take the focus back: ' + JSON.stringify(asked));
  await tool('browser_close', { tab: id });
  await tool('browser_close', { tab });
  await front.close();
});

test('a tab that opens 1.5 s after the click gives the screen back and is reported by the next command', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('late-front');
  const { tab } = await e2e.openFixture('browser-fixext.html', 'late-bg');
  const r = await tool('browser_click', { tab, name: 'Open later' });
  assert.ok(r.text, JSON.stringify(r));
  const id = await until(async () => (await e2e.sw.evaluate(async () => (await chrome.tabs.query({})).filter((t) => t.url.includes('/second?t=late')).map((t) => t.id)))[0], 5000, 'the late tab');
  await sleep(800);
  assert.equal(await activeTab(), before, 'the persons tab is still in front');
  const next = await tool('browser_click', { tab, name: 'One line box' });
  assert.match(next.text || '', new RegExp(`it opened tab ${id}: `), JSON.stringify(next));
  await tool('browser_close', { tab: id });
  await tool('browser_close', { tab });
  await front.close();
});

test('Disconnect during a command stops it, lets go of the debugger and drops the queue', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-fixext.html', 'disconnect');
  await tool('browser_click', { name: 'One line box' }); // the debugger is on the tab (idle let-go is 60 s here)
  assert.equal(await e2e.sw.evaluate((t) => attached.has(t), tab), true);
  await e2e.sw.evaluate((t) => {
    const slow = () => enqueue(t, () => withLimit(t, 'click', async () => { await new Promise((r) => setTimeout(r, 6000)); await attach(t); return 'acted'; })).then((v) => String(v), (e) => String(e && e.message || e));
    globalThis.__running = slow(); globalThis.__queued = slow();
  }, tab);
  await sleep(300);
  const t0 = Date.now();
  await e2e.sw.evaluate(() => pause());
  const states = await e2e.sw.evaluate(async () => ({ running: await globalThis.__running, queued: await globalThis.__queued, attached: [...attached.keys()] }));
  assert.ok(Date.now() - t0 < 3000, `both ended within ${Date.now() - t0} ms`);
  assert.notEqual(states.running, 'acted');
  assert.notEqual(states.queued, 'acted');
  assert.deepEqual(states.attached, [], 'the debugger is let go');
  await sleep(6500); // well past the moment the old work would have attached again
  assert.equal(await e2e.sw.evaluate((t) => attached.has(t), tab), false, 'and stays let go');
  await e2e.sw.evaluate(() => resume());
  await until(() => e2e.hub.isConnected('test:Default'), 20000, 'the browser to link again');
  const next = await tool('browser_read'); // works again after Connect
  assert.ok(next.text, JSON.stringify(next));
  await tool('browser_close', { tab });
});

// ---------- round 2: never take the screen from what the person chose after our input ----------
test('the person switching tabs after our input is not pulled back by a late tab', { skip: SKIP }, async () => {
  const a = await personFront('switch-a');
  const b = await personFront('switch-b');
  await a.front.bringToFront();
  await until(async () => (await activeTab()) === a.id, 5000, 'tab A in front');
  const { tab } = await e2e.openFixture('browser-fixext.html', 'switch-bg');
  await tool('browser_click', { tab, name: 'Open later' }); // the tab comes 1.5 s later
  await sleep(400);
  await e2e.sw.evaluate((id) => chrome.tabs.update(id, { active: true }), b.id); // the person picks tab B
  const late = await until(async () => (await e2e.sw.evaluate(async () => (await chrome.tabs.query({})).filter((t) => t.url.includes('/second?t=late')).map((t) => t.id)))[0], 5000, 'the late tab');
  await sleep(1000);
  assert.equal(await activeTab(), b.id, 'the person stays on the tab they chose');
  await tool('browser_close', { tab: late });
  await tool('browser_close', { tab });
  await a.front.close(); await b.front.close();
});

test('a window the person opens right after our input is not claimed or refocused away', { skip: SKIP }, async () => {
  const { front } = await personFront('own-win-front');
  const { tab } = await e2e.openFixture('browser-fixext.html', 'own-win-bg');
  await tool('browser_click', { tab, name: 'One line box' }); // our input: fresh within 5 s
  await e2e.sw.evaluate(() => { globalThis.__asked = []; const orig = chrome.windows.update; globalThis.__origUpdate = orig; chrome.windows.update = (id, info) => { globalThis.__asked.push([id, info]); return orig.call(chrome.windows, id, info); }; });
  const wid = await e2e.sw.evaluate(async () => (await chrome.windows.create({ url: 'about:blank' })).id); // like the person's Ctrl+N: no opener tab
  await sleep(1000);
  const out = await e2e.sw.evaluate((w) => { chrome.windows.update = globalThis.__origUpdate; return { asked: globalThis.__asked, claimed: claimedWins.has(w) }; }, wid);
  assert.deepEqual(out.asked, [], 'nothing asked Chrome to move the focus');
  assert.equal(out.claimed, false);
  await e2e.sw.evaluate((w) => chrome.windows.remove(w), wid);
  await tool('browser_close', { tab });
  await front.close();
});

test('a late tab that was told about is not told again, and one older than 30 s is dropped', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-fixext.html', 'born-age');
  const kept = await e2e.sw.evaluate((t) => {
    born.length = 0;
    born.push({ id: 999991, opener: t, at: Date.now() - 31000, late: true, told: false });
    born.push({ id: 999992, opener: t, at: Date.now() - 1000, late: true, told: false });
    return lateUntold(t).map((b) => b.id);
  }, tab);
  assert.deepEqual(kept, [999992]);
  await tool('browser_close', { tab });
});

test('stopAll only touches tabs with work or a debugger on them', { skip: SKIP }, async () => {
  const ids = await e2e.sw.evaluate(async () => {
    stopWaits.set(777771, new Set()); queues.set(777772, Promise.resolve()); stopWaits.set(777773, new Set([() => {}]));
    const got = stopTargets();
    stopWaits.delete(777771); queues.delete(777772); stopWaits.delete(777773);
    return got;
  });
  assert.deepEqual(ids.filter((i) => i > 777000), [777773], 'only the tab with a waiting command');
});
