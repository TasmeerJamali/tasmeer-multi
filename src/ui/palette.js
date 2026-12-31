// The command palette, the shortcuts list and the key handler (Dec 18, 2026). One box that finds chats, folders and actions as you
// type (src/ui/palette-core.js does the matching), run from the keyboard. Every action goes the way the menus' own items go: the
// hub's menu actions through window.multi.act (the same functions the chat and settings menus click), the rest by pressing the
// same button you would press. Opened with Ctrl+Shift+P on the desktop and from the phone's menu.
// app.js gives it the window's state in TMPalette.init({ ... }) (see the call at the end of app.js).
(function () {
  const Core = window.TMPaletteCore; const Keys = window.TMKeys;
  const $ = (s, c) => (c || document).querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let H = null; // the host (app.js): what the window knows
  let bindings = Object.fromEntries(Keys.DEFAULTS.map((d) => [d.id, d.keys])); let notes = []; let file = ''; let canOpen = false;
  let usage = {}; try { usage = JSON.parse(localStorage.getItem('tm.palette.usage') || '{}') || {}; } catch { usage = {}; }
  const saveUsage = () => { try { localStorage.setItem('tm.palette.usage', JSON.stringify(usage)); } catch { /* storage full or off */ } };
  const M = () => window.multi || {};

  // ---------- the actions ----------
  // Each: { id, title, words, keys, run }. `id` is the name in keybindings.json (src/ui/keys.js) where it has one.
  // The chat's own actions only exist while a chat is open.
  const press = (sel) => { const b = $(sel); if (b) b.click(); };
  function actions() {
    const phone = H.isPhone(); const k = H.curKey(); const s = k && k !== 'new' ? H.session(k) : null; const mt = s ? H.meta(k) : {};
    const sk = (id) => bindings[id] || '';
    const A = (id, title, words, run, extra) => ({ id, kind: 'action', title, words: words || '', keys: sk(id), run, ...(extra || {}) });
    const out = [
      A('new-chat', 'New chat', 'start create fresh', () => press('#new')),
      A('search', 'Search chats', 'find messages text', () => H.focusSearch()),
      ...(window.TMJam ? [A('new-jam', 'New jam', 'several chats together equals shared page claude gpt gemini', () => window.TMJam.openNew({})), ...window.TMJam.list().map((j) => A('jam:' + j.id, 'Jam: ' + j.name, 'chats page ' + j.words, () => M().open(j.key)))] : []), // (Dec 31, 2026)
      ...(window.TMProjects ? [A('new-project', 'New project', 'start lead workers tasks orchestrate cloud', () => window.TMProjects.openNew()), ...window.TMProjects.list().filter((p) => p.leadKey && !p.archived).map((p) => A('project:' + p.id, 'Tasks of ' + p.name, 'project workers ' + p.words, () => window.TMProjects.show(p.leadKey, '')))] : []),
      A('settings', 'Open Settings', 'preferences options keep awake', () => press(phone ? '#phone-more' : '#settings-btn')),
      A('schedules', 'Schedules', 'scheduled messages timer later', () => M().act('schedules')),
      A('unattended', 'Unattended runs', 'unattended away never allow', () => M().act('unattended')),
      A('reach', 'Messages when you are away', 'telegram push notifications phone', () => M().act('reach')),
      A('theme', 'Switch theme', 'dark light system appearance colours', () => press('#theme')),
      A('mark-read', 'Mark all chats as read', 'unread clear', () => M().markAllRead()),
      A('usage', 'Check usage now', 'limits refresh accounts', () => press('#usage-refresh')),
      A('shortcuts', 'Show all shortcuts', 'keys keyboard help keybindings', () => openShortcuts()),
    ];
    if (!phone) {
      out.splice(2, 0, A('toggle-side', 'Show or hide the chat list', 'sidebar panel', () => press('#side-toggle')));
      if (H.canKeepAwake()) out.push(A('keep-awake', 'Keep this PC awake while chats work', 'sleep awake power', () => M().act('keep-awake')));
    }
    if (s) { // this chat
      const side = ['claude', 'codex', 'mixed'].includes(s.engine) && !H.isSide(k);
      const title = H.titleOf(s);
      const ctx = { sub: title };
      out.push(
        ...(window.TMPlace && window.TMPlace.can && window.TMPlace.can() ? [A('place', window.TMPlace.there() ? 'Bring this chat back to this PC' : "Move this chat to Claude's cloud", 'cloud memory ram pc place switch where runs', () => window.TMPlace.open(), ctx)] : []), // Dec 29, 2026
        A('rename', 'Rename this chat', 'title name', () => M().act('rename', k), ctx),
        A('pin', mt.pin ? 'Unpin this chat' : 'Pin this chat', 'pinned top', () => M().act('pin', k), ctx),
        A('star', mt.star || s.starred ? 'Remove the star from this chat' : 'Star this chat', 'favourite favorite', () => M().act('star', k), ctx),
        A('archive', mt.archived || s.archived ? 'Unarchive this chat' : 'Archive this chat', 'hide put away', () => M().act('archive', k), ctx),
        A('schedule', 'Schedule a message in this chat', 'later timer scheduled', () => M().act('schedule', k), ctx),
        A('export', 'Export this chat as Markdown', 'save download file', () => M().act('export', k), ctx),
      );
      if (side) {
        out.push(A('fork', 'Fork this chat', 'copy duplicate branch', () => M().act('fork', k), ctx));
        for (const c of H.keeps()) out.push(A(c.min === 120 ? 'side' : 'side-' + c.min, 'Side chat, kept ' + c.label, 'ask aside beside question', () => M().act('side', k, c.min), ctx));
      }
      if (H.changesAvailable()) out.push(A('changes', $('#changes') && !$('#changes').hidden ? 'Close Changes' : 'Open Changes', 'diff review files git commit', () => press('#changes-btn'), ctx));
      if (H.terminalAvailable && H.terminalAvailable()) out.push(A('terminal', $('#term') && !$('#term').hidden ? 'Close the terminal' : 'Open the terminal', 'shell command prompt powershell bash run console', () => ($('#term') && !$('#term').hidden ? press('#term-btn') : M().act('terminal', k)), ctx)); // Dec 19, 2026: the shared act table; it only opens the panel
      if (!phone) out.push(A('stash', 'Stash the message you are typing', 'park draft', () => press('#stash-btn'), ctx));
    }
    return out;
  }
  const kindWord = { action: 'Action', chat: 'Chat', folder: 'Folder' };
  function items() {
    const list = actions();
    for (const f of H.folders()) list.push({ id: 'folder:' + f.id, kind: 'folder', title: f.name, sub: f.count + ' chat' + (f.count === 1 ? '' : 's'), words: 'folder', run: () => H.openFolder(f.id) });
    for (const s of H.sessions()) {
      const m = H.meta(s.key); const t = H.titleOf(s);
      list.push({ id: 'chat:' + s.key, kind: 'chat', title: t, sub: [m.pin ? 'pinned' : '', m.archived || s.archived ? 'archived' : '', H.where(s)].filter(Boolean).join(' - '), words: s.cwd || '', run: () => H.openChat(s.key) });
    }
    return list;
  }

  // ---------- the box ----------
  let root = null; let input = null; let listEl = null; let foot = null; let shown = []; let total = 0; let active = 0; let back = null; let all = [];
  function build() {
    root = $('#palette'); if (!root || root.dataset.built) return; root.dataset.built = '1';
    const box = $('.pal-box', root);
    input = $('.pal-in', box); listEl = $('.pal-list', box); foot = $('.pal-foot', box);
    input.addEventListener('input', () => { active = 0; draw(); });
    input.addEventListener('keydown', onKey);
    listEl.addEventListener('mousemove', (e) => { const r = e.target.closest('.pal-item'); if (r && Number(r.dataset.i) !== active) { active = Number(r.dataset.i); mark(false); } });
    listEl.addEventListener('click', (e) => { const r = e.target.closest('.pal-item'); if (r) { active = Number(r.dataset.i); choose(); } });
    root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
  }
  function onKey(e) {
    const n = shown.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { active = (active + 1) % n; mark(true); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { active = (active - 1 + n) % n; mark(true); } }
    else if (e.key === 'PageDown') { e.preventDefault(); if (n) { active = Math.min(n - 1, active + 7); mark(true); } }
    else if (e.key === 'PageUp') { e.preventDefault(); if (n) { active = Math.max(0, active - 7); mark(true); } }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); active = 0; mark(true); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); active = Math.max(0, n - 1); mark(true); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); choose(); }
    else if (e.key === 'Tab') e.preventDefault(); // the box is the only stop
  }
  function mark(scroll) {
    const rows = listEl.querySelectorAll('.pal-item');
    rows.forEach((r) => { const on = Number(r.dataset.i) === active; r.classList.toggle('on', on); r.setAttribute('aria-selected', String(on)); if (on) { input.setAttribute('aria-activedescendant', r.id); if (scroll) r.scrollIntoView({ block: 'nearest' }); } });
  }
  function hl(text, at) { // the matched letters in bold
    const f = document.createDocumentFragment(); const set = new Set(at || []); let run = ''; let on = false;
    const flush = () => { if (!run) return; if (on) f.append(el('b', null, run)); else f.append(document.createTextNode(run)); run = ''; };
    [...text].forEach((c, i) => { const m = set.has(i); if (m !== on) { flush(); on = m; } run += c; }); flush(); return f;
  }
  function draw() {
    const q = input.value; const r = Core.rank(all, q, usage, Date.now(), 60);
    shown = r.list; total = r.total; listEl.textContent = '';
    let last = '';
    shown.forEach((it, i) => {
      if (!q.trim()) { // nothing typed: say why they are in this order
        const g = it.used ? 'Recent' : it.kind === 'action' ? 'Actions' : it.kind === 'chat' ? 'Chats' : 'Folders';
        if (g !== last) { listEl.append(el('div', 'pal-group', g)); last = g; }
      }
      const row = el('div', 'pal-item'); row.id = 'pal-' + i; row.dataset.i = String(i); row.setAttribute('role', 'option');
      const main = el('span', 'pal-main'); const t = el('span', 'pal-title'); t.append(hl(it.title, it.at)); main.append(t);
      if (it.sub) main.append(el('span', 'pal-sub', it.sub));
      row.append(main, el('span', 'pal-kind', kindWord[it.kind]));
      const keys = el('span', 'pal-keys'); if (it.keys) keys.append(...it.keys.split('+').map((p) => el('kbd', null, Keys.shown(p)))); row.append(keys);
      row.title = it.title + (it.sub ? ' (' + it.sub + ')' : '') + (it.keys ? ' - ' + Keys.shown(it.keys) : '');
      listEl.append(row);
    });
    if (!shown.length) listEl.append(el('div', 'pal-none', q.trim() ? 'Nothing matches "' + (q.length > 40 ? q.slice(0, 40) + '...' : q) + '". Try fewer letters.' : 'Nothing to show yet.'));
    foot.textContent = shown.length < total ? `Showing ${shown.length} of ${total}. Keep typing to narrow it.` : '';
    foot.hidden = !foot.textContent;
    active = Math.min(active, Math.max(0, shown.length - 1)); mark(false);
    listEl.scrollTop = 0;
  }
  function choose() {
    const it = shown[active]; if (!it) return;
    const full = all.find((x) => x.id === it.id); usage = Core.bump(usage, it.id); saveUsage();
    close(true);
    setTimeout(() => { try { full.run(); } catch (e) { console.error('palette action ' + it.id, e); } }, 0);
  }
  function open() {
    build(); if (!root || !root.hidden) return;
    if (window.tmUI && window.tmUI.closeAll) window.tmUI.closeAll(); // the phone's menu sheet is under it
    try { usage = JSON.parse(localStorage.getItem('tm.palette.usage') || '{}') || {}; } catch { usage = {}; } // read each time: another window may have used it too
    back = document.activeElement; all = items();
    root.hidden = false; input.value = ''; active = 0; draw();
    input.setAttribute('aria-expanded', 'true'); setTimeout(() => input.focus(), 0);
  }
  function close(ran) {
    if (!root || root.hidden) return; root.hidden = true; input.setAttribute('aria-expanded', 'false');
    if (!ran && back && back.focus && document.contains(back)) back.focus();
  }

  // ---------- the shortcuts list ----------
  function openShortcuts() {
    const box = $('#keysdlg'); if (!box) return; const body = $('.ks-body', box); body.textContent = '';
    const groups = [...new Set(Keys.DEFAULTS.map((d) => d.group))];
    const row = (label, k, id) => { const r = el('div', 'ks-row'); r.append(el('span', 'ks-label', label)); const kk = el('span', 'ks-keys'); if (k) kk.append(...k.split('+').map((p) => el('kbd', null, Keys.shown(p)))); else kk.append(el('span', 'ks-none', 'none')); r.append(kk); if (id) r.title = 'Name in keybindings.json: ' + id; return r; };
    for (const g of groups) {
      const sec = el('section', 'ks-sec'); sec.append(el('h3', null, g));
      for (const d of Keys.DEFAULTS.filter((x) => x.group === g)) sec.append(row(d.label, d.fixed ? d.keys : bindings[d.id], d.id));
      body.append(sec);
    }
    const p = el('section', 'ks-sec'); p.append(el('h3', null, 'In the palette'));
    for (const [l, k] of [['Move up or down', 'ArrowUp+ArrowDown'], ['Run the highlighted one', 'Enter'], ['Close', 'Escape']]) p.append(row(l, k.replace('ArrowUp+ArrowDown', 'Up/Down')));
    body.append(p);
    const nt = $('.ks-notes', box); nt.textContent = ''; nt.hidden = !notes.length;
    if (notes.length) { nt.append(el('h3', null, 'keybindings.json')); for (const n of notes) nt.append(el('p', null, n)); }
    $('.ks-file', box).textContent = file ? 'Change them in keybindings.json, in the app\'s data folder: ' + file : 'Change them in keybindings.json in the app\'s data folder.';
    const ob = $('.ks-open', box); ob.hidden = !canOpen;
    box.hidden = false; body.parentNode.scrollTop = 0; setTimeout(() => $('.ks-close', box).focus({ preventScroll: true }), 0);
  }
  function closeShortcuts() { const box = $('#keysdlg'); if (box && !box.hidden) { box.hidden = true; return true; } return false; }

  // ---------- keys ----------
  const OLD = new Set(['search', 'new-chat', 'toggle-side', 'stash']); // these four are also answered by app.js's own handlers, on their built-in keys
  const FIXED_DEFAULT = Object.fromEntries(Keys.DEFAULTS.map((d) => [d.id, d.keys]));
  const overlayOpen = () => !!document.querySelector('#modal:not([hidden]), #keydlg:not([hidden]), #resetdlg:not([hidden]), #reachdlg:not([hidden]), #bsetup:not([hidden]), #schedlg:not([hidden]), #unatdlg:not([hidden]), #viewer:not([hidden]), #keysdlg:not([hidden])');
  function focusNext() { // the list, the chat, the message box, then the side or Changes panel when one is open
    const vis = (n) => n && n.getClientRects().length > 0;
    const targets = [];
    const list = document.querySelector('#chats .chat.on') || document.querySelector('#chats .chat'); if (vis(list)) targets.push(list);
    const log = $('#log'); if (vis(log)) targets.push(log);
    const inp = $('#input'); if (vis(inp)) targets.push(inp);
    const side = $('#changes:not([hidden])') || $('#sidechat:not([hidden])');
    if (vis(side)) targets.push(side);
    if (!targets.length) return;
    const at = targets.findIndex((t) => t === document.activeElement || t.contains(document.activeElement));
    const next = targets[(at + 1) % targets.length];
    if (!next.matches('a,button,input,textarea,select,[tabindex]')) next.tabIndex = -1; // the chat and the panels take focus too, so the arrow and page keys scroll them
    next.focus({ preventScroll: false });
    next.classList.add('f6'); setTimeout(() => next.classList.remove('f6'), 900); // a quick ring says where it went
  }
  function onGlobalKey(e) {
    const k = Keys.fromEvent(e); if (!k) return;
    const map = Keys.lookup(bindings); const id = map.get(k);
    if (id === 'palette') { e.preventDefault(); e.stopImmediatePropagation(); if ($('#palette') && !$('#palette').hidden) close(); else if (!overlayOpen()) open(); return; }
    if (id === 'shortcuts') { e.preventDefault(); e.stopImmediatePropagation(); if (!closeShortcuts() && ($('#palette').hidden) && !overlayOpen()) openShortcuts(); return; }
    if (!$('#palette').hidden) { for (const old of OLD) if (k === FIXED_DEFAULT[old]) { e.preventDefault(); e.stopImmediatePropagation(); } return; } // the box has its own keys; app.js's Ctrl+K, Ctrl+N... must not act behind it
    if (overlayOpen()) return; // a dialog is open
    if (id === 'send-now') return;
    if (id && !(OLD.has(id) && k === FIXED_DEFAULT[id])) { // the built-in four on their own keys are answered by app.js, as before
      if (id === 'focus-next') { if (H.isPhone()) return; e.preventDefault(); focusNext(); return; }
      const a = actions().find((x) => x.id === id); if (!a) return; // a chat action with no chat open does nothing
      e.preventDefault(); e.stopImmediatePropagation(); usage = Core.bump(usage, id); saveUsage(); a.run(); return;
    }
    // a built-in key whose action was moved or turned off: its old handler must not fire any more
    for (const old of OLD) if (k === FIXED_DEFAULT[old] && bindings[old] !== k && !id) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  }

  async function loadKeys() {
    try { const r = M().keybindings ? await M().keybindings() : null; if (r && r.bindings) { bindings = { ...bindings, ...r.bindings }; notes = r.notes || []; file = r.file || ''; canOpen = !!r.canOpen && !!M().keybindingsOpen; } } catch { /* the built-in shortcuts stay */ }
  }
  function init(host) {
    H = host; build();
    loadKeys();
    window.addEventListener('focus', loadKeys); // an edited keybindings.json takes effect when you come back to the window
    document.addEventListener('keydown', onGlobalKey, true);
    const box = $('#keysdlg');
    if (box) {
      $('.ks-close', box).addEventListener('click', closeShortcuts);
      $('.ks-open', box).addEventListener('click', async () => { const r = await M().keybindingsOpen(); if (r && r.error) { const m = $('.ks-file', box); m.textContent = r.error; } });
      box.addEventListener('mousedown', (e) => { if (e.target === box) closeShortcuts(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeShortcuts(); } }, true);
    }
  }
  window.TMPalette = { init, open, close, openShortcuts, actions, items, loadKeys, focusNext, _state: () => ({ bindings, notes, usage }), _set: (b, n, f, c) => { bindings = { ...bindings, ...b }; notes = n || []; file = f || ''; canOpen = !!c; } }; // _set: the demo gallery's way in
})();
