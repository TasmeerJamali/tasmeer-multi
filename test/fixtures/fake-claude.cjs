// A fake Claude Code for tests (stream-json in and out), scripted like the real run logged in
// .superpowers/sdd/bug5-spike/spike-A.log (Dec 1, 2026, Claude Code 2.1.331).
// The first message picks the scenario by a tag in its text:
//   [BG]       starts a background agent, answers LAUNCHED. After TM_FAKE_HELPER_MS (default 1200) the agent ends:
//              task_updated, task_notification, background_tasks_changed [], then a turn the fake starts by itself
//              (init, "HELPER DONE", result).
//   [FLICKER]  like [BG], but the list goes empty and, 150 ms later, holds a second task, which ends after
//              TM_FAKE_HELPER_MS more (list empty, no turn of its own).
//   [ERR]      an error result.
//   [STAMP]    first words 'STAMP:<ms>' (when written), the reply ends 700 ms later.
//   [PERM]     asks for a permission (Bash), answers 'PERM <allow|deny>: <words>'.
//   [ASK]      asks with AskUserQuestion ('Pick one': Red / Blue), answers 'PICKED <answer>'.
//   [LIMIT]    on an account TM_FAKE_LIMIT_FOR names: out of usage at once ([LIMITSTEP]: after one step).
// Any other message: init, echo, "ANSWER <text>", result. Every message taken is echoed (isReplay).
//   [STEP]     a long step: messages sent meanwhile wait for it (see step() below).
// Reads an interrupt control request as "stop now" (send_now and cancel_queued: see interrupt() below). Exits when
// stdin ends and no task is left.
// TM_FAKE_ARGV_FILE: each start adds one line { argv, pid } to that file (how the app started it, and its pid).
// With it, the variables a key account sets (Dec 5, 2026; test keys are made up).
const ENV_SEEN = ['ANTHROPIC_BASE_URL', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'CLAUDE_CODE_SUBAGENT_MODEL', 'CLAUDE_CONFIG_DIR', 'TM_BYOK_KEY', 'TM_PORT_BASE'];
if (process.env.TM_FAKE_ARGV_FILE) require('fs').appendFileSync(process.env.TM_FAKE_ARGV_FILE, JSON.stringify({ argv: process.argv.slice(2), pid: process.pid, cwd: process.cwd(), env: Object.fromEntries(ENV_SEEN.filter((k) => k in process.env).map((k) => [k, process.env[k]])) }) + '\n');
const HELPER_MS = Number(process.env.TM_FAKE_HELPER_MS) || 1200;
// TM_FAKE_HOME_WRITE=1: like the real Claude Code, keep the chat in <config dir>/projects/<folder>/<session>.jsonl
// (a session id of its own, or the one it resumes), so the app lists the chat and reads the answer back.
const WRITE = process.env.TM_FAKE_HOME_WRITE === '1';
const resumeAt = process.argv.indexOf('--resume');
// --fork-session (side chats, Dec 3, 2026): a new session that starts as a copy of the --resume one, up to and
// including the line whose uuid --resume-session-at names (all of it without that), as Claude Code 2.1.331 does.
const FORK = resumeAt > 0 && process.argv.includes('--fork-session');
const atAt = process.argv.indexOf('--resume-session-at');
const FORK_AT = atAt > 0 ? process.argv[atAt + 1] : null;
// TM_FAKE_FORK_KEEP_ID=1: a fork that comes back under the --resume id (a CLI that did not copy): the app must not keep it
const KEEP_ID = process.env.TM_FAKE_FORK_KEEP_ID === '1';
const SID = resumeAt > 0 && (!FORK || KEEP_ID) ? process.argv[resumeAt + 1] : WRITE || FORK ? require('crypto').randomUUID() : 'fake-session-1';
let lastUuid = null;
const projectsDir = () => require('path').join(process.env.CLAUDE_CONFIG_DIR || require('path').join(require('os').homedir(), '.claude'), 'projects');
const ownDir = () => require('path').join(projectsDir(), process.cwd().replace(/[^A-Za-z0-9]/g, '-'));
function keep(type, message) {
  if (!WRITE) return;
  const fs = require('fs'); const path = require('path');
  const dir = ownDir();
  const uuid = require('crypto').randomUUID();
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, SID + '.jsonl'), JSON.stringify({ type, message, uuid, parentUuid: lastUuid, timestamp: new Date().toISOString(), sessionId: SID, cwd: process.cwd(), isSidechain: false, userType: 'external', version: '2.1.331' }) + '\n');
  lastUuid = uuid;
}
if (WRITE && FORK && !KEEP_ID) { // copy the other session's lines (found in any project folder) into this one's file
  const fs = require('fs'); const path = require('path'); const from = process.argv[resumeAt + 1];
  let src = null; try { for (const d of fs.readdirSync(projectsDir())) { const f = path.join(projectsDir(), d, from + '.jsonl'); if (fs.existsSync(f)) { src = f; break; } } } catch { /* none */ }
  const copied = [];
  if (src) for (const line of fs.readFileSync(src, 'utf8').split('\n').filter(Boolean)) { const o = JSON.parse(line); copied.push({ ...o, sessionId: SID }); if (FORK_AT && o.uuid === FORK_AT) break; }
  if (copied.length) {
    fs.mkdirSync(ownDir(), { recursive: true });
    fs.appendFileSync(path.join(ownDir(), SID + '.jsonl'), copied.map((o) => JSON.stringify(o)).join('\n') + '\n');
    lastUuid = [...copied].reverse().find((o) => o.uuid)?.uuid || null;
  }
}
if (WRITE && resumeAt > 0 && !FORK) { try { const l = require('fs').readFileSync(require('path').join(ownDir(), SID + '.jsonl'), 'utf8').trim().split('\n').map((x) => JSON.parse(x)); lastUuid = [...l].reverse().find((o) => o.uuid)?.uuid || null; } catch { /* a chat of another folder */ } } // it goes on from the last entry, as the real one does (Dec 29, 2026)
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const sys = (subtype, rest) => out({ type: 'system', subtype, session_id: SID, uuid: 'u' + Math.random(), ...rest });
const T1 = { task_id: 'agent1', run_id: 'r1', task_type: 'local_agent', subagent_type: 'general-purpose', description: 'sleeper' };
const T2 = { task_id: 'agent2', run_id: 'r2', task_type: 'local_bash', description: 'second job' };
let tasks = []; let ended = false; let turns = 0; let waitingAsk = null;
const setTasks = (l) => { tasks = l; sys('background_tasks_changed', { tasks: l }); maybeExit(); };
function maybeExit() { if (ended && !tasks.length) setTimeout(() => process.exit(0), 20); }
const msgStart = () => out({ type: 'stream_event', session_id: SID, parent_tool_use_id: null, event: { type: 'message_start' } });
// Context numbers (Dec 18, 2026, "Context nearly full"): TM_FAKE_CTX_TOKENS (or a [CTX:123000] tag in a message) makes every
// reply carry usage the way Claude Code reports it (input, cache read and cache creation tokens add up to that number);
// TM_FAKE_MODEL names the model on the reply. "/compact" empties the context: a compact_boundary, then a small number.
let ctxTokens = Number(process.env.TM_FAKE_CTX_TOKENS) || 0;
const MODEL = process.env.TM_FAKE_MODEL || 'fake';
const usageNow = () => (ctxTokens ? { input_tokens: 3, cache_read_input_tokens: Math.max(0, ctxTokens - 3003), cache_creation_input_tokens: 3000, output_tokens: 50 } : undefined);
function say(text) {
  msgStart();
  out({ type: 'stream_event', session_id: SID, parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  const message = { role: 'assistant', model: MODEL, content: [{ type: 'text', text }], ...(ctxTokens ? { usage: usageNow() } : {}) };
  out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message });
  keep('assistant', message);
}
const result = (text, err) => out({ type: 'result', subtype: err ? 'error_during_execution' : 'success', is_error: !!err, result: text, num_turns: ++turns, total_cost_usd: 0, session_id: SID });
function outOfUsage() {
  const dir = process.env.CLAUDE_CONFIG_DIR || '';
  return String(process.env.TM_FAKE_LIMIT_FOR || '').split(',').filter(Boolean).some((p) => (p === 'main' ? !dir : dir.includes(p)));
}
const echo = (text) => { out({ type: 'user', isReplay: true, session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: text } }); keep('user', { role: 'user', content: text }); };

