// A made-up `codex app-server` for tests (Dec 3, 2026): JSON-RPC, one message per line, over stdin and stdout, like
// Codex 0.155.0's. It answers the calls Tasmeer Multi makes and writes each one as a line { method, params } to
// TM_FAKE_ARGV_FILE. It ends when its input ends.
//   thread/turns/list  -> { data: FAKE_CODEX_TURNS (JSON, newest first), nextCursor: null }
//   thread/fork        -> { thread: { id: FAKE_CODEX_FORK_ID or 'fork-1' } }, or an error when FAKE_CODEX_FORK_ERROR is set
//   thread/unsubscribe -> { status: 'unsubscribed' }; thread/delete and the rest -> {}
const fs = require('fs');
if (process.argv[2] !== 'app-server') { process.stderr.write('fake codex: only app-server\n'); process.exit(2); }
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
    else if (m.method === 'thread/fork') { if (process.env.FAKE_CODEX_FORK_ERROR) refuse(m.id, process.env.FAKE_CODEX_FORK_ERROR); else answer(m.id, { thread: { id: process.env.FAKE_CODEX_FORK_ID || 'fork-1' } }); }
    else if (m.method === 'thread/unsubscribe') answer(m.id, { status: 'unsubscribed' });
    else answer(m.id, {});
  }
});
process.stdin.on('end', () => process.exit(0));
