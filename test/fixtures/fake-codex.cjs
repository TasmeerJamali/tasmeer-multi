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
const fs = require('fs');
// `codex exec --json ... -` (Dec 5, 2026, key accounts): writes { argv, env } to TM_FAKE_ARGV_FILE (the variables a key
// account sets; test keys are made up), reads the prompt, answers "ANSWER <prompt>" as Codex 0.155's JSON lines do.
if (process.argv[2] === 'exec') {
  const ENV_SEEN = ['TM_BYOK_KEY', 'CODEX_HOME', 'OPENAI_API_KEY'];
  if (process.env.TM_FAKE_ARGV_FILE) fs.appendFileSync(process.env.TM_FAKE_ARGV_FILE, JSON.stringify({ argv: process.argv.slice(2), env: Object.fromEntries(ENV_SEEN.filter((k) => k in process.env).map((k) => [k, process.env[k]])) }) + '\n');
  let prompt = ''; process.stdin.on('data', (d) => { prompt += d; });
  process.stdin.on('end', () => {
    const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
    out({ type: 'thread.started', thread_id: 'fake-thread-1' }); out({ type: 'turn.started' });
    // FAKE_CODEX_EXEC_REFUSE: the service refuses the model, as Codex reports it (a refusal the app may retry around)
    if (process.env.FAKE_CODEX_EXEC_REFUSE) { out({ type: 'turn.failed', error: { message: 'The model does not exist or you do not have access to it.' } }); process.exitCode = 1; return; }
    // FAKE_CODEX_EXEC_LIMIT_FOR (Dec 6, 2026): on an account it names (a comma list of parts of CODEX_HOME, or "main" for
    // the main login) the turn fails at once, as Codex says it when the plan's usage is used up
    const home = process.env.CODEX_HOME || '';
    if (String(process.env.FAKE_CODEX_EXEC_LIMIT_FOR || '').split(',').filter(Boolean).some((p) => (p === 'main' ? !home : home.includes(p)))) {
      out({ type: 'turn.failed', error: { message: "You've hit your usage limit. Try again in 2 days 3 hours." } }); process.exitCode = 1; return;
    }
    const jam = require('./jam-replies.cjs').reply(prompt); if (jam) for (const f of jam.say) { fs.mkdirSync(require('path').dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, f.text); } // a chat of a jam answers from a script (Dec 31, 2026)
    out({ type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text: jam ? jam.text : 'ANSWER ' + prompt.trim() } });
    out({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
  });
  return;
}
if (process.argv[2] !== 'app-server') { process.stderr.write('fake codex: only app-server or exec\n'); process.exit(2); }
const log = (m) => { if (process.env.TM_FAKE_ARGV_FILE) fs.appendFileSync(process.env.TM_FAKE_ARGV_FILE, JSON.stringify({ method: m.method, params: m.params || null }) + '\n'); };
const answer = (id, result) => process.stdout.write(JSON.stringify({ id, result }) + '\n');
const refuse = (id, message) => process.stdout.write(JSON.stringify({ id, error: { code: -32600, message } }) + '\n');
let buf = '';
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(line); } catch { continue; }
    log(m);
    if (m.id === undefined) continue; // a notification (initialized)
    if (m.method === 'initialize') answer(m.id, { userAgent: 'fake-codex/0.155.0' });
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
process.stdin.on('end', () => process.exit(0));
