// A Claude run outlives its turn while background helpers work (Dec 2, 2026). Driven against a fake Claude
// Code (test/fixtures/fake-claude.cjs) scripted like the real run logged on Dec 1: stdin stays open after a
// result while a helper is listed, a next message goes to the SAME process, a turn Claude starts by itself is
// reported as a wake, and input closes only after the list has been empty for a grace period.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_FAKE_HELPER_MS = '400';
process.env.TM_BG_GRACE_MS = '500';
const engine = require('../src/engine.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-bg-'));
const acct = { engine: 'claude', id: 'fake', main: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(15); } };
const all = [];
function start(prompt) {
  const events = []; const t0 = Date.now();
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt }, (e) => events.push({ ...e, at: Date.now() - t0 }));
  all.push(h);
  return { h, events, has: (k) => events.some((e) => e.kind === k), count: (k) => events.filter((e) => e.kind === k).length };
}
test.after(() => { for (const h of all) { try { h.stop(); } catch { /* gone */ } } fs.rmSync(tmp, { recursive: true, force: true }); });

test('stdin stays open after a result while a helper is listed, and canTake() is true', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  assert.equal(r.h.canTake(), true);
  assert.equal(r.h.alive(), true);
  assert.deepEqual(r.h.bgTasks().map((t) => t.id), ['agent1']);
  r.h.stop(); await until(() => r.has('exit'));
});

test('next() delivers a second message to the SAME process; the new listener gets its text and done', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  const pid = r.h.pid; const second = [];
  assert.equal(r.h.next('hello again', (e) => second.push(e)), true);
  await until(() => second.some((e) => e.kind === 'done'));
  assert.equal(r.h.pid, pid);
  assert.ok(second.some((e) => e.kind === 'text' && /ANSWER hello again/.test(e.text)));
  assert.equal(r.count('done'), 1, 'the first listener got no second done');
  assert.ok(!second.some((e) => e.kind === 'said'), 'the echo of the message that opens a turn is not a "said"');
  r.h.stop(); await until(() => second.some((e) => e.kind === 'exit'));
});

test('a turn Claude starts by itself is a wake, then its text and done', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  const later = []; r.h.rebind((e) => later.push(e));
  await until(() => later.some((e) => e.kind === 'done'), 4000);
  const k = later.map((e) => e.kind);
  assert.ok(k.indexOf('wake') >= 0 && k.indexOf('wake') < k.indexOf('done'));
  assert.ok(later.some((e) => e.kind === 'text' && /HELPER DONE/.test(e.text)));
  r.h.stop(); await until(() => later.some((e) => e.kind === 'exit'));
});

test('when the list empties and no turn starts, input closes after the grace and exit arrives', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  const later = []; r.h.rebind((e) => later.push({ ...e, at: Date.now() }));
  await until(() => later.some((e) => e.kind === 'exit'), 6000);
  const emptied = later.find((e) => e.kind === 'bg' && e.tasks.length === 0);
  const exit = later.find((e) => e.kind === 'exit');
  assert.ok(emptied && exit);
  assert.ok(exit.at - emptied.at >= 400, 'closed only after the grace: ' + (exit.at - emptied.at));
  assert.equal(exit.code, 0);
  assert.equal(r.h.alive(), false);
});

test('the list going empty and non-empty again inside the grace cancels the close', async () => {
  const r = start('[FLICKER] start a helper');
  await until(() => r.has('done'));
  const later = []; r.h.rebind((e) => later.push(e));
  await until(() => later.filter((e) => e.kind === 'bg').length >= 2); // [] then [second]
  await sleep(700); // past the grace measured from the first empty list
  assert.equal(r.h.canTake(), true, 'still open: the second task is running');
  await until(() => later.some((e) => e.kind === 'exit'), 6000);
  assert.deepEqual(later.filter((e) => e.kind === 'bg').map((e) => e.tasks.length), [0, 1, 0]);
});

test('a result with no task closes input after the grace, not at once; a next() inside it reuses the process', async () => {
  const r = start('plain question');
  await until(() => r.has('done'));
  assert.equal(r.h.canTake(), true, 'not closed at once');
  const pid = r.h.pid; const second = [];
  assert.equal(r.h.next('and another', (e) => second.push(e)), true);
  await until(() => second.some((e) => e.kind === 'done'));
  assert.equal(r.h.pid, pid);
  assert.ok(second.some((e) => e.kind === 'text' && /ANSWER and another/.test(e.text)));
  await until(() => second.some((e) => e.kind === 'exit'), 4000); // idle again, then closed after the grace
  assert.equal(r.h.canTake(), false);
});

test('an error result closes input at once', async () => {
  const r = start('[ERR] fail');
  await until(() => r.has('exit'), 3000);
  const done = r.events.find((e) => e.kind === 'done');
  assert.ok(done.error);
  assert.equal(r.h.canTake(), false);
});

test('stop() while idle ends the process', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  r.h.stop();
  await until(() => r.has('exit'), 6000);
  assert.equal(r.h.alive(), false);
  assert.equal(r.h.canTake(), false);
});

test('bg and task events carry their fields', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  const bg = r.events.find((e) => e.kind === 'bg');
  assert.deepEqual(bg.tasks, [{ id: 'agent1', type: 'local_agent', description: 'sleeper', parent: undefined }]);
  const started = r.events.find((e) => e.kind === 'task' && e.id === 'agent1' && e.type === 'local_agent');
  assert.equal(started.toolUseId, 'toolu_agent1');
  assert.equal(started.description, 'sleeper');
  const prog = r.events.find((e) => e.kind === 'task' && e.lastTool);
  assert.equal(prog.lastTool, 'Bash'); assert.equal(prog.toolUses, 1); assert.equal(prog.tokens, 18579); assert.equal(prog.ms, 1297);
  assert.equal(prog.description, 'Running Sleep for 30 seconds');
  const later = []; r.h.rebind((e) => later.push(e));
  await until(() => later.some((e) => e.kind === 'task' && e.status === 'completed'), 4000);
  r.h.stop(); await until(() => later.some((e) => e.kind === 'exit'));
});

test('next() that cannot write leaves the listener and the turn state as they were, and returns false', async () => {
  const r = start('[BG] start a helper');
  await until(() => r.has('done'));
  h_destroyStdin(r.h);
  const second = [];
  assert.equal(r.h.next('lost', (e) => second.push(e)), false);
  assert.equal(r.h.canTake(), false);
  r.h.stop(); await until(() => r.has('exit'), 6000);
  assert.equal(second.length, 0, 'the new listener got nothing: ' + JSON.stringify(second));
  assert.equal(r.count('done'), 1, 'no "Stopped" done was sent to anyone');
});
function h_destroyStdin(h) { h._stdin.destroy(); } // the pipe to the process breaks
