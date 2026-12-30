// The phone's side (Dec 3, 2026): the page the server serves, in a real browser (Playwright's Chromium at a phone's
// size, touch), against a real server with the fake Claude Code: pairing, the list, a chat, sheets, a dropped link,
// another device taking over, a new build. Runs only with TM_E2E=1 (it starts a browser).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTestServer, sleep, freePort } = require('./helpers/server.cjs');
const { createAuth } = require('../server/auth');

const E2E = !!process.env.TM_E2E;
const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const PHASE1_OUT = ['browsers', 'browserConnect', 'browserAllow', 'browserAskSites', 'browserForgetSite', 'onBrowsers', 'voiceType', 'speakLast', 'stopSpeaking', 'reveal', 'revealFile', 'openFile', 'saveAttachment', 'pathOf', 'settingsMenu', 'onMenu', 'onTalk', 'talkStatus', 'talkGet', 'talkGetStop', 'talkStart', 'talkPcm', 'talkSplit', 'talkStop', 'talkCancel', 'talkLearn', 'talkForget', 'talkMenu', 'talkMicSettings']; // settingsMenu, onMenu: the desktop's menus; the phone has its sheets. talk*: the desktop's own microphone (Dec 30, 2026); a phone's keyboard has one

let chromium = null; let browser = null;
test.before(async () => { if (!E2E) return; ({ chromium } = require('playwright-core')); browser = await chromium.launch({ channel: 'chromium' }); }); // the installed Chromium build (no separate headless shell)
test.after(async () => { if (browser) await browser.close(); });

async function phone(srv) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  await page.goto(`http://127.0.0.1:${srv.port}/`);
  return { ctx, page, errors };
}
async function pairIn(page, srv, name = 'Test phone') {
  await page.waitForSelector('.tm-pair .tm-code', { timeout: 10000 });
  await page.fill('.tm-pair .tm-code', srv.pairCode());
  await page.fill('.tm-pair input[name="name"]', name);
  await page.click('.tm-pair button[type="submit"]');
  // the page sends a value of its own, so it shows six digits and waits for the person's yes on the server (Dec 18, 2026)
  await page.waitForSelector('.tm-check', { timeout: 10000 });
  const digits = await page.textContent('.tm-check');
  const auth = createAuth({ dataDir: srv.dataDir }); const waiting = auth.pending();
  assert.equal(waiting.length, 1, 'one phone waits'); assert.equal(waiting[0].check, digits, 'the browser and the server work out the same six digits');
  auth.confirm(waiting[0].id);
  await page.waitForSelector('.tm-pair', { state: 'detached', timeout: 15000 });
  await page.waitForSelector(`#chats .chat[data-key="${CHAT}"]`, { timeout: 15000 });
}
const openChat = async (page) => { await page.click(`#chats .chat[data-key="${CHAT}"]`); await page.waitForFunction(() => document.documentElement.dataset.screen === 'chat' && document.querySelector('#log .msg')); }; // its content too: arriving, it puts the chat's own draft into the box

test('the phone client offers the desktop calls, minus the ones phase 1 leaves out', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    const keys = await page.evaluate(() => Object.keys(window.multi));
    const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');
    const desktop = [...preload.matchAll(/^\s+(\w+): /gm)].map((m) => m[1]);
    assert.ok(desktop.length > 50, 'read the preload');
    assert.deepEqual(desktop.filter((k) => !PHASE1_OUT.includes(k) && !keys.includes(k)), [], 'every desktop call the phone needs');
    assert.deepEqual(PHASE1_OUT.filter((k) => keys.includes(k)), [], 'none of the left-out ones');
    assert.equal(await page.evaluate(() => window.multi.where), 'server');
  } finally { await ctx.close(); await srv.stop(); }
});

