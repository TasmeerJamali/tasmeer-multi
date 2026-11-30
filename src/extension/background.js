// Tasmeer Multi's browser extension (Nov 30, 2026): lets the person's chats in the Tasmeer Multi app see and use
// this browser profile. It talks to nothing but the app on this PC: a WebSocket to 127.0.0.1 on the ports in
// pairing.json, with this profile's key (the app made both when the profile was plugged in).
// - Visible: the icon says "AI" while a chat is acting, "off" while not connected, and Chrome shows its own
//   "started debugging this browser" bar while a chat clicks, types or takes a picture (chrome.debugger).
// - Stoppable: the popup's Disconnect, the app's switch per browser, and Cancel on Chrome's bar.
// - Commands on one tab run one after another; the debugger lets go of a tab after it has been idle.
const VERSION = chrome.runtime.getManifest().version;
const BACKOFF = [1000, 2000, 5000, 10000];
const GROUP = 'Tasmeer Multi';
const RESTRICTED = ['chrome://', 'edge://', 'brave://', 'chrome-extension://', 'view-source:', 'devtools://', 'chrome-search://', 'https://chromewebstore.google.com', 'https://chrome.google.com/webstore', 'https://microsoftedge.microsoft.com/addons'];
const SECRET = { // the boxes a chat never types into or reads (page.js refuses them too, with the same sentences)
  password: 'That is a password field: Tasmeer Multi never types into or reads password fields.',
  code: 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.',
  card: 'That is a card box: Tasmeer Multi never types or reads card numbers or codes; ask the user to type it.',
};
const MAX_SIDE = 1568; // the longer side of a screenshot, in pixels

let ws = null; let connected = false; let connecting = false; let pairing = null;
let tries = 0; let retryTimer = null; let pingTimer = null; let busy = 0;
const queues = new Map();   // tab id -> the promise of its last command
const attached = new Map(); // tab id -> the timer that lets the debugger go
const scales = new Map();   // tab id -> picture pixels per CSS pixel, from its last screenshot

// ---------- the link ----------
async function loadPairing() { const r = await fetch(chrome.runtime.getURL('pairing.json'), { cache: 'no-store' }); return r.json(); }
async function isPaused() { const s = await chrome.storage.local.get('paused'); return !!s.paused; }
const send = (m) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); } catch { /* closing */ } };
function badge() {
  const text = busy > 0 ? 'AI' : connected ? '' : 'off';
  chrome.action.setBadgeText({ text });
  if (text) chrome.action.setBadgeBackgroundColor({ color: busy > 0 ? '#1a1a1e' : '#84848f' });
  chrome.action.setTitle({ title: busy > 0 ? 'Tasmeer Multi: working' : connected ? 'Tasmeer Multi: connected' : 'Tasmeer Multi: not connected' });
}
// The key never leaves this browser: the address names it by its id, and each side signs the other's random
// challenge with it, naming the port in use (so a program on another port cannot relay the proofs). Nothing
// the other side sends is acted on until it has proven it holds the key (after review, Nov 30, 2026).
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sign(key, text) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
function tryPort(port, kid) {
  return new Promise((resolve) => {
    let done = false; let s;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    try { s = new WebSocket(`ws://127.0.0.1:${port}/link?kid=${encodeURIComponent(kid)}`); } catch { finish(null); return; }
    s.onopen = () => finish(s);
    s.onerror = () => finish(null);
    s.onclose = () => finish(null);
    setTimeout(() => { if (!done) { try { s.close(); } catch { /* never opened */ } finish(null); } }, 4000);
  });
}
function handshake(s, port, key) {
  return new Promise((resolve) => {
    let done = false; let mine = null;
    const finish = (ok) => {
      if (done) return; done = true; clearTimeout(timer);
      s.onmessage = null; s.onclose = null; s.onerror = null;
      if (!ok) { try { s.close(); } catch { /* gone */ } }
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 5000);
    s.onclose = () => finish(false);
    s.onerror = () => finish(false);
    s.onmessage = async (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m && m.t === 'challenge' && !mine && /^[0-9a-f]{32}$/.test(String(m.nonce || ''))) {
        mine = hex(crypto.getRandomValues(new Uint8Array(16)));
        try { s.send(JSON.stringify({ t: 'hello', version: VERSION, proof: await sign(key, `ext:${m.nonce}:${port}`), nonce: mine })); } catch { finish(false); }
      } else if (m && m.t === 'welcome' && mine) {
        finish(String(m.proof || '') === await sign(key, `app:${mine}:${port}`));
      } // anything else before the app proved itself (a command, say) is ignored
    };
  });
}
function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, BACKOFF[Math.min(tries, BACKOFF.length - 1)]);
  tries += 1;
}
// One link at a time: start-up, onInstalled and the alarm can all call this at once, so the "connecting" mark
// is set before anything waits (two links made the app drop the first mid-command, Nov 30, 2026).
async function connect() {
  if (connected || connecting) return;
  connecting = true;
  let linked = false;
  try {
    if (await isPaused()) { badge(); return; }
    pairing = await loadPairing();
    if (!pairing.kid || !pairing.key) return; // an older copy: the app rewrites it at its next start
    for (const port of pairing.ports || []) {
      const s = await tryPort(port, pairing.kid);
      if (s && await handshake(s, port, pairing.key)) { adopt(s); linked = true; return; }
    }
  } catch { /* no pairing.json: this copy was never plugged in */ } finally {
    connecting = false;
    if (!linked && !(await isPaused().catch(() => false))) { badge(); scheduleRetry(); }
  }
}
function adopt(s) {
  if (ws && ws !== s) { const old = ws; ws = null; try { old.close(); } catch { /* gone */ } }
  ws = s; connected = true; tries = 0; clearTimeout(retryTimer);
  s.onmessage = (ev) => { onMessage(s, ev.data); };
  s.onerror = () => {};
  s.onclose = () => {
    if (ws !== s) return; // replaced, or closed on purpose (Disconnect)
    ws = null; connected = false; clearInterval(pingTimer); badge(); scheduleRetry();
  };
  clearInterval(pingTimer); // (hello went out in the handshake)
  pingTimer = setInterval(() => send({ t: 'ping' }), 20000); // also keeps this worker awake while linked
  badge();
}
async function pause() {
  await chrome.storage.local.set({ paused: true });
  clearTimeout(retryTimer);
  const s = ws;
  if (s) { send({ t: 'bye', reason: 'paused' }); ws = null; connected = false; clearInterval(pingTimer); try { s.close(); } catch { /* gone */ } }
  badge();
}
async function resume() { await chrome.storage.local.remove('paused'); tries = 0; await connect(); }

