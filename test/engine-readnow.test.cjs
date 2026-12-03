// Claude reads what you send while it works (Dec 3, 2026). Tasmeer: "new mesg and a force msg claude ona curent task
// it should and must read that". His Dec 2 message ("just answer the buyer one for now please") went into the reply at
// 17:01:30 and was read at 17:10:50, behind a 9.5-minute watch step. What Claude Code 2.1.331 does, tested that day:
// a message with priority "now" cuts the step after 5 s and is answered at once; an interrupt with send_now does the
// same for a message already waiting; cancel_queued and cancel_async_message withdraw a waiting message; set_model,
// apply_flag_settings and set_permission_mode change an idle process in place.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_FAKE_STEP_MS = '5000'; // a long step: anything that ends early was cut short
process.env.TM_FAKE_NOW_GRACE_MS = '100';
process.env.TM_BG_GRACE_MS = '300';
const engine = require('../src/engine.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-readnow-'));
const acct = { engine: 'claude', id: 'fake', main: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 4000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(15); } };
const all = [];
let n = 0;
// One run of the fake; `onStep` runs once its step has started. `inbox()`: every line the app wrote to it.
function start(prompt, onStep) {
  const events = []; const inFile = path.join(tmp, 'in-' + (++n) + '.jsonl'); process.env.TM_FAKE_IN_FILE = inFile;
  const r = { events, t0: Date.now(), has: (k) => events.some((e) => e.kind === k), done: () => events.find((e) => e.kind === 'done'), said: () => events.filter((e) => e.kind === 'said').map((e) => e.text) };
  r.inbox = () => { try { return fs.readFileSync(inFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  r.h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt }, (e) => {
    events.push(e);
    if (onStep && e.kind === 'tool' && e.name === 'Bash') setTimeout(() => onStep(r), 50);
  });
  all.push(r.h);
  return r;
}
const answered = (r, text) => r.events.some((e) => e.kind === 'text' && e.text.includes('ANSWER') && e.text.includes(text));
test.after(async () => {
  for (const h of all) { try { h.stop(); } catch { /* gone */ } }
  await sleep(400); // the fakes exit first: Windows keeps a folder that is a running process's folder
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* still closing: the temp folder stays */ }
});

test('every message goes in with an id of its own, and say() gives that id back', async () => {
  let id = null;
  const r = start('[STEP] a long step', (rr) => { id = rr.h.say('also this'); });
  await until(() => id !== null);
  assert.match(String(id), /^[0-9a-f-]{36}$/);
  await until(() => r.inbox().filter((m) => m.type === 'user').length === 2);
  const sent = r.inbox().filter((m) => m.type === 'user');
  assert.equal(sent.length, 2);
  assert.ok(sent.every((m) => /^[0-9a-f-]{36}$/.test(m.uuid)), 'the first message has an id too');
  assert.equal(sent[1].uuid, id);
  assert.equal(sent[1].priority, undefined, 'a plain message waits for the step: no priority');
  r.h.stop();
});

test('Send now: a message with priority "now" cuts the step short and is answered at once, in the same run', async () => {
  const r = start('[STEP] a long step', (rr) => rr.h.say('read this now', { now: true }));
  await until(() => r.has('done'));
  assert.ok(Date.now() - r.t0 < 3000, 'the 5 s step was cut short');
  assert.equal(r.inbox().filter((m) => m.type === 'user')[1].priority, 'now');
  assert.deepEqual(r.said(), ['read this now']);
  assert.ok(!r.done().error, 'no error: ' + r.done().error);
  assert.ok(answered(r, 'read this now'));
});

test('Read it now: a message waiting behind the step is read at once (Claude Code\'s send-now interrupt)', async () => {
  let ok = null;
  const r = start('[STEP] a long step', (rr) => { rr.h.say('read this'); setTimeout(() => { ok = rr.h.readNow(); }, 50); });
  await until(() => r.has('done'));
  assert.equal(ok, true);
  assert.ok(Date.now() - r.t0 < 3000, 'the 5 s step was cut short');
  const intr = r.inbox().find((m) => m.type === 'control_request' && m.request.subtype === 'interrupt');
  assert.equal(intr.request.send_now, true);
  const kinds = r.events.map((e) => e.kind);
  assert.ok(kinds.indexOf('turn-end') >= 0 && kinds.indexOf('turn-end') < kinds.indexOf('said'), 'the stopped turn is a pause, then the message is taken');
  assert.deepEqual(r.said(), ['read this']);
  assert.ok(!r.done().error, 'no error: ' + r.done().error);
  assert.ok(answered(r, 'read this'));
});

