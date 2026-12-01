// Bookkeeping for each chat's live Claude process while it outlives its turns (Dec 2, 2026).
// A record per process: { key, origKey, entry, handle, token, mcpFile, settings, bg, tasks }. `key` is the
// chat's key and changes once a new chat is named (adopt); `origKey` is the one it started with.
function createProcs() {
  const recs = new Map(); // handle -> record
  const blocked = new Set(); // chat keys whose next message waits for their live process to end
  const up = (r) => { try { return !!(r.handle && r.handle.alive && r.handle.alive()); } catch { return false; } };
  const api = {
    add(rec) { rec.origKey = rec.origKey || rec.key; rec.bg = rec.bg || []; rec.tasks = rec.tasks || new Map(); recs.set(rec.handle, rec); return rec; },
    of(handle) { return recs.get(handle) || null; },
    all() { return [...recs.values()]; },
    forKey(key) { return [...recs.values()].filter((r) => r.key === key); },
    // a new chat got its real key
    adopt(from, to) {
      for (const r of recs.values()) if (r.key === from) r.key = to;
      if (blocked.delete(from)) blocked.add(to);
    },
    block(key) { blocked.add(key); },
    unblock(key) { blocked.delete(key); },
    // blocked only while a live process of that chat exists: a stale block never holds a queue
    isBlocked(key) {
      if (!blocked.has(key)) return false;
      if (api.forKey(key).some(up)) return true;
      blocked.delete(key); return false;
    },
    agentsOf(key) { let n = 0; for (const r of recs.values()) if (r.key === key && up(r)) n += r.bg.filter((t) => t.type === 'local_agent').length; return n; },
    helpersOf(key) { let n = 0; for (const r of recs.values()) if (r.key === key && up(r)) n += r.bg.length; return n; },
    busy() { for (const r of recs.values()) if (r.bg.length && up(r)) return true; return false; },
    setBg(rec, tasks) {
      rec.bg = tasks || [];
      for (const id of [...rec.tasks.keys()]) if (!rec.bg.some((t) => t.id === id)) rec.tasks.delete(id); // a finished task's activity goes with it
    },
    // what each helper of this chat is doing, over every live record of it
    liveOf(key) { const out = []; for (const r of recs.values()) if (r.key === key) for (const t of r.tasks.values()) out.push(t); return out; },
    setTask(rec, ev) { const { kind, ...rest } = ev; rec.tasks.set(ev.id, { ...(rec.tasks.get(ev.id) || {}), ...rest }); },
    // the process ended: forget it and free its chat's queue
    exit(rec) {
      recs.delete(rec.handle); rec.bg = []; rec.tasks.clear();
      for (const k of new Set([rec.key, rec.origKey])) if (!api.forKey(k).length) blocked.delete(k);
      return rec;
    },
    // Put the next message into a live process: false when it cannot take it (the caller starts a new process).
    tryNext(handle, text, listener) {
      try { return !!(handle && typeof handle.next === 'function' && handle.next(text, listener)); } catch { return false; }
    },
  };
  return api;
}
module.exports = { createProcs };
