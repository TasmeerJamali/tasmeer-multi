// The sidebar's pure parts (Dec 21, 2026; DESIGN.md "The clean layout"): how many seat tokens the footer strip shows, and
// where a popover opens. No window: src/ui/sidebar.js draws with it and test/side-core.test.cjs requires it.
(function (root) {
  const GAP = 6;       // a popover sits 6 px from the button it opens from
  const MARGIN = 8;    // and keeps 8 px inside the window
  const TOKEN_W = 23;  // one 20 px seat token with its ring, overlapping its neighbour by 5 px
  const MORE_W = 28;   // the "+n" after the tokens
  const CAP = 6;       // never more than six tokens

  // The accounts the strip shows and how many it leaves out ("+n"). `width` is the room for the strip (px), or null when unknown.
  function stripSplit(list, width = null, cap = CAP) {
    const n = list.length;
    let max = Math.min(cap, n);
    if (width != null && width > 0) {
      const room = Math.floor((width - (n > max ? MORE_W : 0)) / TOKEN_W);
      if (room < max) { max = Math.max(1, Math.min(max, Math.floor((width - MORE_W) / TOKEN_W))); }
    }
    if (n === 0) max = 0;
    return { shown: list.slice(0, max), more: n - max };
  }

  // Where a popover goes. anchor: the button's rect {left, top, right, bottom}; size: {w, h} wanted; win: {w, h}.
  // where 'above' (a footer button: the popover grows upward from it) or 'below' (a search-row button); align 'left' or 'right'.
  // Returns CSS numbers: left, and top (below) or bottom (above), width and maxHeight (70% of the window at most).
  function place({ anchor, size, win, where = 'above', align = 'left' }) {
    const w = Math.min(size.w, win.w - 2 * MARGIN);
    let left = align === 'right' ? anchor.right - w : anchor.left;
    left = Math.max(MARGIN, Math.min(left, win.w - MARGIN - w));
    const cap = Math.floor(win.h * 0.7);
    if (where === 'below') {
      const top = anchor.bottom + GAP;
      return { left, top, width: w, maxHeight: Math.max(120, Math.min(cap, win.h - top - MARGIN)) };
    }
    const bottom = win.h - anchor.top + GAP;
    return { left, bottom, width: w, maxHeight: Math.max(120, Math.min(cap, anchor.top - GAP - MARGIN)) };
  }

  // a filter other than All is on: the filter button shows a dot
  const filterOn = (f) => !!f && f !== 'all';

  const api = { stripSplit, place, filterOn, GAP, MARGIN, TOKEN_W, MORE_W, CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMSideCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
