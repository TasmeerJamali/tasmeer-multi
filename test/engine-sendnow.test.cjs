// "Send now": a message sent into a running reply is known to be taken only when Claude Code echoes THAT message
// (Dec 2, 2026, Tasmeer: "when sent a msg and hit send it now it should like be taken under claude, idk if thats
// happening here or not"). Recorded that day with Claude Code 2.1.331: a background task's notice that is queued
// while a step runs is echoed with isReplay exactly like a message from this app ("<task-notification>..."). Counting
// echoes counted those notices as his messages: "Claude has it" could show too early, and a reply could end while
// his message still waited (its answer then came as a turn of its own, and his message was never marked).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_FAKE_STEP_MS = '500';
process.env.TM_BG_GRACE_MS = '300';
const engine = require('../src/engine.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-sendnow-'));
const acct = { engine: 'claude', id: 'fake', main: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(15); } };
const all = [];
function start(prompt, { sayOnStep } = {}) {
  const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt }, (e) => {
    events.push(e);
    if (sayOnStep && e.kind === 'tool' && e.name === 'Bash') setTimeout(() => h.say(sayOnStep), 50);
  });
  all.push(h);
  return { h, events, said: () => events.filter((e) => e.kind === 'said'), has: (k) => events.some((e) => e.kind === k) };
}
test.after(async () => {
  for (const h of all) { try { h.stop(); } catch { /* gone */ } }
  await sleep(400); // the fakes exit first: Windows keeps a folder that is a running process's folder
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* still closing: the temp folder stays */ }
});

test('a message sent while a step runs is "taken" once, when Claude Code echoes it', async () => {
  const r = start('[STEP] run a step', { sayOnStep: 'also say BANANA' });
  await until(() => r.has('done'));
  assert.deepEqual(r.said().map((e) => e.text), ['also say BANANA']);
  assert.ok(r.events.some((e) => e.kind === 'text' && /BANANA/.test(e.text)));
});

test("a background notice echoed beside it is not the message: it is not counted as taken", async () => {
  const r = start('[STEP][NOTICE-FIRST] run a step', { sayOnStep: 'just answer the buyer one' });
  await until(() => r.has('done'));
  assert.deepEqual(r.said().map((e) => e.text), ['just answer the buyer one']);
});

test('the notice taken alone at a step end does not mark the message, and the reply waits for its answer', async () => {
  const r = start('[STEP][NOTICE][LATE] run a step', { sayOnStep: 'just answer the buyer one' });
  await until(() => r.has('turn-end') || r.has('done'));
  assert.ok(r.has('turn-end'), 'the first turn ended with the message still waiting: the reply goes on');
  assert.deepEqual(r.said(), [], 'not taken yet');
  await until(() => r.has('done'));
  assert.deepEqual(r.said().map((e) => e.text), ['just answer the buyer one']);
  assert.ok(r.events.some((e) => e.kind === 'text' && /ANSWER just answer the buyer one/.test(e.text)));
});

// "Stop the step" (Dec 2, 2026): a message can wait minutes behind a long step (his message waited 9 min behind a
// 10-minute watch command). stopStep() sends Claude Code's own interrupt: the step is cancelled, the turn ends with
// error_during_execution, and the waiting message is taken at once as the next turn, in the same run (tested live
// with Claude Code 2.1.331). That interrupted turn is a pause, not an error.
test('Stop the step: the step is cut short and the waiting message is taken at once, in the same run', async () => {
  const keep = process.env.TM_FAKE_STEP_MS; process.env.TM_FAKE_STEP_MS = '5000'; // a long step
  try {
    const events = []; const t0 = Date.now(); let h;
    h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt: '[STEP] a long step' }, (e) => {
      events.push(e);
      if (e.kind === 'tool' && e.name === 'Bash') setTimeout(() => { h.say('read this now'); setTimeout(() => events.push({ kind: 'stop-called', ok: h.stopStep() }), 100); }, 50);
    });
    all.push(h);
    await until(() => events.some((e) => e.kind === 'done'), 4000);
    assert.ok(Date.now() - t0 < 3000, 'the 5 s step was cut short');
    assert.equal(events.find((e) => e.kind === 'stop-called').ok, true);
    const kinds = events.map((e) => e.kind);
    assert.ok(kinds.indexOf('turn-end') >= 0 && kinds.indexOf('turn-end') < kinds.indexOf('said'), 'the stopped turn is a pause, then the message is taken');
    assert.deepEqual(events.filter((e) => e.kind === 'said').map((e) => e.text), ['read this now']);
    const done = events.find((e) => e.kind === 'done'); assert.ok(!done.error, 'no error: ' + done.error);
    assert.ok(events.some((e) => e.kind === 'text' && /ANSWER read this now/.test(e.text)));
  } finally { process.env.TM_FAKE_STEP_MS = keep; }
});

test('Stop the step does nothing when no message waits', async () => {
  const r = start('[STEP] run a step');
  await until(() => r.has('tool'));
  assert.equal(r.h.stopStep(), false);
  await until(() => r.has('done'));
  assert.ok(!r.events.find((e) => e.kind === 'done').error);
});
