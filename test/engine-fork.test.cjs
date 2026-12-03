// Side chats (Dec 3, 2026): a Claude run can start as a fork of another chat, up to a chosen entry, the way
// Claude Code 2.1.331 does it (claude -p --resume <main> --fork-session --resume-session-at <uuid>, checked on
// this PC that day: a new session id, the main chat's file byte for byte the same). The fake Claude stands in;
// its chat files live in a temp home that is a copy of test/fixtures/home, never the real one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-fork-'));
const home = path.join(tmp, 'home');
fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
process.env.HOME = home; process.env.USERPROFILE = home; // the fake keeps its chats under this home
const argvFile = path.join(tmp, 'argv.jsonl');
process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_FAKE_HOME_WRITE = '1';
process.env.TM_FAKE_ARGV_FILE = argvFile;
process.env.TM_BG_GRACE_MS = '300';
const engine = require('../src/engine.js');

const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const FIRST = '11111111-1111-4111-8111-111111111111'; const SECOND = '22222222-2222-4222-8222-222222222222';
const mainFile = path.join(home, '.claude', 'projects', '-tmp-demo', MAIN + '.jsonl');
const acct = { engine: 'claude', id: 'main-claude', main: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(20); } };
const all = [];
function start(chat, prompt) {
  const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'ask', bridge: { file: path.join(tmp, 'mcp.json') }, ...chat }, prompt }, (e) => events.push(e));
  all.push(h);
  return { events, done: () => events.some((e) => e.kind === 'done') };
}
const lastArgv = () => JSON.parse(fs.readFileSync(argvFile, 'utf8').trim().split('\n').pop()).argv;
function sessionFile(sid) {
  const root = path.join(home, '.claude', 'projects');
  for (const d of fs.readdirSync(root)) { const f = path.join(root, d, sid + '.jsonl'); if (fs.existsSync(f)) return f; }
  return null;
}
test.after(async () => {
  for (const h of all) { try { h.stop(); } catch { /* gone */ } }
  await sleep(500);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a process may still hold it */ }
});

test('a forked run starts from the main session up to the given entry, under a new id, and leaves the main file alone', async () => {
  const before = fs.readFileSync(mainFile);
  const r = start({ fork: { from: MAIN, at: FIRST } }, 'hello side');
  await until(r.done);
  const argv = lastArgv(); const i = argv.indexOf('--resume');
  assert.deepEqual(argv.slice(i, i + 5), ['--resume', MAIN, '--fork-session', '--resume-session-at', FIRST]);
  const sid = (r.events.find((e) => e.kind === 'session') || {}).id;
  assert.ok(sid && sid !== MAIN, 'a new session id: ' + sid);
  const file = sessionFile(sid); assert.ok(file, 'the fork has a file of its own');
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].uuid, FIRST, 'it starts with the main chat\'s history');
  assert.ok(!lines.some((x) => x.uuid === SECOND), 'nothing after the chosen entry');
  assert.ok(lines.every((x) => x.sessionId === sid), 'every line is the fork\'s own');
  assert.deepEqual(fs.readFileSync(mainFile), before, 'the main chat\'s file is the same');
});

test('a run with a session id does not fork', async () => {
  const r = start({ sessionId: MAIN, fork: { from: 'some-other-session', at: FIRST } }, 'hello main');
  await until(r.done);
  const argv = lastArgv();
  assert.equal(argv[argv.indexOf('--resume') + 1], MAIN);
  assert.ok(!argv.includes('--fork-session'));
  assert.ok(!argv.includes('--resume-session-at'));
});
