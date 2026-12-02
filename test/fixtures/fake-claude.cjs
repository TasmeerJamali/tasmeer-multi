// A fake Claude Code for tests (stream-json in and out), scripted like the real run logged in
// .superpowers/sdd/bug5-spike/spike-A.log (Dec 1, 2026, Claude Code 2.1.331).
// The first message picks the scenario by a tag in its text:
//   [BG]       starts a background agent, answers LAUNCHED. After TM_FAKE_HELPER_MS (default 1200) the agent ends:
//              task_updated, task_notification, background_tasks_changed [], then a turn the fake starts by itself
//              (init, "HELPER DONE", result).
//   [FLICKER]  like [BG], but the list goes empty and, 150 ms later, holds a second task, which ends after
//              TM_FAKE_HELPER_MS more (list empty, no turn of its own).
//   [ERR]      an error result.
// Any other message: init, echo, "ANSWER <text>", result. Every message taken is echoed (isReplay).
// Reads an interrupt control request as "stop now". Exits when stdin ends and no task is left.
const HELPER_MS = Number(process.env.TM_FAKE_HELPER_MS) || 1200;
const SID = 'fake-session-1';
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const sys = (subtype, rest) => out({ type: 'system', subtype, session_id: SID, uuid: 'u' + Math.random(), ...rest });
const T1 = { task_id: 'agent1', run_id: 'r1', task_type: 'local_agent', subagent_type: 'general-purpose', description: 'sleeper' };
const T2 = { task_id: 'agent2', run_id: 'r2', task_type: 'local_bash', description: 'second job' };
let tasks = []; let ended = false; let turns = 0;
const setTasks = (l) => { tasks = l; sys('background_tasks_changed', { tasks: l }); maybeExit(); };
function maybeExit() { if (ended && !tasks.length) setTimeout(() => process.exit(0), 20); }
const msgStart = () => out({ type: 'stream_event', session_id: SID, parent_tool_use_id: null, event: { type: 'message_start' } });
function say(text) {
  msgStart();
  out({ type: 'stream_event', session_id: SID, parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'text', text }] } });
}
const result = (text, err) => out({ type: 'result', subtype: err ? 'error_during_execution' : 'success', is_error: !!err, result: text, num_turns: ++turns, total_cost_usd: 0, session_id: SID });
const echo = (text) => out({ type: 'user', isReplay: true, session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: text } });

function onUser(text) {
  sys('init', { cwd: process.cwd(), model: 'fake' });
  echo(text);
  if (text.includes('[ERR]')) { say('boom'); result('boom', true); return; }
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
  say('ANSWER ' + text.replace(/\[[A-Z]+\]/g, '').trim()); result('ANSWER');
}
// [STEP]: a Bash step of TM_FAKE_STEP_MS (default 400). Messages that come in meanwhile wait in a queue, as in
// Claude Code 2.1.331 (Dec 2, 2026): at the step's end each queued item is echoed with isReplay, in queue order,
// and a background task's notice is queued and echoed the same way as a message you sent ([NOTICE]: one is queued
// half-way through the step; [NOTICE-FIRST]: right at its start). [LATE]: the turn ends with only the notice
// taken; the messages left in the queue are answered as a next turn of the same process.
const STEP_MS = Number(process.env.TM_FAKE_STEP_MS) || 400;
const NOTICE = '<task-notification>\n<task-id>bg1</task-id>\n<status>completed</status>\n<summary>Monitor event: "watch" fired</summary>\n</task-notification>';
let stepping = false; const queued = []; let stepTimer = null; let stepText = '';
function step(text) {
  stepping = true; stepText = text;
  msgStart();
  out({ type: 'assistant', session_id: SID, parent_tool_use_id: null, message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'toolu_step', name: 'Bash', input: { command: 'sleep 1' } }] } });
  if (text.includes('[NOTICE-FIRST]')) queued.push(NOTICE);
  if (text.includes('[NOTICE]')) setTimeout(() => queued.push(NOTICE), STEP_MS / 2);
  stepTimer = setTimeout(() => {
    out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_step', content: 'done' }] } });
    stepping = false;
    const late = text.includes('[LATE]');
    const now = late ? queued.filter((q) => q === NOTICE) : queued.slice();
    for (const q of now) { queued.splice(queued.indexOf(q), 1); echo(q); }
    say('STEP DONE' + now.filter((q) => q !== NOTICE).map((q) => ', ' + q).join('')); result('STEP DONE');
    if (late && queued.length) { const rest = queued.splice(0); setTimeout(() => { sys('init', { cwd: process.cwd(), model: 'fake' }); for (const q of rest) echo(q); say('ANSWER ' + rest.join(' + ')); result('ANSWER'); }, 30); }
  }, STEP_MS);
}

// An interrupt while a step runs and messages wait (Claude Code 2.1.331, Dec 2, 2026): the step is cancelled, the
// turn ends with error_during_execution, and the waiting messages are taken as the next turn of the same process.
function stopStep(requestId) {
  clearTimeout(stepTimer); stepping = false;
  out({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response: { still_queued: [] } } });
  out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_step', is_error: true, content: "The user doesn't want to proceed with this tool use." }] } });
  out({ type: 'user', session_id: SID, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'text', text: '[Request interrupted by user for tool use]' }] } });
  out({ type: 'result', subtype: 'error_during_execution', is_error: true, result: '', num_turns: ++turns, total_cost_usd: 0, session_id: SID });
  const rest = queued.splice(0);
  setTimeout(() => { sys('init', { cwd: process.cwd(), model: 'fake' }); for (const q of rest) echo(q); say('ANSWER ' + rest.join(' + ')); result('ANSWER'); }, 30);
}

let buf = '';
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (m.type === 'control_request' && m.request && m.request.subtype === 'interrupt') { if (stepping && queued.length) stopStep(m.request_id); else process.exit(0); }
    else if (m.type === 'user') {
      const text = typeof m.message.content === 'string' ? m.message.content : JSON.stringify(m.message.content);
      if (stepping) queued.push(text); else onUser(text);
    }
  }
});
process.stdin.on('end', () => { ended = true; maybeExit(); });
