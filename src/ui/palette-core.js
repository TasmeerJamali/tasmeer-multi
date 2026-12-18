// The command palette's matching and ranking (Dec 18, 2026). Pure: no window, no files. The window loads it as a script
// (window.TMPaletteCore); the tests require() it.
// An item is { id, kind: 'chat' | 'folder' | 'action', title, sub?, words?, keys? }. `words` are extra things to find it by
// ("archive" finds "Archive this chat"; "dark" finds "Switch theme"). `usage` is { [id]: { n, at } }: how many times and when.
(function (root) {
  const isWordStart = (t, i) => i === 0 || /[^a-z0-9]/i.test(t[i - 1]) || (/[a-z]/.test(t[i - 1]) && /[A-Z]/.test(t[i]));

  // How well `q` (one word) matches `text`: { score, at: [positions] } or null. Letters must appear in order. Starting at a
  // word, running together, and being near the front all score higher; a whole-word or prefix match beats a scattered one.
  function fuzzy(q, text) {
    q = String(q || '').toLowerCase(); const t = String(text || ''); const low = t.toLowerCase();
    if (!q) return { score: 0, at: [] };
    if (q.length > low.length) return null;
    const whole = low.indexOf(q);
    if (whole >= 0) { // the letters together: the best case
      let s = 60 + q.length * 4 - Math.min(whole, 30);
      if (isWordStart(t, whole)) s += 40; if (whole === 0) s += 30; if (low === q) s += 60;
      return { score: s, at: Array.from({ length: q.length }, (_, i) => whole + i), whole: true };
    }
    // in order but apart: take the first start that works, preferring word starts, and keep it greedy and tidy
    let best = null;
    for (let st = 0; st < low.length; st += 1) {
      if (low[st] !== q[0]) continue;
      if (best && !isWordStart(t, st)) continue; // later starts only count at a word start
      const at = [st]; let p = st + 1; let ok = true;
      for (let i = 1; i < q.length; i += 1) {
        let j = -1;
        for (let x = p; x < low.length; x += 1) { if (low[x] === q[i] && (x === p || isWordStart(t, x))) { j = x; break; } } // next to the last, or at a word start
        if (j < 0) j = low.indexOf(q[i], p);
        if (j < 0) { ok = false; break; }
        at.push(j); p = j + 1;
      }
      if (!ok) continue;
      let s = 20; let run = 0;
      for (let i = 0; i < at.length; i += 1) {
        if (isWordStart(t, at[i])) s += 12;
        if (i && at[i] === at[i - 1] + 1) { run += 1; s += 6 + run; } else { run = 0; s -= Math.min(10, i ? at[i] - at[i - 1] - 1 : 0); }
      }
      s -= Math.min(at[0], 20);
      if (!best || s > best.score) best = { score: s, at };
    }
    return best;
  }

  // every word of the query must match (the text, or its extra words); the score adds up, the title counts most
  function match(query, item) {
    const words = String(query || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return { score: 0, at: [] };
    let total = 0; const at = new Set(); let strong = true; // strong: every word's letters sit together somewhere
    for (const w of words) {
      const a = fuzzy(w, item.title);
      const lw = w.toLowerCase(); // the extra words and the line under a title only count when the letters sit together: a loose match there finds nonsense
      const b = item.words && item.words.toLowerCase().includes(lw) ? fuzzy(w, item.words) : null;
      const c = item.sub && item.sub.toLowerCase().includes(lw) ? fuzzy(w, item.sub) : null;
      let s = -Infinity;
      if (a) { s = a.score; for (const i of a.at) at.add(i); if (!a.whole) strong = false; }
      if (b && b.score * 0.6 > s) { s = b.score * 0.6; strong = true; }
      if (c && c.score * 0.35 > s) { s = c.score * 0.35; strong = true; }
      if (s === -Infinity) return null;
      total += s;
    }
    return { score: total / words.length + (words.length > 1 ? words.length * 4 : 0), at: [...at].sort((x, y) => x - y), strong };
  }

  // how much a person uses it: more uses and a recent use both count, and a use fades over about two weeks
  function frecency(u, now) {
    if (!u || !u.n) return 0;
    const days = Math.max(0, (now - (u.at || 0)) / 86400e3);
    return Math.min(40, Math.log2(u.n + 1) * 6) * Math.exp(-days / 14) + (days < 1 / 24 ? 12 : days < 1 ? 6 : 0);
  }
  const KIND_ORDER = { action: 0, chat: 1, folder: 2 };

  // The list to show. With nothing typed: what you use most and most recently first, then the rest (actions, chats by the
  // order they were given in, folders). With a query: the best matches first, and use breaks near ties (it adds at most 15
  // points, so a clearly better match is never pushed down by habit). `limit` caps the list; `total` says how many matched.
  function rank(items, query, usage = {}, now = Date.now(), limit = 80) {
    const q = String(query || '').trim();
    const rows = [];
    items.forEach((it, order) => {
      const f = frecency(usage[it.id], now);
      if (!q) { rows.push({ it, order, score: f, at: [], f }); return; }
      const m = match(q, it); if (!m) return;
      rows.push({ it, order, score: m.score + Math.min(15, f / 2), at: m.at, f, strong: m.strong });
    });
    // letters that only appear scattered ("sched" in "Status checks: no job dropped") are shown only when nothing matches with its letters together
    if (q && rows.some((r) => r.strong)) for (let i = rows.length - 1; i >= 0; i -= 1) if (!rows[i].strong) rows.splice(i, 1);
    rows.sort((a, b) => (b.score - a.score) || ((KIND_ORDER[a.it.kind] || 0) - (KIND_ORDER[b.it.kind] || 0)) || (a.order - b.order));
    return { list: rows.slice(0, limit).map((r) => ({ ...r.it, at: r.at, used: r.f > 0 })), total: rows.length };
  }
  // one use more of `id`; keeps the table small (the 200 most recent)
  function bump(usage, id, now = Date.now()) {
    const out = { ...(usage || {}) }; const u = out[id] || { n: 0, at: 0 };
    out[id] = { n: Math.min(u.n + 1, 1000), at: now };
    const ids = Object.keys(out); if (ids.length > 200) for (const k of ids.sort((a, b) => out[a].at - out[b].at).slice(0, ids.length - 200)) delete out[k];
    return out;
  }

  const api = { fuzzy, match, frecency, rank, bump };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMPaletteCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