async function onMessage(sock, data) {
  let m; try { m = JSON.parse(data); } catch { return; }
  if (!m || m.t !== 'cmd') return; // a pong, or something else
  const reply = (r) => { try { if (sock.readyState === 1) sock.send(JSON.stringify(r)); } catch { /* closing */ } }; // the answer goes back where the command came from
  busy += 1; badge();
  try { reply({ t: 'res', id: m.id, ok: true, data: await runCommand(m.cmd, m.args || {}) }); }
  catch (e) { reply({ t: 'res', id: m.id, ok: false, error: String((e && e.message) || e) }); }
  finally { busy -= 1; badge(); }
}

// ---------- tabs ----------
const COMMANDS = { list, open, read, find, shot, click, type, keys, scroll, close, wait };
// Every command gets a time limit of its own (pairing.cmdMs, 25 s; open 40 s), below the app's, so a stuck page
// (an endless loop, a dialog) gives a clear answer, and the tab's next commands are not stuck behind it.
const cmdMs = () => (pairing && pairing.cmdMs) || 25000;
const waitSeconds = (args) => Math.min(30, Math.max(1, Number(args && args.seconds) || 10));
function withLimit(tabId, cmd, work, args) {
  const ms = cmd === 'open' ? Math.max(cmdMs(), 40000) : cmd === 'wait' ? waitSeconds(args) * 1000 + 3000 : cmdMs();
  let timer;
  const giveUp = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      if (tabId !== null) detach(tabId); // also stops its pending debugger commands
      reject(new Error(`The page did not answer within ${ms / 1000} s (it may be busy, or showing a dialog); try again, or close the tab.`));
    }, ms);
  });
  return Promise.race([work(), giveUp]).finally(() => clearTimeout(timer));
}
async function runCommand(cmd, args) {
  const fn = COMMANDS[cmd];
  if (!fn) throw new Error(`unknown command ${cmd}`);
  if (cmd === 'list') return list();
  if (cmd === 'open' && (args.tab === undefined || args.tab === null)) return withLimit(null, cmd, () => open(null, args));
  const tabId = await resolveTab(args.tab);
  const onPage = cmd !== 'open' && cmd !== 'close' && cmd !== 'wait';
  return enqueue(tabId, () => withLimit(tabId, cmd, async () => { if (onPage) await ready(tabId); return fn(tabId, args); }, args));
}
async function resolveTab(tab) {
  if (tab === 'active' || tab === undefined || tab === null) {
    const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!t) throw new Error('There is no open tab in this browser; open a page first (browser_open).');
    return t.id;
  }
  const id = Number(tab);
  try { await chrome.tabs.get(id); } catch { throw new Error(`Tab ${tab} is not open any more.`); }
  return id;
}
function enqueue(tabId, fn) {
  const prev = queues.get(tabId) || Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(tabId, next.then(() => {}, () => {}));
  return next;
}
async function tabInfo(tabId) {
  try { const t = await chrome.tabs.get(tabId); return { id: t.id, title: t.title || '', url: t.url || t.pendingUrl || '' }; }
  catch { throw new Error(`Tab ${tabId} is not open any more.`); }
}
const protectedSentence = (url) => `The browser does not let extensions read or act on this page (${url}).`;
async function guard(tabId) {
  const t = await tabInfo(tabId);
  if (RESTRICTED.some((p) => t.url.startsWith(p))) throw new Error(protectedSentence(t.url));
  return t;
}
function waitLoad(tabId, ms) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(onUpd); clearTimeout(timer); resolve(v); };
    const onUpd = (id, info) => { if (id === tabId && info.status === 'complete') finish(true); };
    chrome.tabs.onUpdated.addListener(onUpd);
    const timer = setTimeout(() => finish(false), ms);
    chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete' && !t.pendingUrl) finish(true); }, () => finish(false));
  });
}
// After a click or a key: watch the tab for 120 ms; a page that started to load (or a new address) is waited for,
// up to 15 s; otherwise it returns at once (it was 300 ms flat before).
async function settleAfter(tabId, before) {
  let started = false;
  const onUpd = (id, info) => { if (id === tabId && (info.status === 'loading' || (info.url && info.url !== before))) started = true; };
  chrome.tabs.onUpdated.addListener(onUpd);
  try { await new Promise((r) => setTimeout(r, 120)); } finally { chrome.tabs.onUpdated.removeListener(onUpd); }
  let t; try { t = await chrome.tabs.get(tabId); } catch { return { navigated: false }; }
  if (started || t.status === 'loading' || (t.url || '') !== before) { await waitLoad(tabId, 15000); return { navigated: true }; }
  return { navigated: false };
}
// A tab that is still loading: wait for it (up to 10 s) before a page command reads or acts on it.
const ready = (tabId) => waitLoad(tabId, 10000);
async function intoGroup(tabId, windowId) {
  try {
    const [g] = await chrome.tabGroups.query({ windowId, title: GROUP });
    if (g) { await chrome.tabs.group({ groupId: g.id, tabIds: [tabId] }); return; }
    const groupId = await chrome.tabs.group({ tabIds: [tabId], createProperties: { windowId } });
    await chrome.tabGroups.update(groupId, { title: GROUP, color: 'grey', collapsed: false });
  } catch { /* a group is a nicety: the tab still opened */ }
}
function normalizeUrl(u) {
  u = String(u || '').trim();
  if (!u) throw new Error('Say which page to open ("url").');
  if (/^javascript:/i.test(u)) throw new Error('A javascript: address cannot be opened.');
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u;
}

