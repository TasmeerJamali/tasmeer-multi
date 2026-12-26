// Side chats (Dec 3, 2026): a temporary copy of the chat you are in, open beside it, deleted when its time is up.
// This file holds the rules that need nothing else of the app: how long one may live, where a chat can be copied
// from, and the Codex copy. Each step was checked on Tasmeer's PC that day (Claude Code 2.1.331, Codex 0.155.0) on
// throwaway chats that were deleted after:
// - Claude: `claude -p --resume <main> --fork-session --resume-session-at <entry uuid>` (src/engine.js) answers from
//   the history up to and including that entry, under a new session id, and leaves the main chat's file byte for
//   byte the same, even while the main chat's own reply is running. The entry is any line of the chain (it has a
//   `uuid` and a `parentUuid`).
// - Codex: `codex app-server` forks a thread through a turn (`thread/fork` with `lastTurnId`) with no model call.
//   `thread/turns/list` lists the newest turn first. The fork must be let go (`thread/unsubscribe`) before the
//   server exits, or the next `codex exec resume <fork>` fails with "already has an active writer".
const fs = require('fs');
const { spawn } = require('child_process');
const { GROUP, killTree } = require('./kill-tree');

const KEEP = [{ min: 30, label: '30 minutes' }, { min: 120, label: '2 hours' }, { min: 1440, label: '1 day' }, { min: 10080, label: '1 week' }];
const TAIL = 32 * 1024 * 1024; // how much of a long chat's file is read for its fork point

function tailLines(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size; const start = Math.max(0, size - TAIL);
    const buf = Buffer.alloc(size - start); fs.readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift(); // started mid-line
    const out = [];
    for (const l of lines) { if (!l || l.charCodeAt(0) !== 123) continue; try { out.push(JSON.parse(l)); } catch { /* a line being written */ } }
    return out;
  } catch { return []; } finally { if (fd !== null) try { fs.closeSync(fd); } catch { /* closed */ } }
}
const inChain = (o) => o && typeof o.uuid === 'string' && Object.prototype.hasOwnProperty.call(o, 'parentUuid') && o.isSidechain !== true;
// lines Claude Code writes as the user's but that are its own: a background helper's notice, a / command's output
const NOTICE = /^\s*<(task-notification|local-command-stdout|local-command-stderr|command-name)\b/;
// A message the person sent (not a tool's answer, a notice or note Claude Code added, or a summary after compacting).
function isPrompt(o) {
  if (!inChain(o) || o.type !== 'user' || o.isMeta || o.isCompactSummary || !o.message) return false;
  const c = o.message.content;
  if (typeof c === 'string') return !NOTICE.test(c);
  return Array.isArray(c) && c.some((b) => b && b.type === 'text' && !NOTICE.test(String(b.text || ''))) && !c.some((b) => b && b.type === 'tool_result');
}
// A step whose result has not come yet: something is answering the chat right now (this app, a terminal, the
// Claude app). The newest step since the person's last message decides.
function openStep(chain) {
  const results = new Set();
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const o = chain[i]; const c = o.message && o.message.content;
    if (isPrompt(o)) return false;
    if (!Array.isArray(c)) continue;
    for (const b of c) if (b && b.type === 'tool_result') results.add(b.tool_use_id);
    const uses = o.type === 'assistant' ? c.filter((b) => b && b.type === 'tool_use') : [];
    if (uses.length) return uses.some((u) => !results.has(u.id));
  }
  return false;
}
// The entry a side chat of this Claude chat is copied up to: the last one when the chat is idle, the one just
// before its newest message when a reply is running (that reply is not part of the copy). null: nothing finished.
function claudeForkPoint(file, { running = false } = {}) {
  const chain = tailLines(file).filter(inChain);
  if (!chain.length) return null;
  if (!running && !openStep(chain)) return chain[chain.length - 1].uuid;
  for (let i = chain.length - 1; i >= 0; i -= 1) if (isPrompt(chain[i])) return chain[i].parentUuid || null;
  return null;
}
// The turn a side chat of this Codex thread is copied through: the newest completed one.
function codexForkPoint(turns) {
  const done = (Array.isArray(turns) ? turns : []).filter((t) => t && t.status === 'completed' && t.id);
  done.sort((a, b) => (Number(a.startedAt) || 0) - (Number(b.startedAt) || 0));
  return done.length ? done[done.length - 1].id : null;
}

