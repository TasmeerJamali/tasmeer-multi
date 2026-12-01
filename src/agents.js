// Which helper agents a chat has working (Dec 1, 2026). Claude Code starts helper agents with the Agent tool (in the
// background unless told otherwise, so most are) and wakes one again with SendMessage. History keeps what the chat
// file says about them: the call (item.agent), its result (a role 'model' item with .agentResult: status, agentId,
// error) and the task notification that ends a run (toolUseId, taskId = the agent's id, status). This works out from
// those items who is running now, who has gone quiet and who finished lately. Pure: items, a clock and what main.js
// could see (liveness) in, lists out, so it is tested without a window.
(function (root) {
  const KEEP_MS = 60e3;         // a finished agent stays in the strip for a minute, then it fades out
  const QUIET_MS = 20 * 60e3;   // an agent with no notice whose log has not grown for this long is "quiet", not running
  const GRACE_MS = 60e3;        // a call this young may not have written its log yet
  const DROP_MS = 12 * 3600e3;  // a quiet agent nobody heard from for this long is not shown any more
  const time = (t) => { const n = t ? new Date(t).getTime() : NaN; return Number.isFinite(n) ? n : null; };
  const STATUS = { completed: 'done', done: 'done', failed: 'failed', error: 'failed', stopped: 'stopped', killed: 'stopped', cancelled: 'stopped' };

  // The chat's agents as the file tells it, oldest call first. The part that costs, so it is kept per items array
  // (and redone only when the array grew); `now` and liveness are applied after, in classify.
  const scans = new WeakMap();
  function scan(items) {
    items = items || [];
    const last = items[items.length - 1]; const c = scans.get(items);
    if (c && c.len === items.length && c.last === last) return c.recs;
    const byCall = new Map(); const byAgent = new Map(); const byName = new Map(); const sends = new Map(); const recs = [];
    const find = (to) => byAgent.get(to) || byName.get(to) || null;
    for (const it of items) {
      if (!it) continue;
      if (it.role === 'tool' && it.agent && it.id) {
        if (it.agent.send) { // SendMessage: wakes a known agent; never a row of its own
          const a = find(it.agent.to); if (a) { sends.set(it.id, { a, prev: { state: a.state, endedAt: a.endedAt, startedAt: a.startedAt } }); a.state = 'running'; a.endedAt = null; a.startedAt = time(it.ts) || a.startedAt; }
        } else {
          const a = { id: it.id, desc: it.agent.desc || 'Helper agent', type: it.agent.type || '', agentId: '', state: 'running', startedAt: time(it.ts), endedAt: null };
          recs.push(a); byCall.set(it.id, a); if (it.agent.name) byName.set(it.agent.name, a);
        }
      } else if (it.role === 'model' && it.agentResult) {
        const r = it.agentResult; const a = byCall.get(r.toolUseId); const s = sends.get(r.toolUseId);
        if (s) { if (r.error) Object.assign(s.a, s.prev); continue; } // a wake that failed to start changes nothing
        if (!a) continue;
        if (r.agentId) { a.agentId = r.agentId; byAgent.set(r.agentId, a); }
        if (r.error) { a.state = 'failed'; a.endedAt = time(it.ts); }
        else if (r.status !== 'async_launched') { a.state = 'done'; a.endedAt = time(it.ts); } // a foreground agent: its result is its end
      } else if (it.role === 'note' && it.task) {
        const a = (it.toolUseId && byCall.get(it.toolUseId)) || (it.taskId && byAgent.get(it.taskId)); if (!a) continue; // a command's notice, or an agent older than what is loaded
        a.state = STATUS[String(it.status || '').toLowerCase()] || 'done'; a.endedAt = time(it.ts);
      }
    }
    scans.set(items, { len: items.length, last, recs });
    return recs;
  }
  // liveness (optional): { procAlive, files: { agentId: mtimeMs | null } } as main.js saw it.
  // Returns { running, quiet, finished }; each { id, agentId, desc, type, state, startedAt, endedAt, quietSince }.
  function classify(recs, now = Date.now(), opts = {}) {
    const keep = opts.keepMs == null ? KEEP_MS : opts.keepMs; const quietMs = opts.quietMs == null ? QUIET_MS : opts.quietMs; const lv = opts.liveness || null;
    const running = []; const quiet = []; const finished = [];
    for (const r of recs) {
      if (r.state !== 'running') { if (r.endedAt == null || now - r.endedAt <= keep) finished.push({ ...r }); continue; }
      const mt = lv && lv.files && lv.files[r.agentId] != null ? lv.files[r.agentId] : null;
      const seen = mt != null ? mt : lv ? null : r.startedAt; // without liveness, the call itself is the last sign of life
      const alive = (lv && lv.procAlive) || (seen != null && now - seen <= quietMs) || (r.startedAt != null && now - r.startedAt <= GRACE_MS);
      if (alive) { running.push({ ...r }); continue; }
      const since = seen != null ? seen : r.startedAt;
      if (since != null && now - since > (opts.dropMs == null ? DROP_MS : opts.dropMs)) continue;
      quiet.push({ ...r, state: 'quiet', quietSince: since });
    }
    return { running, quiet, finished };
  }
  const trackAgents = (items, now, opts) => classify(scan(items), now, opts);
  const api = { trackAgents, scan, classify, KEEP_MS, QUIET_MS, DROP_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Agents = api;
})(typeof window !== 'undefined' ? window : globalThis);
