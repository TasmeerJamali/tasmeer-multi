// Tasmeer Multi's browser extension (Nov 30, 2026): lets the person's chats in the Tasmeer Multi app see and use
// this browser profile. It talks to nothing but the app on this PC: a WebSocket to 127.0.0.1 on the ports in
// pairing.json, with this profile's key (the app made both when the profile was plugged in).
// - Visible: the icon says "AI" while a chat is acting, "off" while not connected, and Chrome shows its own
//   "started debugging this browser" bar while a chat clicks, types or takes a picture (chrome.debugger).
// - Stoppable: the popup's Disconnect, the app's switch per browser, and Cancel on Chrome's bar.
// - Commands on one tab run one after another; the debugger lets go of a tab after it has been idle.
importScripts('frames.js'); // frames, numbers and pointing (inPage, locateTarget, readTab, ...)
importScripts('input.js'); // real input (cdp, mouse, drag, keys)
importScripts('devtools.js'); // what the debugger announces: dialogs (openDialog, orDialog, failIfDialog, dialog)
importScripts('clean.js'); // hides secrets in what a chat reads (cleanText, cleanUrl)
importScripts('logs.js'); // console messages and network requests (consoleCmd, networkCmd)
importScripts('jsrun.js'); // browser_js: JavaScript in the page after the user's OK (jsCmd)
const VERSION = chrome.runtime.getManifest().version;
const BACKOFF = [1000, 2000, 5000, 10000];
const GROUP = 'Tasmeer Multi';
const RESTRICTED = ['chrome://', 'edge://', 'brave://', 'chrome-extension://', 'view-source:', 'devtools://', 'chrome-search://', 'https://chromewebstore.google.com', 'https://chrome.google.com/webstore', 'https://microsoftedge.microsoft.com/addons'];
const SECRET = { // the boxes a chat never types into or reads (page.js refuses them too, with the same sentences)
  password: 'That is a password field: Tasmeer Multi never types into or reads password fields.',
  code: 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.',
  card: 'That is a card box: Tasmeer Multi never types or reads card numbers or codes; ask the user to type it.',
};
const CANNOT_CHECK = 'Tasmeer Multi could not check whether the focus is in a password, one-time code or card box (the page changed or did not answer), so it did not act; try again.';
const MAX_SIDE = 1568; // the longer side of a screenshot, in pixels