async function list() {
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  const ours = new Set((await chrome.tabGroups.query({ title: GROUP })).map((g) => g.id));
  const tabs = [];
  for (const w of wins) for (const t of w.tabs || []) tabs.push({ id: t.id, title: t.title || '', url: t.url || t.pendingUrl || '', active: !!t.active, windowId: w.id, grouped: ours.has(t.groupId) });
  return { tabs };
}
async function open(tabId, { url }) {
  url = normalizeUrl(url);
  let id = tabId;
  if (id === null) {
    let win = null;
    try { win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch { /* no window */ }
    if (win) { const t = await chrome.tabs.create({ windowId: win.id, url, active: true }); id = t.id; await intoGroup(id, win.id); }
    else { const w = await chrome.windows.create({ url, focused: true }); id = w.tabs[0].id; await intoGroup(id, w.id); }
  } else await chrome.tabs.update(id, { url, active: true });
  const loaded = await waitLoad(id, 30000);
  return { tab: await tabInfo(id), loading: !loaded };
}
async function close(tabId) { await chrome.tabs.remove(tabId); return {}; }
// Until the tab has loaded and the page had no changes for 500 ms, and the text (if any) is on it; a time-out is an
// answer (ready: false), so a chat waits with this instead of sleeping in a shell.
async function wait(tabId, { text, seconds }) {
  await guard(tabId);
  const limit = waitSeconds({ seconds }) * 1000; const t0 = Date.now();
  for (;;) {
    let t; try { t = await chrome.tabs.get(tabId); } catch { throw new Error(`Tab ${tabId} is not open any more.`); }
    let q = null;
    if (t.status === 'complete') { try { q = await inPage(tabId, 'quiet', [text || '']); } catch { q = null; } } // mid-navigation: try again
    if (q && q.quietMs >= 500 && Date.now() - t0 >= 500 && q.found) return { tab: await tabInfo(tabId), ready: true, waitedMs: Date.now() - t0 };
    if (Date.now() - t0 >= limit) return { tab: await tabInfo(tabId), ready: false, waitedMs: limit, found: !!(q && q.found), quiet: !!(q && q.quietMs >= 500) };
    await new Promise((r) => setTimeout(r, 250));
  }
}

// ---------- the page (page.js, in this extension's own isolated world) ----------
// One call into the page when its script is already there; the file goes in only when it is missing or older than
// this extension (the version stamp), so a command is one executeScript, not two (Dec 2, 2026).
async function callIn(tabId, frameId, file, global, method, args) {
  const target = frameId ? { tabId, frameIds: [frameId] } : { tabId };
  const run = () => chrome.scripting.executeScript({ target, func: async (g, m, a, v) => {
    const o = globalThis[g];
    if (!o || o.v !== v) return { missing: true };
    return { r: await o[m](...a) };
  }, args: [global, method, args, VERSION] });
  let [res] = await run();
  if (res && res.result && res.result.missing) {
    await chrome.scripting.executeScript({ target, files: [file] });
    [res] = await run();
  }
  if (!res || !res.result) return undefined;
  if (res.result.missing) throw new Error(`The page script ${file} did not start in this page.`);
  return res.result.r;
}
async function inPage(tabId, method, args = [], frameId = 0) {
  try { return await callIn(tabId, frameId, 'page.js', '__tmPage', method, args); }
  catch (e) {
    const t = await tabInfo(tabId);
    if (/cannot access|cannot be scripted|extensions gallery|chrome:\/\/|edge:\/\//i.test(String(e && e.message))) throw new Error(protectedSentence(t.url));
    throw e;
  }
}
// ---------- the pointer (cursor.js): glides to each spot before the real input lands there ----------
async function pointerCall(tabId, method, ...args) {
  try { return await callIn(tabId, 0, 'cursor.js', '__tmCursor', method, args); }
  catch { return undefined; } // the pointer is a courtesy: the action itself still happens
}
// The spot a chat means, in CSS pixels of the top window: an element by number, an element by name, or a point from
// the last screenshot. gently: move the page only when the element is out of view (scroll targets). The answer
// carries the element's number (n) when there is one, so the pointer can follow it if it moves.
async function numberFor(tabId, { n, name }) {
  if (n !== undefined && n !== null) return n;
  if (name === undefined || name === null || !String(name).trim()) return null;
  const b = await inPage(tabId, 'byName', [String(name)]);
  if (!b || !b.ok) throw new Error((b && b.error) || 'That element could not be found; read the page again.');
  return b.n;
}
async function locateTarget(tabId, { n, name, x, y }, { gently = false } = {}) {
  const num = await numberFor(tabId, { n, name });
  if (num !== null) {
    const l = await inPage(tabId, 'locate', gently ? [num, true] : [num]);
    if (!l || !l.ok) throw new Error((l && l.error) || 'That element could not be found; read the page again.');
    return { x: l.x, y: l.y, desc: l.desc, frameId: 0, n: num };
  }
  if (x === undefined || x === null || y === undefined || y === null) return null; // no target: the caller decides
  const s = scales.get(tabId) || 1;
  return { x: Number(x) / s, y: Number(y) / s, desc: `the point ${x}, ${y}`, frameId: 0 };
}
// An element can move while the pointer glides (a banner sliding in, an image loading): find it again and follow
// it, so the click lands on it and not where it was. A vanished element is an error, never a click on its old spot.
async function follow(tabId, n, x, y, who) {
  for (let i = 0; i < 3; i += 1) {
    const l = await inPage(tabId, 'locate', [n, true]);
    if (!l || !l.ok) throw new Error((l && l.error) || 'The page changed since it was read; read it again (browser_read) for new numbers.');
    if (Math.hypot(l.x - x, l.y - y) <= 3) return { x, y };
    x = l.x; y = l.y;
    await glide(tabId, x, y, who);
  }
  return { x, y };
}
// show, move (140-380 ms by distance) and the fade timer in one call; resolves when the glide ends
const glide = (tabId, x, y, who) => pointerCall(tabId, 'glide', who || null, x, y);

// Is the focus in a password, one-time code or card box? Also inside a web component or a frame (the top page only
// sees the frame itself). Answers 'password' | 'code' | 'card' | null. Every frame's page script decides what its own
// focused box is, so the rules live in one place (page.js).
async function focusSensitive(tabId) {
  const ask = () => chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: (v) => {
    const o = globalThis.__tmPage;
    if (!o || o.v !== v) return { missing: true };
    return { top: window === window.top, frame: o.focusedFrame(), sensitive: o.focusInfo().sensitive };
  }, args: [VERSION] });
  let res;
  try {
    res = await ask();
    if (res.some((r) => r && r.result && r.result.missing)) { await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['page.js'] }); res = await ask(); }
  } catch { return null; }
  const got = res.map((r) => r && r.result).filter((r) => r && !r.missing);
  const top = got.find((r) => r.top);
  if (!top) return null;
  if (top.sensitive) return top.sensitive;
  if (top.frame) { const inner = got.find((r) => !r.top && r.sensitive); if (inner) return inner.sensitive; }
  return null;
}
async function read(tabId) {
  await guard(tabId);
  const r = await inPage(tabId, 'read', [{}]);
  return { tab: await tabInfo(tabId), text: r.text, cut: r.cut, elements: r.elements, components: r.components || [], more: r.more || 0 };
}
async function find(tabId, { text, kind }) {
  await guard(tabId);
  const r = await inPage(tabId, 'find', [String(text || ''), kind || null]);
  return { tab: await tabInfo(tabId), elements: r.elements, lines: r.lines };
}

