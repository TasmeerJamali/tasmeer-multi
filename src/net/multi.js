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
// - Catch-up (Dec 18, 2026): the server numbers its events. The page remembers the last number it saw and the server's run
//   (epoch); after a reconnect it sends both, and the server replays only what was missed (or does the full resync as before).
// - Pairing check (Dec 18, 2026): the page sends a random value of its own with the code; with the server's value both show the
//   same six digits, and the server trusts this phone only after the person confirms them there (close code 4425 until then).
// - Push (Dec 18, 2026): after pairing it offers to turn on messages for a closed app (src/net/sw.js shows them, a tap opens the chat).
(function () {
  if (window.multi || location.protocol === 'file:' || new URLSearchParams(location.search).has('demo')) return;
  const ui = () => window.tmUI;
  const L = {};
  const on = (ch) => (fn) => { (L[ch] ||= []).push(fn); };
  const fire = (ch, d) => { for (const fn of L[ch] || []) { try { fn(d); } catch (e) { console.error('event ' + ch, e); } } };

  // window.multi name -> the channel the server answers (the hub's IPC names, and the server's own)
  const CALLS = {
    refreshUsage: 'refresh-usage', commands: 'commands', organise: 'organise', chatMenu: 'chat-menu', folderMenu: 'folder-menu',
    chatsMenu: 'chats-menu', deleteChats: 'delete-chats', archiveChats: 'archive-chats', // several chats at once (Dec 20, 2026)
    changes: 'changes', changesFile: 'changes-file', changesRefresh: 'changes-refresh', changesCommit: 'changes-commit', changesPush: 'changes-push', changesPrCreate: 'changes-pr-create', changesPr: 'changes-pr', changesDraft: 'changes-draft', projects: 'projects', projectCreate: 'project-create', projectUpdate: 'project-update', projectRemove: 'project-remove', projectLead: 'project-lead', projectRemember: 'project-remember', projectForget: 'project-forget', projectWatch: 'project-watch', projectTask: 'project-task', // the review loop (Dec 18, 2026)
    jams: 'jams', jamCreate: 'jam-create', jamSet: 'jam-set', jamGo: 'jam-go', jamFolder: 'jam-folder', jamSeatAdd: 'jam-seat-add', jamSeatSet: 'jam-seat-set', jamSeatRemove: 'jam-seat-remove', jamWatch: 'jam-watch', // a jam (Dec 31, 2026)
    termOpen: 'term-open', termNew: 'term-new', termBuffer: 'term-buffer', termRun: 'term-run', termInput: 'term-input', termEof: 'term-eof', termStop: 'term-stop', termClose: 'term-close', termClear: 'term-clear', termShell: 'term-shell', // the terminal (Dec 19, 2026)
    placeInfo: 'place-info', placeCloud: 'place-cloud', placePc: 'place-pc', placeAsk: 'place-ask', placeLogin: 'place-login', memoryNow: 'memory-now', // this PC or Claude's cloud (Dec 29, 2026)
    reviewAdd: 'review-add', reviewRemove: 'review-remove', reviewClear: 'review-clear', prWatch: 'pr-watch', prWatchDismiss: 'pr-watch-dismiss',
    schedules: 'schedules', scheduleSave: 'schedule-save', schedulePause: 'schedule-pause', scheduleDelete: 'schedule-delete', // scheduled messages (Dec 18, 2026)
    unattended: 'unattended', unattendedSet: 'unattended-set', continueAtReset: 'continue-at-reset',
    checkpoints: 'checkpoints', checkpointInfo: 'checkpoint-info', rewind: 'rewind', rewindRedo: 'rewind-redo', checkpointNow: 'checkpoint-now', checkpointMode: 'checkpoint-mode', // checkpoints and rewind (Dec 18, 2026)
    notes: 'notes', notesSet: 'notes-set', rememberList: 'remember-list', rememberAnswer: 'remember-answer', learnSettings: 'learn-settings', learnAuto: 'learn-auto', learnRun: 'learn-run', learnPreview: 'learn-preview', learnSave: 'learn-save', learnUndo: 'learn-undo', // memory and learning (Dec 18, 2026)
    chatExportBundle: 'chat-export-bundle', chatExportSafe: 'chat-export-safe', chatImportBundle: 'chat-import-bundle', recipes: 'recipes', recipeDefaults: 'recipe-defaults', recipeSave: 'recipe-save', recipeDelete: 'recipe-delete', recipeStart: 'recipe-start',
    undo: 'undo', stashAdd: 'stash-add', stashPick: 'stash-pick', stashDrop: 'stash-drop', // undo toast and prompt stash (Dec 18, 2026)
    act: 'act', keybindings: 'keybindings', keybindingsOpen: 'keybindings-open', // command palette and shortcuts (Dec 18, 2026)
    markAllRead: 'mark-all-read', deleteChat: 'delete-chat', exportChat: 'export-chat', init: 'init', more: 'more',
    setPrefs: 'set-prefs', setCollapsed: 'set-collapsed', pickFolder: 'pick-folder', send: 'send', stop: 'stop', unqueue: 'unqueue',
    searchChats: 'search-chats', agentLiveness: 'agent-liveness', sendNow: 'send-now', queueSendNow: 'queue-send-now', answer: 'answer', restart: 'restart',
    addAccount: 'add-account', accountMenu: 'account-menu', renameAccount: 'rename-account', readNow: 'read-now', takeBack: 'take-back', autoSwitch: 'auto-switch', resets: 'resets', useReset: 'use-reset',
    reachStatus: 'reach-status', telegramToken: 'telegram-token', telegramLink: 'telegram-link', telegramUnlink: 'telegram-unlink', telegramForget: 'telegram-forget', telegramTest: 'telegram-test', showChat: 'show-chat', // Telegram and push (Dec 18, 2026)
    folders: 'folders', folderCreate: 'folder-create', folderClone: 'folder-clone', ghStatus: 'gh-status', ghSignIn: 'gh-sign-in',
    signinCode: 'signin-code', signinCancel: 'signin-cancel', devices: 'devices', deviceRemove: 'device-remove', serverInfo: 'server-info',
    sideNew: 'side-new', sideMenu: 'side-menu', sideOpen: 'side-open', sideSet: 'side-set', sideDelete: 'side-delete',
    keyProviders: 'key-providers', keyModels: 'key-models', addKeyAccount: 'add-key-account', editKeyAccount: 'edit-key-account',
  };
  const EVENTS = {
    onAccounts: 'accounts', onSessions: 'sessions', onView: 'view', onAppend: 'append', onPrepend: 'prepend', onLive: 'live',
    onPrefs: 'chat-prefs', onAsk: 'ask', onSelect: 'select', onCollapsed: 'collapsed', onCommands: 'commands', onUsageDone: 'usage-done',
    onTerm: 'term', onTermStatus: 'term-status', onTermShow: 'term-show', // the terminal (Dec 19, 2026)
    onSelectMode: 'select-mode', // several chats at once (Dec 20, 2026)
    onChangesCount: 'changes-count', onReview: 'review', onPrWatch: 'pr-watch', onProjects: 'projects', onProjectShow: 'project-show', onJams: 'jams', onJamItems: 'jam-items', onJamNew: 'jam-new', // the review loop (Dec 18, 2026)
    onPlaceShow: 'place-show', onMemory: 'memory', // Dec 29, 2026
    onUndoToast: 'undo-toast', onStash: 'stash', onContext: 'context', onSchedules: 'schedules', onReach: 'reach', onCheckpoints: 'checkpoints', // Dec 18, 2026
    onRemember: 'remember', onLearnOffer: 'learn-offer', // notes waiting for Keep, the quiet skill offer (Dec 18, 2026)
    onOrg: 'org', onSearchStatus: 'search-status', onQueue: 'queue', onAgentLive: 'agent-live', onUpdate: 'update',
    onSides: 'sides', onSideView: 'side-view', onSideAppend: 'side-append', onSideGone: 'side-gone',
  };
  const KEEP = ['sessions', 'accounts', 'org', 'collapsed', 'commands']; // drawn at once on the next open
  const SNAP = 'tm.snapshot.v1';

  let ws = null; let ready = false; let active = false; let device = null; let attempt = 0; let nextId = 1;
  let lastEpoch = null; let lastN = 0; let pendingChat = null; // catch-up (the server's run and the last event number seen) and a chat a push asked for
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
  async function keep(deviceId, raw, check) {
    const key = await crypto.subtle.importKey('raw', unb64(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    await idb('readwrite', (s) => s.put({ deviceId, key, check: check || '' }, 'device'));
    return { deviceId, key, check: check || '' };
  }
  const sign = async (nonce) => b64(new Uint8Array(await crypto.subtle.sign('HMAC', device.key, new TextEncoder().encode('tm-auth-1\n' + nonce + '\n' + device.deviceId))));

  // the six digits both sides show (server/auth.js checkCode): from this page's value and the server's
  async function checkOf(cn, sn) {
    const nl = String.fromCharCode(10);
    const h = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tm-pair-check-1' + nl + cn + nl + sn)));
    const n = String(h.getUint32(0) % 1000000).padStart(6, '0');
    return n.slice(0, 3) + ' ' + n.slice(3);
  }
  async function pairing() {
    let code = new URLSearchParams(location.hash.slice(1)).get('pair') || '';
    if (code) history.replaceState(history.state, '', location.pathname + location.search);
    for (;;) {
      const got = await ui().pairScreen({ code }); code = '';
      let r = null; let j = {};
      const cn = b64(crypto.getRandomValues(new Uint8Array(16)));
      try { r = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...got, cn }) }); j = await r.json().catch(() => ({})); } catch { /* no connection */ }
      if (r && r.ok && j.deviceId) {
        const check = j.pending && j.sn ? await checkOf(cn, j.sn) : '';
        device = await keep(j.deviceId, j.key, check);
        try { localStorage.setItem('tm.pushOffer', '1'); } catch { /* storage off */ }
        try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* the browser decides */ }
        ui().pairClose(); if (check) ui().pairCheck(check, { onCancel: () => forget() }); connect(); return;
      }
      ui().pairError(!r ? 'No connection to the server. Check the address and try again.' : j.error === 'expired' ? 'That code has expired. Run tasmeer-multi-server pair again on the server.'
        : j.error === 'locked' ? 'Too many wrong codes. Wait 15 minutes, then try again.'
        : j.error === 'busy' ? 'Three phones are already waiting for you to confirm them on the server. Confirm or refuse those first.' : 'That code is not right. Check it and try again.');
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
    if (code === 4425) { // the key is right; the person has not confirmed the check code on the server yet
      if (device && device.check) ui().pairCheck(device.check, { onCancel: () => forget() });
      retryTimer = setTimeout(connect, 2000); return;
    }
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
    clearTimeout(retryTimer); try { if (ws) ws.close(); } catch { /* gone */ } ws = null; ready = false; if (ui()) ui().pairCheckClose();
    // a removed device keeps nothing of the server's: no chat titles, accounts or folders for the next open
    clearTimeout(snapTimer); snap = {}; try { localStorage.removeItem(SNAP); } catch { /* storage off */ }
    if (ui()) { ui().offline(false); ui().inactive(false); }
    lastEpoch = null; lastN = 0;
    pairing();
  }
  function becameActive(isActive) {
    active = isActive;
    if (isActive) { ui().inactive(false); flush(); if (pendingChat) { const k = pendingChat; pendingChat = null; call('show-chat', [k]).catch(() => {}); } }
    else ui().inactive(true).then(() => { if (ws && ready) ws.send(JSON.stringify({ t: 'focus', view, epoch: lastEpoch, last: lastN })); }); // it closes the open questions
  }
  async function heard(m) {
    lastHeard = Date.now();
    switch (m.t) {
      case 'hello': {
        newBuild(m.build);
        ws.send(JSON.stringify({ t: 'auth', device: device.deviceId, sig: await sign(m.nonce), visible: document.visibilityState === 'visible', view, epoch: lastEpoch, last: lastN }));
        return;
      }
      case 'ready':
        ready = true; attempt = 0; clearTimeout(offlineTimer); ui().offline(false); ui().pairCheckClose();
        if (!m.resumed) { lastEpoch = m.epoch || null; lastN = Number(m.n) || 0; } // a full resync follows: numbers count from here
        becameActive(!!m.active); pushAfterReady(); return;
      case 'caught-up': return; // what was missed has arrived (the page needs nothing more)
      case 'inactive': becameActive(false); return;
      case 'ret': { const item = written.get(m.id); if (!item) return; written.delete(m.id); if (m.ok) item.resolve(m.v); else item.reject(err(m.e, m.e)); return; }
      case 'ev': if (m.n > lastN) lastN = m.n; remember(m.ch, m.d); fire(m.ch, m.d); if (m.ch === 'folder-progress') ui().folderProgress(String(m.d && m.d.line || m.d)); return;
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

  // ---------- push to a closed app (Dec 18, 2026) ----------
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (location.protocol === 'https:' || /^(127[.]0[.]0[.]1|localhost)$/.test(location.hostname));
  async function pushSub() { try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch { return null; } }
  const push = {
    // 'unsupported' | 'blocked' | 'off' | 'on'
    async state() { if (!pushOk()) return 'unsupported'; if (Notification.permission === 'denied') return 'blocked'; return Notification.permission === 'granted' && (await pushSub()) ? 'on' : 'off'; },
    async enable() {
      if (!pushOk()) return { error: 'This browser cannot get messages for a closed app. On an iPhone, add Tasmeer Multi to the Home Screen first, then open it from there.' };
      let perm = Notification.permission; if (perm === 'default') perm = await Notification.requestPermission();
      if (perm !== 'granted') return { error: 'Notifications are blocked for this app. Allow them in the phone settings for this site, then try again.' };
      try {
        const reg = await navigator.serviceWorker.ready; const key = await call('push-key', []);
        let sub = await reg.pushManager.getSubscription();
        if (sub && b64(new Uint8Array((sub.options && sub.options.applicationServerKey) || [])) !== key) { await sub.unsubscribe(); sub = null; } // the server's key changed
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(key) });
        const r = await call('push-subscribe', [sub.toJSON()]);
        return r && r.error ? { error: r.error } : { ok: true };
      } catch (e) { return { error: 'Could not turn messages on: ' + String((e && e.message) || e).slice(0, 120) }; }
    },
    async disable() { const sub = await pushSub(); try { if (sub) await sub.unsubscribe(); } catch { /* gone */ } try { await call('push-unsubscribe', []); } catch { /* offline: the server drops it when a push says gone */ } return { ok: true }; },
  };
  // after each connect: a subscription this phone already has is told to the server again (it may have been lost), and the
  // first time after pairing the person is asked once
  async function pushAfterReady() {
    if (!pushOk()) return;
    try {
      const offer = localStorage.getItem('tm.pushOffer') === '1';
      if (offer) { localStorage.removeItem('tm.pushOffer'); if (Notification.permission === 'default') { setTimeout(() => ui().toast('Get a message on this phone when a chat finishes while you are away?', { action: 'Turn on', ms: 15000, onAction: async () => { const r = await push.enable(); ui().toast(r.error || 'Messages are on for this phone.'); } }), 1500); } }
      if (Notification.permission === 'granted' && (await pushSub())) await push.enable();
    } catch { /* push is a bonus: never in the way */ }
  }
  // a tap on a message opens its chat: the worker asks a page that is open, or opens one with ?chat=
  const wantChat = (key) => { if (!key) return; if (ready && active) call('show-chat', [key]).catch(() => {}); else pendingChat = key; };
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { const d = e.data; if (d && d.tm === 'open-chat') wantChat(d.key); });
  { const q = new URLSearchParams(location.search).get('chat'); if (q) { pendingChat = q; try { history.replaceState(history.state, '', location.pathname + location.hash); } catch { /* keep the query */ } } }

  const multi = { where: 'server', rttMs: null, push };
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