let ws = null; let connected = false; let connecting = false; let pairing = null;
let tries = 0; let retryTimer = null; let pingTimer = null; let busy = 0;
const queues = new Map();   // tab id -> the promise of its last command
const attached = new Map(); // tab id -> the timer that lets the debugger go
const scales = new Map();   // tab id -> picture pixels per CSS pixel, from its last screenshot
const started = new Map();  // tab id -> when its running command began (for the tabs that command opened)
const stopGens = new Map(); // tab id -> how many times the person pressed Stop on its page (a queued command checks it)
const stopWaits = new Map(); // tab id -> reject functions of its queued and running commands
const whoOf = new Map();    // tab id -> the chat that last acted there (the pill names it)
const halted = new Map();   // tab id -> how many Stops still have work to finish (that work may not touch the tab any more)
const STOP_SENTENCE = 'The user pressed Stop on the page.';
// The last tabs opened by another tab: { id, opener, at }. A tab is attributed to an action by its opener and the time, not by
// cause: a tab the user (or an unrelated page script) opens from the same tab while the action runs is reported as opened by it.
const born = [];
const LATE_MAX_MS = 30000; // a late tab is told about by the next command only within this long
const lateUntold = (tabId) => born.filter((b) => b.opener === tabId && b.late && !b.told && Date.now() - b.at < LATE_MAX_MS);
// Never takes the screen when a page opens a tab: a tab that the extension's own input opened (a link with target=_blank, a
// script's window.open) is claimed by the tab that received that input, and the tab that was in front is given back at once,
// when the new tab is created, not after it loads. Chrome names the tab in front as the opener when the click came in a
// background tab, so that is also taken as this tab's. Only a tab created within OPEN_MS (5 s) of the extension's input in that
// window counts: a tab the person opens (or another chat's action elsewhere) is neither reported nor moved.
// A tab or window that the input's own tab opens within OPEN_MS (5 s) of that input counts too, even when the page opened it
// late (after a fetch, a timer, an OAuth hand-off): the page's click handler may run for a while. Before each input the
// person's last-focused window and its front tab are remembered (notePerson); when the action opens a tab or a window, that
// window and tab get the focus back, and the new tab is reported in `opened`.
const OPEN_MS = 5000;
const fronts = new Map(); // window id -> the tab in front of it now
const claimed = new Map(); // tab id -> { front, win, at }: tabs opened by our input, and who to give the front back to
let focusedWin; let chromeFocused = false; // the window the person last had the focus in, and whether this browser has the focus at all
const personAt = new Map(); // tab id -> { win, tab, focused, at }: what the person had in front when our input last went to that tab
const claimedWins = new Set(); // windows our input opened: they never count as the person's own focus
chrome.tabs.query({ active: true }).then((ts) => { for (const t of ts) if (!fronts.has(t.windowId)) fronts.set(t.windowId, t.id); }).catch(() => {});
chrome.windows.getLastFocused().then((w) => { if (focusedWin === undefined) { focusedWin = w.id; chromeFocused = !!w.focused; } }).catch(() => {});
let focusedPrev; // the window that had the person's focus before the last change (a popup's focus event can come before its tab is claimed)
const frontsPrev = new Map(); // window id -> the tab that was in front before the last change (the same, for a new tab's activation)
chrome.windows.onFocusChanged.addListener((id) => {
  if (id === chrome.windows.WINDOW_ID_NONE) { chromeFocused = false; return; }
  if (claimedWins.has(id)) return; // a window our input opened took it: that is not the person's choice
  if (id !== focusedWin) focusedPrev = focusedWin;
  focusedWin = id; chromeFocused = true;
});
const recentInput = (id, ms = OPEN_MS) => Date.now() - (lastInput.get(id) || 0) < ms;
function notePerson(tabId) { // called just before each of our inputs (input.js cdp): synchronous, so it adds no wait
  const last = personAt.get(tabId);
  if (last && Date.now() - last.at < OPEN_MS && claimedWins.size && claimedWins.has(last.win)) return; // keep what the person had before the window that took it
  personAt.set(tabId, { win: focusedWin, tab: focusedWin === undefined ? undefined : fronts.get(focusedWin), focused: chromeFocused, at: Date.now() });
  if (personAt.size > 50) personAt.delete(personAt.keys().next().value);
}
// Gives back what the person has NOW: the window they last focused and its front tab, read live at this moment (the snapshot in
// personAt only says which window was theirs). A tab or window they chose after our input is theirs to keep; nothing is forced
// back to where they were before.
function giveBack(id) {
  if (!claimed.has(id)) return;
  const win = focusedWin; const tab = win === undefined ? undefined : fronts.get(win);
  if (tab !== undefined && tab !== id) chrome.tabs.update(tab, { active: true }).catch(() => {});
  if (win !== undefined && chromeFocused) chrome.windows.update(win, { focused: true }).catch(() => {}); // only when this browser has the focus: never takes the screen from another program
}
const giveBackTwice = (id) => { giveBack(id); setTimeout(() => giveBack(id), 400); }; // the new window may take the focus a moment after it is created
// (No windows.onCreated claim: it cannot tell who opened a window, so the person's own Ctrl+N would be taken as ours. A window is
// claimed only through its tab: openerTabId is our input's tab, within OPEN_MS of that input, below.)
chrome.windows.onRemoved.addListener((id) => { claimedWins.delete(id); });
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  const c = claimed.get(tabId);
  if (c && Date.now() - c.at < 2000) { giveBack(tabId); return; } // the front stays where it was
  if (fronts.get(windowId) !== tabId) frontsPrev.set(windowId, fronts.get(windowId));
  fronts.set(windowId, tabId);
});
chrome.tabs.onCreated.addListener(async (t) => {
  const front = fronts.get(t.windowId); const opener = t.openerTabId;
  if (opener === undefined || opener === null) return;
  let owner = opener;
  if (!recentInput(opener)) { // the quirk: the click came in a background tab, and the front tab is named as the opener
    owner = null;
    if (opener === front) {
      for (const [id, at] of lastInput) {
        if (id === opener || Date.now() - at >= OPEN_MS) continue;
        try { if ((await chrome.tabs.get(id)).windowId === t.windowId) owner = id; } catch { /* closed */ }
      }
    }
  }
  const mine = owner !== null && (owner !== opener || recentInput(opener));
  if (mine) {
    const p = personAt.get(owner); // what the person had in front when our input went in (the popup's own window is no "front")
    claimed.set(t.id, { front: p && p.tab !== undefined ? p.tab : front, win: p ? p.win : undefined, focused: p ? p.focused : false, at: Date.now() });
    if (claimed.size > 50) claimed.delete(claimed.keys().next().value);
    if (p && p.win !== undefined && t.windowId !== p.win) { // a window of its own (a popup): it never counts as the person's focus
      claimedWins.add(t.windowId); if (claimedWins.size > 50) claimedWins.delete(claimedWins.keys().next().value);
      if (focusedWin === t.windowId) focusedWin = focusedPrev !== undefined ? focusedPrev : p.win; // its focus event may have come first: back to what the person had
    }
    if (fronts.get(t.windowId) === t.id && frontsPrev.get(t.windowId) !== undefined) fronts.set(t.windowId, frontsPrev.get(t.windowId)); // its activation may have come first
    if (t.active || (p && p.win !== undefined && t.windowId !== p.win)) giveBackTwice(t.id);
  }
  const running = (stopWaits.get(owner === null ? opener : owner) || new Set()).size > 0; // a tab that comes after the command ended is told by the next one
  born.push({ id: t.id, opener: owner === null ? opener : owner, at: Date.now(), late: mine && !running, told: false }); if (born.length > 50) born.shift();
});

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
    stopAll(); // nobody is left to read the answers: let go of the tabs
  };
  clearInterval(pingTimer); // (hello went out in the handshake)
  pingTimer = setInterval(() => send({ t: 'ping' }), 20000); // also keeps this worker awake while linked
  badge();
}
// Disconnect (and a link that dropped) stops all work the way Stop on the page does, for every tab with work or a debugger on it:
// running and queued commands end at once and the debugging bar goes. The app is not told per tab (the link is going down).
const stopTargets = () => [...new Set([...attached.keys(), ...[...stopWaits].filter(([, w]) => w.size > 0).map(([id]) => id)])]; // tabs with a debugger on them or a command running or waiting
async function stopAll() {
  await Promise.all(stopTargets().map((id) => userStop(id, { notify: false }).catch(() => {})));
}
async function pause() {
  await chrome.storage.local.set({ paused: true });
  clearTimeout(retryTimer);
  const s = ws; // the socket closes first, so no new command can start while the work is being stopped
  if (s) { send({ t: 'bye', reason: 'paused' }); ws = null; connected = false; clearInterval(pingTimer); try { s.close(); } catch { /* gone */ } }
  badge();
  await stopAll();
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
const COMMANDS = { list, open, where, read, find, shot, click, hover, drag: dragCmd, type, keys, scroll, close, wait, select, upload, nav, dialog, console: consoleCmd, network: networkCmd, js: jsCmd };
// Every command gets a time limit of its own (pairing.cmdMs, 25 s; open 40 s), below the app's, so a stuck page
// (an endless loop, a dialog) gives a clear answer, and the tab's next commands are not stuck behind it.
const cmdMs = () => (pairing && pairing.cmdMs) || 25000;
const waitSeconds = (args) => Math.min(30, Math.max(1, Number(args && args.seconds) || 10));
function withLimit(tabId, cmd, work, args) {
  const ms = cmd === 'open' ? Math.max(cmdMs(), 40000) : cmd === 'js' ? Math.max(cmdMs(), 15000) : cmd === 'wait' ? waitSeconds(args) * 1000 + 3000 : cmdMs();
  let timer;
  const giveUp = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      if (tabId !== null && !openDialog(tabId)) detach(tabId); // also stops its pending debugger commands (not while a dialog waits: it would be lost)
      reject(new Error(`The page did not answer within ${ms / 1000} s (it may be busy, or showing a dialog); try again, or close the tab.`));
    }, ms);
  });
  return Promise.race([work(), giveUp]).finally(() => clearTimeout(timer));
}
async function runCommand(cmd, args) {
  const fn = COMMANDS[cmd];
  if (!fn) throw new Error(`unknown command ${cmd}`);
  await numbersReady; // the next free number is loaded before any command reads or numbers anything
  if (cmd === 'list') return list();
  if (cmd === 'open' && (args.tab === undefined || args.tab === null)) return withLimit(null, cmd, () => open(null, args));
  const tabId = await resolveTab(args.tab);
  const onPage = cmd !== 'open' && cmd !== 'close' && cmd !== 'wait' && cmd !== 'dialog' && cmd !== 'where';
  return enqueue(tabId, () => withLimit(tabId, cmd, async () => {
    started.set(tabId, Date.now());
    if (args.who) whoOf.set(tabId, args.who);
    if (onPage) { failIfDialog(tabId); await ready(tabId); }
    let pill = false;
    if ((onPage || cmd === 'wait') && whoOf.has(tabId)) { if (await notShown(tabId)) { await guard(tabId); await attach(tabId); } await pointerCall(tabId, 'working', whoOf.get(tabId)); pill = true; } // the pill and the glow
    // the app asked the user about the site this tab was on; if the tab is on another one by now, do nothing (it asks again)
    if (args.expectSite !== undefined && args.expectSite !== null && cmd !== 'open' && cmd !== 'close' && cmd !== 'where') {
      const site = hostSite((await tabInfo(tabId)).url);
      if (site !== args.expectSite) throw new Error(`The page moved to ${site || 'a page that never asks'}; try again.`);
    }
    try { return await fn(tabId, args); } finally { if (pill) await pointerCall(tabId, 'idle'); } // they stay 6 s more
  }, args));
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
// Stop on the page (userStop) rejects the commands of this tab that are queued or running, at once; a queued one
// never starts, and the running one fails at its next debugger call (the debugger is let go of).
function haltCheck(tabId) { if (halted.has(tabId)) throw new Error(STOP_SENTENCE); }
function enqueue(tabId, fn) {
  const gen = stopGens.get(tabId) || 0;
  const prev = queues.get(tabId) || Promise.resolve();
  let giveUp; const stopped = new Promise((_resolve, reject) => { giveUp = reject; });
  const waits = stopWaits.get(tabId) || new Set(); stopWaits.set(tabId, waits); waits.add(giveUp);
  const run = () => { if ((stopGens.get(tabId) || 0) !== gen) throw new Error(STOP_SENTENCE); return fn(); };
  const work = prev.then(run, run);
  queues.set(tabId, work.then(() => {}, () => {}));
  return Promise.race([work, stopped]).finally(() => { waits.delete(giveUp); });
}
async function userStop(tabId, { notify = true } = {}) {
  stopGens.set(tabId, (stopGens.get(tabId) || 0) + 1);
  for (const giveUp of [...(stopWaits.get(tabId) || [])]) giveUp(new Error(STOP_SENTENCE));
  if (notify) send({ t: 'stop', tabId }); // the app stops the chat's run without waiting for the rest
  // Work that was running when Stop came is given up on, but it is still executing: until it has ended, every attach,
  // debugger call and page call of this tab refuses (haltCheck), so nothing it does can land after Stop. Commands
  // sent afterwards queue behind it and start once it has ended (fast: its next step throws).
  halted.set(tabId, (halted.get(tabId) || 0) + 1);
  (queues.get(tabId) || Promise.resolve()).then(() => { const n = (halted.get(tabId) || 1) - 1; if (n > 0) halted.set(tabId, n); else halted.delete(tabId); });
  await detach(tabId);
  await pointerCall(tabId, 'off');
}
// The pill and the glow take no mouse while the extension sends its own: its click on a spot under the pill is the page's
async function withInput(tabId, fn) {
  await pointerCall(tabId, 'inputBusy', true);
  try { return await fn(); } finally { await pointerCall(tabId, 'inputBusy', false); }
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
// up to 15 s; otherwise it returns at once (it was 300 ms flat before). Tabs the action opened (this tab as their
// opener) are reported with their title and address once they have had a moment to load; never switched to.
async function settleAfter(tabId, before) {
  let began = false;
  const since = started.get(tabId) || Date.now(); // tabs this tab opened since its command began (the click that opened one is over by now)
  const onUpd = (id, info) => { if (id === tabId && (info.status === 'loading' || (info.url && info.url !== before))) began = true; };
  chrome.tabs.onUpdated.addListener(onUpd);
  const w = dialogOpens(tabId); // a dialog ends the watch at once: the page is held up by it
  try { await Promise.race([new Promise((r) => setTimeout(r, 120)), w.promise]); } finally { chrome.tabs.onUpdated.removeListener(onUpd); w.stop(); }
  const opened = [];
  for (const b of born.filter((b) => b.opener === tabId && (b.at >= since || lateUntold(tabId).includes(b)))) { b.told = true; await waitLoad(b.id, 1500); try { opened.push(await tabInfo(b.id)); } catch { /* closed again */ } }
  const extra = () => ({ ...(opened.length ? { opened } : {}), ...(openDialog(tabId) ? { dialog: dialogWords(openDialog(tabId)) } : {}) });
  if (openDialog(tabId)) return { navigated: false, ...extra() };
  let t; try { t = await chrome.tabs.get(tabId); } catch { return { navigated: false, ...extra() }; }
  if (began || t.status === 'loading' || (t.url || '') !== before) {
    const w2 = dialogOpens(tabId); // a page that asks "Leave site?" never finishes loading until it is answered
    try { await Promise.race([waitLoad(tabId, 15000), w2.promise]); } finally { w2.stop(); }
    return { navigated: !openDialog(tabId), ...extra() };
  }
  return { navigated: false, ...extra() };
}
// A tab that is still loading: wait for it (up to 10 s) before a page command reads or acts on it.
const ready = (tabId) => waitLoad(tabId, 10000);
// A tab that is not on screen (in the background, or in a minimized window) may not run its page's scripts until the debugger's
// keep-alive is on it, and the pill is a page call: attach first, so the pill shows there (the person may look at it later).
async function notShown(tabId) {
  try { const t = await chrome.tabs.get(tabId); if (!t.active) return true; return (await chrome.windows.get(t.windowId)).state === 'minimized'; } catch { return false; }
}
const afterNote = (after) => ({ ...(after.opened ? { opened: after.opened } : {}), ...(after.dialog ? { dialog: after.dialog } : {}) }); // what an action's answer adds: tabs it opened, a dialog it raised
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
// Which site a page is: its host without "www."; '' for a local page, a file or a browser page (the app never asks
// about those). The same rule as src/browsers/sites.js (hostSite); the app sends expectSite in this form.
function hostSite(url) {
  let s = String(url || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { return ''; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  return !host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' || host.endsWith('.localhost') ? '' : host;
}
// Where a tab is now (its address), without waiting for it to load: the app asks the user about a new site first.
async function where(tabId) { return { tab: await tabInfo(tabId) }; }
// Never takes the screen (spec 5.11): a new tab opens in the background (active: false), a new window unfocused, and an
// existing tab is given its address without being activated; only show: true brings the tab (and its window) forward.
async function open(tabId, { url, show }) {
  url = normalizeUrl(url);
  let id = tabId;
  if (id === null) {
    let win = null;
    try { win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch { /* no window */ }
    if (win) { const t = await chrome.tabs.create({ windowId: win.id, url, active: show === true }); id = t.id; await intoGroup(id, win.id); }
    else { const w = await chrome.windows.create({ url, focused: show === true }); id = w.tabs[0].id; await intoGroup(id, w.id); }
  } else await chrome.tabs.update(id, { url });
  if (show === true) {
    try { const t = await chrome.tabs.update(id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); } catch { /* the page still opened */ }
  }
  const loaded = await waitLoad(id, 30000);
  return { tab: await tabInfo(id), loading: !loaded, background: show !== true }; // says what it did: an older extension says nothing
}
async function close(tabId) { await chrome.tabs.remove(tabId); return {}; }
// Until the tab has loaded and the page had no changes for quietMs (500 ms), the text (if any) is on it and the "gone"
// text (if any) is not; a time-out is an answer (ready: false), so a chat waits with this instead of sleeping in a shell.
async function wait(tabId, { text, gone, seconds, quietMs }) {
  await guard(tabId);
  failIfDialog(tabId);
  const limit = waitSeconds({ seconds }) * 1000; const t0 = Date.now();
  const quiet = quietMs !== undefined && quietMs !== null && Number(quietMs) >= 0 ? Math.min(2000, Number(quietMs)) : 500;
  for (;;) {
    haltCheck(tabId);
    failIfDialog(tabId); // a dialog that opened while waiting
    let t; try { t = await chrome.tabs.get(tabId); } catch { throw new Error(`Tab ${tabId} is not open any more.`); }
    let q = null;
    if (t.status === 'complete') { try { q = await inPage(tabId, 'quiet', [text || '', gone || '']); } catch { q = null; } } // mid-navigation: try again
    if (q && q.quietMs >= quiet && Date.now() - t0 >= quiet && q.found && !q.still) return { tab: await tabInfo(tabId), ready: true, waitedMs: Date.now() - t0 };
    if (Date.now() - t0 >= limit) return { tab: await tabInfo(tabId), ready: false, waitedMs: limit, found: !!(q && q.found), still: !!(q && q.still), quiet: !!(q && q.quietMs >= quiet) };
    await new Promise((r) => setTimeout(r, 250));
  }
}

// ---------- the page (page.js, in this extension's own isolated world) ----------
// One call into the page when its script is already there; the file goes in only when it is missing or older than
// this extension (the version stamp), so a command is one executeScript, not two (Dec 2, 2026).
// ---------- the pointer (cursor.js): glides to each spot before the real input lands there ----------
async function pointerCall(tabId, method, ...args) {
  if (method !== 'off' && method !== 'unhide' && method !== 'inputBusy' && halted.has(tabId)) return undefined; // stopped work draws nothing more
  try { return await callIn(tabId, 0, 'cursor.js', '__tmCursor', method, args); }
  catch (e) { if (method === 'working' && e && e.message === NOT_ANSWERING) throw e; return undefined; } // the pointer is a courtesy: the action itself still happens (but a page that does not answer says so at once, not after a second 3 s wait)
}
// An element can move while the pointer glides (a banner sliding in, an image loading): find it again and follow
// it, so the click lands on it and not where it was. A vanished element is an error, never a click on its old spot.
async function follow(tabId, n, x, y, who) {
  for (let i = 0; i < 3; i += 1) {
    const l = await locateGlobal(tabId, n, true);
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
  } catch { throw new Error(CANNOT_CHECK); } // fails closed: a page that went away mid-check (an autofocused password page, say) is not "not sensitive"
  const got = res.map((r) => r && r.result).filter((r) => r && !r.missing);
  const top = got.find((r) => r.top);
  if (!top) throw new Error(CANNOT_CHECK);
  if (top.sensitive) return top.sensitive;
  if (top.frame) { const inner = got.find((r) => !r.top && r.sensitive); if (inner) return inner.sensitive; }
  return null;
}
// Is the focus in a box that takes several lines (a text area, an editable region), in any frame? A new line typed
// into a one-line box is left out: insertText of a lone new line there presses Enter and submits the form.
async function focusMultiline(tabId) {
  try {
    const res = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: (v) => {
      const o = globalThis.__tmPage;
      return !!o && o.v === v && !!o.focusMultiline();
    }, args: [VERSION] });
    return res.some((r) => r && r.result === true);
  } catch { return false; }
}
async function read(tabId) {
  await guard(tabId);
  return readTab(tabId);
}
async function find(tabId, { text, kind }) {
  await guard(tabId);
  return findTab(tabId, text, kind);
}

// ---------- acting: the debugger (Chrome shows its bar while attached) ----------
// Returns true when it attached just now (Chrome's bar may have just appeared and moved the page).
async function attach(tabId, { enable = true } = {}) {
  haltCheck(tabId);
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
    // Page events (dialogs) are announced only after Page.enable. A dialog already open holds that call up, so it is not waited for
    // long (such a dialog is never announced to this attach, and cannot be answered by it: devtools.js UNHEARD).
    try {
      if (enable) { const enabled = cdp(tabId, 'Page.enable').catch(() => {}); await Promise.race([enabled, sleep(1000)]); }
      await keepAlive(tabId);
    } catch (e) { await detach(tabId); throw e; } // Stop landed while attaching (haltCheck in cdp): let go again, no keep-alive for halted work
  }
  touch(tabId);
  return fresh;
}
// Keeps the tab drawing while the debugger is on it (spec 5.11, as Codex's and Claude's extensions do): focus emulation
// makes the page think it has the focus, and a tiny screencast (every frame acknowledged) keeps a covered, minimized or
// background tab drawing, so pictures, timers and loading work without the tab ever being brought to the front. Both
// end when the debugger lets go.
const keepAlives = new Map(); // tab id -> { frames }: the keep-alive screencast, frames seen since it started
async function keepAlive(tabId) {
  if (keepAlives.has(tabId)) return;
  keepAlives.set(tabId, { frames: 0 });
  const focus = cdp(tabId, 'Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  const cast = cdp(tabId, 'Page.startScreencast', { format: 'jpeg', quality: 10, maxWidth: 64, maxHeight: 64, everyNthFrame: 30 }).catch(() => {});
  await Promise.race([Promise.all([focus, cast]), sleep(1000)]); // a dialog that holds the page up does not hold this up
  for (let i = 0; i < 3 && keepAlives.get(tabId) && keepAlives.get(tabId).frames === 0; i += 1) await sleep(100); // a moment for the first frame: a wheel turn right after a fresh attach to a background tab is lost without it
}
function stopKeepAlive(tabId) { keepAlives.delete(tabId); } // the debugger's own end stops the screencast and the emulation
chrome.debugger.onEvent.addListener((src, method, params) => {
  if (method !== 'Page.screencastFrame' || src.tabId === undefined) return;
  const k = keepAlives.get(src.tabId);
  if (k) k.frames += 1;
  chrome.debugger.sendCommand({ tabId: src.tabId }, 'Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
});
function touch(tabId) {
  clearTimeout(attached.get(tabId));
  attached.set(tabId, setTimeout(() => { if (openDialog(tabId)) touch(tabId); else detach(tabId); }, capturing(tabId) ? CAPTURE_IDLE_MS : (pairing && pairing.idleMs) || 30000)); // an open dialog keeps the debugger; capturing console or requests: it stays longer
}
async function detach(tabId) {
  forgetDialog(tabId);
  clearTimeout(attached.get(tabId)); attached.delete(tabId); forgetCapture(tabId); stopKeepAlive(tabId);
  try { await chrome.debugger.detach({ tabId }); } catch { /* already gone */ }
}
const noTarget = (verb) => `Say what to ${verb}: "element" (a number from browser_read), "name" (what it says), or "x" and "y" (pixels in the last screenshot).`;
// Finds the spot, glides the pointer there (following an element that moves meanwhile) and returns it.
async function pointAt(tabId, target, verb, who, { gently = false } = {}) {
  const at = await locateTarget(tabId, target, { gently });
  if (!at) throw new Error(noTarget(verb));
  let { x, y } = at;
  await glide(tabId, x, y, who);
  if (at.n !== undefined) ({ x, y } = await follow(tabId, at.n, x, y, who)); // it may have moved while the pointer glided
  return { x, y, desc: at.desc, frameId: at.frameId };
}
async function click(tabId, { n, name, x, y, button, count, modifiers, who }) {
  const before = (await guard(tabId)).url;
  const kind = button || 'left'; const times = Number(count) || 1; const mask = parseModifiers(modifiers);
  // attach first, then find the point: the bar Chrome shows on attach can move the page under it
  if (await attach(tabId)) await new Promise((r) => setTimeout(r, 150));
  const at = await pointAt(tabId, { n, name, x, y }, 'click', who);
  if (kind === 'right') await inPage(tabId, 'lastMenu', [], at.frameId || 0).catch(() => null); // makes sure the page script listens for the menu
  const t0 = Date.now();
  await pointerCall(tabId, 'press');
  await withInput(tabId, () => orDialog(tabId, mouse(tabId, { x: at.x, y: at.y, button: kind, count: times, modifiers: mask }))); // a click that opens a dialog is held until it is answered
  let menu;
  if (kind === 'right' && !openDialog(tabId)) { // did the page open a menu of its own? (the browser's own menu is not drawn in the page)
    await new Promise((r) => setTimeout(r, 60));
    const m = await inPage(tabId, 'lastMenu', [], at.frameId || 0).catch(() => null);
    menu = m && m.at >= t0 - 50 && m.prevented ? 'page' : 'none';
  }
  const after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), ...afterNote(after), target: at.desc, done: { button: kind, count: times, modifiers: mask }, ...(menu ? { menu } : {}) }; // done: what was really performed (an older extension does not say)
}
async function hover(tabId, { n, name, x, y, who }) {
  await guard(tabId);
  if (await attach(tabId)) await new Promise((r) => setTimeout(r, 150));
  const at = await pointAt(tabId, { n, name, x, y }, 'hover over', who);
  await withInput(tabId, () => cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }));
  await new Promise((r) => setTimeout(r, 150)); // a menu that opens on hover needs a moment to show
  touch(tabId);
  return { tab: await tabInfo(tabId), target: at.desc };
}
async function dragCmd(tabId, { from, to, who }) {
  const before = (await guard(tabId)).url;
  const ok = (t) => t && typeof t === 'object' && ((t.n !== undefined && t.n !== null) || String(t.name || '').trim() || (t.x !== undefined && t.x !== null && t.y !== undefined && t.y !== null));
  if (!ok(from) || !ok(to)) throw new Error('Say where to drag from and to ("from" and "to", each an element, a name or x and y).');
  if (await attach(tabId)) await new Promise((r) => setTimeout(r, 150));
  const a = await pointAt(tabId, from, 'drag', who);
  const b = await locateTarget(tabId, to, { gently: true }); // found after the start: scrolling to the start may have moved it
  if (!b) throw new Error(noTarget('drag to'));
  await pointerCall(tabId, 'press');
  const dragged = await withInput(tabId, () => orDialog(tabId, drag(tabId, a, b, who))); // a drop handler may open a dialog
  const html5 = openDialog(tabId) ? undefined : dragged.html5;
  const after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), ...afterNote(after), from: a.desc, to: b.desc, html5 };
}