function onUser(text) {
  sys('init', { cwd: process.cwd(), model: 'fake' });
  echo(text);
  const tag = /\[CTX:(\d+)\]/.exec(text); if (tag) ctxTokens = Number(tag[1]);
  if (text.trim() === '/compact') { // Claude Code in -p stream-json mode compacts and says so with a compact_boundary
    const pre = ctxTokens; ctxTokens = 12000;
    sys('compact_boundary', { compact_metadata: { trigger: 'manual', pre_tokens: pre } });
    if (WRITE) { const fs = require('fs'); const path = require('path'); fs.mkdirSync(ownDir(), { recursive: true }); fs.appendFileSync(path.join(ownDir(), SID + '.jsonl'), JSON.stringify({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'manual', preTokens: pre }, uuid: require('crypto').randomUUID(), sessionId: SID, timestamp: new Date().toISOString(), isSidechain: false }) + '\n'); }
    say('Compacted.'); result('Compacted.'); return;
  }
  // [ARGV]: first says how it was started (its arguments and its own pid), then carries on with the rest of the tags
  if (text.includes('[ARGV]')) say('ARGV ' + JSON.stringify(process.argv.slice(2)) + ' PID ' + process.pid);
  if (text.includes('[ERR]')) { say('boom'); result('boom', true); return; }
  // [LIMIT] (Dec 6, 2026): on an account that TM_FAKE_LIMIT_FOR names (a comma list of parts of its CLAUDE_CONFIG_DIR, or
  // "main" for the main login) the turn fails at once, before any step or word, in Claude Code's words for an account out
  // of usage. [LIMITSTEP]: the same after one step. On any other account both answer as usual.
  if ((text.includes('[LIMIT]') || text.includes('[LIMITSTEP]')) && outOfUsage()) {
    if (text.includes('[LIMITSTEP]')) {
      msgStart();
      out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'toolu_lim', name: 'Bash', input: { command: 'echo half' } }] } });
      out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_lim', content: 'half' }] } });
    }
    // TM_FAKE_LIMIT_DELAY_MS: the limit comes that long after the step (time for something to change meanwhile)
    setTimeout(() => result("You've hit your limit · resets 4pm (Asia/Karachi)", true), Number(process.env.TM_FAKE_LIMIT_DELAY_MS) || 0); return;
  }
  // [BGLIMIT]: a background agent starts, then the turn fails on the limit while the agent is still working (it ends
  // HELPER_MS later, as in [BG]). [E429]: a passing rate-limit error (an API 429), not a used-up plan.
  if (text.includes('[BGLIMIT]') && outOfUsage()) {
    msgStart();
    out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'toolu_agent1', name: 'Agent', input: { run_in_background: true, description: 'sleeper' } }] } });
    setTasks([T1]);
    sys('task_started', { task_id: 'agent1', run_id: 'r1', tool_use_id: 'toolu_agent1', description: 'sleeper', subagent_type: 'general-purpose', is_backgrounded: true, task_type: 'local_agent' });
    out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_agent1', content: 'Async agent launched successfully.' }] }, tool_use_result: { isAsync: true, status: 'async_launched', agentId: 'agent1' } });
    result("You've hit your limit · resets 4pm (Asia/Karachi)", true);
    setTimeout(() => { sys('task_updated', { task_id: 'agent1', run_id: 'r1', patch: { status: 'completed', end_time: Date.now() } }); setTasks([]); }, HELPER_MS);
    return;
  }
  if (text.includes('[E429]')) { result('API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Number of request tokens has exceeded your per-minute rate limit"}}', true); return; }
  // [SPEND] (Dec 7, 2026, seen live at 1:36 AM PKT): a Team plan out of its 5-hour usage with the org's extra-usage cap
  // reached. Claude Code writes a <synthetic> reply tagged error "rate_limit" (apiError usage_limit_reached in the chat
  // file) in these words; the turn then ends flagged as an error. [SPENDOK]: the same words, the end not flagged.
  if ((text.includes('[SPEND]') || text.includes('[SPENDOK]')) && outOfUsage()) {
    const words = "You've hit your org's monthly spend limit · run /usage-credits to ask your admin for a higher limit · your 5-hour limit resets 2:40am (Asia/Karachi)";
    out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, error: 'rate_limit', message: { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text: words }] } });
    keep('assistant', { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text: words }] });
    result(words, text.includes('[SPEND]')); return;
  }
  // [RATE99] / [RATE100]: Claude Code reports, mid-run, that this account has used 99% (100%) of its 5-hour limit
  for (const [tag, used] of [['[RATE99]', 0.99], ['[RATE100]', 1]]) if (text.includes(tag)) out({ type: 'rate_limit_event', session_id: SID, rate_limit_info: { status: 'allowed_warning', unifiedWindows: { five_hour: { utilization: used, resetsAt: Math.floor(Date.now() / 1000) + 3600, status: 'allowed_warning' } } } });
  // [STAMP]: its first words carry the time they were written (STAMP:<ms>); the reply ends 700 ms later, as a
  // real reply keeps streaming, so the app shows the words while it works
  if (text.includes('[STAMP]')) {
    msgStart();
    out({ type: 'stream_event', session_id: SID, parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'STAMP:' + Date.now() } } });
    setTimeout(() => { out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'text', text: 'stamped' }] } }); keep('assistant', { role: 'assistant', model: 'fake', content: [{ type: 'text', text: 'stamped' }] }); result('stamped'); }, 700);
    return;
  }
  // [ASK]: asks with AskUserQuestion ("Pick one": Red or Blue) and answers PICKED <the answer> once the app replies
  if (text.includes('[ASK]')) {
    const rid = 'ask-' + Date.now();
    out({ type: 'control_request', request_id: rid, request: { subtype: 'can_use_tool', tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Pick one', header: 'Colour', multiSelect: false, options: [{ label: 'Red', description: 'warm' }, { label: 'Blue', description: 'cool' }] }] } } });
    waitingAsk = (resp) => { const ans = (resp && resp.response && resp.response.updatedInput && resp.response.updatedInput.answers) || {}; say('PICKED ' + (Object.values(ans)[0] || 'nothing')); result('PICKED'); };
    return;
  }
  // [PERM] (Dec 18, 2026): asks for a permission (Bash: echo hi) and answers 'PERM <allow or deny>: <the app's words>' once the app replies
  if (text.includes('[PERM]')) {
    const rid = 'perm-' + Date.now();
    out({ type: 'control_request', request_id: rid, request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'echo hi' } } });
    waitingAsk = (resp) => { const r = (resp && resp.response) || {}; say('PERM ' + (r.behavior || 'nothing') + (r.message ? ': ' + r.message : '')); result('PERM'); };
    return;
  }
  if (text.includes('[BG]') || text.includes('[FLICKER]')) {
    msgStart();
    out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'toolu_agent1', name: 'Agent', input: { run_in_background: true, description: 'sleeper' } }] } });
    setTasks([T1]);
    sys('task_started', { task_id: 'agent1', run_id: 'r1', tool_use_id: 'toolu_agent1', description: 'sleeper', subagent_type: 'general-purpose', is_backgrounded: true, task_type: 'local_agent' });
    out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_agent1', content: 'Async agent launched successfully.' }] }, tool_use_result: { isAsync: true, status: 'async_launched', agentId: 'agent1' } });
    sys('task_progress', { task_id: 'agent1', run_id: 'r1', tool_use_id: 'toolu_agent1', description: 'Running Sleep for 30 seconds', usage: { total_tokens: 18579, tool_uses: 1, duration_ms: 1297 }, last_tool_name: 'Bash' });
    say('LAUNCHED'); result('LAUNCHED');
    if (text.includes('[FLICKER]')) setTimeout(() => {
      sys('task_updated', { task_id: 'agent1', run_id: 'r1', patch: { status: 'completed', end_time: Date.now() } });
      setTasks([]);
      setTimeout(() => { setTasks([T2]); setTimeout(() => setTasks([]), HELPER_MS); }, 150);
    }, HELPER_MS);
    else setTimeout(() => {
      sys('task_updated', { task_id: 'agent1', run_id: 'r1', patch: { status: 'completed', end_time: Date.now() } });
      sys('task_notification', { task_id: 'agent1', run_id: 'r1', tool_use_id: 'toolu_agent1', status: 'completed', output_file: 'x' });
      tasks = []; sys('background_tasks_changed', { tasks: [] });
      setTimeout(() => { sys('init', { cwd: process.cwd(), model: 'fake' }); say('HELPER DONE'); result('HELPER DONE'); maybeExit(); }, 50);
    }, HELPER_MS);
    return;
  }
  if (text.includes('[STEP]')) return step(text);
  // TM_FAKE_ANSWER (Dec 18, 2026, "Write it for me"): every plain message is answered with exactly this text (\n for a new line)
  if (process.env.TM_FAKE_ANSWER) { say(process.env.TM_FAKE_ANSWER.replace(/\\n/g, '\n')); result('ANSWER'); return; }
  { const jam = require('./jam-replies.cjs').reply(text); if (jam) { say(jam.text); result('ANSWER'); return; } } // a chat of a jam answers from a script (Dec 31, 2026)
  say('ANSWER ' + text.replace(/\[[A-Z]+\]/g, '').trim()); result('ANSWER');
}
// [STEP]: a Bash step of TM_FAKE_STEP_MS (default 400). Messages that come in meanwhile wait in a queue, as in
// Claude Code 2.1.331 (Dec 2, 2026): at the step's end each queued item is echoed with isReplay, in queue order,
// and a background task's notice is queued and echoed the same way as a message you sent ([NOTICE]: one is queued
// half-way through the step; [NOTICE-FIRST]: right at its start). [LATE]: the turn ends with only the notice
// taken; the messages left in the queue are answered as a next turn of the same process.
// [FAIL] with [STEP]: the step ends and the turn ends in an error (an API error after a step); messages still queued
// then run as a next turn 60 ms later, unless withdrawn (cancel_async_message) before that.
const STEP_MS = Number(process.env.TM_FAKE_STEP_MS) || 400;
const NOW_GRACE_MS = Number(process.env.TM_FAKE_NOW_GRACE_MS) || 5000; // Claude Code 2.1.331 waited 5.0 s (Dec 3, 2026)
const NOTICE = '<task-notification>\n<task-id>bg1</task-id>\n<status>completed</status>\n<summary>Monitor event: "watch" fired</summary>\n</task-notification>';
let stepping = false; const queued = []; let stepTimer = null; // queued: { text, uuid, priority }
const notice = () => ({ text: NOTICE, uuid: null, priority: 'later' });
const answerQueued = () => { // the messages left in the queue, as a next turn of the same process
  const rest = queued.splice(0); if (!rest.length) return;
  setTimeout(() => { sys('init', { cwd: process.cwd(), model: 'fake' }); for (const q of rest) echo(q.text); say('ANSWER ' + rest.map((q) => q.text).join(' + ')); result('ANSWER'); }, 30);
};
const cutStep = (content) => { // the step Claude is on ends here, cut short
  clearTimeout(stepTimer); stepping = false;
  out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_step', is_error: true, content }] } });
};
function step(text) {
  stepping = true;
  msgStart();
  out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'toolu_step', name: 'Bash', input: { command: 'sleep 1' } }] } });
  if (text.includes('[NOTICE-FIRST]')) queued.push(notice());
  if (text.includes('[NOTICE]')) setTimeout(() => queued.push(notice()), STEP_MS / 2);
  // [HALT]: the messages that came in meanwhile are never taken (they stay queued until withdrawn): a run that waits
  // for their turn must not wait forever
  const halt = text.includes('[HALT]');
  stepTimer = setTimeout(() => {
    out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_step', content: 'done' }] } });
    stepping = false;
    if (text.includes('[FAIL]')) { result('API Error: overloaded', true); if (!halt) setTimeout(answerQueued, 60); return; }
    const late = text.includes('[LATE]');
    const now = late || halt ? queued.filter((q) => q.text === NOTICE) : queued.slice();
    for (const q of now) { queued.splice(queued.indexOf(q), 1); echo(q.text); }
    say('STEP DONE' + now.filter((q) => q.text !== NOTICE).map((q) => ', ' + q.text).join('')); result('STEP DONE');
    if (late && !halt) answerQueued();
  }, STEP_MS);
}
// A message with priority "now" while a step runs (Claude Code 2.1.331, Dec 3, 2026): NOW_GRACE_MS later, if the step is
// still running, it is cut ("interrupt"), the turn ends as a success, and the queue is answered as a next turn.
function preempt() {
  if (!stepping) return;
  cutStep('<tool_use_error>Error calling tool (Bash): interrupt</tool_use_error>');
  result('');
  answerQueued();
}
// An interrupt while a step runs. send_now: the waiting messages reach the model now (the step is cut, the turn ends
// with error_during_execution, the queue is answered next). cancel_queued: the waiting messages are dropped first.
// Without either (or with nothing waiting) it is a Stop: the fake ends, as before.
function interrupt(m) {
  const r = m.request; const ids = queued.filter((q) => q.uuid).map((q) => q.uuid);
  if (r.cancel_queued) {
    const cancelled = queued.filter((q) => q.uuid).map((q) => q.uuid); for (let i = queued.length - 1; i >= 0; i--) if (queued[i].uuid) queued.splice(i, 1);
    out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { still_queued: [], cancelled } } });
    process.exit(0);
  }
  if (r.send_now && stepping && queued.length) {
    out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { still_queued: ids, send_now: 'stopped' } } });
    cutStep("The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.");
    out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'text', text: '[Request interrupted by user for tool use]' }] } });
    result('', true);
    answerQueued();
    return;
  }
  process.exit(0);
}