test('pairs, shows the list, opens a chat, and a menu sheet closes with back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  try {
    await pairIn(page, srv);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('phone') && document.documentElement.dataset.screen), 'list');
    await openChat(page);
    await page.waitForFunction(() => document.querySelector('#log') && /garden shed/.test(document.querySelector('#log').innerText));
    await page.click('#chat-more');
    await page.waitForSelector('.tm-sheet .tm-item');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tm-sheet .tm-item')].some((b) => /Pin to top/.test(b.textContent))));
    await page.goBack();
    await page.waitForFunction(() => !document.querySelector('.tm-layer:not(.leaving)'));
    assert.equal(await page.evaluate(() => document.documentElement.dataset.screen), 'chat');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('send while offline keeps the draft; the bar goes when the server is back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const port = await freePort();
  const srv = await startTestServer({ port });
  let back = null;
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await openChat(page);
    await srv.stop();
    await page.waitForSelector('.tm-offline', { timeout: 5000 });
    await page.fill('#input', 'keep me');
    await page.press('#input', 'Enter');
    await page.fill('#input', 'new words'); // typed while the send waits for the link
    await sleep(11000);
    assert.equal(await page.inputValue('#input'), 'keep me\n\nnew words', 'the message is back, above what was typed since');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tm-toast')].some((t) => /back in the box/.test(t.textContent))));
    back = await startTestServer({ reuse: srv, port });
    await page.waitForSelector('.tm-offline', { state: 'detached', timeout: 12000 });
  } finally { await ctx.close(); if (back) await back.stop(); }
});

test('a call lost mid-flight is not sent twice', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const argvFile = path.join(os.tmpdir(), 'tm-net-argv-' + Date.now() + '.jsonl');
  const srv = await startTestServer({ env: { TM_FAKE_ARGV_FILE: argvFile } });
  const { ctx, page } = await phone(srv);
  try {
    let sendId = null; let dropped = false;
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => { const m = JSON.parse(String(msg)); if (!dropped && m.t === 'call' && m.m === 'send') sendId = m.id; server.send(msg); });
      server.onMessage((msg) => {
        const m = JSON.parse(String(msg));
        if (!dropped && sendId != null && m.t === 'ret' && m.id === sendId) { dropped = true; ws.close(); return; } // the answer never arrives
        ws.send(msg);
      });
    });
    await page.reload();
    await pairIn(page, srv);
    await page.click('#new'); await page.waitForFunction(() => document.documentElement.dataset.screen === 'chat');
    await page.fill('#input', 'only once');
    await page.press('#input', 'Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.tm-toast')].some((t) => /dropped while sending/.test(t.textContent)), null, { timeout: 8000 });
    assert.equal(await page.inputValue('#input'), '', 'not put back: it may have arrived');
    await sleep(4000);
    const starts = fs.existsSync(argvFile) ? fs.readFileSync(argvFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    assert.equal(starts, 1, 'one run, not two');
  } finally { await ctx.close(); await srv.stop(); }
});

test('the snapshot paints the list before the socket is ready', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await sleep(1500); // the snapshot is written a second after the last change
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => server.send(msg));
      server.onMessage((msg) => { if (/"t":"hello"/.test(String(msg))) setTimeout(() => ws.send(msg), 2000); else ws.send(msg); });
    });
    await page.reload();
    await page.waitForSelector(`#chats .chat[data-key="${CHAT}"]`, { timeout: 1500 });
    const at = await page.evaluate(() => { const e = performance.getEntriesByName('tm-first-list')[0]; return e ? e.startTime : null; });
    assert.ok(at != null && at < 500, `the list painted at ${at} ms`);
  } finally { await ctx.close(); await srv.stop(); }
});

test('a stale sheet closes when another device takes over, and Use here takes it back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await openChat(page);
    await page.click('#chat-more'); await page.waitForSelector('.tm-sheet .tm-item');
    const other = await srv.client({ device: await srv.pair('laptop') });
    await other.waitFor((m) => m.t === 'ready' && m.active, 8000, 'the laptop in charge');
    await page.waitForSelector('.tm-away', { timeout: 8000 });
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-layer:not(.leaving) .tm-sheet')), false, 'the sheet is gone');
    await page.click('.tm-away .tm-act.primary');
    await other.waitFor((m) => m.t === 'inactive', 8000, 'the laptop told');
    await page.waitForSelector('.tm-away', { state: 'detached', timeout: 5000 });
  } finally { await ctx.close(); await srv.stop(); }
});

test('a new build offers a reload', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => server.send(msg));
      server.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'hello') m.build = 'a-newer-build'; ws.send(JSON.stringify(m)); });
    });
    await page.reload();
    await page.waitForFunction(() => [...document.querySelectorAll('.tm-toast')].some((t) => /updated/.test(t.textContent) && /Reload/.test(t.textContent)), null, { timeout: 8000 });
  } finally { await ctx.close(); await srv.stop(); }
});

// ---------- review fixes (Dec 3, 2026) ----------
const hasKey = (page) => page.evaluate(() => new Promise((resolve) => {
  const r = indexedDB.open('tm', 1);
  r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('device'); q.onsuccess = () => resolve(!!q.result); q.onerror = () => resolve(false); };
  r.onerror = () => resolve(false);
}));
async function until(fn, ms, what) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return; await sleep(100); } throw new Error('timed out: ' + what); }

