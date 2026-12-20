// The right-click menu's pure parts (Dec 20, 2026): where it opens, where a submenu opens, how the keys move, and what
// typing in an open menu finds. No window: src/ui/menu.js draws with it, and the tests require() it.
//
// An item is what the hub's host.menu() gave, after src/menu-model.js: { id, label, type?: 'separator' | 'radio' |
// 'checkbox', checked?, enabled? (default true), icon?, danger?, accel?, note?, sub?: [items] }.
(function (root) {
  const MARGIN = 8;   // a menu keeps 8 px inside the window
  const GAP = 4;      // under a button: 4 px below it (DESIGN.md, popovers)
  const OVERLAP = 4;  // a submenu sits 4 px over its parent, so the pointer never crosses a gap
  const PAD = 5;      // the panel's inner padding: a submenu's first item lines up with its parent item

  const pickable = (it) => !!it && it.type !== 'separator' && it.enabled !== false && !it.head;

  // the next item that can be picked from `from` (-1: none yet), going dir (+1 down, -1 up), round the ends; -1 if none
  function step(items, from, dir) {
    const n = items.length; if (!n) return -1;
    let i = from;
    for (let k = 0; k < n; k += 1) {
      i = i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n;
      if (pickable(items[i])) return i;
    }
    return -1;
  }
  const edge = (items, last = false) => step(items, -1, last ? -1 : 1);

  // Where a menu of `size` ({ w, h }) opens in the window ({ vw, vh }): at a pointer ({ x, y }: its top-left corner on the
  // pointer, flipped left or up where it would run off) or under a button ({ anchor: rect }: below it and lined up with
  // its left edge, or above it, or lined up with its right edge). origin: the corner it grows from.
  function place(at, size, view, margin = MARGIN) {
    const { w, h } = size; const { vw, vh } = view;
    const room = vh - 2 * margin;
    const maxH = h > room ? room : 0;
    const hh = maxH || h;
    let left; let top; let ox = 'left'; let oy = 'top';
    if (at && at.anchor) {
      const a = at.anchor;
      left = a.left; if (left + w > vw - margin) { left = a.right - w; ox = 'right'; }
      top = a.bottom + GAP;
      if (top + hh > vh - margin) { const up = a.top - GAP - hh; if (up >= margin) { top = up; oy = 'bottom'; } else top = vh - margin - hh; }
    } else {
      const x = at ? at.x : 0; const y = at ? at.y : 0;
      left = x; if (left + w > vw - margin) { left = x - w; ox = 'right'; }
      top = y;
      if (top + hh > vh - margin) { const up = y - hh; if (up >= margin) { top = up; oy = 'bottom'; } else top = vh - margin - hh; }
    }
    left = Math.max(margin, Math.min(left, vw - margin - w));
    top = Math.max(margin, top);
    return { left: Math.round(left), top: Math.round(top), maxH, origin: ox + ' ' + oy };
  }

  // Where a submenu of `size` opens beside its item: over the parent's right edge, or its left edge when the right side
  // has no room; its first item level with the parent item; pushed up to stay in the window.
  function placeSub(panel, item, size, view, margin = MARGIN) {
    const { w, h } = size; const { vw, vh } = view;
    let left = panel.right - OVERLAP; let side = 'right';
    if (left + w > vw - margin) { left = panel.left - w + OVERLAP; side = 'left'; }
    left = Math.max(margin, left);
    const hh = Math.min(h, vh - 2 * margin);
    let top = item.top - PAD;
    if (top + hh > vh - margin) top = vh - margin - hh;
    top = Math.max(margin, top);
    return { left: Math.round(left), top: Math.round(top), side };
  }

  // every item that can be picked, submenus opened out: { ...item, path: 'Move to folder' } (path: where it lives)
  function flatten(items, trail = []) {
    const out = [];
    for (const it of items || []) {
      if (!pickable(it)) continue;
      if (it.sub) out.push(...flatten(it.sub, [...trail, it.label]));
      else out.push({ ...it, path: trail.join(' › ') });
    }
    return out;
  }

  // What typing in an open menu finds: the items whose words match, best first (the command palette's matching, so
  // "rnm" finds Rename), each with its path. Nothing typed: nothing.
  function filter(items, query, matchFn) {
    const q = String(query || '').trim(); if (!q) return [];
    const match = matchFn || (root.TMPaletteCore || (typeof require === 'function' ? require('./palette-core.js') : null)).match;
    const scored = [];
    flatten(items).forEach((leaf, i) => {
      const m = match(q, { title: leaf.label, sub: leaf.path || '' });
      if (m) scored.push({ leaf, score: m.score, at: m.at || [], i });
    });
    scored.sort((a, b) => b.score - a.score || a.i - b.i);
    return scored.map((s) => ({ ...s.leaf, score: s.score, at: s.at }));
  }

  const api = { pickable, step, edge, place, placeSub, flatten, filter, MARGIN, GAP, OVERLAP, PAD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMMenuCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
