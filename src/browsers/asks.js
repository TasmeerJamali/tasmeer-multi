// The app's own asks to the user (Dec 2, 2026): may this chat use a new site (kind 'site'), and later may it run
// JavaScript (kind 'js'). One is shown at a time; an ask for a site that is already waiting on the same browser shares that one's answer (a JavaScript ask never does);
// no answer in 10 minutes is a no. show(ask) puts the card in the window, clear(ask) takes it away.
const TIMEOUT_MS = 600000;
let counter = 0;

function createAskQueue({ show, clear, timeoutMs = TIMEOUT_MS }) {
  const waiting = []; // { ask, resolvers: [], timer }; the first is the one on screen
  let current = null;
  const finish = (item, answer) => {
    clearTimeout(item.timer);
    const i = waiting.indexOf(item); if (i >= 0) waiting.splice(i, 1);
    if (current === item) { current = null; try { clear(item.ask); } catch { /* the window is gone */ } }
    for (const r of item.resolvers) r(answer);
    next();
  };
  function next() {
    if (current || !waiting.length) return;
    current = waiting[0];
    const item = current;
    item.timer = setTimeout(() => finish(item, { answer: 'deny', reason: 'no answer' }), timeoutMs);
    try { show(item.ask); } catch { /* the window is gone; the timer answers */ }
  }
  function ask(req) {
    // only a site ask shares an answer, and only on the same browser; a JavaScript ask always has its own card (its code differs)
    const same = req.kind === 'site' && req.site ? waiting.find((w) => w.ask.kind === 'site' && w.ask.site === req.site && w.ask.rowId === req.rowId) : null;
    return new Promise((resolve) => {
      if (same) { same.resolvers.push(resolve); return; }
      waiting.push({ ask: { ...req, id: `ask-${++counter}` }, resolvers: [resolve], timer: null });
      next();
    });
  }
  function settle(id, answer) {
    const item = waiting.find((w) => w.ask.id === id);
    if (!item) return false;
    finish(item, answer);
    return true;
  }
  function cancelAll(answer) {
    for (const item of [...waiting]) {
      clearTimeout(item.timer);
      const i = waiting.indexOf(item); if (i >= 0) waiting.splice(i, 1);
      if (current === item) { current = null; try { clear(item.ask); } catch { /* gone */ } }
      for (const r of item.resolvers) r(answer);
    }
  }
  return { ask, settle, cancelAll };
}

// What the run's one ask slot shows (live.ask): a Claude ask (question, plan, permission) and the app's own ask (the
// queue's shown one) can both be waiting. A Claude ask is shown over an app ask; when it is answered or cancelled the app
// ask comes back, unless it was settled meanwhile. render(ask | null) puts the result in the window. Which is which is
// the slot's own bookkeeping, never a guess from an ask's id.
function createAskSlot({ render }) {
  let claude = null; let app = null; let last;
  const refresh = () => { const now = claude || app || null; if (now !== last) { last = now; render(now); } };
  return {
    claude(ask) { claude = ask; refresh(); },
    claudeDone(id) { if (claude && (id === undefined || claude.id === id)) { claude = null; refresh(); } },
    appShow(ask) { app = ask; refresh(); },
    appClear(ask) { if (app && app.id === ask.id) { app = null; refresh(); } },
    clearAll() { claude = null; app = null; refresh(); },
    current: () => claude || app || null,
    hasClaude: () => !!claude,
  };
}

module.exports = { createAskQueue, createAskSlot, TIMEOUT_MS };
