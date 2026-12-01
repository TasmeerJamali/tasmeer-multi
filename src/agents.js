// Which helper agents a chat has working (Dec 1, 2026). Claude starts agents in the background (the Agent tool with
// run_in_background, or SendMessage to wake one) and they outlive the turn: each ends with a task notification
// whose tool-use-id is the id of the call that started it. History keeps both (history.js: item.agent on the call,
// toolUseId and status on the notice), and this works out from the chat's items who is running now and who finished
// lately. Pure: items and a clock in, lists out, so it is tested without a window.
(function (root) {
  const KEEP_MS = 60e3;        // a finished agent stays in the strip for a minute, then it fades out
  const STALE_MS = 3 * 3600e3; // a start that never got a notice (a message to another session, a lost file) is dropped after 3 h
  const time = (t) => { const n = t ? new Date(t).getTime() : NaN; return Number.isFinite(n) ? n : null; };
  const STATUS = { completed: 'done', done: 'done', failed: 'failed', error: 'failed', stopped: 'stopped', killed: 'stopped', cancelled: 'stopped' };
  // items: the chat's items, oldest first. Returns { running, finished } (in the order they started):
  // { id, desc, type, to, send, state: 'running'|'done'|'failed'|'stopped', startedAt, endedAt }
  function trackAgents(items, now = Date.now(), opts = {}) {
    const keep = opts.keepMs == null ? KEEP_MS : opts.keepMs; const stale = opts.staleMs == null ? STALE_MS : opts.staleMs;
    const byId = new Map(); const order = [];
    for (const it of items || []) {
      if (it && it.role === 'tool' && it.agent && it.id) {
        if (!byId.has(it.id)) order.push(it.id);
        byId.set(it.id, { id: it.id, desc: it.agent.desc || 'Helper agent', type: it.agent.type || '', to: it.agent.to || '', send: !!it.agent.send, state: 'running', startedAt: time(it.ts), endedAt: null });
      } else if (it && it.role === 'note' && it.task && it.toolUseId) {
        const a = byId.get(it.toolUseId); if (!a) continue; // a notice for a command, or for a call older than what is loaded
        a.state = STATUS[String(it.status || '').toLowerCase()] || 'done'; a.endedAt = time(it.ts) || now;
      }
    }
    const running = []; const finished = [];
    for (const id of order) {
      const a = byId.get(id);
      if (a.state === 'running') { if (a.startedAt == null || now - a.startedAt <= stale) running.push(a); }
      else if (now - a.endedAt <= keep) finished.push(a);
    }
    return { running, finished };
  }
  const api = { trackAgents, KEEP_MS, STALE_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Agents = api;
})(typeof window !== 'undefined' ? window : globalThis);