// One codex app-server: initialize, then the steps in order (each gets the answers so far and returns its request,
// or { done } to stop with that result). Ends its input and resolves once the server exits by itself.
// keepHome (Dec 8, 2026, limit resets): run as the account whose CODEX_HOME the env names, not as ~/.codex.
function appServer(steps, { spawnFn = spawn, env = process.env, timeoutMs = 30000, keepHome = false } = {}) {
  return new Promise((resolve) => {
    const e = { ...env }; if (!keepHome) delete e.CODEX_HOME; // the chats this app lists are in ~/.codex
    const exe = e.TM_CODEX_EXE || 'codex'; // tests: a made-up app-server (test/fixtures/fake-codex.cjs)
    const child = spawnFn(exe + ' app-server', { shell: true, windowsHide: true, ...GROUP, env: e, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = ''; let result = null; let i = 0; let settled = false; const answers = []; let soft = false; // soft: this step may be refused, the talk goes on
    const send = (m) => { try { child.stdin.write(JSON.stringify(m) + '\n'); } catch { /* closed */ } };
    const end = (r) => { if (result === null) result = r; try { child.stdin.end(); } catch { /* closed */ } };
    const settle = () => { if (settled) return; settled = true; clearTimeout(timer); resolve(result || { error: 'Codex stopped before answering' }); };
    const timer = setTimeout(() => { if (result === null) result = { error: 'Codex did not answer in time' }; try { killTree(child.pid); } catch { /* gone */ } settle(); }, timeoutMs);
    const next = () => {
      if (i >= steps.length) { end(answers[answers.length - 1] || {}); return; }
      let step; try { step = steps[i](answers); } catch (e) { end({ error: String((e && e.message) || e) }); return; } // an answer the step cannot use ends the talk, not the app
      if (step.done) { end(step.done); return; } soft = !!step.soft;
      send({ method: step.method, id: 10 + i, params: step.params });
    };
    if (child.stdin && child.stdin.on) child.stdin.on('error', () => {}); // Codex missing or gone at once: no unhandled EPIPE
    if (child.stderr) child.stderr.on('data', () => {});
    child.on('error', (err) => { if (result === null) result = { error: 'Could not start codex: ' + err.message }; settle(); });
    child.on('close', settle);
    child.stdout.on('data', (d) => {
      buf += d; let k;
      while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.id === 0) {
          if (m.error) { end({ error: String(m.error.message || 'Codex refused to start') }); return; }
          send({ method: 'initialized' }); next();
        } else if (m.id === 10 + i) {
          if (m.error && !soft) { end({ error: String(m.error.message || 'Codex refused') }); return; }
          answers.push(m.error ? { error: String(m.error.message || 'Codex refused') } : m.result || {}); i += 1; next();
        }
      }
    });
    send({ method: 'initialize', id: 0, params: { clientInfo: { name: 'tasmeer-multi', title: 'Tasmeer Multi', version: '1' } } });
  });
}
// A copy of a Codex thread through its newest finished turn: { id } of the new thread, or { error }.
async function forkCodex(threadId, opts = {}) {
  let forkId = null;
  const r = await appServer([
    () => ({ method: 'thread/turns/list', params: { threadId } }),
    (a) => { const at = codexForkPoint(a[0].data); return at ? { method: 'thread/fork', params: { threadId, lastTurnId: at, excludeTurns: true } } : { done: { error: 'Nothing finished in that chat yet' } }; },
    (a) => { forkId = a[1] && a[1].thread && a[1].thread.id; return forkId ? { method: 'thread/unsubscribe', params: { threadId: forkId } } : { done: { error: 'Codex made no copy' } }; },
  ], opts);
  if (r && r.error) return { error: r.error };
  return forkId ? { id: forkId } : { error: 'Codex made no copy' };
}

module.exports = { KEEP, claudeForkPoint, codexForkPoint, forkCodex, appServer };
