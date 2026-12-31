// A made-up `codex app-server` for tests (Dec 3, 2026): JSON-RPC, one message per line, over stdin and stdout, like
// Codex 0.155.0's. It answers the calls Tasmeer Multi makes and writes each one as a line { method, params } to
// TM_FAKE_ARGV_FILE. It ends when its input ends.
//   thread/turns/list  -> { data: FAKE_CODEX_TURNS (JSON, newest first), nextCursor: null }
//   thread/fork        -> { thread: { id: FAKE_CODEX_FORK_ID or 'fork-1' } }, or an error when FAKE_CODEX_FORK_ERROR is set
//                         (Dec 10, 2026, forks) with FAKE_CODEX_FORK_DIR set, it also writes the copy's chat file there, as Codex
//                         does: a session_meta line and the first message, so the copy joins the chat list
//   thread/list        -> { data: FAKE_CODEX_THREADS (JSON), nextCursor: null }, none when asked for the archived ones (Dec 26, 2026)
//   thread/read        -> refused: no such chat; thread/delete -> refused when FAKE_CODEX_DELETE_ERROR is set
//   thread/unsubscribe -> { status: 'unsubscribed' }; thread/delete and the rest -> {}
// A turn (Dec 31, 2026, src/codexlive.js), as Codex 0.180.0 plays it: thread/start, thread/resume, turn/start, turn/steer,
// turn/interrupt and thread/goal/get. turn/start writes one more { method, params, argv, env } line, so a test sees how this
// run was started. The reply is "ANSWER <prompt>", and " GOT <words>" for each message steered into it. Words in the prompt:
//   [sleep]     a sleep item (FAKE_CODEX_SLEEP_MS, 3000), ended at once by a steered message or an interrupt
//   [slow]      the reply takes FAKE_CODEX_SLOW_MS (700), with time to steer
//   [tools]     a command, a file change, a tool call, a web search, reasoning and a reply written in parts
//   [goal]      a goal is active: a second turn starts by itself and ends it     [goalstall]  active, and no next turn comes
//   [ask]       the server asks to approve a command; the reply says what was answered
//   [crash]     it dies in the middle of the turn     [limit]  the plan's usage is used up     [stubborn]  interrupt is ignored
// FAKE_CODEX_REFUSE_MODEL (a model refused), FAKE_CODEX_STEER=refuse, FAKE_CODEX_OLD (does not know the calls),
// FAKE_CODEX_REFUSE_FILE (a file it did not write itself is not taken up, as 0.180.0 did when its first line named no provider),
// FAKE_CODEX_NO_SERVER (no app-server at all), FAKE_CODEX_BUSY_FILE (holds how many resumes are refused: another writer).
const fs = require('fs');
// `codex exec --json ... -` (Dec 5, 2026, key accounts): writes { argv, env } to TM_FAKE_ARGV_FILE (the variables a key
// account sets; test keys are made up), reads the prompt, answers "ANSWER <prompt>" as Codex 0.155's JSON lines do.
function keeper() {
  if (process.env.TM_FAKE_HOME_WRITE !== '1') return { id: 'fake-thread-1', say() {} };
  const path = require('path'); const at = process.argv.indexOf('resume'); const old = at > 0 ? process.argv.slice(at + 1).find((a) => /^[0-9a-f-]{36}$/.test(a)) : ''; const id = old || require('crypto').randomUUID(); const now = new Date();
  const dir = path.join(process.env.CODEX_HOME || path.join(require('os').homedir(), '.codex'), 'sessions', String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
  let file = path.join(dir, 'rollout-' + now.toISOString().slice(0, 19).replace(/:/g, '-') + '-' + id + '.jsonl'); if (old) { const name = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.endsWith(id + '.jsonl')); if (name) file = path.join(dir, name); }
  const add = (o) => { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(file, JSON.stringify({ timestamp: new Date().toISOString(), ...o }) + '\n'); }; if (!fs.existsSync(file)) add({ type: 'session_meta', payload: { id, cwd: process.cwd(), timestamp: now.toISOString(), originator: 'codex_exec', source: 'exec' } });
  return { id, say: (role, text) => add({ type: 'response_item', payload: { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] } }) };
}
if (process.argv[2] === 'exec') {
  const ENV_SEEN = ['TM_BYOK_KEY', 'CODEX_HOME', 'OPENAI_API_KEY'];
  if (process.env.TM_FAKE_ARGV_FILE) fs.appendFileSync(process.env.TM_FAKE_ARGV_FILE, JSON.stringify({ argv: process.argv.slice(2), env: Object.fromEntries(ENV_SEEN.filter((k) => k in process.env).map((k) => [k, process.env[k]])) }) + '\n');
  let prompt = ''; process.stdin.on('data', (d) => { prompt += d; });
  process.stdin.on('end', async () => {
    const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
    // TM_FAKE_HOME_WRITE=1 (Dec 31, 2026): like the real one, the chat is kept in <home>/sessions, so the app lists it
    const keep = keeper(); out({ type: 'thread.started', thread_id: keep.id }); out({ type: 'turn.started' }); keep.say('user', prompt);
    // FAKE_CODEX_EXEC_REFUSE: the service refuses the model, as Codex reports it (a refusal the app may retry around)
    if (process.env.FAKE_CODEX_EXEC_REFUSE) { out({ type: 'turn.failed', error: { message: 'The model does not exist or you do not have access to it.' } }); process.exitCode = 1; return; }
    // FAKE_CODEX_EXEC_LIMIT_FOR (Dec 6, 2026): on an account it names (a comma list of parts of CODEX_HOME, or "main" for
    // the main login) the turn fails at once, as Codex says it when the plan's usage is used up
    const home = process.env.CODEX_HOME || '';
    if (String(process.env.FAKE_CODEX_EXEC_LIMIT_FOR || '').split(',').filter(Boolean).some((p) => (p === 'main' ? !home : home.includes(p)))) {
      out({ type: 'turn.failed', error: { message: "You've hit your usage limit. Try again in 2 days 3 hours." } }); process.exitCode = 1; return;
    }
    const jam = require('./jam-replies.cjs').reply(prompt); if (process.env.FAKE_CODEX_EXEC_MS) { out({ type: 'item.started', item: { id: 'c0', type: 'command_execution', command: 'npm test' } }); await new Promise((go) => setTimeout(go, Number(process.env.FAKE_CODEX_EXEC_MS))); } /* a reply that takes a while: a step first */ if (jam) for (const f of jam.say) { fs.mkdirSync(require('path').dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, f.text); } // a chat of a jam answers from a script (Dec 31, 2026)
    keep.say('assistant', jam ? jam.text : 'ANSWER ' + prompt.trim()); out({ type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text: jam ? jam.text : 'ANSWER ' + prompt.trim() } });
    out({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
  });
  return;
}
if (process.argv[2] !== 'app-server') { process.stderr.write('fake codex: only app-server or exec\n'); process.exit(2); }
if (process.env.FAKE_CODEX_NO_SERVER) { process.stderr.write("error: unrecognized subcommand 'app-server'\n"); process.exit(2); }
if (process.env.FAKE_CODEX_MUTE) { process.stdin.resume(); process.stdin.on('end', () => process.exit(0)); setInterval(() => {}, 1000); return; } // it never answers: a PC too busy to start it in time (Dec 31, 2026)
const log = (m) => { if (process.env.TM_FAKE_ARGV_FILE) fs.appendFileSync(process.env.TM_FAKE_ARGV_FILE, JSON.stringify({ method: m.method, params: m.params || null, ...(m.method === 'turn/start' ? started() : {}) }) + '\n'); };
const started = () => ({ argv: process.argv.slice(2), env: Object.fromEntries(['TM_BYOK_KEY', 'CODEX_HOME', 'OPENAI_API_KEY', 'TM_PORT_BASE'].filter((k) => k in process.env).map((k) => [k, process.env[k]])) });
const answer = (id, result) => process.stdout.write(JSON.stringify({ id, result }) + '\n');
const refuse = (id, message) => process.stdout.write(JSON.stringify({ id, error: { code: -32600, message } }) + '\n');
// ---------- one turn ----------
const path = require('path'); const os = require('os');
const note = (method, params) => process.stdout.write(JSON.stringify({ method, params }) + '\n');
let threadId = ''; let turn = null; let turnN = 0; let goal = null; let model = ''; let asked = null;
const item = (phase, it) => note('item/' + phase, { threadId, turnId: turn.id, item: it });
const said = (it) => { item('started', it); item('completed', it); };
const sessionFile = (id) => { // the chat's file, when there is one: Codex writes what was said into it
  const walk = (d, depth) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory() && depth < 3) { const f = walk(p, depth + 1); if (f) return f; } else if (e.name.endsWith(id + '.jsonl')) return p; } return null; };
  return walk(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions'), 0);
};
const record = (role, text) => { const f = sessionFile(threadId); if (f) fs.appendFileSync(f, JSON.stringify({ timestamp: new Date().toISOString(), type: 'response_item', payload: { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] } }) + '\n'); };
const textOf = (input) => (input || []).map((c) => c.text || '').join('');
function complete(status, error) { const t = turn; if (!t) return; turn = null; clearTimeout(t.timer); note('turn/completed', { threadId, turn: { id: t.id, items: [], status, error: error || null } }); }
function reply(t) {
  if (turn !== t) return;
  const words = t.jam ? t.jam.text : 'ANSWER ' + t.prompt + t.got.map((g) => ' GOT ' + g).join(''); const mid = 'msg-' + t.id;
  item('started', { type: 'agentMessage', id: mid, text: '', phase: 'final_answer' });
  note('item/agentMessage/delta', { threadId, turnId: t.id, itemId: mid, delta: words.slice(0, 6) });
  note('item/agentMessage/delta', { threadId, turnId: t.id, itemId: mid, delta: words.slice(6) });
  item('completed', { type: 'agentMessage', id: mid, text: words, phase: 'final_answer' }); record('assistant', words);
  if (goal && goal.status === 'active' && t.goalTurn) goal.status = 'complete';
  complete('completed');
  if (t.prompt.includes('[goal]') && goal && goal.status === 'active') setTimeout(() => begin('[goal] second', true), 80);
}
function endSleep() { const t = turn; if (!t || !t.sleeping) return; t.sleeping = false; clearTimeout(t.timer); item('completed', { type: 'sleep', id: 'sleep-' + t.id, durationMs: t.ms }); t.timer = setTimeout(() => reply(t), 150); }
function byScript(t, words) { const jam = require('./jam-replies.cjs').reply(words); if (!jam) return; t.jam = jam; for (const f of jam.say) { fs.mkdirSync(path.dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, f.text); } } // a chat of a jam answers from a script, words that joined its turn too (Dec 31, 2026)
function begin(prompt, goalTurn) {
  turnN += 1; turn = { id: 'turn-' + turnN, prompt, got: [], goalTurn }; const t = turn;
  note('turn/started', { threadId, turn: { id: t.id, items: [], status: 'inProgress' } });
  if (!goalTurn) said({ type: 'userMessage', id: 'u-' + t.id, clientId: null, content: [{ type: 'text', text: prompt }] });
  if (!goalTurn) byScript(t, prompt);
  const home = process.env.CODEX_HOME || '';
  const limited = String(process.env.FAKE_CODEX_EXEC_LIMIT_FOR || '').split(',').filter(Boolean).some((p) => (p === 'main' ? !home : home.includes(p)));
  if (process.env.FAKE_CODEX_EXEC_REFUSE || (process.env.FAKE_CODEX_REFUSE_MODEL && process.env.FAKE_CODEX_REFUSE_MODEL === model)) return complete('failed', { message: JSON.stringify({ error: { message: "The '" + model + "' model is not supported when using Codex with a ChatGPT account." } }) });
  if (limited || prompt.includes('[limit]')) return complete('failed', { message: "You've hit your usage limit. Try again in 2 days 3 hours.", codexErrorInfo: 'usageLimitExceeded' });
  if (prompt.includes('[crash]')) return setTimeout(() => { process.stderr.write('codex: something broke inside\n'); process.exit(3); }, 100);
  if (prompt.includes('[goal')) goal = goal || { status: 'active', objective: 'demo' };
  if (prompt.includes('[ask]')) { asked = t; process.stdout.write(JSON.stringify({ id: 'srv-1', method: 'item/commandExecution/requestApproval', params: { threadId, turnId: t.id, itemId: 'c9', command: 'rm x' } }) + '\n'); return; }
  if (prompt.includes('[sleep]')) { t.sleeping = true; t.ms = Number(process.env.FAKE_CODEX_SLEEP_MS) || 3000; item('started', { type: 'sleep', id: 'sleep-' + t.id, durationMs: t.ms }); t.timer = setTimeout(endSleep, t.ms); return; }
  if (prompt.includes('[stubborn]')) return;
  if (prompt.includes('[tools]')) {
    said({ type: 'reasoning', id: 'r1', summary: ['Looking at the files'], content: [] });
    said({ type: 'commandExecution', id: 'c1', command: 'npm test' });
    said({ type: 'fileChange', id: 'f1', changes: [{ path: 'src/a.js' }] });
    said({ type: 'mcpToolCall', id: 'm1', server: 'tasmeer_multi', tool: 'browser_open', arguments: { url: 'https://example.com' } });
    said({ type: 'webSearch', id: 'w1', query: 'deck boards' });
    note('item/completed', { threadId: 'someone-else', turnId: 'x', item: { type: 'agentMessage', id: 'z', text: 'a helper of Codex, not this chat' } });
  }
  t.timer = setTimeout(() => reply(t), prompt.includes('[slow]') ? Number(process.env.FAKE_CODEX_SLOW_MS) || 700 : 40);
}
function turnCalls(m) {
  const p = m.params || {};
  if (m.id === 'srv-1' && !m.method) { const t = asked; asked = null; if (t && turn === t) { t.prompt += ' answered ' + JSON.stringify(m.result || m.error); reply(t); } return true; }
  if (m.method === 'thread/start' || m.method === 'thread/resume') {
    if (process.env.FAKE_CODEX_OLD) { refuse(m.id, 'Invalid request: unknown variant `' + m.method + '`, expected one of `initialize`'); return true; }
    if (m.method === 'thread/resume' && process.env.FAKE_CODEX_REFUSE_FILE) { refuse(m.id, 'This chat uses model provider "", which is no longer configured. Restore this provider\'s configuration to continue.'); return true; }
    if (m.method === 'thread/resume' && process.env.FAKE_CODEX_BUSY_FILE) {
      const n = Number(fs.readFileSync(process.env.FAKE_CODEX_BUSY_FILE, 'utf8')) || 0;
      if (n > 0) { fs.writeFileSync(process.env.FAKE_CODEX_BUSY_FILE, String(n - 1)); refuse(m.id, 'thread-store conflict: thread ' + p.threadId + ' already has an active writer'); return true; }
    }
    threadId = m.method === 'thread/resume' ? p.threadId : 'fake-thread-1'; model = p.model || '';
    answer(m.id, { thread: { id: threadId, source: 'exec' }, model }); return true;
  }
  if (m.method === 'turn/start') { model = p.model || model; record('user', textOf(p.input)); answer(m.id, { turn: { id: 'turn-' + (turnN + 1), items: [], status: 'inProgress' } }); begin(textOf(p.input), false); return true; }
  if (m.method === 'turn/steer') {
    if (process.env.FAKE_CODEX_STEER === 'refuse' || !turn || turn.id !== p.expectedTurnId) { refuse(m.id, 'no active turn to steer'); return true; }
    const words = textOf(p.input); answer(m.id, { turnId: turn.id }); turn.got.push(words); byScript(turn, words);
    said({ type: 'userMessage', id: 'u-steer-' + turn.got.length, clientId: p.clientUserMessageId || null, content: [{ type: 'text', text: words }] }); record('user', words);
    endSleep(); return true;
  }
  if (m.method === 'turn/interrupt') {
    if (turn && turn.prompt.includes('[stubborn]')) return true;
    answer(m.id, {}); if (turn && turn.sleeping) item('completed', { type: 'sleep', id: 'sleep-' + turn.id, durationMs: turn.ms }); complete('interrupted'); return true;
  }
  if (m.method === 'thread/goal/get') { answer(m.id, { goal: goal ? { threadId, ...goal } : null }); return true; }
  return false;
}