test('a proof that arrives too late does not unpair the phone: it tries again and stays paired', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer({ env: { TM_PROOF_MS: '1500' } });
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    let conns = 0;
    await page.routeWebSocket(/\/ws$/, (ws) => {
      conns += 1; const mine = conns;
      const server = ws.connectToServer();
      ws.onMessage((msg) => { if (mine === 1 && /"t":"auth"/.test(String(msg))) return; server.send(msg); }); // the first proof never arrives
      server.onMessage((msg) => ws.send(msg));
    });
    await page.reload();
    await until(async () => conns >= 2 || await page.evaluate(() => !!document.querySelector('.tm-pair')), 20000, 'a second try or the pairing screen');
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-pair')), false, 'not asked to pair again');
    await page.waitForSelector('.tm-offline', { state: 'detached', timeout: 10000 });
    assert.equal(await hasKey(page), true, 'the key is kept');
  } finally { await ctx.close(); await srv.stop(); }
});

test('a server refusing every proof for a while does not unpair the phone', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    const other = await srv.pair('someone else');
    for (let i = 0; i < 20; i += 1) { const c = await srv.client({ device: other, badKey: true }); await until(() => c.closed != null, 5000, 'a refused proof'); }
    await page.reload();
    await sleep(4000);
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-pair')), false, 'not asked to pair again');
    assert.equal(await hasKey(page), true, 'the key is kept');
  } finally { await ctx.close(); await srv.stop(); }
});

test('a dead link is noticed when the phone comes back online, and a message then goes through', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const argvFile = path.join(os.tmpdir(), 'tm-net-wake-' + Date.now() + '.jsonl');
  const srv = await startTestServer({ env: { TM_FAKE_ARGV_FILE: argvFile } });
  const { ctx, page, errors } = await phone(srv);
  try {
    let conns = 0; let frozen = false; let firstWs = null;
    await page.routeWebSocket(/\/ws$/, (ws) => {
      conns += 1; const mine = conns; if (mine === 1) firstWs = ws;
      const server = ws.connectToServer();
      ws.onMessage((msg) => { if (frozen && mine === 1) return; server.send(msg); }); // the first link goes silent both ways, still open
      server.onMessage((msg) => { if (frozen && mine === 1) return; ws.send(msg); });
    });
    await page.reload();
    await pairIn(page, srv);
    await openChat(page);
    frozen = true;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    // something sent before the link died still arrives after the check began (a late answer to an older ping):
    // it says nothing about the link now
    await sleep(300); firstWs.send(JSON.stringify({ t: 'pong', at: Date.now() - 30000 }));
    await until(() => conns >= 2, 6000, 'a new link after the silent one');
    await page.waitForSelector('.tm-offline', { state: 'detached', timeout: 8000 });
    await page.fill('#input', 'after the wake'); await page.press('#input', 'Enter');
    await until(() => fs.existsSync(argvFile) && fs.readFileSync(argvFile, 'utf8').trim().length > 0, 10000, 'the run to start');
    assert.equal(await page.inputValue('#input'), '');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('the sign-in sheet stays open across a dropped link, and the sign-in is not cancelled', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  try {
    let pageWs = null; let conns = 0; const calls = [];
    await page.routeWebSocket(/\/ws$/, (ws) => {
      conns += 1; pageWs = ws;
      const server = ws.connectToServer();
      ws.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'call') calls.push(m.m); server.send(msg); });
      server.onMessage((msg) => ws.send(msg));
    });
    await page.reload();
    await pairIn(page, srv);
    pageWs.send(JSON.stringify({ t: 'host', id: 9001, kind: 'signin', d: { flow: 'f1', label: 'Claude', step: 'link', url: 'https://example.com/login', code: 'ABCD-EFGH' } }));
    await page.waitForSelector('.tm-layer:not(.leaving) .tm-sheet[aria-label="Sign in"]', { timeout: 5000 });
    pageWs.close({ code: 4000, reason: 'test drop' });
    await until(() => conns >= 2, 8000, 'the link back');
    await page.waitForSelector('.tm-offline', { state: 'detached', timeout: 8000 });
    await sleep(1000);
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-layer:not(.leaving) .tm-sheet[aria-label="Sign in"]')), true, 'the sheet is still open');
    assert.ok(!calls.includes('signin-cancel'), 'the sign-in was not cancelled');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('a send that fails after you left its chat is kept as that chat\'s draft', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    let pageWs = null; let sendId = null; let newShown = false;
    await page.routeWebSocket(/\/ws$/, (ws) => {
      pageWs = ws;
      const server = ws.connectToServer();
      ws.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'call' && m.m === 'send') { sendId = m.id; return; } server.send(msg); }); // held: the answer comes later
      server.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'ev' && m.ch === 'view' && m.d && m.d.key === 'new') newShown = true; ws.send(msg); });
    });
    await page.reload();
    await pairIn(page, srv);
    await openChat(page);
    await page.fill('#input', 'keep me'); await page.press('#input', 'Enter');
    await until(() => sendId != null, 5000, 'the send');
    await page.evaluate(() => window.dispatchEvent(new Event('tm-back')));
    await page.click('#new');
    await until(() => newShown, 8000, 'the new chat');
    await sleep(300);
    pageWs.send(JSON.stringify({ t: 'ret', id: sendId, ok: false, e: 'the server said no' }));
    await page.waitForFunction(() => [...document.querySelectorAll('.tm-toast')].some((t) => /Could not send/.test(t.textContent)), null, { timeout: 5000 });
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tm-toast')].some((t) => /draft/i.test(t.textContent))), 'the toast says where the words went');
    await page.evaluate(() => window.dispatchEvent(new Event('tm-back')));
    await page.waitForSelector(`#chats .chat[data-key="${CHAT}"] .draft-mark`, { timeout: 5000 });
    await openChat(page);
    await page.waitForFunction(() => document.querySelector('#input').value === 'keep me', null, { timeout: 8000 });
  } finally { await ctx.close(); await srv.stop(); }
});

