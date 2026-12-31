// One Codex turn through `codex app-server` (JSON-RPC, one message per line), one process per turn (Dec 31, 2026).
// Why not `codex exec`: a turn run that way cannot be joined, so "Send now" had to stop the reply, and the Persistent level
// (it works on, sleeps and wakes inside one long turn) was no use with nobody able to talk to it. Here a message is steered
// into the running turn (`turn/steer`), which also ends a sleep at once (seen on Codex 0.180.0).
// run() gives the engine's events and handle (src/engine.js, the comment above `run`), plus {kind:'rest', until} while it
// sleeps and {kind:'joins', on:false} when an older Codex means this run went through exec after all.
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { killTree, GROUP } = require('./kill-tree');

const startMs = () => Number(process.env.TM_CODEX_START_MS) || 30000; // the server answers `initialize` in about 0.6 s; this long with nothing and it is not going to
const BUSY = /already has an active writer|thread-store conflict/i;
const OLD = /unknown variant|method not found|unknown method|not implemented/i;
const NONE = /unrecognized subcommand|unexpected argument|invalid subcommand/i; // no `app-server` in this Codex
let off = false; // this start of the app: an older Codex that has no app server, or not these calls
let missed = 0; // starts in a row that came to nothing for another reason (a PC too busy to start it in time, too little memory): one says nothing about Codex, two do
const usable = () => !off;
const reset = () => { off = false; missed = 0; }; // tests
const didNotStart = () => { missed += 1; if (missed >= 2) off = true; };

// A new chat's file, made before the server is asked for it (Dec 31, 2026). A thread the app server starts itself is saved
// as a "vscode" chat, which ChatGPT's own app lists; chats started by this app are not shown there and that must not change
// by accident. A thread it only resumes keeps the source its first line names, so the file says what `codex exec` says.
// (Checked on 0.180.0: resumed, listed as exec, not in the list ChatGPT asks for.) Where Codex will not have the file (a newer one may want more in
// it), the chat is begun the official way: it can be joined all the same, and only then ChatGPT lists it too. Returns { id, file } or null.
function newChatFile(dir, cwd, version, provider = 'openai', now = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  const t = Date.now().toString(16).padStart(12, '0'); const r = crypto.randomBytes(10).toString('hex');
  const id = `${t.slice(0, 8)}-${t.slice(8)}-7${r.slice(0, 3)}-8${r.slice(3, 6)}-${r.slice(6, 18)}`; // a UUIDv7, as Codex names its chats
  const day = [String(now.getFullYear()), p(now.getMonth() + 1), p(now.getDate())];
  const file = path.join(dir, ...day, `rollout-${day.join('-')}T${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}-${id}.jsonl`);
  const payload = { id, session_id: id, timestamp: now.toISOString(), cwd, originator: 'tasmeer-multi', ...(version ? { cli_version: version } : {}), source: 'exec', thread_source: 'user', model_provider: provider, history_mode: 'paginated' };
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ timestamp: now.toISOString(), ordinal: 0, type: 'session_meta', payload }) + '\n', { flag: 'wx' }); } catch { return null; }
  return { id, file };
}

// The app server's item, in the shape `codex exec --json` gives it, so both ways show the same steps.
function asExec(it) {
  const c = it.type;
  if (c === 'reasoning') return { ...it, type: 'reasoning', text: [...(it.summary || []), ...(it.content || [])].map((x) => (typeof x === 'string' ? x : (x && x.text) || '')).filter(Boolean).join('\n') };
  if (c === 'commandExecution') return { ...it, type: 'command_execution' };
  if (c === 'fileChange') return { ...it, type: 'file_change' };
  if (c === 'mcpToolCall') return { ...it, type: 'mcp_tool_call' };
  if (c === 'webSearch') return { ...it, type: 'web_search' };
  return null;
}
const textOf = (content) => (Array.isArray(content) ? content.filter((x) => x && x.type === 'text').map((x) => x.text).join('\n') : '').replace(/\r\n/g, '\n').trim();
// What the server may ask: nobody is asked anything in a GPT turn, so every question is a no, and the run never hangs on one.
const NO = { 'item/commandExecution/requestApproval': { decision: 'decline' }, 'item/fileChange/requestApproval': { decision: 'decline' }, execCommandApproval: { decision: 'denied' }, applyPatchApproval: { decision: 'denied' }, 'mcpServer/elicitation/request': { action: 'decline' } };