// A native dropdown: the page script chooses the option(s); the pointer glides to it like for a click.
async function select(tabId, { n, name, options, who }) {
  const before = (await guard(tabId)).url;
  const num = await numberFor(tabId, { n, name });
  if (num === null) throw new Error('Say which dropdown: "element" (a number from browser_read), or "name" (what it says).');
  const list = (Array.isArray(options) ? options : [options]).map((o) => String(o == null ? '' : o)).filter((o) => o.trim());
  if (!list.length) throw new Error('Say which option to choose ("options": the words an option shows).');
  const spot = await locateGlobal(tabId, num, true); // where it is (also inside a frame), for the pointer
  await glide(tabId, spot.x, spot.y, who);
  const { r } = await inElement(tabId, num, 'selectOption', [list]);
  if (!r || !r.ok) throw new Error(!r || !r.error ? CHANGED : r.error.startsWith('There is no element') ? CHANGED : r.error);
  const after = await settleAfter(tabId, before);
  return { tab: await tabInfo(tabId), ...afterNote(after), target: spot.desc, chosen: r.chosen };
}
const CHOOSER_MS = 3000; // how long the page gets to open its file chooser after the click
// Attaches files through the page's own upload button: the chooser the click opens is caught by the debugger (the
// native dialog never shows) and answered with the files, so the page's own handlers run as for a person.
async function upload(tabId, { n, name, files, who }) {
  const allowed = await new Promise((resolve) => { try { const p = chrome.extension.isAllowedFileSchemeAccess((v) => resolve(!!v)); if (p && p.then) p.then((v) => resolve(!!v), () => resolve(false)); } catch { resolve(false); } });
  if (!allowed) throw new Error('file-access');
  const before = (await guard(tabId)).url;
  const list = (Array.isArray(files) ? files : [files]).map(String).filter(Boolean);
  if (!list.length) throw new Error('Say which files to upload ("files").');
  if (await attach(tabId)) await new Promise((r) => setTimeout(r, 150));
  const at = await pointAt(tabId, { n, name }, 'click to upload', who);
  let onEvent; let timer;
  const chooser = new Promise((resolve, reject) => {
    onEvent = (src, method, params) => { if (src.tabId === tabId && method === 'Page.fileChooserOpened') resolve(params); };
    chrome.debugger.onEvent.addListener(onEvent);
    timer = setTimeout(() => reject(new Error("The page did not open a file chooser; click the page's own upload button (browser_read lists it).")), CHOOSER_MS);
  });
  chooser.catch(() => {}); // the failure is reported where the chooser is awaited
  let intercepting = false;
  try {
    await cdp(tabId, 'Page.enable');
    await cdp(tabId, 'Page.setInterceptFileChooserDialog', { enabled: true }); intercepting = true;
    await pointerCall(tabId, 'press');
    await withInput(tabId, () => mouse(tabId, { x: at.x, y: at.y, button: 'left', count: 1, modifiers: 0 }));
    const c = await chooser;
    if (c.mode === 'selectSingle' && list.length > 1) throw new Error('That upload button takes one file; give one path.');
    if (!c.backendNodeId) throw new Error('This browser did not say which file box the page opened, so the upload cannot go in; update the browser.');
    await cdp(tabId, 'DOM.setFileInputFiles', { files: list, backendNodeId: c.backendNodeId });
  } finally {
    clearTimeout(timer); chrome.debugger.onEvent.removeListener(onEvent);
    if (intercepting) { try { await cdp(tabId, 'Page.setInterceptFileChooserDialog', { enabled: false }); } catch { /* the tab went away */ } }
  }
  const after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), ...afterNote(after), target: at.desc, count: list.length };
}
// Back, forward and reload, the browser's own.
async function nav(tabId, { go }) {
  const before = (await guard(tabId)).url;
  if (!['back', 'forward', 'reload'].includes(go)) throw new Error('"go" is back, forward or reload.');
  await attach(tabId); // attached first, so a "Leave site?" prompt that the navigation raises is seen by the debugger (Task 7 answers it)
  try {
    if (go === 'back') await chrome.tabs.goBack(tabId);
    else if (go === 'forward') await chrome.tabs.goForward(tabId);
    else await chrome.tabs.reload(tabId);
  } catch (e) {
    if (go !== 'reload') throw new Error(`There is no ${go === 'back' ? 'earlier' : 'later'} page in this tab's history.`);
    throw e;
  }
  let after = await settleAfter(tabId, before);
  if (!after.navigated && !after.dialog) { // a "Leave site?" question can come a moment after the navigation was asked for
    const w = dialogOpens(tabId);
    try { await Promise.race([w.promise, sleep(800)]); } finally { w.stop(); }
    if (openDialog(tabId)) after = { ...after, dialog: dialogWords(openDialog(tabId)) };
  }
  const t = await chrome.tabs.get(tabId);
  return { tab: await tabInfo(tabId), loading: t.status !== 'complete' && !after.dialog, ...afterNote(after) };
}

