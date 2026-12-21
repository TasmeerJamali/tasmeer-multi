// The sidebar's behaviour that is not the chat list (Dec 21, 2026; DESIGN.md "The clean layout"): the popovers (filters,
// browsers, accounts), the footer's accounts strip, the dots on the search row's buttons, and the sidebar's own icons.
// The chat list stays in app.js. Pure parts (how many tokens, where a popover opens): src/ui/side-core.js.
(function () {
  const Core = window.TMSideCore; const T = window.SeatToken;
  const $ = (s) => document.querySelector(s);
  // icons this region needs that the shared set (icons.js) does not have: the same 16 px grid, 1.5 px stroke
  const P = {
    filter: '<path d="M2.5 4.25h11M4.75 8h6.5M6.75 11.75h2.5"/>',
    folderPlus: '<path d="M2.25 5A1.5 1.5 0 0 1 3.75 3.5h2.3l1.5 1.5h4.7A1.5 1.5 0 0 1 13.75 6.5v5a1.5 1.5 0 0 1-1.5 1.5h-8.5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M8 7.25v3.5M6.25 9h3.5"/>',
    compose: '<path d="M7.25 3.25H4.5A1.75 1.75 0 0 0 2.75 5v6.5a1.75 1.75 0 0 0 1.75 1.75H11a1.75 1.75 0 0 0 1.75-1.75V8.75"/><path d="M11.3 2.55a1.35 1.35 0 0 1 1.9 1.9L8 9.65l-2.5.6.6-2.5z"/>',
    branch: '<circle cx="4.75" cy="3.75" r="1.5"/><circle cx="4.75" cy="12.25" r="1.5"/><circle cx="11.25" cy="5.5" r="1.5"/><path d="M4.75 5.25v5.5M11.25 7c0 2.6-3.4 2.4-6.1 3.4"/>',
    gear: '<circle cx="8" cy="8" r="2.15"/><path d="M6.8 2.25h2.4l.35 1.6 1.15.65 1.55-.5 1.2 2.05-1.2 1.1v1.7l1.2 1.1-1.2 2.05-1.55-.5-1.15.65-.35 1.6H6.8l-.35-1.6-1.15-.65-1.55.5-1.2-2.05 1.2-1.1v-1.7l-1.2-1.1 1.2-2.05 1.55.5 1.15-.65z"/>',
  };
  const icon = (name, size = 16) => `<svg class="ic" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  const iconEl = (name, size) => { const t = document.createElement('template'); t.innerHTML = icon(name, size); return t.content.firstElementChild; };
  for (const n of document.querySelectorAll('[data-sicon]')) n.innerHTML = icon(n.dataset.sicon, Number(n.dataset.size) || 16);

  // ---------- popovers: one open at a time; Esc and a click outside close it; at most 70% of the window tall ----------
  // The three panels are written in the sidebar's markup but moved to the page body: the sidebar clips its children and
  // moves with its spring, a popover must do neither.
  const POPS = {
    filter: { btn: '#filter-btn', node: '#filter-pop', where: 'below', align: 'right', w: 224 },
    browsers: { btn: '#brow-btn', node: '#browsers-panel', where: 'above', align: 'left', w: 340 },
    accts: { btn: '#acct-strip', node: '#acct-panel', where: 'above', align: 'left', w: 348 },
  };
  for (const p of Object.values(POPS)) { const n = $(p.node); if (n && n.parentNode !== document.body) document.body.append(n); n.classList.add('side-pop'); }
  const hooks = { open: {}, fit: null }; // app.js sets these (unfold a folded list when it is opened; redraw the strip when its width changes)
  let openName = null;
  const phone = () => document.documentElement.classList.contains('phone');
  function place(name) {
    const p = POPS[name]; const btn = $(p.btn); const node = $(p.node); if (!btn || !node) return;
    const a = btn.getBoundingClientRect();
    const anchor = name === 'filter' ? a : { left: $('#side').getBoundingClientRect().left + 8, top: $('#side-foot').getBoundingClientRect().top, right: a.right, bottom: a.bottom };
    const r = Core.place({ anchor, size: { w: p.w, h: 0 }, win: { w: window.innerWidth, h: window.innerHeight }, where: p.where, align: p.align });
    const s = node.style;
    s.left = r.left + 'px'; s.width = r.width + 'px'; s.maxHeight = r.maxHeight + 'px';
    s.top = r.top != null ? r.top + 'px' : 'auto'; s.bottom = r.bottom != null ? r.bottom + 'px' : 'auto';
  }
  function close(focusBack) {
    if (!openName) return;
    const p = POPS[openName]; const node = $(p.node); const btn = $(p.btn); openName = null;
    node.classList.remove('pop-open'); if (node.id === 'filter-pop') node.hidden = true;
    btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('open');
    if (focusBack) btn.focus();
  }
  function open(name) {
    if (openName === name) return;
    close();
    const p = POPS[name]; const node = $(p.node); const btn = $(p.btn); if (!node || !btn) return;
    if (hooks.open[name]) hooks.open[name]();
    openName = name; if (node.id === 'filter-pop') node.hidden = false; node.classList.add('pop-open');
    btn.setAttribute('aria-expanded', 'true'); btn.classList.add('open'); place(name);
    node.style.animation = 'none'; void node.offsetWidth; node.style.animation = ''; // plays its 160 ms in each time
  }
  const toggle = (name) => { if (openName === name) close(true); else open(name); };
  $('#filter-btn').addEventListener('click', () => toggle('filter'));
  $('#brow-btn').addEventListener('click', () => toggle('browsers'));
  $('#acct-strip').addEventListener('click', () => {
    if (phone() && window.tmUI) { close(); window.tmUI.panel($('#acct-panel')); return; } // the phone: the same sheet as its own accounts button
    toggle('accts');
  });
  document.addEventListener('pointerdown', (e) => {
    if (!openName) return; const p = POPS[openName]; const t = e.target;
    if (!t.closest) return;
    if (t.closest(p.node) || t.closest(p.btn) || t.closest('.cm, .tm-layer, #modal, #resetdlg, #bsetup, #keydlg')) return; // its own menus and dialogs are not "outside"
    close();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !openName) return;
    if (window.TMMenu && window.TMMenu.isOpen && window.TMMenu.isOpen()) return; // a menu opened from a row closes first
    e.preventDefault(); e.stopImmediatePropagation(); close(true);
  }, true);
  window.addEventListener('resize', () => { if (openName) place(openName); });
  $('#filter').addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(() => close(true), 0); }); // a choice closes the filter popover
  $('#side-close').addEventListener('click', () => close());
  $('#resizer').addEventListener('mousedown', () => close());

  // ---------- the footer: the accounts strip, the browsers button, the dots ----------
  const strip = new Map(); // account id -> its token, kept so the ring sweeps when numbers change
  let lastAccounts = [];
  function renderStrip(accounts) {
    lastAccounts = accounts || [];
    const btn = $('#acct-strip'); if (!btn) return;
    const width = btn.clientWidth || null;
    const { shown, more } = Core.stripSplit(lastAccounts, width);
    const kids = shown.map((a) => { let t = strip.get(a.id); if (!t) { t = T.make(a, 20); strip.set(a.id, t); } else T.update(t, a); t.title = ''; return t; });
    for (const id of [...strip.keys()]) if (!lastAccounts.some((a) => a.id === id)) strip.delete(id);
    const children = kids.slice();
    let moreNode = btn.querySelector('.strip-more');
    if (more) { if (!moreNode) { moreNode = document.createElement('span'); moreNode.className = 'strip-more'; } moreNode.textContent = '+' + more; children.push(moreNode); }
    const same = btn.children.length === children.length && children.every((c, i) => btn.children[i] === c);
    if (!same) btn.replaceChildren(...children);
    const low = lastAccounts.filter((a) => { const l = T.left(a); return l && l.frac <= 0.1; }).length;
    const names = lastAccounts.map((a) => a.label).join(', ');
    const limits = (a) => (window.TMPicker && a.signedIn !== false ? window.TMPicker.limitWords(a.usage).map((x) => x.text).join(', ') : ''); // every account with both limits, by name (Dec 22, 2026)
    btn.title = lastAccounts.length ? `Accounts and usage (${lastAccounts.length})` + lastAccounts.map((a) => '\n' + a.label + (limits(a) ? ': ' + limits(a) + ' left' : a.signedIn === false ? ': not signed in' : '')).join('') : 'Accounts: add one';
    btn.setAttribute('aria-label', `Accounts and usage, ${lastAccounts.length} account${lastAccounts.length === 1 ? '' : 's'}`);
    btn.classList.toggle('empty', !lastAccounts.length);
  }
  if (window.ResizeObserver) new ResizeObserver(() => { if (hooks.fit) hooks.fit(); }).observe($('#acct-strip'));
  // Dec 21, 2026, round 2: with a filter on, the button shows that filter's logo (Claude's, OpenAI's for Codex, Gemini's) or its icon
  // (Starred, Archived) in place of the plain filter icon, so the dot is not needed; All shows the plain icon. Name: filterDot, kept.
  const filterDot = (f) => {
    const v = Core.filterView(f); const b = $('#filter-btn'); b.querySelector('.s-dot').hidden = true; b.classList.toggle('has', v.on);
    let mk = b.querySelector('.f-brand');
    if (!v.on) { if (mk) mk.remove(); b.classList.remove('has-brand', 'has-glyph'); delete b.dataset.filter; }
    else if (b.dataset.filter !== f) {
      if (mk) mk.remove();
      if (v.engine) { mk = document.createElement('span'); mk.className = 'f-brand emark ' + v.engine; }
      else { mk = document.createElement('span'); mk.className = 'f-brand f-glyph'; mk.append((window.iconEl || iconEl)(v.glyph, 16)); } // the shared set has the star and the archive box
      mk.setAttribute('aria-hidden', 'true'); b.append(mk); b.dataset.filter = f;
      b.classList.toggle('has-brand', !!v.engine); b.classList.toggle('has-glyph', !v.engine);
    }
    b.title = v.tip; b.setAttribute('aria-label', v.tip);
  };
  function browsersBtn(visible, count) {
    const b = $('#brow-btn'); b.hidden = !visible; $('#brow-btn .b-count').textContent = count ? String(count) : '';
    if (!visible && openName === 'browsers') close();
  }

  window.SideUI = { icon, iconEl, open, close, toggle, isOpen: () => openName, renderStrip, filterDot, browsersBtn, hooks, replace: () => { if (openName) place(openName); } };
})();
