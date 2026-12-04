// The browsers, as the app runs them (Nov 30, 2026): the rows of the Browsers panel, plugging a profile in, the
// link to the extensions (hub.js), and the chat tools on top (tools.js). main.js calls only this file.
// It never stops the app: if the `ws` package is missing (the app's folder was not updated with npm install),
// or every port it may use is taken, the panel and the tools say so and everything else keeps working.
const fs = require('fs');
const path = require('path');
const { createHub } = require('./hub');
const setup = require('./setup');
const { runTool, cleanShots } = require('./tools');
const { forgetForChat } = require('./sites.js');
const { labelOf } = require('./profiles');
const { CODEX_BROWSER_TOOLS } = require('./policy');

const NO_WS = 'Browsers need npm install in the app folder.';

// "1.0.10" is newer than "1.0.9": compared part by part as numbers.
function older(a, b) {
  if (!a || !b) return false;
  const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; }
  return false;
}

function createBrowsers({ userData, srcExtDir, findProfiles, clipboard, launch, onChange = () => {}, onStop = () => {}, log = () => {}, loadWs = () => require('ws'), makeHub = createHub, now = Date.now }) {
  const storeFile = path.join(userData, 'browsers.json');
  const shotsDir = path.join(userData, 'browser-shots');
  const manifest = JSON.parse(fs.readFileSync(path.join(srcExtDir, 'manifest.json'), 'utf8'));
  const extId = setup.extensionId(manifest.key);
  let store = setup.loadStore(storeFile);
  let profiles = [];
  let hub = null;
  let note = '';
  const lastChat = new Map(); // `${browser id}:${tab id}` -> the chat that last used that tab (Stop on the page stops its run)
  const runs = new Set(); // every chat's browser memory seen so far (its "allow for this chat" sites live there)
  const stopped = new Set(); // browsers the user stopped with Cancel on the bar: the next tool error says so

  const rescan = () => { try { profiles = findProfiles() || []; } catch (e) { log('browsers: could not list profiles: ' + e.message); profiles = []; } };
  const save = () => { try { setup.saveStore(storeFile, store); } catch (e) { log('browsers: could not save: ' + e.message); } };
  const labelFor = (id) => { const p = profiles.find((x) => x.id === id); return p ? labelOf(p) : id; };
  // the hub asks by the key's id (the key itself never travels): which profile, and its key to check the proofs
  const pairingFor = (kid) => { for (const [id, e] of Object.entries(store.profiles)) if (e && e.key && setup.kidOf(e.key) === kid) return { id, key: e.key }; return null; };

  function rowOf(p) {
    const e = store.profiles[p.id];
    const live = !!(hub && hub.isConnected(p.id));
    const st = !e || !e.key || (!e.seenAt && !live) ? 'new' : live ? 'connected' : e.pausedAt ? 'paused' : 'closed';
    return { id: p.id, browser: p.browser, profile: p.name, label: labelOf(p), state: st, allowed: !e || e.allowed !== false, paired: !!(e && e.seenAt), askSites: !!(e && e.askSites === true), sites: (e && Array.isArray(e.sites)) ? [...e.sites] : [], update: st === 'connected' && older(hub.versionOf(p.id), manifest.version) };
  }
  function state() { return { rows: profiles.map(rowOf), note, codex: CODEX_BROWSER_TOOLS }; }
  const changed = () => { try { onChange(state()); } catch (e) { log('browsers: ' + e.message); } };

  async function start() {
    store = setup.loadStore(storeFile);
    rescan();
    try { setup.refreshCopies({ srcDir: srcExtDir, userData, profiles, store }); } catch (e) { log('browsers: could not refresh copies: ' + e.message); }
    try { cleanShots(shotsDir, now()); } catch { /* nothing to clean */ }
    let WebSocketServer;
    try { WebSocketServer = loadWs().WebSocketServer; } catch (e) { note = NO_WS; log('browsers: ' + e.message); changed(); return; }
    const h = makeHub({ ports: setup.PORTS, extensionId: extId, pairingFor, labelFor, log, WebSocketServer });
    h.on('hello', ({ id, version }) => { const e = store.profiles[id]; if (e) { e.seenAt = now(); e.version = version; e.pausedAt = null; save(); } changed(); });
    h.on('gone', () => changed());
    h.on('bye', ({ id, reason }) => { const e = store.profiles[id]; if (e && reason === 'paused') { e.pausedAt = now(); save(); } changed(); });
    h.on('stop', ({ id, tabId }) => { const ck = lastChat.get(`${id}:${tabId}`); if (ck) { try { onStop(ck); } catch (e) { log('browsers: ' + e.message); } } });
    h.on('canceled', ({ id }) => { const e = store.profiles[id]; if (e) { e.allowed = false; save(); } stopped.add(id); changed(); });
    try { await h.start(); hub = h; note = ''; } catch (e) { note = String(e && e.message || e); log('browsers: ' + note); }
    changed();
  }

  async function connect(id) {
    rescan();
    const p = profiles.find((x) => x.id === id);
    if (!p) throw new Error('That browser profile is not on this PC any more.');
    const key = setup.ensureKey(store, id);
    const dir = setup.copyDirFor(userData, p);
    setup.writeCopy({ srcDir: srcExtDir, destDir: dir, pairing: { key, label: labelOf(p) } });
    save();
    try { clipboard.writeText(dir); } catch { /* the path is shown in the steps too */ }
    const page = setup.openPageArgs(p);
    let opened = false;
    if (page) { try { launch(page.exe, page.args); opened = true; } catch (e) { log('browsers: could not open ' + p.browser + ': ' + e.message); } }
    changed();
    return { path: dir, browser: p.browser, profile: p.name, extensionsUrl: p.extensionsUrl, opened };
  }

  function allow(id, on) {
    const e = store.profiles[id];
    if (!e) return;
    e.allowed = !!on;
    if (on) stopped.delete(id);
    save(); changed();
  }

  // Ask before new sites (Dec 2, 2026): a switch per browser and the sites always allowed in it. Off unless turned on
  // (Dec 4, 2026; Tasmeer: "just work on them automatically"): the tools then work on any site with no question.
  function setAskSites(id, on) {
    const e = store.profiles[id];
    if (!e) return;
    e.askSites = !!on;
    save(); changed();
  }
  function allowSite(id, site) {
    const e = store.profiles[id];
    if (!e || !site) return;
    if (!Array.isArray(e.sites)) e.sites = [];
    if (!e.sites.includes(site)) { e.sites.push(site); save(); }
    changed();
  }
  function forgetSite(id, site) {
    const e = store.profiles[id];
    if (!e || !Array.isArray(e.sites)) return;
    e.sites = e.sites.filter((x) => x !== site);
    for (const run of runs) forgetForChat(run, id, site); // a chat that already used it asks again too
    save(); changed();
  }

  // who: { name, color } of the chat acting (its pointer's tag); ask: how the app asks the user in that chat's window;
  // chatKey: that chat, so that Stop on a page stops its run (onStop(chatKey))
  async function tool(run, name, args, who, { ask, chatKey } = {}) {
    if (note) return { error: note };
    if (run && typeof run === 'object') runs.add(run);
    const mark = (id, tabId) => { if (chatKey && tabId !== undefined && tabId !== null) lastChat.set(`${id}:${tabId}`, chatKey); };
    // every command a chat sends to a tab (and the tab it answers with) makes that chat the tab's last user
    const seen = hub && chatKey ? { command: async (id, cmd, a, o) => { if (a) mark(id, a.tab); const d = await hub.command(id, cmd, a, o); if (d && d.tab) mark(id, d.tab.id); return d; }, isConnected: (id) => hub.isConnected(id), versionOf: (id) => hub.versionOf(id) } : hub;
    const r = await runTool({ hub: seen, rows: state().rows, run, shotsDir, now, who, ask, allowAlways: allowSite }, name, args);
    if (r && r.error) {
      for (const id of [...stopped]) {
        const label = labelFor(id);
        const off = `${label} is switched off for chats; the user can switch it on in the Browsers panel.`;
        if (r.error.includes(off)) { r.error = r.error.replace(off, `The user stopped Tasmeer Multi in ${label} (Cancel on the browser's bar), so it is switched off. Ask the user before using it again.`); stopped.delete(id); }
      }
    }
    return r;
  }

  async function stop() { const h = hub; hub = null; if (h) { try { await h.stop(); } catch { /* closing anyway */ } } }
  // In use: a plugged-in browser is switched on AND the browsers are running. When they could not start (no `ws`,
  // no free port), chats keep Claude in Chrome rather than losing both (review, Nov 30, 2026).
  const inUse = () => !note && state().rows.some((r) => r.paired && r.allowed);

  return { start, state, inUse, connect, allow, setAskSites, allowSite, forgetSite, tool, stop };
}

module.exports = { createBrowsers, older, NO_WS };