// o: exe, args (for the command line), cwd, env, sessionId, chatDir (where a new chat's file goes), ephemeral, thread (params
// of thread/start and thread/resume), turn (params of turn/start), prompt, itemEvent, cleanErr, lastLines, outcome (the
// engine's words for an error), fallback(on) (the same message through `codex exec`, giving its handle).
function run(o, on) {
  const child = spawn(o.exe, ['app-server', ...o.args], { cwd: o.cwd, env: o.env, shell: true, windowsHide: true, ...GROUP });
  const up = () => child.exitCode === null && child.signalCode === null;
  let other = null; // the exec run that took over
  let started = false; let accepted = false; let finished = false; let stopping = false; let releasing = false; let ended = false;
  let threadId = ''; let turnId = ''; let active = false; let made = null; let official = false; let errText = ''; let buf = ''; let early = [];
  let version = ''; let killTimer = null; let gapTimer = null; const startTimer = setTimeout(() => { if (!started && !other && !finished && !stopping) { didNotStart(); failOver(false); } }, startMs());
  const sentHere = []; // messages sent into this turn that it has not taken: { id, text, raw, state: 'waiting' | 'sent', aimed }
  const parts = new Map(); // item id -> the words of a reply so far
  const asked = new Map(); let askN = 0;
  child.stdin.on('error', () => {});
  const write = (m) => { try { if (child.stdin.writable) { child.stdin.write(JSON.stringify(m) + '\n'); return true; } } catch { /* closed */ } return false; };
  // then(result, error) is called where the answer is read, before the lines that follow it
  const ask = (method, params, then) => { askN += 1; const id = askN; asked.set(id, then || (() => {})); if (!write({ id, method, params })) { asked.delete(id); if (then) then(null, 'closed'); } };
  const endInput = () => { ended = true; try { child.stdin.end(); } catch { /* closed */ } };
  const forceEnd = (ms) => { clearTimeout(killTimer); killTimer = setTimeout(() => { if (up()) killTree(child.pid); }, ms); };
  const drop = () => { if (made) { try { fs.unlinkSync(made.file); } catch { /* gone */ } made = null; } }; // a chat nothing was said in
  const back = () => sentHere.splice(0).map((s) => s.raw);
  const finish = (e) => {
    if (finished) return; finished = true; clearTimeout(startTimer); clearTimeout(gapTimer);
    const untaken = back();
    on({ kind: 'done', ...o.outcome({ ...e, ...(untaken.length ? { untaken } : {}) }) });
  };
  // Let the chat go, then say it is over: a next turn on a chat another process still holds is refused.
  const release = (e) => {
    if (releasing) return; releasing = true; clearTimeout(gapTimer); active = false;
    const done = () => { endInput(); forceEnd(4000); finish(e); };
    const t = setTimeout(done, 3000);
    ask('thread/unsubscribe', { threadId }, () => { clearTimeout(t); done(); });
  };
  function failOver(remember) {
    if (other || finished || stopping || accepted) return;
    if (remember) off = true;
    clearTimeout(startTimer); clearTimeout(killTimer); endInput(); if (up()) killTree(child.pid); drop();
    const untaken = back(); if (untaken.length) on({ kind: 'handback', untaken }); // exec cannot be joined: they go after it
    on({ kind: 'joins', on: false });
    other = o.fallback(on);
  }
  const refusedStart = (error) => { // thread or turn did not start
    if (OLD.test(error)) return failOver(true);
    drop(); endInput(); forceEnd(4000); finish({ error: o.cleanErr(error) });
  };

  const flush = () => {
    if (!accepted || !active || finished || releasing || stopping) return;
    for (const s of sentHere.filter((x) => x.state === 'waiting')) {
      s.state = 'sent'; s.aimed = turnId;
      ask('turn/steer', { threadId, expectedTurnId: turnId, input: [{ type: 'text', text: s.raw }], clientUserMessageId: s.id }, (_r, error) => {
        const i = sentHere.indexOf(s); if (!error || i < 0 || finished) return;
        if (s.aimed !== turnId || !active) { s.state = 'waiting'; flush(); return; } // that turn had ended: the next one, or handed back at the end
        sentHere.splice(i, 1); on({ kind: 'handback', untaken: [s.raw] });
      });
    }
  };
  const took = (it) => {
    const words = textOf(it.content);
    let i = sentHere.findIndex((s) => s.id === it.clientId); if (i < 0) i = sentHere.findIndex((s) => s.state === 'sent' && s.text === words);
    if (i >= 0) { const [s] = sentHere.splice(i, 1); on({ kind: 'said', text: s.text }); }
  };
  const item = (it, done) => {
    if (it.type === 'userMessage') { if (!done) took(it); return; }
    if (it.type === 'sleep') { on({ kind: 'rest', until: done ? 0 : (Number(it.startedAtMs) || Date.now()) + (Number(it.durationMs) || 0) }); return; }
    if (it.type === 'agentMessage') { if (done) { parts.delete(it.id); if (it.text) on({ kind: 'text', text: it.text }); } return; }
    const x = asExec(it); if (!x) return;
    const ev = o.itemEvent({ type: done ? 'item.completed' : 'item.started', item: x }); if (ev) on(ev);
  };
  const turnOver = (turn) => {
    active = false;
    if (stopping) { release({ error: 'Stopped.' }); return; }
    if (turn.status === 'failed') { release({ error: o.cleanErr(turn.error && turn.error.message) || errText || 'Codex could not finish this reply.' }); return; }
    if (turn.status === 'interrupted') { release({ error: 'Stopped.' }); return; }
    // An active goal: Codex starts the next turn by itself, and it is the same run.
    ask('thread/goal/get', { threadId }, (r) => {
      if (finished || releasing || active) return;
      if (!(r && r.goal && r.goal.status === 'active')) { release({}); return; }
      on({ kind: 'turn-end' });
      gapTimer = setTimeout(() => release({}), Number(process.env.TM_TURN_GAP_MS) || 20000);
    });
  };
  const note = (method, p) => {
    if (p.threadId && threadId && p.threadId !== threadId) return; // a helper of Codex's own: its words are not this chat's
    if (method === 'turn/started') { clearTimeout(gapTimer); turnId = (p.turn && p.turn.id) || turnId; active = true; if (stopping) ask('turn/interrupt', { threadId, turnId }); else flush(); }
    else if (method === 'item/started') item(p.item || {}, false);
    else if (method === 'item/completed') item(p.item || {}, true);
    else if (method === 'item/agentMessage/delta') { const t = (parts.get(p.itemId) || '') + (p.delta || ''); parts.set(p.itemId, t); on({ kind: 'text', text: t, partial: true }); }
    else if (method === 'turn/completed') turnOver(p.turn || {});
    else if (method === 'thread/goal/updated') { if (!active && gapTimer && p.goal && p.goal.status !== 'active') release({}); }
    else if (method === 'error') errText = o.cleanErr(p.error && p.error.message);
  };

  const beginTurn = () => {
    ask('turn/start', { threadId, input: [{ type: 'text', text: o.prompt }], ...o.turn }, (r, error) => {
      if (error) { refusedStart(error); return; }
      accepted = true; made = null; turnId = (r.turn && r.turn.id) || ''; active = true;
      on({ kind: 'session', id: threadId });
      const held = early; early = []; for (const [m, p] of held) note(m, p);
      flush();
    });
  };
  const openThread = (tries = 0) => {
    let id = o.sessionId;
    if (!id && !o.ephemeral && !official) { made = made || newChatFile(o.chatDir, o.cwd, version, o.thread.modelProvider); if (made) id = made.id; else official = true; }
    const then = (r, error) => {
      if (stopping || finished) return;
      if (error && BUSY.test(error) && tries < 8) { setTimeout(() => { if (!stopping && !finished) openThread(tries + 1); }, 600); return; } // a turn that was just stopped may still be letting go
      if (error && made && !OLD.test(error)) { drop(); official = true; openThread(tries); return; } // Codex will not have our file: it makes one of its own
      if (error) { refusedStart(error); return; }
      threadId = (r.thread && r.thread.id) || id; beginTurn();
    };
    if (id) ask('thread/resume', { threadId: id, ...o.thread, excludeTurns: true }, then);
    else ask('thread/start', { ...o.thread, ...(o.ephemeral ? { ephemeral: true } : {}) }, then);
  };

  child.stdout.on('data', (d) => {
    buf += d.toString('utf8'); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{') || other) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.id !== undefined && !m.method) { const then = asked.get(m.id); if (then) { asked.delete(m.id); then(m.error ? null : m.result || {}, m.error ? String(m.error.message || 'Codex refused') : ''); } }
      else if (m.id !== undefined) write(NO[m.method] ? { id: m.id, result: NO[m.method] } : { id: m.id, error: { code: -32601, message: 'Tasmeer Multi does not answer this.' } });
      else if (m.method) { if (accepted) note(m.method, m.params || {}); else early.push([m.method, m.params || {}]); }
    }
  });
  child.stderr.on('data', (d) => { errText += d.toString('utf8'); if (errText.length > 4000) errText = errText.slice(-4000); });
  const gone = (why, code) => {
    clearTimeout(killTimer); clearTimeout(startTimer); asked.clear();
    if (other || finished) return;
    if (!started && !stopping) { if (NONE.test(errText)) off = true; else didNotStart(); failOver(false); return; }
    if (!accepted) drop();
    finish({ error: stopping ? 'Stopped.' : why || o.lastLines(errText) || `codex stopped before the reply ended (code ${code}).` });
  };
  child.on('error', (e) => gone(`Could not start codex: ${e.message}`));
  child.on('close', (code) => gone('', code));

  ask('initialize', { clientInfo: { name: 'tasmeer-multi', title: 'Tasmeer Multi', version: o.version }, capabilities: { experimentalApi: true } }, (r, error) => {
    if (error) { failOver(true); return; }
    started = true; missed = 0; clearTimeout(startTimer);
    version = (/\/(\d+\.\d+\.\d+[\w.-]*)/.exec(String(r.userAgent || '')) || [])[1] || '';
    write({ method: 'initialized' });
    openThread();
  });

  return {
    get pid() { return other ? other.pid : child.pid; },
    alive: () => (other ? other.alive() : up()),
    answer: () => false,
    // A message into the reply that is running: an id, or false when the run can no longer take one (the app queues it).
    say(text) {
      if (other || finished || releasing || stopping || ended) return false;
      const s = { id: crypto.randomUUID(), raw: String(text), text: String(text).replace(/\r\n/g, '\n').trim(), state: 'waiting', aimed: '' };
      sentHere.push(s); flush(); return s.id;
    },
    stop() {
      if (other) { other.stop(); return; }
      if (finished) { if (up()) killTree(child.pid); return; }
      stopping = true; clearTimeout(gapTimer);
      if (!accepted) { endInput(); if (up()) killTree(child.pid); drop(); }
      else {
        forceEnd(4000);
        if (active) ask('turn/interrupt', { threadId, turnId }); else release({ error: 'Stopped.' });
      }
      finish({ error: 'Stopped.' }); // at once, as with exec: what was not read is saved before the app can go away
    },
  };
}
module.exports = { run, usable, reset, newChatFile };
