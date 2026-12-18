// The terminal's pure parts (Dec 19, 2026): turning a stream of text with ANSI codes into lines of coloured spans, the
// capped line buffer, command history, and the fenced block "Send to chat" builds. No window, no files, no processes:
// the hub (src/term.js) and the window (src/ui/terminal.js) both use it, and the tests require() it.
//
// What a pipe can show (there is no PTY here): colours and bold (SGR), a carriage return that rewrites the line (progress
// bars), erase-in-line, backspace and tabs. Anything that moves the cursor over the screen (full-screen programs) is dropped.
(function (root) {
  const MAX_LINES = 5000; // the last 5,000 lines are kept
  const MAX_COLS = 8000;  // a longer line is split here, so one huge line (minified output) cannot fill the memory
  const HISTORY_MAX = 200;

  // ---------- styles ----------
  // A style is { fg, bg, b, d, i, u, v }: fg and bg are 0-15 (the 16 terminal colours) or '#rrggbb'; b bold, d dim, i italic, u underline,
  // v inverse. null / false means "the default".
  const PLAIN = Object.freeze({ fg: null, bg: null, b: false, d: false, i: false, u: false, v: false });
  const keyOf = (s) => `${s.fg == null ? '' : s.fg}|${s.bg == null ? '' : s.bg}|${s.b ? 'b' : ''}${s.d ? 'd' : ''}${s.i ? 'i' : ''}${s.u ? 'u' : ''}${s.v ? 'v' : ''}`;
  const hex2 = (n) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, '0');
  function color256(n) {
    if (n < 16) return n;
    if (n < 232) { const c = n - 16; const l = [0, 95, 135, 175, 215, 255]; return '#' + hex2(l[Math.floor(c / 36)]) + hex2(l[Math.floor(c / 6) % 6]) + hex2(l[c % 6]); }
    const g = 8 + (n - 232) * 10; return '#' + hex2(g) + hex2(g) + hex2(g);
  }
  // One SGR sequence ("1;31", "38;5;208", "0") applied to a style: the new style.
  function applySgr(style, params) {
    const s = { ...style };
    const p = String(params === '' ? '0' : params).split(/[;:]/).map((x) => (x === '' ? 0 : Number(x)));
    for (let i = 0; i < p.length; i += 1) {
      const c = p[i];
      if (c === 0) Object.assign(s, PLAIN);
      else if (c === 1) { s.b = true; } else if (c === 2) { s.d = true; } else if (c === 3) { s.i = true; } else if (c === 4) { s.u = true; } else if (c === 7) { s.v = true; }
      else if (c === 22) { s.b = false; s.d = false; } else if (c === 23) { s.i = false; } else if (c === 24) { s.u = false; } else if (c === 27) { s.v = false; }
      else if (c >= 30 && c <= 37) s.fg = c - 30; else if (c === 39) s.fg = null; else if (c >= 40 && c <= 47) s.bg = c - 40; else if (c === 49) s.bg = null;
      else if (c >= 90 && c <= 97) s.fg = c - 90 + 8; else if (c >= 100 && c <= 107) s.bg = c - 100 + 8;
      else if (c === 38 || c === 48) {
        const key = c === 38 ? 'fg' : 'bg';
        if (p[i + 1] === 5 && Number.isFinite(p[i + 2])) { s[key] = color256(p[i + 2]); i += 2; }
        else if (p[i + 1] === 2) { // 38;2;r;g;b, or 38:2::r:g:b (an empty colour-space slot became a 0 here)
          const off = String(params).includes(':') && p.length - i >= 6 ? 3 : 2;
          const rgb = p.slice(i + off, i + off + 3);
          if (rgb.length === 3 && rgb.every(Number.isFinite)) s[key] = '#' + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]);
          i += off + 2;
        }
      }
    }
    return s;
  }

  // ---------- the line buffer ----------
  // write(text) any number of times (a chunk may end in the middle of an escape sequence: it is kept for the next one). Lines are lists
  // of spans { t, fg, bg, b, d, i, u, v }. A line being written is the last one until its newline comes.
  function createBuffer({ maxLines = MAX_LINES, maxCols = MAX_COLS } = {}) {
    let lines = [];          // finished lines (spans), oldest first
    let dropped = 0;         // how many older lines were thrown away (the cap)
    let chars = []; let sty = []; let col = 0; // the line being written: one char and one style number per cell
    const styles = [PLAIN]; const styleNo = new Map([[keyOf(PLAIN), 0]]); let cur = PLAIN; let curNo = 0;
    let pend = '';           // an escape sequence cut off at the end of the last chunk
    let dirty = 0;           // the lowest absolute line number changed since the last flush()
    let wrapped = false;
    const no = (s) => { const k = keyOf(s); let n = styleNo.get(k); if (n === undefined) { n = styles.length; styles.push(s); styleNo.set(k, n); } return n; };
    const abs = () => dropped + lines.length; // the absolute number of the line being written
    const touch = (n) => { if (n < dirty) dirty = n; };
    function spansOf(cs, ss) {
      const out = []; let t = ''; let last = -1;
      for (let i = 0; i < cs.length; i += 1) {
        const n = ss[i] === undefined ? 0 : ss[i];
        if (n !== last && t) { out.push(mk(t, last)); t = ''; }
        last = n; t += cs[i] === undefined ? ' ' : cs[i];
      }
      if (t) out.push(mk(t, last));
      return out;
    }
    function mk(t, n) { const s = styles[n]; const o = { t }; if (s.fg != null) o.fg = s.fg; if (s.bg != null) o.bg = s.bg; if (s.b) o.b = 1; if (s.d) o.d = 1; if (s.i) o.i = 1; if (s.u) o.u = 1; if (s.v) o.v = 1; return o; }
    function commit() {
      touch(abs()); const spans = spansOf(chars, sty); if (wrapped) spans.wrap = true;
      lines.push(spans); chars = []; sty = []; col = 0; wrapped = false;
      while (lines.length > maxLines) { lines.shift(); dropped += 1; }
      if (dirty < dropped) dirty = dropped;
    }
    function put(ch) {
      if (col >= maxCols) { commit(); wrapped = true; }
      if (!chars.length && lines.length >= maxLines) { lines.shift(); dropped += 1; if (dirty < dropped) dirty = dropped; } // the line being written counts toward the cap
      touch(abs()); chars[col] = ch; sty[col] = curNo; col += 1;
    }
    function csi(params, fin) {
      const n = Number(params.split(/[;:]/)[0]) || 0;
      if (fin === 'm') { cur = applySgr(cur, params); curNo = no(cur); }
      else if (fin === 'K') { // erase in line
        touch(abs());
        if (n === 0) { chars.length = Math.min(chars.length, col); sty.length = chars.length; }
        else if (n === 1) { for (let i = 0; i < col && i < chars.length; i += 1) { chars[i] = ' '; sty[i] = 0; } }
        else { chars = []; sty = []; }
      } else if (fin === 'G') { col = Math.max(0, Math.min(maxCols - 1, (n || 1) - 1)); }
      else if (fin === 'C') { col = Math.min(maxCols - 1, col + (n || 1)); }
      else if (fin === 'D') { col = Math.max(0, col - (n || 1)); }
      else if (fin === 'J' && (n === 2 || n === 3)) { /* clear the screen: a pipe has no screen, the lines stay */ }
      // every other sequence (cursor up/down, positions, modes, titles) is dropped: there is no screen to move on
    }
    function write(text) {
      text = pend + String(text); pend = '';
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i]; const c = text.charCodeAt(i);
        if (c === 0x1b) { // ESC
          if (i + 1 >= text.length) { pend = text.slice(i); break; }
          const nx = text[i + 1];
          if (nx === '[') { // CSI: parameters 0x30-0x3f, intermediates 0x20-0x2f, final 0x40-0x7e
            let j = i + 2; while (j < text.length && /[ -?]/.test(text[j])) j += 1;
            if (j >= text.length) { pend = text.slice(i); break; }
            csi(text.slice(i + 2, j).replace(/[^\d;:]/g, ''), text[j]); i = j; continue;
          }
          if (nx === ']') { // OSC: up to BEL or ESC \
            let j = i + 2; let end = -1;
            for (; j < text.length; j += 1) { if (text[j] === '\u0007') { end = j; break; } if (text[j] === '\u001b' && text[j + 1] === '\\') { end = j + 1; break; } if (text[j] === '\u001b' && j + 1 >= text.length) break; }
            if (end < 0) { if (text.length - i > 4096) { i = text.length; break; } pend = text.slice(i); break; }
            i = end; continue;
          }
          i += 1; continue; // ESC and one more character (ESC c, ESC 7 ...)
        }
        if (ch === '\n') { commit(); touch(abs()); continue; }
        if (ch === '\r') { col = 0; continue; }
        if (ch === '\b') { if (col > 0) col -= 1; continue; }
        if (ch === '\t') { const to = col + (8 - (col % 8)); while (col < to) put(' '); continue; }
        if (c < 0x20 || c === 0x7f) continue; // bell and the other control characters
        put(ch);
      }
    }
    const all = () => { const out = lines.slice(); if (chars.length) { const l = spansOf(chars, sty); if (wrapped) l.wrap = true; out.push(l); } return out; };
    // The lines changed since the last flush(): { from, lines, dropped, total } (absolute numbers; the lines from `from` on, the line
    // being written included). The window applies it with applyDelta().
    function flush() {
      const a = all(); const total = dropped + a.length; const from = Math.max(dirty, dropped);
      dirty = Infinity;
      return { from: Math.min(from, total), lines: a.slice(Math.max(0, from - dropped)), dropped, total };
    }
    function full() { const a = all(); dirty = Infinity; return { from: dropped, lines: a, dropped, total: dropped + a.length }; }
    // Plain text of lines from..to-1 (absolute numbers), one per line, with trailing spaces cut.
    function text(from, to) { const a = all(); const s = Math.max(0, (from == null ? dropped : from) - dropped); const e = to == null ? a.length : Math.max(0, to - dropped); return a.slice(s, e).map(plainOf).join('\n'); }
    function clear() { lines = []; chars = []; sty = []; col = 0; dropped = 0; dirty = 0; pend = ''; cur = PLAIN; curNo = 0; wrapped = false; }
    return { write, flush, full, text, clear, lines: all, get dropped() { return dropped; }, get total() { return dropped + all().length; } };
  }
  const plainOf = (spans) => spans.map((s) => s.t).join('').replace(/\s+$/, '');

  // The window's copy of a buffer: applyDelta({ base, lines }, delta) -> the same object, updated. `base` is the absolute number of lines[0].
  function applyDelta(state, d, max = MAX_LINES + 50) {
    if (!state.lines) { state.lines = []; state.base = 0; }
    if (d.dropped > state.base) { state.lines.splice(0, d.dropped - state.base); state.base = d.dropped; }
    const at = Math.max(d.from, state.base) - state.base;
    state.lines.length = Math.min(state.lines.length, at);
    for (const l of d.lines) state.lines.push(l);
    if (state.lines.length > max) { const cut = state.lines.length - max; state.lines.splice(0, cut); state.base += cut; }
    state.dropped = d.dropped; state.total = d.total;
    return state;
  }
  // One line of text -> its spans (a helper for tests and for small notes).
  function parseAnsi(text) { const b = createBuffer(); b.write(String(text)); return b.lines()[0] || []; }

  // ---------- Send to chat ----------
  // The text as a fenced block. The fence is longer than any run of backticks inside, so output that holds code fences cannot end it early.
  function fence(text, { cmd = '' } = {}) {
    const body = String(text == null ? '' : text).replace(/\s+$/, '');
    let n = 3; for (const m of body.matchAll(/`+/g)) if (m[0].length >= n) n = m[0].length + 1;
    const f = '`'.repeat(n);
    return (cmd ? `Output of \`${String(cmd).replace(/[`\r\n]+/g, ' ').slice(0, 200)}\`:\n` : '') + `${f}\n${body}\n${f}`;
  }
  // The message box's text with the block put in: after what is there, with a blank line between.
  const addToDraft = (draft, block) => { const d = String(draft || '').replace(/\s+$/, ''); return d ? `${d}\n\n${block}\n` : `${block}\n`; };

  // ---------- history ----------
  // The list of commands, newest last: no empty ones, no same one twice in a row, at most HISTORY_MAX.
  function pushHistory(list, cmd) {
    const c = String(cmd || '').replace(/\s+$/, ''); const out = (list || []).slice();
    if (!c.trim() || out[out.length - 1] === c) return out;
    out.push(c); while (out.length > HISTORY_MAX) out.shift();
    return out;
  }
  // Up (-1) and down (+1) in the history. `idx` is where you are (list.length = the line being typed, kept as `draft`).
  function stepHistory(list, idx, dir, draft) {
    const n = list.length; let i = Number.isInteger(idx) ? idx : n;
    if (dir < 0) { if (!n || i <= 0) return { idx: Math.min(i, n), text: i >= n ? draft : list[i], moved: false }; i -= 1; return { idx: i, text: list[i], moved: true }; }
    if (i >= n) return { idx: n, text: draft, moved: false };
    i += 1; return { idx: i, text: i >= n ? draft : list[i], moved: true };
  }

  const api = { createBuffer, applyDelta, parseAnsi, applySgr, fence, addToDraft, pushHistory, stepHistory, plainOf, MAX_LINES, MAX_COLS, HISTORY_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMTermCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
