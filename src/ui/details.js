// The details card (Dec 21, 2026; DESIGN.md "The clean layout"): a 280 px card floating at the top right under the header. It holds
// what used to crowd the header: the chat's folder (#folder), the history file (#reveal), the last reply's model (#ran), the worktree
// and its branch, Changes / Terminal / Side chat (they press the header buttons, so they do exactly what those do), and the helpers at
// work. Opened and closed by #details-btn, remembered, closed by Esc. On the phone it is a sheet with a scrim (not remembered).
// The static rows are in app.html (#details); app.js hands over what it knows with TMDetails.set(...) from renderHead and renderLive.
// Pure parts (rows, helpers, clock, "+12 -3") are in src/ui/details-core.js and tested in test/details-core.test.cjs.
(function () {
  const $ = (s) => document.querySelector(s);
  const C = window.TMDetailsCore; if (!C) return;
  const card = $('#details'); const btn = $('#details-btn'); if (!card || !btn) return;
  const M = window.multi;
  const KEY = 'tm.details'; // '1' open, '0' closed: remembered on the desktop
  const phone = () => document.documentElement.classList.contains('phone') || !!(M && M.where === 'server' && matchMedia('(max-width: 600px)').matches); // app.js sets the class a little later
  let state = { key: null, helpers: [] };
  let open = false;
  const stats = {}; // chat key -> { files, add, del } (add and del when known)
  let statsAt = 0; let statsSig = '';

  // ---------- open and close ----------
  function paintOpen() {
    card.hidden = !open; btn.classList.toggle('on', open); btn.setAttribute('aria-expanded', String(open));
    const main = $('#main'); if (main) main.classList.toggle('dock', open && !phone()); // the column moves aside for the card when there is room (clean-main.css)
    const sc = $('#details-scrim'); if (sc) sc.hidden = !(open && phone());
    if (open) { render(); tick(); loadStats(); }
  }
  function setOpen(v, remember = true) {
    open = !!v; paintOpen();
    if (remember && !phone()) { try { localStorage.setItem(KEY, open ? '1' : '0'); } catch { /* private mode: not remembered */ } }
  }
  btn.addEventListener('click', () => setOpen(!open));
  $('#details-scrim').addEventListener('click', () => setOpen(false, false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
    // a menu, the palette or a dialog on top takes the Esc first
    if (document.querySelector('#palette:not([hidden]), #modal:not([hidden]), #viewer:not([hidden]), .dd-pop:not([hidden]), .cm-menu, .cm-pop')) return;
    setOpen(false);
  });
  // a row that opens something big (a panel, a screen of its own) closes the sheet on the phone, so the screen shows
  const press = (sel) => () => { const b = $(sel); if (!b || b.hidden) return; if (phone()) setOpen(false, false); b.click(); };
  $('#dc-changes').addEventListener('click', press('#changes-btn'));
  $('#dc-term').addEventListener('click', press('#term-btn'));
  $('#dc-side').addEventListener('click', press('#side-chat'));
  // the worktree row: the chat's own menu has Show folder and Remove worktree
  $('#dc-tree').addEventListener('click', () => { if (phone()) setOpen(false, false); const m = $('#chat-more'); if (m) m.click(); });
  // a click on the project in the crumbs picks the folder of a new chat (the folder row is in the card)
  $('#crumb-proj').addEventListener('click', () => { const f = $('#folder'); if (f && !f.disabled && document.documentElement.dataset.chat === 'new') f.click(); });

  // ---------- what the card shows ----------
  const hiddenOf = (sel) => { const n = $(sel); return !n || n.hidden; };
  function render() {
    const rows = C.rowsFor({
      isNew: state.isNew, dot: state.dot, folder: !hiddenOf('#folder') || state.isNew, canReveal: !state.noReveal,
      wt: state.wt, changes: !hiddenOf('#changes-btn'), terminal: !hiddenOf('#term-btn'), side: !hiddenOf('#side-chat'), helpers: (state.helpers || []).length,
    });
    // #folder and #reveal are hidden by app.js (renderHead); the card hides their group when none of its rows is left
    $('#dc-model').hidden = !rows.model;
    const tr = C.treeLine(state.wt); $('#dc-tree').hidden = !rows.tree;
    if (tr) { $('#dc-branch').textContent = tr.branch; $('#dc-branch').title = 'Branch ' + tr.branch + (state.wt.path ? ' in ' + state.wt.path : ''); $('#dc-tree-aside').textContent = tr.aside || 'Menu'; }
    $('#dc-changes').hidden = !rows.changes; $('#dc-term').hidden = !rows.terminal; $('#dc-side').hidden = !rows.side;
    const g1 = ['#folder', '#reveal'].some((s) => !hiddenOf(s)) || rows.model || rows.tree; card.querySelector('.dc-group').hidden = !g1;
    $('#dc-tools').hidden = !(rows.changes || rows.terminal || rows.side);
    paintChanges(); paintCounts(); paintHelpers(rows.helpers);
    card.dataset.empty = (!g1 && $('#dc-tools').hidden && !rows.helpers) ? '1' : '';
  }
  function paintCounts() {
    const t = $('#term-dot'); $('#dc-term-n').textContent = t && !t.hidden ? 'running' : '';
    const n = $('#side-count'); $('#dc-side-n').textContent = n && !n.hidden ? n.textContent : '';
  }
  // Changes: "+12 -3" when known, else the number of files; the header button shows the same
  function paintChanges() {
    const k = state.key; const s = k && stats[k]; const diff = s ? C.diffWords(s.add, s.del) : '';
    const files = s ? s.files : (Number($('#changes-short') && $('#changes-short').textContent) || 0);
    const hd = $('#changes-diff'); if (hd) { hd.replaceChildren(...diffNodes(diff)); }
    $('#dc-changes-n').replaceChildren(...(diff ? diffNodes(diff) : [document.createTextNode(files ? files + (files === 1 ? ' file' : ' files') : '')]));
  }
  const diffNodes = (diff) => { if (!diff) return []; const [a, d] = diff.split(' '); const x = document.createElement('span'); x.className = 'dc-add'; x.textContent = a; const y = document.createElement('span'); y.className = 'dc-del'; y.textContent = d; return [x, document.createTextNode(' '), y]; };

  // ---------- Changes: how many lines ----------
  // The hub's count event carries the file count and, since Dec 21, 2026, add and del too (src/changes.js countChanges, every 6 s for the
  // open chat; the Uncommitted view sends the same numbers). A server without them: the numbers are read once from the Changes view
  // (at most once in 15 s, and only while the card is open for a chat with changes).
  if (M && M.onChangesCount) M.onChangesCount((c) => {
    if (!c || !c.key) return;
    const was = stats[c.key]; const files = c.files || 0;
    stats[c.key] = { files, add: c.add != null ? c.add : (was && was.files === files ? was.add : null), del: c.del != null ? c.del : (was && was.files === files ? was.del : null) };
    if (c.key === state.key) { paintChanges(); if (open) loadStats(); }
  });
  async function loadStats() {
    const k = state.key; const s = k && stats[k]; if (!k || k === 'new' || !s || !s.files || (s.add != null && s.del != null) || !M || !M.changes) return;
    const sig = k + ':' + s.files; if (sig === statsSig || Date.now() - statsAt < 15000) return;
    statsSig = sig; statsAt = Date.now();
    try {
      const r = await M.changes(k, 'uncommitted');
      if (r && r.ok && r.stats && stats[k]) { stats[k].add = r.stats.add; stats[k].del = r.stats.del; if (k === state.key) paintChanges(); }
    } catch { /* the header keeps the file count */ }
  }

  // ---------- helpers at work ----------
  function markOf(engine) { const m = document.createElement('span'); m.className = 'emark ' + engine; return m; }
  function paintHelpers(show) {
    const g = $('#dc-helpers'); g.hidden = !show; if (!show) return;
    const list = state.helpers || []; const now = Date.now();
    $('#dc-helpers-n').textContent = list.length + (list.length === 1 ? ' at work' : ' at work');
    const box = $('#dc-helpers-list'); box.replaceChildren();
    for (const h of list) {
      const r = document.createElement('div'); r.className = 'dc-row dc-helper' + (h.state === 'quiet' ? ' quiet' : ''); r.dataset.id = h.id;
      const t = document.createElement('span'); t.className = 'dc-text'; t.textContent = h.name; t.title = (h.who ? h.who + ': ' : '') + h.name + (h.state === 'quiet' ? ' (no word for a while)' : '');
      const a = document.createElement('span'); a.className = 'dc-aside dc-clock'; a.dataset.since = String(h.since); a.textContent = C.clock(now - h.since);
      r.append(markOf(h.engine), t, a); box.append(r);
    }
  }
  function tick() { if (!open) return; const now = Date.now(); for (const n of card.querySelectorAll('.dc-clock[data-since]')) n.textContent = C.clock(now - Number(n.dataset.since)); }
  setInterval(() => { if (!document.hidden) tick(); }, 1000);

  // ---------- from app.js ----------
  // s: { key, isNew, dot, noReveal, wt, helpers: [{ id, engine, name, who, since, state }] }
  window.TMDetails = {
    set(s) {
      const was = state.key; state = { ...state, ...s };
      if (was !== state.key) { statsSig = ''; statsAt = 0; }
      render(); if (open) loadStats();
    },
    open: () => setOpen(true), close: () => setOpen(false), toggle: () => setOpen(!open), isOpen: () => open,
    diffWords: C.diffWords,
  };
  // the buttons the rows follow: when one is shown or hidden, or its count changes, the card follows
  const watch = new MutationObserver(() => { if (open) render(); else paintChanges(); });
  for (const sel of ['#changes-btn', '#term-btn', '#side-chat', '#term-dot', '#side-count', '#changes-short', '#folder', '#reveal']) { const n = $(sel); if (n) watch.observe(n, { attributes: true, attributeFilter: ['hidden', 'disabled'], childList: sel === '#changes-short' || sel === '#side-count', characterData: true, subtree: true }); }
  // remembered state: open on the desktop if it was left open (the phone starts shut)
  let saved = null; try { saved = localStorage.getItem(KEY); } catch { /* no storage */ }
  if (saved === '1' && !phone()) setOpen(true, false);
})();