test('Read it now does nothing when no message waits', async () => {
  let ok = null;
  const r = start('[STEP] a long step', (rr) => { ok = rr.h.readNow(); });
  await until(() => ok !== null);
  assert.equal(ok, false);
  assert.ok(!r.inbox().some((m) => m.type === 'control_request'), 'nothing was asked of Claude Code');
  r.h.stop();
});

test('Take back: a waiting message is withdrawn and never answered; the step goes on', async () => {
  let back = null;
  const r = start('[STEP] a long step', async (rr) => { const id = rr.h.say('oops, not this'); back = await rr.h.takeBack(id); });
  await until(() => back !== null);
  assert.equal(back, true);
  const ask = r.inbox().find((m) => m.type === 'control_request' && m.request.subtype === 'cancel_async_message');
  assert.ok(ask && /^[0-9a-f-]{36}$/.test(ask.request.message_uuid));
  await until(() => r.has('done'), 8000);
  assert.ok(Date.now() - r.t0 >= 4900, 'the step was not cut');
  assert.deepEqual(r.said(), []);
  assert.ok(!answered(r, 'oops'));
  assert.ok(!r.done().error);
});

test('Take back is refused once Claude has the message', async () => {
  let id = null; let back = null;
  const r = start('[STEP] a long step', (rr) => { id = rr.h.say('read this now', { now: true }); });
  await until(() => r.has('said'));
  back = await r.h.takeBack(id);
  assert.equal(back, false);
  await until(() => r.has('done'));
});

test('Stop with a message waiting: Claude Code drops it, and the run hands it back as not read', async () => {
  const r = start('[STEP] a long step', (rr) => { rr.h.say('later please'); setTimeout(() => rr.h.stop(), 50); });
  await until(() => r.has('done'));
  await until(() => r.inbox().some((m) => m.type === 'control_request' && m.request.subtype === 'interrupt'));
  const intr = r.inbox().find((m) => m.type === 'control_request' && m.request.subtype === 'interrupt');
  assert.equal(intr.request.cancel_queued, true);
  assert.equal(r.done().error, 'Stopped.');
  assert.deepEqual(r.done().untaken, ['later please']);
});

// Review, Dec 3: withdrawing the message right after a failed turn could race Claude Code taking it as its next turn
// (answered by the process AND sent again by the app). Now the run waits for that next turn, as after any turn.
test('An error while a message waits: Claude Code takes it next, in the same run, and it is answered once', async () => {
  const keep = process.env.TM_FAKE_STEP_MS; process.env.TM_FAKE_STEP_MS = '600';
  try {
    const r = start('[STEP][FAIL] a step that ends in an error', (rr) => rr.h.say('then do this'));
    await until(() => r.has('done'));
    assert.equal(r.events.filter((e) => e.kind === 'text' && !e.partial && /ANSWER then do this/.test(e.text)).length, 1, 'answered once (its finished words)');
    assert.deepEqual(r.done().untaken || [], []);
    assert.ok(!r.inbox().some((m) => m.type === 'control_request' && m.request.subtype === 'cancel_async_message'), 'nothing withdrawn');
  } finally { process.env.TM_FAKE_STEP_MS = keep; }
});

// Review, Dec 3: a run that waits for a message Claude Code never takes (an echo that does not match, a late withdrawal)
// stayed "working" forever. After a quiet spell (TM_TURN_GAP_MS, 20 s in use) it withdraws the message and hands it back.
test('A message Claude Code never takes: after a quiet spell the run ends and hands it back, withdrawn first', async () => {
  const keep = [process.env.TM_FAKE_STEP_MS, process.env.TM_TURN_GAP_MS]; process.env.TM_FAKE_STEP_MS = '400'; process.env.TM_TURN_GAP_MS = '500';
  try {
    const r = start('[STEP][HALT] a step', (rr) => rr.h.say('lost in the echo'));
    await until(() => r.has('done'), 5000);
    assert.ok(!r.done().error, 'no error: ' + r.done().error);
    assert.deepEqual(r.done().untaken, ['lost in the echo']);
    assert.ok(r.inbox().some((m) => m.type === 'control_request' && m.request.subtype === 'cancel_async_message'), 'withdrawn from Claude Code first');
    assert.ok(!answered(r, 'lost in the echo'));
  } finally { [process.env.TM_FAKE_STEP_MS, process.env.TM_TURN_GAP_MS] = keep; }
});

