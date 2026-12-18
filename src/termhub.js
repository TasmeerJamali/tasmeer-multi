// The terminal, the hub's side (Dec 19, 2026; ideas from Paradev and T3 Code): up to 4 terminals per chat, each a pipe-based shell
// (src/term.js) in the chat's folder, kept only while the app runs. The window's calls (each also in src/preload.js, src/net/multi.js
// and, for the phone, server/rpc.js):
//   term-open(key)  term-new(key)  term-buffer(key, id)  term-run(key, id, command)  term-input(key, id, text)  term-eof(key, id)
//   term-stop(key, id)  term-close(key, id, { force })  term-clear(key, id)  term-shell(name)
// Events to the window: term { key, id, from, lines, dropped, total, running, cwd, exit, last } (what changed in one terminal),
// term-status { key, count, running } (for the header button), term-show { key } (open the panel: the palette's action).
//
// Safety, on purpose:
//  - A terminal runs with your rights. It is started ONLY by these window calls: not by a chat's tool (src/mcp/tm-tools.cjs and the
//    bridge in the hub know nothing of it), not by a schedule, not by "act" (the palette's table only OPENS the panel).
//  - On a server (a phone), a terminal is refused unless the server's own settings file (server-settings.json in its data folder,
//    "terminal": true; `tasmeer-multi-server terminal on`) allows it. It is off by default.
//  - Commands and output are never logged, saved to prefs or written to any file: they live in memory here, for as long as the app runs.
const fs = require('fs');
const path = require('path');
const T = require('./term');
const core = require('./ui/term-core');

const MAX_TERMS = 4;
const FLUSH_MS = 60;

function serverTerminalOn(dataDir) {
  try { return JSON.parse(fs.readFileSync(path.join(dataDir, 'server-settings.json'), 'utf8')).terminal === true; } catch { return false; }
}

