// Our own right-click menu (Dec 20, 2026), drawn in the window in place of Windows' plain one. Every menu the hub opens
// (host.menu in src/hub/index.js) reaches the window as plain items with ids (src/menu-model.js) on multi.onMenu and is
// drawn here; the pick goes back with multi.menuPick(seq, id). The pure parts (where it opens, the keys, what typing
// finds) are src/ui/menu-core.js. DESIGN.md "Our own menu" has every number and why.
//
// What makes it ours: it grows out of the corner the pointer is on; one highlight glides from item to item on a spring
// and turns red only on the item that destroys something; typing in an open menu filters it, submenus included
// ("markd" finds Export > Export as Markdown); a menu for several chats shows their engine marks fanned out at the top.
(function () {
  const C = window.TMMenuCore;
  const doc = document;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ic = (name, size) => (window.iconEl ? window.iconEl(name, size || 16) : el('span'));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLIDE = { duration: 0.22, bounce: 0 }; // the highlight moving to the next item: quick, no overshoot (a menu must feel exact)
  const SUB_DELAY = 120;  // ms the pointer rests on an item before its submenu opens
  const AIM_GRACE = 320;  // ms an open submenu waits while the pointer crosses other items on its way there
  const FLASH = 70;       // ms the picked item blinks before the menu closes, so the pick is seen

  let cur = null; // the open menu: { levels: [level], onPick, forEl, restore, filter }
  let uid = 0;

  // ---------- building one panel (a level: the menu, or a submenu) ----------
  function itemNode(it, i, level) {
    if (it.type === 'separator') { const s = el('div', 'cm-sep'); s.setAttribute('role', 'separator'); return s; }
    if (it.head) { // the heading of a menu for several chats: their engine marks, fanned out like the app's mark
      const h = el('div', 'cm-head'); const fan = el('span', 'cm-fan');
      (it.marks || []).slice(0, 3).forEach((m, k) => { const d = el('span', 'emark ' + m); d.style.setProperty('--k', String(k)); fan.append(d); });
      if ((it.marks || []).length) h.append(fan);
      h.append(el('span', 'cm-head-t', it.label));
      return h;
    }
    const n = el('div', 'cm-it' + (it.danger ? ' danger' : '') + (it.enabled === false ? ' off' : '') + (it.sub ? ' has-sub' : ''));
    n.id = `cm${level.uid}-${i}`; n.dataset.i = String(i);
    n.setAttribute('role', it.type === 'radio' ? 'menuitemradio' : it.type === 'checkbox' ? 'menuitemcheckbox' : 'menuitem');
    if (it.type === 'radio' || it.type === 'checkbox') n.setAttribute('aria-checked', String(!!it.checked));
    if (it.enabled === false) n.setAttribute('aria-disabled', 'true');
    if (it.sub) { n.setAttribute('aria-haspopup', 'menu'); n.setAttribute('aria-expanded', 'false'); }
    const gut = el('span', 'cm-ic');
    if (it.type === 'radio' || it.type === 'checkbox') { if (it.checked) gut.append(ic('check', 16)); }
    else if (it.icon) gut.append(ic(it.icon, 16));
    const tx = el('span', 'cm-tx');
    const lb = el('span', 'cm-lb');
    if (level.filtering && it.at && it.at.length) { // the letters that matched, in the label's own colour
      const at = new Set(it.at); let run = '';
      const flush = () => { if (run) { lb.append(doc.createTextNode(run)); run = ''; } };
      [...it.label].forEach((ch, k) => { if (at.has(k)) { flush(); lb.append(el('b', null, ch)); } else run += ch; });
      flush();
    } else lb.textContent = it.label;
    tx.append(lb);
    if (it.note) tx.append(el('span', 'cm-note', it.note));
    n.append(gut, tx);
    if (it.sub) n.append(ic('chevronRight', 14));
    else if (level.filtering && it.path) n.append(el('span', 'cm-path', it.path));
    else if (it.accel) n.append(el('span', 'cm-acc', it.accel));
    n.title = it.label.length > 44 ? it.label : '';
    return n;
  }

  function fillList(level) {
    const list = level.list; list.textContent = ''; list.append(level.hl);
    level.nodes = level.items.map((it, i) => { const n = itemNode(it, i, level); list.append(n); return n; });
    const gutter = level.items.some((it) => it.icon || it.type === 'radio' || it.type === 'checkbox');
    level.panel.classList.toggle('noic', !gutter);
    if (level.filtering && !level.items.length) list.append(el('div', 'cm-empty', `Nothing here matches "${level.query}"`));
  }

  function makeLevel(items, depth, parentIndex = -1) {
    const panel = el('div', 'cm' + (depth ? ' sub' : ''));
    panel.setAttribute('role', 'menu'); panel.tabIndex = -1; panel.dataset.level = String(depth);
    const list = el('div', 'cm-list');
    const hl = el('div', 'cm-hl'); hl.setAttribute('aria-hidden', 'true');
    panel.append(list);
    const level = { uid: ++uid, depth, items, panel, list, hl, nodes: [], active: -1, sub: null, parentIndex, timer: 0, motion: null, filtering: false, query: '' };
    fillList(level);
    panel.addEventListener('pointermove', (e) => onMove(level, e));
    panel.addEventListener('pointerleave', (e) => onLeave(level, e));
    panel.addEventListener('click', (e) => onClick(level, e));
    panel.addEventListener('contextmenu', (e) => { e.preventDefault(); onClick(level, e, true); });
    panel.addEventListener('pointerdown', (e) => { if (e.button === 0) e.preventDefault(); }); // keep focus where it is
    return level;
  }

  // ---------- the highlight ----------
  function drawHl(level, v) { level.hl.style.transform = `translateY(${v.y.toFixed(2)}px)`; level.hl.style.height = `${v.h.toFixed(2)}px`; }
  function setActive(level, i, { glide = true, scroll = true } = {}) {
    if (level.active === i) return;
    const prev = level.nodes[level.active]; if (prev) prev.classList.remove('on');
    level.active = i;
    const n = level.nodes[i];
    if (!n || i < 0) { level.hl.classList.remove('show', 'danger'); level.panel.removeAttribute('aria-activedescendant'); return; }
    n.classList.add('on');
    level.panel.setAttribute('aria-activedescendant', n.id);
    level.hl.classList.toggle('danger', n.classList.contains('danger'));
    const to = { y: n.offsetTop, h: n.offsetHeight };
    const shown = level.hl.classList.contains('show');
    if (!level.motion && window.Motion) level.motion = new window.Motion(to, (v) => drawHl(level, v));
    if (level.motion && shown && glide && !reduced()) level.motion.to(to, GLIDE);
    else if (level.motion) { level.motion.set(to); drawHl(level, to); } else drawHl(level, to);
    level.hl.classList.add('show');
    if (scroll) { const l = level.list; if (n.offsetTop < l.scrollTop) l.scrollTop = n.offsetTop - 5; else if (n.offsetTop + n.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = n.offsetTop + n.offsetHeight - l.clientHeight + 5; }
  }

  // ---------- submenus ----------
  function openSub(level, i, { focus = false } = {}) {
    const it = level.items[i]; if (!it || !it.sub || it.enabled === false) return;
    if (level.sub && level.sub.parentIndex === i) { if (focus) setActive(level.sub, C.edge(level.sub.items)); return; }
    closeSub(level);
    const sub = makeLevel(it.sub, level.depth + 1, i);
    level.sub = sub; cur.levels.push(sub);
    const n = level.nodes[i]; n.setAttribute('aria-expanded', 'true'); n.classList.add('open');
    sub.panel.style.visibility = 'hidden'; doc.body.append(sub.panel);
    const pr = level.panel.getBoundingClientRect(); const ir = n.getBoundingClientRect();
    const p = C.placeSub(pr, ir, { w: sub.panel.offsetWidth, h: sub.panel.offsetHeight }, { vw: innerWidth, vh: innerHeight });
    Object.assign(sub.panel.style, { left: p.left + 'px', top: p.top + 'px', visibility: '' });
    sub.list.style.maxHeight = (innerHeight - 2 * C.MARGIN - 10) + 'px';
    sub.panel.classList.add(p.side === 'left' ? 'from-right' : 'from-left');
    show(sub.panel);
    if (focus) { setActive(sub, C.edge(sub.items)); cur.focusLevel = sub; }
  }
  function closeSub(level) {
    clearTimeout(level.timer);
    const s = level.sub; if (!s) return;
    closeSub(s); s.panel.remove(); level.sub = null;
    cur.levels = cur.levels.filter((x) => x !== s);
    const n = level.nodes[s.parentIndex]; if (n) { n.setAttribute('aria-expanded', 'false'); n.classList.remove('open'); }
    if (cur.focusLevel === s || !cur.levels.includes(cur.focusLevel)) cur.focusLevel = level;
  }

  // ---------- the pointer ----------
  function itemAt(level, e) { const n = e.target.closest && e.target.closest('.cm-it'); return n && level.panel.contains(n) ? Number(n.dataset.i) : -1; }
  function onMove(level, e) {
    if (!cur) return;
    const prev = cur.lastPt; cur.lastPt = { x: e.clientX, y: e.clientY, t: performance.now() };
    const i = itemAt(level, e);
    if (i < 0 || i === level.active) { if (i === level.active && level.sub && level.sub.parentIndex === i) clearTimeout(level.timer); return; }
    const it = level.items[i];
    if (it.enabled === false) return;
    cur.focusLevel = level;
    clearTimeout(level.timer);
    if (level.sub && level.sub.parentIndex !== i) { // another item over an open submenu: wait if the pointer is heading for it
      const heading = prev && headingTo(prev, cur.lastPt, level.sub.panel.getBoundingClientRect());
      level.timer = setTimeout(() => { if (!cur) return; closeSub(level); setActive(level, i); if (it.sub) openSub(level, i); }, heading ? AIM_GRACE : 40);
      return;
    }
    setActive(level, i);
    if (it.sub) level.timer = setTimeout(() => { if (cur) openSub(level, i); }, SUB_DELAY);
  }
  // moving more towards the submenu's side than up or down: the person is on the way to it
  function headingTo(a, b, r) {
    const dx = b.x - a.x; const dy = b.y - a.y;
    const toward = r.left >= a.x ? dx > 0 : dx < 0;
    return toward && Math.abs(dx) >= Math.abs(dy) * 0.6;
  }
  function onLeave(level, e) {
    if (!cur) return;
    const into = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.cm');
    if (into) return; // into another panel of this menu
    if (!level.sub) setActive(level, -1); // out of the menu: the highlight goes, unless it marks an open submenu
  }
  function onClick(level, e, right = false) {
    const i = itemAt(level, e); if (i < 0) return;
    const it = level.items[i]; if (it.enabled === false) return;
    if (it.sub) { if (!right) { clearTimeout(level.timer); setActive(level, i); openSub(level, i); } return; }
    pick(level, i);
  }

  // ---------- the keys ----------
  function onKey(e) {
    if (!cur) return;
    if (cur.picking) { e.preventDefault(); e.stopPropagation(); return; } // the pick is on its way
    const level = cur.focusLevel || cur.levels[0];
    const inInput = e.target && e.target.classList && e.target.classList.contains('cm-input');
    const k = e.key;
    if (!inInput || !(k.length === 1 || k === 'Backspace' || k === 'Delete')) e.stopPropagation(); // the menu's keys are the menu's: no app shortcut also fires
    const move = (dir) => { const j = C.step(level.items, level.active, dir); if (j >= 0) setActive(level, j); };
    if (k === 'ArrowDown' || (k === 'Tab' && !e.shiftKey)) { e.preventDefault(); move(1); }
    else if (k === 'ArrowUp' || (k === 'Tab' && e.shiftKey)) { e.preventDefault(); move(-1); }
    else if (k === 'Home' && !inInput) { e.preventDefault(); setActive(level, C.edge(level.items)); }
    else if (k === 'End' && !inInput) { e.preventDefault(); setActive(level, C.edge(level.items, true)); }
    else if (k === 'ArrowRight' && !inInput) { e.preventDefault(); const it = level.items[level.active]; if (it && it.sub) openSub(level, level.active, { focus: true }); }
    else if (k === 'ArrowLeft' && !inInput) { e.preventDefault(); const parent = cur.levels[level.depth - 1]; if (parent) { closeSub(parent); cur.focusLevel = parent; } }
    else if (k === 'Enter' || (k === ' ' && !inInput)) {
      e.preventDefault(); const it = level.items[level.active];
      if (!it || it.enabled === false) return;
      if (it.sub) openSub(level, level.active, { focus: true }); else pick(level, level.active);
    } else if (k === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (cur.levels[0].filtering) endFilter();
      else if (level.depth > 0) { const parent = cur.levels[level.depth - 1]; closeSub(parent); cur.focusLevel = parent; }
      else close(null);
    } else if (!inInput && k.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && k !== ' ') {
      e.preventDefault(); startFilter(k);
    } else if (k === 'Backspace' && inInput && !e.target.value) { e.preventDefault(); endFilter(); }
  }

  // ---------- typing filters the whole menu ----------
  function startFilter(first) {
    const root = cur.levels[0]; closeSub(root);
    if (!root.filtering) {
      root.filtering = true; root.all = root.items;
      const q = el('div', 'cm-q'); q.append(ic('search', 14));
      const input = el('input', 'cm-input'); input.type = 'text'; input.spellcheck = false; input.setAttribute('aria-label', 'Filter this menu');
      input.addEventListener('input', () => refilter(input.value));
      q.append(input); root.panel.insertBefore(q, root.list); root.q = q; root.input = input;
    }
    root.input.value += first; root.input.focus();
    refilter(root.input.value);
  }
  function refilter(query) {
    const root = cur.levels[0]; root.query = query;
    root.items = C.filter(root.all, query);
    root.active = -1; root.hl.classList.remove('show'); fillList(root);
    if (root.motion) root.motion = null;
    setActive(root, C.edge(root.items), { glide: false });
    cur.focusLevel = root;
  }
  function endFilter() {
    const root = cur.levels[0]; if (!root.filtering) return;
    root.filtering = false; root.items = root.all; root.query = ''; root.q.remove(); root.q = null; root.input = null;
    root.active = -1; root.hl.classList.remove('show'); root.motion = null; fillList(root);
    root.panel.focus({ preventScroll: true }); cur.focusLevel = root;
  }

  // ---------- open, pick, close ----------
  function show(panel) {
    if (reduced()) { panel.classList.add('in', 'still'); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('in')));
  }
  function pick(level, i) {
    const it = level.items[i]; if (!it || it.enabled === false || it.sub) return;
    const n = level.nodes[i]; const id = it.id;
    if (reduced() || !n) { close(id); return; }
    n.classList.add('picked'); level.hl.classList.add('picked');
    const mine = cur; mine.picking = true;
    setTimeout(() => { if (cur === mine) close(id); }, FLASH); // only this menu: another may have opened since
  }

  // opts: { items, at: { x, y } | { anchor: rect }, forEl (the row it is for: marked while open), onPick(id | null) }
  function open(opts) {
    if (cur) close(null);
    const restore = doc.activeElement;
    cur = { levels: [], onPick: opts.onPick, forEl: opts.forEl || null, restore, focusLevel: null, lastPt: null, picking: false };
    const root = makeLevel(opts.items || [], 0);
    cur.levels.push(root); cur.focusLevel = root;
    root.panel.style.visibility = 'hidden'; doc.body.append(root.panel);
    const p = C.place(opts.at || { x: innerWidth / 2 - 110, y: 120 }, { w: root.panel.offsetWidth, h: root.panel.offsetHeight }, { vw: innerWidth, vh: innerHeight });
    Object.assign(root.panel.style, { left: p.left + 'px', top: p.top + 'px', visibility: '', transformOrigin: p.origin });
    if (p.maxH) root.list.style.maxHeight = (p.maxH - 10) + 'px';
    root.panel.classList.add(p.origin.includes('bottom') ? 'from-below' : 'from-above');
    if (cur.forEl) cur.forEl.classList.add('menu-for');
    root.panel.focus({ preventScroll: true });
    show(root.panel);
    window.TMMenu.last = { items: opts.items || [] }; // what was offered: the real-app smoke test reads it
    return root.panel;
  }
  function close(id) {
    const c = cur; if (!c) return;
    cur = null;
    for (const l of c.levels) { clearTimeout(l.timer); l.panel.remove(); }
    if (c.forEl) c.forEl.classList.remove('menu-for');
    if (c.restore && c.restore.isConnected && typeof c.restore.focus === 'function') c.restore.focus({ preventScroll: true }); // text menus act on the box they came from
    if (c.onPick) c.onPick(id == null ? null : id);
  }

  // ---------- anything else closes it ----------
  doc.addEventListener('keydown', (e) => { if (cur) onKey(e); }, true);
  doc.addEventListener('pointerdown', (e) => { if (cur && !(e.target.closest && e.target.closest('.cm'))) close(null); }, true);
  doc.addEventListener('wheel', (e) => { if (cur && !(e.target.closest && e.target.closest('.cm'))) close(null); }, { capture: true, passive: true });
  window.addEventListener('blur', () => { if (cur && !cur.picking) close(null); });
  window.addEventListener('resize', () => { if (cur) close(null); });

  // ---------- where the next menu opens ----------
  // The hub sends a menu after a right-click (open at the pointer), a click on a button (open under it), or a key (under
  // what has the focus). The window remembers the last of these for a moment.
  let lastAt = null;
  doc.addEventListener('contextmenu', (e) => { if (!(e.target.closest && e.target.closest('.cm'))) lastAt = { kind: 'point', x: e.clientX, y: e.clientY, el: e.target, t: performance.now() }; }, true);
  doc.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.cm')) return;
    const b = e.target.closest && e.target.closest('button, [role="button"]');
    lastAt = { kind: 'click', x: e.clientX, y: e.clientY, el: e.target, anchor: b || null, t: performance.now() };
  }, true);
  function placeFor() {
    const a = lastAt && performance.now() - lastAt.t < 2000 ? lastAt : null; lastAt = null;
    const rowOf = (n) => (n && n.closest ? n.closest('.chat, .group, .acct-row, .acct') : null);
    if (a && a.kind === 'point') return { at: { x: a.x, y: a.y }, forEl: rowOf(a.el) };
    if (a && a.kind === 'click' && a.anchor && a.anchor.isConnected) {
      const row = rowOf(a.anchor);
      if (row && row === a.anchor && (a.x || a.y)) return { at: { x: a.x, y: a.y }, forEl: row }; // a click on a row itself: at the pointer
      return { at: { anchor: a.anchor.getBoundingClientRect() }, forEl: row };
    }
    const f = doc.activeElement;
    if (f && f !== doc.body && f.getBoundingClientRect) return { at: { anchor: f.getBoundingClientRect() }, forEl: rowOf(f) };
    return { at: { x: Math.round(innerWidth / 2 - 120), y: 96 }, forEl: null };
  }
  // multi: the window's bridge (src/preload.js on the desktop; the demo's stand-in in the gallery)
  function attach(multi) {
    if (!multi || !multi.onMenu || !multi.menuPick) return false;
    multi.onMenu((d) => { const w = placeFor(); open({ items: d.items, at: w.at, forEl: w.forEl, onPick: (id) => multi.menuPick(d.seq, id) }); });
    return true;
  }

  window.TMMenu = { open, close, attach, isOpen: () => !!cur, last: null };
})();