// ---------- acting: the debugger (Chrome shows its bar while attached) ----------
// Returns true when it attached just now (Chrome's bar may have just appeared and moved the page).
async function attach(tabId) {
  let fresh = false;
  if (!attached.has(tabId)) {
    const DEVTOOLS = 'Another debugger (DevTools) is open on this tab; close it there and try again.';
    try { await chrome.debugger.attach({ tabId }, '1.3'); }
    catch (e) {
      if (!/already attached|another debugger/i.test(String(e && e.message))) throw e;
      // Chrome says the same for our own session from before this worker started (after review, Nov 30,
      // 2026): let go of it and attach again. Another program's session (DevTools) cannot be let go of.
      try { await chrome.debugger.detach({ tabId }); } catch { throw new Error(DEVTOOLS); }
      try { await chrome.debugger.attach({ tabId }, '1.3'); } catch { throw new Error(DEVTOOLS); }
    }
    attached.set(tabId, null);
    fresh = true;
  }
  touch(tabId);
  return fresh;
}
function touch(tabId) {
  clearTimeout(attached.get(tabId));
  attached.set(tabId, setTimeout(() => { detach(tabId); }, (pairing && pairing.idleMs) || 30000));
}
async function detach(tabId) {
  clearTimeout(attached.get(tabId)); attached.delete(tabId);
  try { await chrome.debugger.detach({ tabId }); } catch { /* already gone */ }
}
const cdp = (tabId, method, params = {}) => chrome.debugger.sendCommand({ tabId }, method, params);
async function mouseClick(tabId, x, y) {
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}
async function click(tabId, { n, name, x, y, who }) {
  const before = (await guard(tabId)).url;
  // attach first, then find the point: the bar Chrome shows on attach can move the page under it
  if (await attach(tabId)) await new Promise((r) => setTimeout(r, 150));
  const at = await locateTarget(tabId, { n, name, x, y });
  if (!at) throw new Error('Say what to click: "element" (a number from browser_read), "name" (what it says), or "x" and "y" (pixels in the last screenshot).');
  let px = at.x; let py = at.y; const target = at.desc;
  await glide(tabId, px, py, who);
  if (at.n !== undefined) ({ x: px, y: py } = await follow(tabId, at.n, px, py, who)); // it may have moved while the pointer glided
  await pointerCall(tabId, 'press');
  await mouseClick(tabId, px, py);
  await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), target };
}

