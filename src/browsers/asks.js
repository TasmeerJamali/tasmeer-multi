// The app's own asks to the user (Dec 2, 2026): may this chat use a new site (kind 'site'), and later may it run
// JavaScript (kind 'js'). One is shown at a time; an ask for a site that is already waiting shares that one's answer;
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
    const same = req.site ? waiting.find((w) => w.ask.kind === req.kind && w.ask.site === req.site) : null;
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

module.exports = { createAskQueue, TIMEOUT_MS };