function createTermHub(d) {
  const chats = new Map();   // chat key -> { terms: [term], seq, history: [command] }
  const dirty = new Map();   // "key\0id" -> { key, term }
  let timer = null;
  const where = () => (d.where ? d.where() : 'desktop');
  const NEED_ON = 'Terminals are off on this server. They run with your rights on the computer the server is on, so you turn them on yourself: run "tasmeer-multi-server terminal on" there, then open the terminal again.';
  const allowed = () => (where() !== 'server' || serverTerminalOn(d.dataDir()) ? null : { error: NEED_ON, off: true });
  const shellKind = () => T.pickShell(d.pref ? d.pref('termShell') : '');

  const sessionOf = (key) => (typeof key === 'string' && key && key !== 'new' ? d.sessions().find((s) => s.key === key) : null) || null;
  const chatOf = (key, make) => { let c = chats.get(key); if (!c && make) { c = { terms: [], seq: 0, history: [] }; chats.set(key, c); } return c || null; };
  const meta = (t) => ({ id: t.id, title: t.title, cwd: t.cwd, running: t.running, exit: t.exit ? { code: t.exit.code, stopped: t.exit.stopped, problem: t.exit.problem } : null, last: t.last, shell: t.kind });
  const status = (key) => { const c = chats.get(key); const running = c ? c.terms.filter((t) => t.running).length : 0; return { key, count: c ? c.terms.length : 0, running }; };
  const pushStatus = (key) => d.send('term-status', status(key));

  function flushAll() {
    timer = null;
    const list = [...dirty.values()]; dirty.clear();
    for (const { key, term } of list) {
      if (!chats.has(key) || !chats.get(key).terms.includes(term)) continue;
      d.send('term', { key, id: term.id, ...term.buf.flush(), running: term.running, cwd: term.cwd, exit: term.exit ? { code: term.exit.code, stopped: term.exit.stopped, problem: term.exit.problem } : null, last: term.last });
    }
  }
  const touched = (key, term) => { dirty.set(key + '\0' + term.id, { key, term }); if (!timer) { timer = setTimeout(flushAll, FLUSH_MS); if (timer.unref) timer.unref(); } };
  // A command just started: its line and "running" go out at once. A quick one (Linux runs `node x.js` in under 60 ms) would
  // otherwise start and end inside one batch, and the window would never see it running (Dec 19, 2026).
  const flushNow = () => { if (timer) clearTimeout(timer); flushAll(); };

  function make(key) {
    const s = sessionOf(key); const c = chatOf(key, true);
    if (c.terms.length >= MAX_TERMS) return { error: `A chat can have ${MAX_TERMS} terminals at most. Close one first.` };
    if (!s || !s.cwd) return { error: 'This chat has no folder to open a terminal in.' };
    if (!fs.existsSync(s.cwd)) return { error: `The folder ${s.cwd} is gone, so a terminal cannot open there.` };
    c.seq += 1;
    const term = T.createTerm({ id: 't' + c.seq, cwd: s.cwd, kind: shellKind(), env: d.envFor ? d.envFor(s.cwd) || undefined : undefined,
      onChange: (t) => touched(key, t), onExit: () => pushStatus(key) });
    term.title = 'Terminal ' + c.seq; c.terms.push(term); pushStatus(key);
    return { term };
  }
  const find = (key, id) => { const c = chats.get(key); return c ? c.terms.find((t) => t.id === id) || null : null; };
  const snapshot = (key) => { const c = chatOf(key, true); return { ok: true, shell: shellKind(), shellName: T.shellName(shellKind()), shells: T.shellsFor().map((k) => ({ id: k, name: T.shellName(k) })), max: MAX_TERMS, terms: c.terms.map(meta), history: c.history, kept: 'Terminals are kept only while the app runs.' }; };

  function closeChat(key) { const c = chats.get(key); if (!c) return; for (const t of c.terms) t.killNow(); chats.delete(key); pushStatus(key); }
  function killAll() { for (const c of chats.values()) for (const t of c.terms) t.killNow(); }

  const h = d.handle;
  h('term-open', (_e, key, o) => { // o.create === false: only look (the window follows a chat switch without opening a shell for every chat)
    const no = allowed(); if (no) return no;
    if (!sessionOf(key)) return { error: 'Open a chat that has a folder first.' };
    const c = chatOf(key, true);
    if (!c.terms.length && !(o && o.create === false)) { const r = make(key); if (r.error) return { error: r.error }; }
    return snapshot(key);
  });
  h('term-new', (_e, key) => { const no = allowed(); if (no) return no; if (!sessionOf(key)) return { error: 'That chat is not here any more.' }; const r = make(key); return r.error ? { error: r.error } : { ok: true, term: meta(r.term) }; });
  h('term-buffer', (_e, key, id) => { const no = allowed(); if (no) return no; const t = find(key, id); if (!t) return { error: 'That terminal is closed.' }; return { ok: true, ...t.buf.full(), running: t.running, cwd: t.cwd, exit: t.exit ? { code: t.exit.code, stopped: t.exit.stopped } : null }; });
  h('term-run', (_e, key, id, command) => {
    const no = allowed(); if (no) return no;
    const t = find(key, id); if (!t) return { error: 'That terminal is closed.' };
    const r = t.run(command);
    if (r.ok) { const c = chats.get(key); c.history = core.pushHistory(c.history, command); pushStatus(key); touched(key, t); flushNow(); return { ok: true, history: c.history }; }
    return r;
  });
  h('term-input', (_e, key, id, text) => { const no = allowed(); if (no) return no; const t = find(key, id); return t ? t.input(text) : { error: 'That terminal is closed.' }; });
  h('term-eof', (_e, key, id) => { const no = allowed(); if (no) return no; const t = find(key, id); return t ? t.endInput() : { error: 'That terminal is closed.' }; });
  h('term-stop', (_e, key, id) => { const no = allowed(); if (no) return no; const t = find(key, id); if (!t) return { error: 'That terminal is closed.' }; return { ok: true, stopped: t.stop() }; });
  h('term-clear', (_e, key, id) => { const no = allowed(); if (no) return no; const t = find(key, id); if (!t) return { error: 'That terminal is closed.' }; t.clear(); return { ok: true }; });
  h('term-close', (_e, key, id, o) => {
    const no = allowed(); if (no) return no;
    const c = chats.get(key); const t = find(key, id); if (!t) return { ok: true };
    if (t.running && !(o && o.force)) return { needsConfirm: true, message: `"${t.last.split('\n')[0].slice(0, 80)}" is still running. Closing this terminal stops it.` };
    t.killNow(); c.terms = c.terms.filter((x) => x !== t); pushStatus(key); return { ok: true };
  });
  h('term-shell', (_e, name) => { const ok = T.shellsFor().includes(String(name)); if (!ok) return { error: 'That shell is not available here.' }; if (d.setPref) d.setPref('termShell', String(name)); return { ok: true, shell: shellKind() }; });

  return { available: () => !allowed(), status, closeChat, killAll, runningCount: () => [...chats.values()].reduce((n, c) => n + c.terms.filter((t) => t.running).length, 0), onOpen: (key) => { if (chats.has(key)) pushStatus(key); }, _chats: chats };
}

module.exports = { createTermHub, serverTerminalOn, MAX_TERMS };
