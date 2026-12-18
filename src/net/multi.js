// window.multi for a page the server serves (the phone app, Dec 3, 2026): every call and event of the desktop's
// window.multi (src/preload.js) over one WebSocket to the server (server/rpc.js), plus the server's own calls.
// It does nothing in the desktop app (the preload already gave window.multi), in the demo gallery (?demo=) or in
// a page opened from a file.
// - Pairing: with no device key yet, the pairing screen (net/ui.js) takes the code; the key is kept in IndexedDB
//   as a CryptoKey that cannot be read back out (extractable: false), and each connection signs a fresh challenge.
// - Calls made before the socket is ready wait up to 10 s, then fail with code 'offline' (never sent). A call
//   written to a socket that drops before its answer fails with code 'lost' and is never sent again: the server
//   may have taken it.
// - Reconnect: at once when the phone comes online or the page comes back into view, else after 0.5, 1, 2, 4 and
//   then every 8 s. "Reconnecting..." shows after 800 ms without a socket. A ping every 25 s; 60 s of silence
//   means the link is dead.
// - The last chat list, accounts and folders are kept in localStorage and drawn at once on the next open, before
//   the socket is ready (the phone opens in under a second; fresh data follows).
(function () {
  if (window.multi || location.protocol === 'file:' || new URLSearchParams(location.search).has('demo')) return;
  const ui = () => window.tmUI;
  const L = {};
  const on = (ch) => (fn) => { (L[ch] ||= []).push(fn); };
  const fire = (ch, d) => { for (const fn of L[ch] || []) { try { fn(d); } catch (e) { console.error('event ' + ch, e); } } };

  // window.multi name -> the channel the server answers (the hub's IPC names, and the server's own)
  const CALLS = {
    refreshUsage: 'refresh-usage', commands: 'commands', organise: 'organise', chatMenu: 'chat-menu', folderMenu: 'folder-menu',
    changes: 'changes', changesFile: 'changes-file', changesRefresh: 'changes-refresh', changesCommit: 'changes-commit', changesPush: 'changes-push', changesPrCreate: 'changes-pr-create', changesPr: 'changes-pr', changesDraft: 'changes-draft', // the review loop (Dec 18, 2026)
    reviewAdd: 'review-add', reviewRemove: 'review-remove', reviewClear: 'review-clear', prWatch: 'pr-watch', prWatchDismiss: 'pr-watch-dismiss',
    schedules: 'schedules', scheduleSave: 'schedule-save', schedulePause: 'schedule-pause', scheduleDelete: 'schedule-delete', // scheduled messages (Dec 18, 2026)
    unattended: 'unattended', unattendedSet: 'unattended-set', continueAtReset: 'continue-at-reset',
    undo: 'undo', stashAdd: 'stash-add', stashPick: 'stash-pick', stashDrop: 'stash-drop', // undo toast and prompt stash (Dec 18, 2026)
    markAllRead: 'mark-all-read', deleteChat: 'delete-chat', exportChat: 'export-chat', init: 'init', more: 'more',
    setPrefs: 'set-prefs', setCollapsed: 'set-collapsed', pickFolder: 'pick-folder', send: 'send', stop: 'stop', unqueue: 'unqueue',
    searchChats: 'search-chats', agentLiveness: 'agent-liveness', sendNow: 'send-now', queueSendNow: 'queue-send-now', answer: 'answer', restart: 'restart',
    addAccount: 'add-account', accountMenu: 'account-menu', renameAccount: 'rename-account', readNow: 'read-now', takeBack: 'take-back', autoSwitch: 'auto-switch', resets: 'resets', useReset: 'use-reset',
    folders: 'folders', folderCreate: 'folder-create', folderClone: 'folder-clone', ghStatus: 'gh-status', ghSignIn: 'gh-sign-in',
    signinCode: 'signin-code', signinCancel: 'signin-cancel', devices: 'devices', deviceRemove: 'device-remove', serverInfo: 'server-info',
    sideNew: 'side-new', sideMenu: 'side-menu', sideOpen: 'side-open', sideSet: 'side-set', sideDelete: 'side-delete',
    keyProviders: 'key-providers', keyModels: 'key-models', addKeyAccount: 'add-key-account', editKeyAccount: 'edit-key-account',
  };
  const EVENTS = {
    onAccounts: 'accounts', onSessions: 'sessions', onView: 'view', onAppend: 'append', onPrepend: 'prepend', onLive: 'live',
    onPrefs: 'chat-prefs', onAsk: 'ask', onSelect: 'select', onCollapsed: 'collapsed', onCommands: 'commands', onUsageDone: 'usage-done',
    onChangesCount: 'changes-count', onReview: 'review', onPrWatch: 'pr-watch', // the review loop (Dec 18, 2026)
    onUndoToast: 'undo-toast', onStash: 'stash', onContext: 'context', onSchedules: 'schedules', // Dec 18, 2026
    onOrg: 'org', onSearchStatus: 'search-status', onQueue: 'queue', onAgentLive: 'agent-live', onUpdate: 'update',
    onSides: 'sides', onSideView: 'side-view', onSideAppend: 'side-append', onSideGone: 'side-gone',
  };
  const KEEP = ['sessions', 'accounts', 'org', 'collapsed', 'commands']; // drawn at once on the next open
  const SNAP = 'tm.snapshot.v1';

  let ws = null; let ready = false; let active = false; let device = null; let attempt = 0; let nextId = 1;
  let view = null; let lastHeard = 0; let offlineTimer = null; let retryTimer = null; let offered = false;
  const written = new Map(); // id -> { resolve, reject } for calls already on the wire
  const waiting = [];        // calls made before the socket was ready

  const err = (message, code) => Object.assign(new Error(message), { code });
  function call(m, a) {
    return new Promise((resolve, reject) => {
      const item = { id: nextId++, m, a, resolve, reject };
      if (ready && active) { write(item); return; }
      waiting.push(item);
      setTimeout(() => { const i = waiting.indexOf(item); if (i >= 0) { waiting.splice(i, 1); reject(err('Not connected to the server', 'offline')); } }, 10e3);
    });
  }
  function write(item) {
    written.set(item.id, item);
    try { ws.send(JSON.stringify({ t: 'call', id: item.id, m: item.m, a: item.a })); } catch { written.delete(item.id); item.reject(err('Not connected to the server', 'offline')); }
  }
  const flush = () => { while (waiting.length && ready && active) write(waiting.shift()); };

  // ---------- this device's key ----------
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open('tm', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => { const tx = r.result.transaction('kv', mode); const q = fn(tx.objectStore('kv')); tx.oncomplete = () => resolve(q && q.result); tx.onerror = () => reject(tx.error); };
    });
  }
  const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (ch) => ch.charCodeAt(0));
  async function keep(deviceId, raw) {
    const key = await crypto.subtle.importKey('raw', unb64(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    await idb('readwrite', (s) => s.put({ deviceId, key }, 'device'));
    return { deviceId, key };
  }
  const sign = async (nonce) => b64(new Uint8Array(await crypto.subtle.sign('HMAC', device.key, new TextEncoder().encode('tm-auth-1\n' + nonce + '\n' + device.deviceId))));

  async function pairing() {
    let code = new URLSearchParams(location.hash.slice(1)).get('pair') || '';
    if (code) history.replaceState(history.state, '', location.pathname + location.search);
    for (;;) {
      const got = await ui().pairScreen({ code }); code = '';
      let r = null; let j = {};
      try { r = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(got) }); j = await r.json().catch(() => ({})); } catch { /* no connection */ }
      if (r && r.ok && j.deviceId) {
        device = await keep(j.deviceId, j.key);
        try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* the browser decides */ }
        ui().pairClose(); connect(); return;
      }
      ui().pairError(!r ? 'No connection to the server. Check the address and try again.' : j.error === 'expired' ? 'That code has expired. Run tasmeer-multi-server pair again on the server.'
        : j.error === 'locked' ? 'Too many wrong codes. Wait 15 minutes, then try again.' : 'That code is not right. Check it and try again.');
    }
  }

  // ---------- the socket ----------
  async function connect() {
    clearTimeout(retryTimer);
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    if (!device) { try { device = await idb('readonly', (s) => s.get('device')); } catch { device = null; } }
    if (!device) { pairing(); return; }
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    const me = ws;
    clearTimeout(offlineTimer); offlineTimer = setTimeout(() => { if (!ready) ui().offline(true); }, 800);
    me.onmessage = (e) => { if (me === ws) heard(JSON.parse(e.data)).catch((x) => console.error('message', x)); };
    me.onclose = (e) => { if (me === ws) closed(e.code); };
    me.onerror = () => {};
  }
  // Close codes (server/rpc.js): only 4401 (the key is no good) and 4403 (this device was removed) end the pairing.
  // 4408 (too slow), 4429 (too many failed proofs on the server: try later) and any other drop just reconnect.
  function closed(code) {
    ready = false; active = false; ws = null;
    for (const [id, item] of written) { written.delete(id); item.reject(err('The connection dropped before the server answered', 'lost')); }
    // a question still open belongs to the old link (the server took it as Cancel); the sign-in, settings and
    // other sheets stay: leaving the app for the sign-in page often drops the link on a phone
    if (ui()) ui().closeAll({ hostOnly: true });
    if (code === 4401 || code === 4403) { forget(); return; }
    clearTimeout(offlineTimer); offlineTimer = setTimeout(() => { if (!ready) ui().offline(true); }, 800);
    const wait = [500, 1000, 2000, 4000][attempt] || 8000; attempt += 1;
    retryTimer = setTimeout(connect, wait);
  }
  // stop waiting for a dead link's own close (it can take a minute) and connect again at once
  function drop(me) {
    if (!me || me !== ws) return;
    closed(4000);
    try { me.close(); } catch { /* gone */ }
    attempt = 0; connect();
  }
  // A link that looks open may be dead: the phone slept, or moved from Wi-Fi to mobile data. Coming back online or
  // into view, ask the server; no answer to that very question within 3 s means the link is dead (anything else
  // that arrives meanwhile may have been sent before it died).
  let probing = null; let probeAt = 0; let probeAnswered = false;
  function probe() {
    if (!ws) { attempt = 0; connect(); return; }
    if (!ready || probing) return;
    const me = ws; probeAt = Date.now() + Math.random(); probeAnswered = false;
    try { me.send(JSON.stringify({ t: 'ping', at: probeAt })); } catch { /* the check below drops it */ }
    probing = setTimeout(() => { probing = null; if (!probeAnswered) drop(me); }, 3000);
  }
  async function forget() {
    device = null; try { await idb('readwrite', (s) => s.delete('device')); } catch { /* gone */ }
    // a removed device keeps nothing of the server's: no chat titles, accounts or folders for the next open
    clearTimeout(snapTimer); snap = {}; try { localStorage.removeItem(SNAP); } catch { /* storage off */ }
    if (ui()) { ui().offline(false); ui().inactive(false); }
    pairing();
  }
  function becameActive(isActive) {
    active = isActive;
    if (isActive) { ui().inactive(false); flush(); }
    else ui().inactive(true).then(() => { if (ws && ready) ws.send(JSON.stringify({ t: 'focus', view })); }); // it closes the open questions
  }
  async function heard(m) {
    lastHeard = Date.now();
    switch (m.t) {
      case 'hello': {
        newBuild(m.build);
        ws.send(JSON.stringify({ t: 'auth', device: device.deviceId, sig: await sign(m.nonce), visible: document.visibilityState === 'visible', view }));
        return;
      }
      case 'ready': ready = true; attempt = 0; clearTimeout(offlineTimer); ui().offline(false); becameActive(!!m.active); return;
      case 'inactive': becameActive(false); return;
      case 'ret': { const item = written.get(m.id); if (!item) return; written.delete(m.id); if (m.ok) item.resolve(m.v); else item.reject(err(m.e, m.e)); return; }
      case 'ev': remember(m.ch, m.d); fire(m.ch, m.d); if (m.ch === 'folder-progress') ui().folderProgress(String(m.d && m.d.line || m.d)); return;
      case 'host': host(m); return;
      case 'pong': if (m.at === probeAt) probeAnswered = true; window.multi.rttMs = Date.now() - m.at; return;
      default:
    }
  }
  const reply = (id, v) => { if (ws && ready) ws.send(JSON.stringify({ t: 'host-ret', id, v })); };
  async function host(m) {
    const d = m.d || {};
    switch (m.kind) {
      case 'menu': reply(m.id, await ui().sheet(d.items || [], { host: true })); break;
      case 'dialog': reply(m.id, await ui().dialog(d, { host: true })); break;
      case 'pick-folder': { let list = { items: [] }; try { list = await call('folders', []); } catch { /* shown empty */ } reply(m.id, await ui().folders(list, { host: true })); break; }
      case 'download': ui().toast('Export ready: ' + d.name, { action: 'Save', onAction: () => save(d.name, d.text) }); break;
      case 'notify': ui().toast((d.title ? d.title + ': ' : '') + (d.body || ''), { action: 'Open', onAction: () => { reply(m.id, true); window.dispatchEvent(new Event('tm-show-chat')); } }); break;
      case 'attention': {
        const w = d.waiting || 0; const n = d.done || 0;
        document.title = w ? `Tasmeer Multi (${w} waiting for you)` : n ? `Tasmeer Multi (${n} done)` : 'Tasmeer Multi';
        try { if (navigator.setAppBadge) { if (w + n) navigator.setAppBadge(w + n); else navigator.clearAppBadge(); } } catch { /* no badge here */ }
        break;
      }
      case 'signin': ui().signin(d); break;
      default:
    }
  }
  function save(name, text) { // inside the tap: a phone lets a tap start a download
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function newBuild(build) {
    const mine = (document.querySelector('meta[name="tm-build"]') || {}).content;
    if (!offered && build && mine && build !== mine) {
      offered = true;
      // the old files are dropped first, so the reload shows the new version at once
      const fresh = () => (window.caches ? caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tm-ui-')).map((k) => caches.delete(k)))) : Promise.resolve()).catch(() => {}).then(() => location.reload());
      setTimeout(() => ui().toast('Tasmeer Multi was updated.', { action: 'Reload', onAction: fresh }), 300);
    }
  }

  // ---------- what is drawn at once on the next open ----------
  let snap = {}; let snapTimer = null;
  function remember(ch, d) {
    if (!KEEP.includes(ch)) return;
    snap[ch] = d; clearTimeout(snapTimer);
    snapTimer = setTimeout(() => { try { const s = JSON.stringify(snap); if (s.length < 2e6) localStorage.setItem(SNAP, s); else localStorage.removeItem(SNAP); } catch { /* full or private */ } }, 1000);
  }
  document.addEventListener('DOMContentLoaded', () => {
    try { snap = JSON.parse(localStorage.getItem(SNAP) || '{}') || {}; } catch { snap = {}; }
    for (const ch of KEEP) if (snap[ch] && !ready) fire(ch, snap[ch]);
  });

  // ---------- staying connected ----------
  setInterval(() => {
    if (ws && ready) { if (Date.now() - lastHeard > 60e3) { drop(ws); return; } ws.send(JSON.stringify({ t: 'ping', at: Date.now() })); }
  }, 25e3);
  window.addEventListener('online', probe);
  document.addEventListener('visibilitychange', () => {
    if (ws && ready) { try { ws.send(JSON.stringify({ t: 'vis', visible: document.visibilityState === 'visible' })); } catch { /* the probe finds it */ } }
    if (document.visibilityState === 'visible') probe();
  });

  const multi = { where: 'server', rttMs: null };
  for (const [name, ch] of Object.entries(CALLS)) multi[name] = (...a) => call(ch, a);
  for (const [name, ch] of Object.entries(EVENTS)) multi[name] = on(ch);
  multi.open = (key) => { view = key; return call('open', [key]); };
  multi.openExternal = (url) => { if (/^https?:\/\//i.test(String(url))) window.open(url, '_blank', 'noopener,noreferrer'); };
  window.multi = multi;
  // the app opens from the phone's cache (net/sw.js); a new server build is a new worker
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(127\.0\.0\.1|localhost)$/.test(location.hostname))) {
    const build = (document.querySelector('meta[name="tm-build"]') || {}).content || 'dev';
    window.addEventListener('load', () => { if (navigator.serviceWorker) navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(build)).catch(() => {}); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', connect); else connect();
})();