// Keys as the person would press them: "Enter", "ctrl+a", "shift+Tab", "Tab Tab Enter".
const NAMED = {
  enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' }, tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  escape: { key: 'Escape', code: 'Escape', keyCode: 27 }, esc: { key: 'Escape', code: 'Escape', keyCode: 27 },
  backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 }, delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
  arrowup: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 }, up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  arrowdown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 }, down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  arrowleft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 }, left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  arrowright: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }, right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  home: { key: 'Home', code: 'Home', keyCode: 36 }, end: { key: 'End', code: 'End', keyCode: 35 },
  pageup: { key: 'PageUp', code: 'PageUp', keyCode: 33 }, pagedown: { key: 'PageDown', code: 'PageDown', keyCode: 34 },
  space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
};
const MODS = { alt: 1, ctrl: 2, control: 2, meta: 4, cmd: 4, win: 4, shift: 8 };
function parseKey(combo) {
  const parts = combo.split('+').filter(Boolean);
  let modifiers = 0; let main = null;
  for (const p of parts) { const lo = p.toLowerCase(); if (MODS[lo] && parts.length > 1 && p !== parts[parts.length - 1]) modifiers |= MODS[lo]; else main = p; }
  if (!main) throw new Error(`"${combo}" is not a key.`);
  let k = NAMED[main.toLowerCase()];
  if (!k && /^f([1-9]|1[0-2])$/i.test(main)) { const f = Number(main.slice(1)); k = { key: 'F' + f, code: 'F' + f, keyCode: 111 + f }; }
  if (!k && main.length === 1) {
    const ch = modifiers & 8 ? main.toUpperCase() : main;
    k = { key: ch, code: /[a-z]/i.test(main) ? 'Key' + main.toUpperCase() : /\d/.test(main) ? 'Digit' + main : '', keyCode: main.toUpperCase().charCodeAt(0), text: ch };
  }
  if (!k) throw new Error(`"${combo}" is not a key Tasmeer Multi knows (try Enter, Tab, Escape, Backspace, an arrow, or one character).`);
  if (modifiers & (1 | 2 | 4)) k = { ...k, text: undefined }; // ctrl+a selects, it does not type an "a"
  return { ...k, modifiers };
}
const SAFE_IN_SECRET = new Set(['tab', 'shift+tab', 'escape', 'esc']);
async function pressKey(tabId, k) {
  const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, nativeVirtualKeyCode: k.keyCode, modifiers: k.modifiers || 0 };
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) });
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}
async function keys(tabId, { keys: list, who }) {
  const before = (await guard(tabId)).url;
  const combos = String(list || '').trim().split(/\s+/).filter(Boolean);
  if (!combos.length) throw new Error('Say which keys to press ("keys"), like "Enter" or "ctrl+a".');
  const parsed = combos.map((c) => ({ c, k: parseKey(c) }));
  await attach(tabId);
  await pointerCall(tabId, 'keep', who || null); // the pointer stays where it is (if it was shown), tag and fade timer renewed
  for (const { c, k } of parsed) {
    if (!SAFE_IN_SECRET.has(c.toLowerCase())) { const s = await focusSensitive(tabId); if (s) throw new Error(SECRET[s]); }
    await pressKey(tabId, k);
  }
  await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId) };
}
async function type(tabId, { n, name, text, clear, submit, who }) {
  const before = (await guard(tabId)).url;
  const num = await numberFor(tabId, { n, name });
  const p = await inPage(tabId, 'prepareType', [num === null ? null : num, !!clear]);
  if (!p || !p.ok) throw new Error((p && p.error) || SECRET.password);
  const s = await focusSensitive(tabId); // focus in a frame's secret box: the top page cannot see it
  if (s) throw new Error(SECRET[s]);
  await attach(tabId);
  const spot = await inPage(tabId, 'focusPoint');
  if (spot) await glide(tabId, spot.x, spot.y, who);
  await pointerCall(tabId, 'typing', true);
  try { await typeNow(tabId, { text, clear }); } finally { await pointerCall(tabId, 'typing', false); }
  if (submit) { await pressKey(tabId, { ...NAMED.enter, modifiers: 0 }); await settleAfter(tabId, before); }
  touch(tabId);
  return { tab: await tabInfo(tabId) };
}
async function typeNow(tabId, { text, clear }) {
  const words = String(text == null ? '' : text);
  if (words) await cdp(tabId, 'Input.insertText', { text: words });
  else if (clear) await pressKey(tabId, { ...NAMED.backspace, modifiers: 0 });
}
async function scroll(tabId, { direction, amount, n, name, x, y, who }) {
  await guard(tabId);
  await attach(tabId);
  const m = await cdp(tabId, 'Page.getLayoutMetrics');
  const vp = m.cssLayoutViewport || m.layoutViewport;
  // over what: the element, else the point in the last screenshot, else where the pointer is, else mid-page
  let px; let py;
  const at = await locateTarget(tabId, { n, name, x, y }, { gently: true });
  if (at) { px = at.x; py = at.y; } else {
    const w = await pointerCall(tabId, 'where');
    if (w) { px = w.x; py = w.y; } else { px = Math.round(vp.clientWidth / 2); py = Math.round(vp.clientHeight / 2); }
  }
  await glide(tabId, px, py, who);
  if (at && at.n !== undefined) ({ x: px, y: py } = await follow(tabId, at.n, px, py, who));
  const before = await inPage(tabId, 'scrollState', [px, py]);
  const dy = Math.max(1, Math.round(Number(amount) || vp.clientHeight * 0.85));
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: px, y: py, deltaX: 0, deltaY: direction === 'up' ? -dy : dy });
  // a wheel scroll glides for a moment: read the state every 60 ms until it has stopped (two equal reads after a
  // change), or nothing moved for 300 ms, or 1.2 s have passed
  const sig = (st) => JSON.stringify([st.winY, st.pane && st.pane.top, st.pane && st.pane.left]);
  let after = before; let prev = sig(before); let changed = false; const t0 = Date.now();
  for (;;) {
    await new Promise((r) => setTimeout(r, 60));
    after = await inPage(tabId, 'scrollState', [px, py]);
    const cur = sig(after);
    if (Date.now() - t0 >= 1200) break; // never longer, even if the page keeps moving by itself
    if (cur !== prev) { changed = true; prev = cur; continue; }
    if (changed || Date.now() - t0 >= 300) break;
  }
  const paneMoved = !!(before.pane && after.pane && (before.pane.top !== after.pane.top || before.pane.left !== after.pane.left));
  const pageMoved = before.winY !== after.winY;
  touch(tabId);
  if (!paneMoved && !pageMoved && before.frame) return { tab: await tabInfo(tabId), moved: null, where: 'a frame', scrollY: after.winY, scrollHeight: after.height }; // it cannot see inside a frame
  return { tab: await tabInfo(tabId), moved: paneMoved || pageMoved, where: paneMoved || (!pageMoved && before.pane) ? before.pane.desc : 'the page', scrollY: after.winY, scrollHeight: after.height };
}