// TM_FAKE_IN_FILE: every line the app writes to the fake, as it came (tests read what the app asked for).
let buf = '';
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (process.env.TM_FAKE_IN_FILE) require('fs').appendFileSync(process.env.TM_FAKE_IN_FILE, line + '\n');
    const sub = m.type === 'control_request' && m.request ? m.request.subtype : null;
    if (sub === 'interrupt') interrupt(m);
    else if (sub === 'cancel_async_message') { // withdraw a waiting message
      const i2 = queued.findIndex((q) => q.uuid && q.uuid === m.request.message_uuid); if (i2 >= 0) queued.splice(i2, 1);
      out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { cancelled: i2 >= 0 } } });
    } else if (sub === 'set_model' && m.request.model === 'refuse-me') { // a model Claude Code will not switch to
      out({ type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'refuse-me needs usage-credits consent: run /model first' } });
    } else if (sub === 'set_model' || sub === 'set_permission_mode' || sub === 'apply_flag_settings') {
      out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: sub === 'set_model' ? { model: m.request.model } : sub === 'set_permission_mode' ? { mode: m.request.mode } : undefined } });
    } else if (m.type === 'control_response' && waitingAsk) { const f2 = waitingAsk; waitingAsk = null; f2(m.response); }
    else if (m.type === 'user') {
      const text = typeof m.message.content === 'string' ? m.message.content : JSON.stringify(m.message.content);
      if (!stepping) onUser(text);
      else {
        const q = { text, uuid: m.uuid || null, priority: m.priority || 'next' };
        if (q.priority === 'now') { queued.unshift(q); setTimeout(preempt, NOW_GRACE_MS); } else queued.push(q);
      }
    }
  }
});
process.stdin.on('end', () => { ended = true; maybeExit(); });