const SAFE_IN_SECRET = new Set(['tab', 'shift+tab', 'escape', 'esc']);
async function keys(tabId, { keys: list, repeat, who }) {
  const before = (await guard(tabId)).url;
  const combos = String(list || '').trim().split(/\s+/).filter(Boolean);
  if (!combos.length) throw new Error('Say which keys to press ("keys"), like "Enter" or "ctrl+a".');
  const parsed = combos.map((c) => ({ c, k: parseKey(c) }));
  await attach(tabId);
  await pointerCall(tabId, 'keep', who || null); // the pointer stays where it is (if it was shown), tag and fade timer renewed
  const times = Math.min(50, Math.max(1, Math.round(Number(repeat) || 1)));
  for (let i = 0; i < times; i += 1) {
    for (const { c, k } of parsed) {
      if (!SAFE_IN_SECRET.has(c.toLowerCase())) { const s = await focusSensitive(tabId); if (s) throw new Error(SECRET[s]); }
      await orDialog(tabId, pressKey(tabId, k));
      if (openDialog(tabId)) break;
    }
    if (openDialog(tabId)) break;
  }
  const after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), ...afterNote(after) };
}
async function type(tabId, { n, name, text, clear, submit, who }) {
  const before = (await guard(tabId)).url;
  const num = await numberFor(tabId, { n, name });
  const p = num === null ? await inPage(tabId, 'prepareType', [null, !!clear]) : (await inElement(tabId, num, 'prepareType', [!!clear])).r;
  if (!p || !p.ok) throw new Error(!p || !p.error ? SECRET.password : p.error.startsWith('There is no element') ? CHANGED : p.error);
  const s = await focusSensitive(tabId); // focus in a frame's secret box: the top page cannot see it
  if (s) throw new Error(SECRET[s]);
  await attach(tabId);
  const spot = num === null ? await inPage(tabId, 'focusPoint') : await locateGlobal(tabId, num, true).catch(() => null); // a numbered box: where it is (also inside a frame)
  if (spot) await glide(tabId, spot.x, spot.y, who);
  await pointerCall(tabId, 'typing', true);
  let counted = null;
  try {
    if (String(text == null ? '' : text)) { const typed = await orDialog(tabId, typeText(tabId, text)); counted = openDialog(tabId) ? null : typed; } // a key handler may open a dialog
    else await orDialog(tabId, typeNow(tabId, { text, clear }));
  } finally { await pointerCall(tabId, 'typing', false); }
  let after = {};
  if (submit && !openDialog(tabId)) await orDialog(tabId, pressKey(tabId, { ...NAMED.enter, modifiers: 0 })); // a form's submit handler may open one
  if (submit || openDialog(tabId)) after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), ...afterNote(after), ...(counted || {}) };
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
  // what the wheel would move: over a frame, the state is read inside the frame that holds the point (once found, its
  // spot in the window stays: only the page around it can move it, and that is read from the top page)
  const stateOf = async (frame) => {
    const top = await inPage(tabId, 'scrollState', [px, py]);
    if (!frame) return top;
    const inner = await inPage(tabId, 'scrollState', [px - frame.x, py - frame.y], frame.frameId).catch(() => null);
    return inner ? { ...inner, topY: top.winY, topX: top.winX, frame: false, inFrame: true } : top;
  };
  let frame = null;
  const first = await inPage(tabId, 'scrollState', [px, py]);
  if (first.frame) frame = await frameAtPoint(tabId, px, py);
  const before = await stateOf(frame);
  const sideways = direction === 'left' || direction === 'right';
  const dist = Math.max(1, Math.round(Number(amount) || (sideways ? vp.clientWidth : vp.clientHeight) * 0.85));
  const dy = sideways ? 0 : direction === 'up' ? -dist : dist; const dx = !sideways ? 0 : direction === 'left' ? -dist : dist;
  await withInput(tabId, () => cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: px, y: py, deltaX: dx, deltaY: dy }));
  // a wheel scroll glides for a moment: read the state every 60 ms until it has stopped (two equal reads after a
  // change), or nothing moved for 300 ms, or 1.2 s have passed
  const sig = (st) => JSON.stringify([st.winY, st.winX, st.pane && st.pane.top, st.pane && st.pane.left, st.topY, st.topX]);
  let after = before; let prev = sig(before); let changed = false; const t0 = Date.now();
  for (;;) {
    await new Promise((r) => setTimeout(r, 60));
    after = await stateOf(frame);
    const cur = sig(after);
    if (Date.now() - t0 >= 1200) break; // never longer, even if the page keeps moving by itself
    if (cur !== prev) { changed = true; prev = cur; continue; }
    if (changed || Date.now() - t0 >= 300) break;
  }
  if (frame && !changed) { // the browser did not deliver the wheel to a frame in its own process (it needs a moment after the frame moved): the frame scrolls itself
    await inPage(tabId, 'scrollBy', [px - frame.x, py - frame.y, dy, dx], frame.frameId).catch(() => null);
    await new Promise((r) => setTimeout(r, 100));
    after = await stateOf(frame);
  }
  const paneMoved = !!(before.pane && after.pane && (before.pane.top !== after.pane.top || before.pane.left !== after.pane.left));
  const pageMoved = before.winY !== after.winY || before.winX !== after.winX; // the page, or the frame's own page when the wheel was over a frame
  const outerMoved = before.topY !== after.topY || before.topX !== after.topX; // the page around a frame
  touch(tabId);
  if (!paneMoved && !pageMoved && !outerMoved && before.frame) return { tab: await tabInfo(tabId), moved: null, where: 'a frame', scrollY: after.winY, scrollHeight: after.height, scrollX: after.winX, scrollWidth: after.width }; // a frame that could not be read
  const whole = before.inFrame ? 'the frame' : 'the page';
  const where = paneMoved || (!pageMoved && !outerMoved && before.pane) ? before.pane.desc : pageMoved ? whole : outerMoved ? 'the page' : whole;
  return { tab: await tabInfo(tabId), moved: paneMoved || pageMoved || outerMoved, where, scrollY: after.winY, scrollHeight: after.height, scrollX: after.winX, scrollWidth: after.width };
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
  await attach(tabId); // the keep-alive screencast makes the tab draw wherever it is; nothing is brought to the front
  let el = null; // an element to zoom on: its box in CSS pixels (measured before the page is measured: it may scroll)
  if (!zoom && n !== undefined && n !== null) {
    el = await boxOf(tabId, n);
  }
  const m = await cdp(tabId, 'Page.getLayoutMetrics');
  const css = m.cssLayoutViewport || m.layoutViewport; // CSS pixels
  const cssW = css.clientWidth; const cssH = css.clientHeight;
  const dpr = Number((await cdp(tabId, 'Runtime.evaluate', { expression: 'devicePixelRatio', returnByValue: true })).result.value) || 1; // layout metrics are in CSS pixels at any scaling
  const offX = (m.cssVisualViewport && m.cssVisualViewport.pageX) || 0; const offY = (m.cssVisualViewport && m.cssVisualViewport.pageY) || 0;
  const fullSide = Math.min(MAX_SIDE, bigger(cssW, cssH) * dpr); // longer side of a whole-screen picture
  const k = (await scaleOf(tabId)) || fullSide / bigger(cssW, cssH); // click scale: picture pixels per CSS pixel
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
      // no picture within 8 s with the keep-alive running: the browser is not drawing this tab at all (a minimized window
      // answers in about 4 s; a static page sends no screencast frame, so the frames do not tell)
      return Promise.race([capture, new Promise((_r, j) => setTimeout(() => j(new Error('The browser did not draw this tab (is its window minimized and the browser asleep?).')), 8000))]);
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
  if (!zoomed) saveScale(tabId, w / cssW); // a zoomed picture leaves the click scale alone
  touch(tabId);
  return { tab: await tabInfo(tabId), jpeg: r.data, width: w, height: h, scale: pixelsPerCss };
}

