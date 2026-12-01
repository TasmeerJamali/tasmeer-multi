// Opt-in live check (TM_LIVE_CLAUDE=1): the real Claude Code, a few cents of haiku. A helper starts in the
// background; after the first result a second message is answered by the SAME process while the helper is
// still listed; the wake turn arrives later; the process exits at the end. The helper itself stays busy (~25 s in the
// foreground): a helper that only starts a background command reports back at once, and its report then lands in the
// same turn as the second message (Claude answers both together), which is fine in use but makes this check race.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LIVE = process.env.TM_LIVE_CLAUDE === '1';
test('live: a message sent while a background helper works is answered by the same process', { skip: !LIVE && 'set TM_LIVE_CLAUDE=1 to run (uses the real claude, haiku)', timeout: 170000 }, async () => {
  delete process.env.TM_CLAUDE_EXE;
  const engine = require('../src/engine.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-bg-live-'));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(100); } };
  const t0 = Date.now(); const log = (...a) => console.log('+' + ((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
  const first = []; let h;
  try {
    const prompt = "Use the Agent tool exactly once: subagent_type general-purpose, model haiku, run_in_background true, description 'sleeper', prompt 'Run the Bash command ping -n 26 127.0.0.1 > /dev/null in the foreground (do not use run_in_background) and wait for it to finish, then reply with the single word SLEPT.' Right after launching it, reply with the single word LAUNCHED and end your turn. Do not wait for the agent and do not check on it.";
    h = engine.run(tmp, { acct: { engine: 'claude', id: 'live', main: true }, chat: { cwd: tmp, mode: 'full', model: 'haiku', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt }, (e) => { first.push(e); if (e.kind === 'done' || e.kind === 'wake' || e.kind === 'exit') log('first listener:', e.kind); });
    await until(() => first.some((e) => e.kind === 'done'), 90000);
    assert.ok(!first.find((e) => e.kind === 'done').error, 'first turn error: ' + first.find((e) => e.kind === 'done').error);
    assert.equal(h.canTake(), true, 'input stays open after the first result');
    await until(() => h.bgTasks().length > 0, 10000);
    log('after first result: bg =', h.bgTasks().map((t) => t.type + ':' + t.description).join(', '));
    const pid = h.pid; const second = [];
    assert.equal(h.next('Reply with the single word SECOND. Do not use tools.', (e) => { second.push(e); if (['wake', 'done', 'exit'].includes(e.kind)) log('second listener:', e.kind); }), true);
    await until(() => second.some((e) => e.kind === 'done'), 60000);
    const answer = second.filter((e) => e.kind === 'text' && !e.partial).map((e) => e.text).join(' ');
    log('second answer:', answer.slice(0, 40), '| bg still listed:', h.bgTasks().length, '| same pid:', h.pid === pid);
    assert.equal(h.pid, pid);
    assert.match(answer, /SECOND/);
    assert.ok(h.bgTasks().length > 0, 'the helper is still listed after the second answer');
    // the helper's report: a turn Claude starts by itself
    await until(() => second.some((e) => e.kind === 'wake'), 120000);
    await until(() => second.slice(second.findIndex((x) => x.kind === 'wake')).some((e) => e.kind === 'done'), 60000);
    log('wake turn answered:', second.filter((e) => e.kind === 'text' && !e.partial).slice(-1).map((e) => String(e.text).slice(0, 60)).join(''));
    await until(() => second.some((e) => e.kind === 'exit'), 60000);
    log('exit code', second.find((e) => e.kind === 'exit').code);
    assert.equal(h.alive(), false);
  } finally {
    try { if (h) h.stop(); } catch { /* gone */ }
    await sleep(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* in use */ }
  }
});
