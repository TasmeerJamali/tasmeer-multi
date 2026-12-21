// The details card's pure parts (Dec 21, 2026; DESIGN.md "The clean layout"): which rows the card shows for a chat, the helpers
// at work (from what the conversation already knows: run_agent's helpers and the background agents), and the small words
// (elapsed time, "+12 -3", the branch line). No window, no files: src/ui/details.js draws, the tests require() this.
(function (root) {
  // "19s", "2m 05s", "1h 04m": the same shape as the run clock in the conversation, a little shorter
  function clock(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm ' + String(s % 60).padStart(2, '0') + 's';
    return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  }
  const num = (n) => (n != null && n !== '' && Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : null);
  // "+12 -3" when both numbers are known (a number the hub did not send is null, not 0); '' otherwise
  function diffWords(add, del) {
    const a = num(add); const d = num(del);
    return a == null || d == null ? '' : `+${a} -${d}`;
  }
  // the engine of a helper from its label: run_agent names them "GPT 2/3" or "Gemini 1/2"; anything else is Claude's own
  function engineOfHelper(who) {
    const w = String(who || '');
    if (/^(gpt|codex)/i.test(w)) return 'codex';
    if (/^gemini/i.test(w)) return 'antigravity';
    return 'claude';
  }
  // The helpers at work now. live: the run's live record ({ helpers: [{ who, task, done, error }], running: [{ name, at }], startedAt });
  // agents: { running: [{ id, desc, startedAt }], quiet: [{ id, desc, quietSince, startedAt }] } (src/agents.js, classify). Done ones are not listed.
  function helpersAtWork(live, agents, now) {
    const out = [];
    const l = live || {};
    const hs = (l.helpers || []).filter((h) => h && !h.done);
    const step = (l.running || []).find((r) => r && /run_agent/.test(String(r.name || '')));
    const since = (step && step.at) || l.startedAt || now;
    hs.forEach((h, i) => out.push({ id: 'h' + i + ':' + (h.who || ''), engine: engineOfHelper(h.who), name: String(h.task || h.who || 'Helper'), who: String(h.who || ''), since, state: 'working' }));
    const a = agents || {};
    for (const x of a.running || []) out.push({ id: 'a:' + x.id, engine: 'claude', name: String(x.desc || 'Helper agent'), who: 'Helper agent', since: x.startedAt || now, state: 'working' });
    for (const x of a.quiet || []) out.push({ id: 'a:' + x.id, engine: 'claude', name: String(x.desc || 'Helper agent'), who: 'Helper agent', since: x.startedAt || x.quietSince || now, state: 'quiet' });
    return out;
  }
  // "tm/fix-the-login-bug-3f2a91" and what the row says about it
  function treeLine(wt) {
    if (!wt || !wt.branch) return null;
    return { branch: String(wt.branch), gone: !!wt.gone, aside: wt.gone ? 'folder removed' : '' };
  }
  // Which rows show. s: { isNew, dot, folder (the chat has a folder), canReveal, hasModel, wt, changes, terminal, side, helpers (count) }
  // Always an object of booleans keyed by the row's name, so the card and its tests agree.
  function rowsFor(s) {
    s = s || {};
    return {
      folder: !!s.folder && !s.dot,
      history: !!s.canReveal && !s.isNew && !s.dot,
      model: !s.isNew,
      tree: !!(s.wt && s.wt.branch),
      changes: !!s.changes,
      terminal: !!s.terminal,
      side: !!s.side,
      helpers: (s.helpers || 0) > 0,
    };
  }
  const api = { clock, diffWords, engineOfHelper, helpersAtWork, treeLine, rowsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMDetailsCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