// ---------- events ----------
chrome.debugger.onDetach.addListener((src, reason) => {
  if (src.tabId === undefined) return;
  clearTimeout(attached.get(src.tabId)); attached.delete(src.tabId); forgetCapture(src.tabId); stopKeepAlive(src.tabId);
  if (reason === 'canceled_by_user') send({ t: 'canceled', tabId: src.tabId }); // the person clicked Cancel on the bar
});
chrome.tabs.onRemoved.addListener((tabId) => { clearTimeout(attached.get(tabId)); attached.delete(tabId); forgetCapture(tabId); stopKeepAlive(tabId); queues.delete(tabId); forgetScale(tabId); stopGens.delete(tabId); stopWaits.delete(tabId); whoOf.delete(tabId); });
chrome.runtime.onStartup.addListener(() => { connect(); });
chrome.runtime.onInstalled.addListener(() => { connect(); });
chrome.alarms.create('tm-link', { periodInMinutes: 0.5 }); // wakes this worker to reconnect when the app comes back
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'tm-link') connect(); });
chrome.runtime.onMessage.addListener((msg, sender, reply) => { // from the popup, and the Stop button in a page
  (async () => {
    if (msg && msg.type === 'tm-stop') { // only this extension's own script, in a tab
      if (sender && sender.id === chrome.runtime.id && sender.tab && sender.tab.id !== undefined) await userStop(sender.tab.id);
      return { ok: true };
    }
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