let buf = '';
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(line); } catch { continue; }
    log(m);
    if (m.id === undefined) continue; // a notification (initialized)
    if (turnCalls(m)) continue;
    if (m.method === 'initialize') answer(m.id, { userAgent: 'codex_exec/0.180.0 (Windows)' });
    else if (m.method === 'thread/turns/list') answer(m.id, { data: JSON.parse(process.env.FAKE_CODEX_TURNS || '[]'), nextCursor: null, backwardsCursor: null });
    else if (m.method === 'thread/fork') {
      if (process.env.FAKE_CODEX_FORK_ERROR) refuse(m.id, process.env.FAKE_CODEX_FORK_ERROR);
      else {
        const id = process.env.FAKE_CODEX_FORK_ID || 'fork-1'; const dir = process.env.FAKE_CODEX_FORK_DIR;
        if (dir) {
          const lines = [{ timestamp: '2026-12-10T10:00:00.000Z', type: 'session_meta', payload: { id, cwd: '/tmp/demo', timestamp: '2026-12-10T10:00:00.000Z' } },
            { timestamp: '2026-12-10T10:00:01.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Price the deck boards' }] } }];
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(require('path').join(dir, 'rollout-2026-12-10T10-00-00-' + id + '.jsonl'), lines.map((o) => JSON.stringify(o)).join('\n') + '\n');
        }
        answer(m.id, { thread: { id } });
      }
    }
    else if (m.method === 'thread/list') answer(m.id, { data: m.params && m.params.archived ? [] : JSON.parse(process.env.FAKE_CODEX_THREADS || '[]'), nextCursor: null });
    else if (m.method === 'thread/read' && process.env.FAKE_CODEX_THREADS) refuse(m.id, 'no rollout found for thread id ' + (m.params || {}).threadId);
    else if (m.method === 'thread/delete' && process.env.FAKE_CODEX_DELETE_ERROR) refuse(m.id, process.env.FAKE_CODEX_DELETE_ERROR);
    else if (m.method === 'thread/unsubscribe') answer(m.id, { status: 'unsubscribed' });
    // limit resets (Dec 8, 2026), as Codex 0.155 answers them: FAKE_CODEX_RESETS = the rateLimitResetCredits block
    // (JSON); a consume answers FAKE_CODEX_CONSUME (default "reset") and is logged with its params like every call
    else if (m.method === 'account/rateLimits/read') answer(m.id, { rateLimits: { planType: 'prolite', primary: { usedPercent: 48, windowDurationMins: 10080, resetsAt: 1796925085 } }, rateLimitResetCredits: JSON.parse(process.env.FAKE_CODEX_RESETS || 'null') });
    else if (m.method === 'account/rateLimitResetCredit/consume') answer(m.id, { outcome: process.env.FAKE_CODEX_CONSUME || 'reset' });
    else answer(m.id, {});
  }
});
process.stdin.on('end', () => { if (!(turn && turn.prompt.includes('[stubborn]'))) process.exit(0); else setInterval(() => {}, 1000); });