test('a removed device forgets the chat list it kept', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await sleep(1500); // the snapshot is written a second after the last change
    assert.ok(await page.evaluate(() => !!localStorage.getItem('tm.snapshot.v1')), 'a snapshot to begin with');
    await page.evaluate(async () => { try { const me = (await window.multi.devices()).find((d) => d.current); await window.multi.deviceRemove(me.id); } catch { /* the link closes as it answers */ } });
    await page.waitForSelector('.tm-pair', { timeout: 10000 });
    await sleep(1500); // a late snapshot write must not bring it back
    assert.equal(await page.evaluate(() => localStorage.getItem('tm.snapshot.v1')), null, 'the kept list is gone');
  } finally { await ctx.close(); await srv.stop(); }
});

test('sign-ins told again on coming back: a running one reopens, an old ending stays quiet, a code being typed is kept', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  try {
    let pageWs = null; const calls = [];
    await page.routeWebSocket(/\/ws$/, (ws) => {
      pageWs = ws;
      const server = ws.connectToServer();
      ws.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'call') calls.push(m.m); server.send(msg); });
      server.onMessage((msg) => ws.send(msg));
    });
    await page.reload();
    await pairIn(page, srv);
    const tell =(d) => pageWs.send(JSON.stringify({ t: 'host', id: 9100 + Math.floor(Math.random() * 100), kind: 'signin', d }));
    const sheet = '.tm-layer:not(.leaving) .tm-sheet[aria-label="Sign in"]';
    tell({ flow: 'old', kind: 'codex', label: 'Work', step: 'done', message: 'Signed in as someone', replay: true });
    await sleep(800);
    assert.equal(await page.evaluate((s) => !!document.querySelector(s), sheet), false, 'an ending already past does not pop up');
    const link = { flow: 'f2', kind: 'claude', label: 'Second', step: 'link', url: 'https://claude.ai/oauth/authorize?x=1', paste: true };
    tell({ ...link, replay: true });
    await page.waitForSelector(sheet, { timeout: 5000 });
    await page.fill(`${sheet} .tm-paste input`, 'half typed');
    tell({ ...link, replay: true }); // told again after another drop: the same step
    await sleep(500);
    assert.equal(await page.inputValue(`${sheet} .tm-paste input`), 'half typed', 'the code being typed is kept');
    tell({ flow: 'f2', kind: 'claude', label: 'Second', step: 'done', message: 'Signed in.', replay: true });
    await page.waitForSelector(`${sheet} .tm-ok`, { timeout: 5000 });
    await page.waitForSelector(sheet, { state: 'detached', timeout: 5000 });
    // two sign-ins running: the one on screen stays, and is not cancelled by the other one told again
    tell({ flow: 'f3', kind: 'gh', label: 'GitHub', step: 'link', url: 'https://github.com/login/device', code: 'ABCD-EFGH' });
    await page.waitForSelector(sheet, { timeout: 5000 });
    tell({ flow: 'f4', kind: 'codex', label: 'Work', step: 'link', url: 'https://auth.openai.com/codex/device', code: 'WXYZ-1234', replay: true });
    await sleep(500);
    assert.equal(await page.evaluate((s) => document.querySelector(s + ' .tm-bigcode code').textContent, sheet), 'ABCD-EFGH', 'the GitHub sign-in is still on screen');
    assert.ok(!calls.includes('signin-cancel'), 'nothing was cancelled');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