// ---------- screenshots ----------
// Chrome does the shrinking: the clip's scale makes the picture's longer side the screen's own pixels, at most 1568
// (a JPEG at quality 80; no decode and re-encode here). The page is measured in CSS pixels; the picture comes out
// clip size x scale x the display's pixel ratio.
const bigger = (a, b) => (a > b ? a : b);
function jpegSize(b64) { // width and height from the picture's own header (its start frame), null when not found
  try {
    const bin = atob(b64.slice(0, 16000)); let i = 2;
    while (i + 9 < bin.length) {
      if (bin.charCodeAt(i) !== 0xff) return null;
      const mk = bin.charCodeAt(i + 1);
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { h: (bin.charCodeAt(i + 5) << 8) | bin.charCodeAt(i + 6), w: (bin.charCodeAt(i + 7) << 8) | bin.charCodeAt(i + 8) };
      i += 2 + ((bin.charCodeAt(i + 2) << 8) | bin.charCodeAt(i + 3));
    }
  } catch { /* not a picture we can read: the formula's size stands */ }
  return null;
}
async function shot(tabId, { zoom, n } = {}) {
  await guard(tabId);
  await chrome.tabs.update(tabId, { active: true }); // a tab draws only when it is the one showing
  await attach(tabId);
  let el = null; // an element to zoom on: its box in CSS pixels (measured before the page is measured: it may scroll)
  if (!zoom && n !== undefined && n !== null) {
    el = await inPage(tabId, 'box', [n]);
    if (!el || !el.ok) throw new Error((el && el.error) || 'That element could not be found; read the page again.');
  }
  const m = await cdp(tabId, 'Page.getLayoutMetrics');
  const css = m.cssLayoutViewport || m.layoutViewport; // CSS pixels
  const cssW = css.clientWidth; const cssH = css.clientHeight;
  const dpr = Number((await cdp(tabId, 'Runtime.evaluate', { expression: 'devicePixelRatio', returnByValue: true })).result.value) || 1; // layout metrics are in CSS pixels at any scaling
  const offX = (m.cssVisualViewport && m.cssVisualViewport.pageX) || 0; const offY = (m.cssVisualViewport && m.cssVisualViewport.pageY) || 0;
  const fullSide = Math.min(MAX_SIDE, bigger(cssW, cssH) * dpr); // longer side of a whole-screen picture
  const k = scales.get(tabId) || fullSide / bigger(cssW, cssH); // click scale: picture pixels per CSS pixel
  // the region to draw, in CSS pixels, and the zoom over the whole-screen picture (up to 2x)
  let region = { x: 0, y: 0, width: cssW, height: cssH }; let zoomed = false; let factor = 1;
  let box = null;
  if (zoom) box = { x: Number(zoom.x) / k, y: Number(zoom.y) / k, width: Number(zoom.width) / k, height: Number(zoom.height) / k };
  else if (el) { const pad = 8; box = { x: el.x - pad, y: el.y - pad, width: el.width + 2 * pad, height: el.height + 2 * pad }; }
  if (box) {
    const x0 = Math.max(0, box.x); const y0 = Math.max(0, box.y);
    const x1 = Math.min(cssW, box.x + box.width); const y1 = Math.min(cssH, box.y + box.height);
    if (!(x1 - x0 >= 1) || !(y1 - y0 >= 1)) throw new Error('That region is outside the screenshot (or empty): give x, y, width and height in pixels of the last screenshot.');
    region = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }; zoomed = true;
    factor = Math.min(2, MAX_SIDE / (bigger(region.width, region.height) * k));
  }
  const regionLong = bigger(region.width, region.height);
  const wantSide = zoomed ? Math.min(MAX_SIDE, regionLong * k * factor) : fullSide;
  const scale = wantSide / (regionLong * dpr); // clip.scale: Chrome multiplies it by the pixel ratio as well
  await pointerCall(tabId, 'hide'); // pictures show the page, not the pointer
  let r; let w; let h;
  try {
    const draw = async (sc) => {
      const clip = { x: offX + region.x, y: offY + region.y, width: region.width, height: region.height, scale: sc };
      const capture = cdp(tabId, 'Page.captureScreenshot', { format: 'jpeg', quality: 80, optimizeForSpeed: true, clip });
      return Promise.race([capture, new Promise((_r, j) => setTimeout(() => j(new Error('The browser did not draw this tab in time (is its window minimized?).')), 15000))]);
    };
    r = await draw(scale);
    // the picture's own size is what click points are measured in: read it, and if Chrome drew it at another size than
    // the formula says (a display scaling this browser did not report to us), draw it once more with the scale corrected
    let real = jpegSize(r.data);
    if (real && Math.abs(Math.max(real.w, real.h) - wantSide) > 2) {
      r = await draw(scale * wantSide / Math.max(real.w, real.h));
      real = jpegSize(r.data);
    }
    w = real ? real.w : Math.max(1, Math.round(region.width * scale * dpr)); h = real ? real.h : Math.max(1, Math.round(region.height * scale * dpr));
  } finally { await pointerCall(tabId, 'unhide'); }
  const pixelsPerCss = w / region.width;
  if (!zoomed) scales.set(tabId, w / cssW); // a zoomed picture leaves the click scale alone
  touch(tabId);
  return { tab: await tabInfo(tabId), jpeg: r.data, width: w, height: h, scale: pixelsPerCss };
}