test('The same after a failed turn: its error shows and the message is handed back', async () => {
  const keep = [process.env.TM_FAKE_STEP_MS, process.env.TM_TURN_GAP_MS]; process.env.TM_FAKE_STEP_MS = '400'; process.env.TM_TURN_GAP_MS = '500';
  try {
    const r = start('[STEP][FAIL][HALT] a step that fails', (rr) => rr.h.say('then do this'));
    await until(() => r.has('done'), 5000);
    assert.match(String(r.done().error), /overloaded/);
    assert.deepEqual(r.done().untaken, ['then do this']);
  } finally { [process.env.TM_FAKE_STEP_MS, process.env.TM_TURN_GAP_MS] = keep; }
});

test('A run that ends with every message read hands nothing back', async () => {
  const keep = process.env.TM_FAKE_STEP_MS; process.env.TM_FAKE_STEP_MS = '400';
  try {
    const r = start('[STEP] a short step', (rr) => rr.h.say('and this'));
    await until(() => r.has('done'));
    assert.deepEqual(r.said(), ['and this']);
    assert.deepEqual(r.done().untaken || [], []);
  } finally { process.env.TM_FAKE_STEP_MS = keep; }
});

test('setLive changes the model, effort and mode of an idle process in place, before the next message', async () => {
  const keep = process.env.TM_FAKE_STEP_MS; process.env.TM_FAKE_STEP_MS = '400';
  try {
    const r = start('[BG] start a helper');
    await until(() => r.has('done'));
    assert.equal(r.h.canTake(), true, 'idle between turns while its helper works');
    assert.equal(await r.h.setLive({ model: 'sonnet', effort: 'low', mode: 'ask' }), true, 'true once Claude Code took all three');
    await until(() => r.inbox().filter((m) => m.type === 'control_request').length === 3);
    const asks = r.inbox().filter((m) => m.type === 'control_request').map((m) => m.request);
    assert.deepEqual(asks, [{ subtype: 'set_model', model: 'sonnet' }, { subtype: 'apply_flag_settings', settings: { effortLevel: 'low' } }, { subtype: 'set_permission_mode', mode: 'default' }]);
    const ev2 = []; assert.equal(r.h.next('TWO', (e) => ev2.push(e)), true);
    await until(() => ev2.some((e) => e.kind === 'done'));
    assert.ok(ev2.some((e) => e.kind === 'text' && /ANSWER TWO/.test(e.text)));
    r.h.stop();
  } finally { process.env.TM_FAKE_STEP_MS = keep; }
});

test('setLive refuses while a reply runs (Claude Code takes a model change only between turns)', async () => {
  let ok = null;
  const r = start('[STEP] a long step', async (rr) => { ok = await rr.h.setLive({ model: 'sonnet' }); });
  await until(() => ok !== null);
  assert.equal(ok, false);
  r.h.stop();
});

// Review, Dec 3: a change Claude Code refuses (a model that needs usage-credits consent) was taken as made: the chat then
// ran on the old model while the window showed the new one.
test('setLive is false when Claude Code refuses a change', async () => {
  const keep = process.env.TM_FAKE_STEP_MS; process.env.TM_FAKE_STEP_MS = '400';
  try {
    const r = start('[BG] start a helper');
    await until(() => r.has('done'));
    assert.equal(await r.h.setLive({ model: 'refuse-me', effort: 'low' }), false);
    r.h.stop();
  } finally { process.env.TM_FAKE_STEP_MS = keep; }
});

// Its helpers never see the user's messages: the note every Claude run gets (src/mcp/run-note.txt) said the app's chat
// tools "replace the Claude app's SendMessage, ListAgents", which reads as "SendMessage does not work here". Claude Code
// 2.1.331's SendMessage reaches a helper that is still running, at its next step (tested Dec 3, 2026).
test('the run note: the user\'s messages reach Claude while it works, and Claude passes them on to its running helpers', () => {
  const note = fs.readFileSync(path.join(__dirname, '..', 'src', 'mcp', 'run-note.txt'), 'utf8');
  assert.doesNotMatch(note, /replace the Claude app's SendMessage/);
  assert.match(note, /while you were working/);
  assert.match(note, /SendMessage/);
  assert.match(note, /TaskStop/);
});
