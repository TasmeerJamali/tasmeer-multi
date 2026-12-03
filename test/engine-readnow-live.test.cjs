// Opt-in live check (TM_LIVE_CLAUDE=1): the real Claude Code, a few cents of haiku, in a throwaway folder; the chats it
// makes are deleted at the end. While a 45 s foreground step runs: Read it now makes Claude read a waiting message at
// once; Send now (priority "now") does the same by itself; Take back withdraws a waiting message, which Claude never
// answers (Dec 3, 2026; Tasmeer: "new mesg and a force msg claude ona curent task it should and must read that").
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LIVE = process.env.TM_LIVE_CLAUDE === '1';
const STEP = 'Use the Bash tool in the foreground (do not use run_in_background) to run exactly this command and nothing else: node -e "setTimeout(()=>console.log(\'waited\'),45000)". After it finishes, reply with the single word FINISHED.';
const opts = { skip: !LIVE && 'set TM_LIVE_CLAUDE=1 to run (uses the real claude, haiku)', timeout: 150000 };
let engine; let tmp; const sids = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(100); } };
function start(onStep) {
  const ev = []; const r = { ev, texts: () => ev.filter((e) => e.kind === 'text' && !e.partial).map((e) => e.text).join(' | '), done: () => ev.find((e) => e.kind === 'done') };
  r.h = engine.run(tmp, { acct: { engine: 'claude', id: 'live', main: true }, chat: { cwd: tmp, mode: 'full', model: 'haiku', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt: STEP }, (e) => {
    ev.push(e);
    if (e.kind === 'session') sids.add(e.id);
    if (e.kind === 'tool' && e.name === 'Bash' && !e.sub && !r.stepAt) { r.stepAt = Date.now(); setTimeout(() => onStep(r), 3000); }
  });
  return r;
}
test.before(() => { if (!LIVE) return; delete process.env.TM_CLAUDE_EXE; engine = require('../src/engine.js'); tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-readnow-live-')); });
test.after(async () => {
  if (!LIVE) return;
  await sleep(1500);
  // the throwaway chats Claude Code kept for this folder, under the main account's projects
  const dir = path.join(os.homedir(), '.claude', 'projects', fs.realpathSync(tmp).replace(/[^A-Za-z0-9]/g, '-'));
  for (const id of sids) { try { fs.rmSync(path.join(dir, id + '.jsonl'), { force: true }); fs.rmSync(path.join(dir, id), { recursive: true, force: true }); } catch { /* gone */ } }
  try { if (fs.existsSync(dir) && fs.readdirSync(dir).every((f) => f === 'memory')) fs.rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* in use */ }
});

test('live: Read it now makes Claude read a message waiting behind a 45 s step at once', opts, async () => {
  let ok = null; let sentAt = 0;
  const r = start((rr) => { rr.h.say('New instruction from me: reply with just the word PINEAPPLE.'); sentAt = Date.now(); setTimeout(() => { ok = rr.h.readNow(); }, 1500); });
  await until(() => r.done(), 90000);
  assert.equal(ok, true);
  assert.ok(!r.done().error, 'error: ' + r.done().error);
  assert.deepEqual(r.ev.filter((e) => e.kind === 'said').map((e) => e.text), ['New instruction from me: reply with just the word PINEAPPLE.']);
  assert.match(r.texts(), /PINEAPPLE/);
  assert.ok(Date.now() - sentAt < 30000, 'read long before the 45 s step would have ended: ' + (Date.now() - sentAt) + ' ms');
});

test('live: Send now (priority now) makes Claude stop the step and read it, by itself', opts, async () => {
  let sentAt = 0;
  const r = start((rr) => { rr.h.say('New instruction from me: reply with just the word MANGO.', { now: true }); sentAt = Date.now(); });
  await until(() => r.done(), 90000);
  assert.ok(!r.done().error, 'error: ' + r.done().error);
  assert.match(r.texts(), /MANGO/);
  assert.ok(Date.now() - sentAt < 30000, 'read long before the 45 s step would have ended: ' + (Date.now() - sentAt) + ' ms');
});

test('live: Take back withdraws a waiting message, and Claude never answers it', opts, async () => {
  let back = null;
  const r = start(async (rr) => { const id = rr.h.say('New instruction from me: reply with just the word BANANA.'); back = await rr.h.takeBack(id); rr.h.stop(); });
  await until(() => r.done(), 90000);
  assert.equal(back, true);
  assert.equal(r.done().error, 'Stopped.');
  assert.deepEqual(r.done().untaken || [], [], 'nothing to hand back: it was taken back');
  await sleep(3000);
  assert.doesNotMatch(r.texts(), /BANANA/);
});