// ---------- events ----------
chrome.debugger.onDetach.addListener((src, reason) => {
  if (src.tabId === undefined) return;
  clearTimeout(attached.get(src.tabId)); attached.delete(src.tabId);
  if (reason === 'canceled_by_user') send({ t: 'canceled', tabId: src.tabId }); // the person clicked Cancel on the bar
});
chrome.tabs.onRemoved.addListener((tabId) => { clearTimeout(attached.get(tabId)); attached.delete(tabId); queues.delete(tabId); scales.delete(tabId); });
chrome.runtime.onStartup.addListener(() => { connect(); });
chrome.runtime.onInstalled.addListener(() => { connect(); });
chrome.alarms.create('tm-link', { periodInMinutes: 0.5 }); // wakes this worker to reconnect when the app comes back
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tm-link') connect(); });
chrome.runtime.onMessage.addListener((msg, _sender, reply) => { // from the popup
  (async () => {
    if (msg && msg.type === 'status') {
      let label = pairing && pairing.label;
      if (!label) { try { label = (await loadPairing()).label; } catch { /* never plugged in */ } }
      return { connected, paused: await isPaused(), label: label || 'this browser' };
    }
    if (msg && msg.type === 'pause') { await pause(); return { ok: true }; }
    if (msg && msg.type === 'resume') { await resume(); return { ok: true }; }
    return null;
  })().then(reply, () => reply(null));
  return true;
});
badge();
connect();