// ---------- reach you away from the desk (Dec 18, 2026) ----------
test('pairing check: the phone shows the digits, stays untrusted until the server confirms, and Cancel forgets it', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  const seen = []; page.on('websocket', (ws) => ws.on('framereceived', (f) => { try { seen.push(JSON.parse(String(f.payload)).t); } catch { /* binary */ } }));
  try {
    await page.waitForSelector('.tm-pair .tm-code', { timeout: 10000 });
    await page.fill('.tm-pair .tm-code', srv.pairCode()); await page.click('.tm-pair button[type="submit"]');
    await page.waitForSelector('.tm-check', { timeout: 10000 });
    assert.match(await page.textContent('.tm-check'), /^\d{3} \d{3}$/);
    await sleep(2600); // it keeps asking (4425) and stays on the check, never on the list
    assert.ok(seen.length && seen.every((t) => t === 'hello' || t === 'denied'), 'the server sent nothing but hello and denied before the yes: ' + seen.join(','));
    assert.equal(createAuth({ dataDir: srv.dataDir }).devices().length, 0);
    await page.click('.tm-pair-card .tm-act.quiet'); // Cancel
    await page.waitForSelector('.tm-pair .tm-code', { timeout: 8000 }); // back at the code screen
    await sleep(400); // the check card fades out first
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-check')), false);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('a dropped link comes back by catching up: the server sends what was missed, not the whole list again', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  const frames = []; let conns = 0; let frozen = false;
  try {
    await page.routeWebSocket(/\/ws$/, (ws) => { // the first link goes silent both ways, still open (as in the test above); the second is watched
      conns += 1; const mine = conns; const server = ws.connectToServer();
      ws.onMessage((msg) => { if (frozen && mine === 1) return; server.send(msg); });
      server.onMessage((msg) => { if (frozen && mine === 1) return; try { frames.push({ mine, ...JSON.parse(String(msg)) }); } catch { /* binary */ } ws.send(msg); });
    });
    await page.reload();
    await pairIn(page, srv);
    await sleep(500);
    frozen = true;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await until(() => frames.some((m) => m.mine === 2 && m.t === 'ready'), 15000, 'the second link ready');
    await sleep(400);
    const after = frames.filter((m) => m.mine === 2); const ready = after.find((m) => m.t === 'ready');
    assert.ok(ready, 'it connected again'); assert.equal(ready.resumed, true, 'and the server resumed it: ' + JSON.stringify(after.slice(0, 4).map((m) => m.t + (m.ch ? ':' + m.ch : '') + (m.n ? '#' + m.n : '') + (m.t === 'ready' ? JSON.stringify(m) : ''))));
    assert.ok(after.some((m) => m.t === 'caught-up'));
    assert.ok(!after.some((m) => m.t === 'ev' && m.ch === 'sessions'), 'no full list again');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('the phone settings open the messages screen; with notifications unavailable it says so in plain words', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  try {
    await pairIn(page, srv);
    await page.click('#phone-more'); await page.waitForSelector('.tm-body .tm-act.quiet.wide');
    await page.click('.tm-body .tm-act.quiet.wide');
    await page.waitForSelector('#reachdlg:not([hidden]) .rc-sec');
    assert.match(await page.textContent('#reachdlg .rc-sec .rc-state'), /^Telegram is not set up\.$/);
    assert.equal(await page.evaluate(() => document.querySelector('#rc-token').type), 'password');
    // a bad token is explained by the server, and the box is emptied
    await page.fill('#rc-token', 'nope'); await page.click('#reachdlg form button[type="submit"]');
    await page.waitForFunction(() => /does not look like a bot token/.test(document.querySelector('#reachdlg .rc-msg').textContent));
    assert.equal(await page.inputValue('#rc-token'), '');
    assert.ok(['unsupported', 'off', 'blocked', 'on'].includes(await page.evaluate(() => window.multi.push.state())));
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});
