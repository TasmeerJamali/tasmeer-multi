// Unattended-run safety (Dec 18, 2026), the parts that need no hub: the never-allow list, how it reaches Claude Code
// (--disallowedTools, only for unattended runs: argv check against the fake Claude), and Codex's sandbox choice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_CODEX_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-codex.cjs')}"`;
process.env.TM_BG_GRACE_MS = '200';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-unat-'));
const home = path.join(tmp, 'home'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
process.env.HOME = home; process.env.USERPROFILE = home;
const engine = require('../src/engine.js');
const U = require('../src/unattended.js');
const shims = path.join(tmp, 'bin'); fs.mkdirSync(shims);
for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(shims, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(shims, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
process.env.PATH = shims + path.delimiter + process.env.PATH;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(20); } };
test.after(async () => { await sleep(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* busy */ } });
let n = 0;
async function argvOf(acct, chat) {
  const f = path.join(tmp, 'argv-' + (++n) + '.jsonl'); process.env.TM_FAKE_ARGV_FILE = f; const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') }, ...chat }, prompt: 'hello' }, (e) => events.push(e));
  await until(() => events.some((e) => e.kind === 'done')); try { h.stop(); } catch { /* done */ }
  return fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))[0].argv;
}
const CLAUDE = { id: 'main-claude', engine: 'claude', name: 'Claude', main: true };
const CODEX = { id: 'main-codex', engine: 'codex', name: 'Codex', main: true };

test('the default never-allow list names the five dangers', () => {
  const all = U.DEFAULT_NEVER.join('\n');
  assert.match(all, /git push \* main/); assert.match(all, /git push \* master/);
  assert.match(all, /git push --force/); assert.match(all, /git push -f/);
  assert.match(all, /rm -rf \//); assert.match(all, /rm -rf ~/);
  assert.match(all, /mkfs/); assert.match(all, /format \*/);
  assert.match(all, /curl \* \| sh/); assert.match(all, /wget \* \| bash/);
  assert.equal(U.cleanList(U.DEFAULT_NEVER).length, U.DEFAULT_NEVER.length, 'every default is a rule the command line can carry');
  assert.deepEqual(U.neverList({}), U.DEFAULT_NEVER); assert.deepEqual(U.neverList({ neverAllow: ['Bash(x)'] }), ['Bash(x)'], 'the person\'s own list replaces the defaults');
  assert.deepEqual(U.neverList({ neverAllow: [] }), [], 'an emptied list stays empty');
});

test('rules the command line cannot carry are refused; the list is cleaned', () => {
  assert.equal(U.cleanRule('Bash(a,b)'), ''); assert.equal(U.cleanRule('Bash("x")'), ''); assert.equal(U.cleanRule('Bash(%PATH%)'), '');
  assert.equal(U.cleanRule('  Bash(git push *)  '), 'Bash(git push *)'); assert.equal(U.cleanRule('x'.repeat(201)), '');
  assert.deepEqual(U.cleanList(['Bash(a)', 'Bash(a)', '', null, 'Bash(b)']), ['Bash(a)', 'Bash(b)']);
  assert.deepEqual(U.disallowedArgs([]), []);
  assert.deepEqual(U.disallowedArgs(['Bash(a *)', 'Edit']), ['--disallowedTools', '"Bash(a *),Edit"']);
});

test('how long a question may wait: the setting, else 10 minutes', () => {
  assert.equal(U.askMinutes({}), 10); assert.equal(U.askMinutes({ askTimeoutMin: 3 }), 3); assert.equal(U.askMinutes({ askTimeoutMin: 0 }), 10); assert.equal(U.askMinutes({ askTimeoutMin: 99999 }), 10);
  assert.match(U.autoDenyNote('Bash', 10), /10 minutes/); assert.match(U.autoDenyNote('Bash', 1), /1 minute,/);
});

test('Claude: --disallowedTools only for an unattended run, in every mode, with the list given', async () => {
  const never = ['Bash(git push * main)', 'Bash(rm -rf ~)'];
  for (const mode of ['full', 'edit', 'ask']) {
    const on = await argvOf(CLAUDE, { mode, unattended: true, never });
    const i = on.indexOf('--disallowedTools'); assert.ok(i > 0, mode + ': flag present');
    assert.equal(on[i + 1], never.join(','));
    if (mode === 'full') assert.equal(on[on.indexOf('--permission-mode') + 1], 'bypassPermissions', 'still Bypass: the list is what holds');
  }
  const off = await argvOf(CLAUDE, { mode: 'full' });
  assert.ok(!off.includes('--disallowedTools'), 'an ordinary run is not limited');
  const empty = await argvOf(CLAUDE, { mode: 'full', unattended: true, never: [] });
  assert.ok(!empty.includes('--disallowedTools'), 'an emptied list sends no flag');
});

test('Codex: an unattended Full access run uses the workspace-write sandbox; an ordinary one keeps bypass; Edit and Ask are unchanged', async () => {
  const un = await argvOf(CODEX, { mode: 'full', unattended: true });
  assert.ok(!un.includes('--dangerously-bypass-approvals-and-sandbox')); assert.ok(un.includes('sandbox_mode=workspace-write'));
  assert.ok((await argvOf(CODEX, { mode: 'full' })).includes('--dangerously-bypass-approvals-and-sandbox'));
  assert.ok((await argvOf(CODEX, { mode: 'ask', unattended: true })).includes('sandbox_mode=read-only'));
  assert.ok((await argvOf(CODEX, { mode: 'edit', unattended: true })).includes('sandbox_mode=workspace-write'));
});
