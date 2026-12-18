// The terminal's shell work, for real (Dec 19, 2026): commands run by the real shell of this computer (PowerShell on Windows, bash on
// Linux) in a temporary folder. Ctrl+C must end a long process and the child it started, on Windows and on Linux.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const T = require('../src/term');

const WIN = process.platform === 'win32';
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-term-')));
const rm = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 25000, what = 'it') { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } }
const lines = (t) => t.buf.lines().map((l) => l.map((s) => s.t).join(''));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
async function runIn(t, cmd) { const r = t.run(cmd); assert.ok(r.ok, JSON.stringify(r)); await until(() => !t.running, 30000, 'the command to end'); return t; }
const js = (d, name, body) => { fs.writeFileSync(path.join(d, name), body); return `node ${name}`; };

test('a command runs in the terminal folder and its output can be read', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, js(d, 'hello.js', "console.log('hello from the terminal')"));
    const l = lines(t);
    assert.equal(l[0], '$ node hello.js');
    assert.ok(l.includes('hello from the terminal'), l.join('|'));
    assert.match(l[l.length - 1], /^\[exit 0, [\d.]+ s\]$/);
    assert.equal(t.exit.code, 0); assert.equal(t.running, false);
    await runIn(t, js(d, 'where.js', "console.log('cwd=' + process.cwd())"));
    assert.ok(lines(t).includes('cwd=' + d));
  } finally { rm(d); }
});

test('cd is remembered for the next command; other shell variables are not', async () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'sub'));
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, 'cd sub');
    assert.equal(t.cwd, path.join(d, 'sub'));
    await runIn(t, js(path.join(d, 'sub'), 'where.js', "console.log('cwd=' + process.cwd())"));
    assert.ok(lines(t).includes('cwd=' + path.join(d, 'sub')));
    await runIn(t, 'cd ..');
    assert.equal(t.cwd, d);
    await runIn(t, 'cd nowhere-here'); // a failed cd leaves the folder alone
    assert.equal(t.cwd, d); assert.notEqual(t.exit.code, 0);
  } finally { rm(d); }
});

test('the environment: colours asked for, NO_COLOR gone, the chat\'s TM_PORT_BASE passed on', async () => {
  const d = tmp(); const saved = process.env.NO_COLOR; process.env.NO_COLOR = '1';
  try {
    const t = T.createTerm({ cwd: d, env: { TM_PORT_BASE: '45120' } });
    await runIn(t, js(d, 'env.js', "console.log(['FORCE_COLOR=' + process.env.FORCE_COLOR, 'NO_COLOR=' + process.env.NO_COLOR, 'TM_PORT_BASE=' + process.env.TM_PORT_BASE, 'CMD=' + process.env.TM_TERM_CMD].join(' '))"));
    assert.ok(lines(t).includes('FORCE_COLOR=1 NO_COLOR=undefined TM_PORT_BASE=45120 CMD=undefined'), lines(t).join('|')); // the command text is not passed on either
  } finally { if (saved === undefined) delete process.env.NO_COLOR; else process.env.NO_COLOR = saved; rm(d); }
});

test('stdout and stderr appear together, in the order they were written', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, js(d, 'order.js', "const s = (ms) => new Promise((r) => setTimeout(r, ms)); (async () => { console.log('one'); await s(150); console.error('two'); await s(150); console.log('three'); await s(150); console.error('four'); })();"));
    const l = lines(t).filter((x) => /^(one|two|three|four)$/.test(x));
    assert.deepEqual(l, ['one', 'two', 'three', 'four']);
  } finally { rm(d); }
});

test('colour codes from a tool arrive as spans; a \\r progress line ends as its last state', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, js(d, 'pretty.js', "process.stdout.write('\\x1b[31mred\\x1b[0m plain\\n'); process.stdout.write('p 10%\\rp 50%\\rp 100%\\n'); console.log('after');"));
    const red = t.buf.lines().find((l) => l.some((s) => s.t === 'red'));
    assert.ok(red && red.find((s) => s.t === 'red').fg === 1);
    const l = lines(t); assert.ok(l.includes('p 100%')); assert.ok(!l.some((x) => /p 10%|p 50%/.test(x)));
  } finally { rm(d); }
});

test('a failing command shows its exit code', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, js(d, 'bad.js', "console.error('it broke'); process.exit(3);"));
    assert.equal(t.exit.code, 3);
    const l = lines(t); assert.ok(l.includes('it broke')); assert.match(l[l.length - 1], /^\[exit 3, /);
  } finally { rm(d); }
});

test('the output cap: 5,600 printed lines leave the last 5,000 and a count of what was dropped', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    await runIn(t, js(d, 'many.js', "let s = ''; for (let i = 1; i <= 5600; i++) s += 'row ' + i + '\\n'; process.stdout.write(s);"));
    assert.equal(t.buf.lines().length, 5000); assert.ok(t.buf.dropped >= 600);
    assert.ok(lines(t).includes('row 5600')); assert.ok(!lines(t).includes('row 1'));
  } finally { rm(d); }
});

test('a running command takes lines of input; a second command while one runs is refused', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    t.run(js(d, 'ask.js', "process.stdout.write('Name? '); process.stdin.once('data', (x) => { console.log('hi ' + String(x).trim()); process.exit(0); });"));
    await until(() => lines(t).some((x) => x.includes('Name? ')), 25000, 'the question');
    assert.match(t.run('echo no').error, /still running/);
    assert.deepEqual(t.input('Ana'), { ok: true });
    await until(() => !t.running, 25000, 'the end');
    assert.ok(lines(t).includes('hi Ana'));
    assert.match(t.input('late').error, /No command/);
  } finally { rm(d); }
});

test('Ctrl+C ends a long process and the child it started (stop kills the whole tree)', async () => {
  const d = tmp();
  try {
    fs.writeFileSync(path.join(d, 'child.js'), 'setInterval(() => {}, 1000);');
    const cmd = js(d, 'parent.js', "const c = require('child_process').spawn(process.execPath, ['child.js'], { stdio: 'ignore' }); require('fs').writeFileSync('pids.txt', process.pid + ',' + c.pid); console.log('started'); setInterval(() => {}, 1000);");
    const t = T.createTerm({ cwd: d });
    t.run(cmd);
    await until(() => fs.existsSync(path.join(d, 'pids.txt')) && fs.readFileSync(path.join(d, 'pids.txt'), 'utf8').includes(','), 25000, 'the pids');
    const [parent, child] = fs.readFileSync(path.join(d, 'pids.txt'), 'utf8').split(',').map(Number);
    assert.ok(alive(parent), 'the parent runs'); assert.ok(alive(child), 'the child runs'); assert.ok(t.running, 'the terminal says running');
    assert.equal(t.stop(), true);
    await until(() => !t.running, 15000, 'the stop');
    await until(() => !alive(parent) && !alive(child), 15000, 'both processes to be gone');
    assert.equal(t.exit.stopped, true);
    assert.ok(lines(t).some((x) => /^\[stopped after /.test(x)), lines(t).join('|'));
    assert.equal(t.stop(), false); // nothing is running now
    await runIn(t, js(d, 'again.js', "console.log('still works')")); assert.ok(lines(t).includes('still works')); // the terminal is usable again
  } finally { rm(d); }
});

test('a long-running process (a "dev server") keeps running and shows as running until stopped', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    t.run(js(d, 'serve.js', "console.log('listening'); setInterval(() => {}, 1000);"));
    await until(() => lines(t).includes('listening'), 25000, 'the server line');
    await wait(500); assert.equal(t.running, true); assert.ok(t.pid > 0);
    t.stop(); await until(() => !t.running, 15000, 'the stop');
  } finally { rm(d); }
});

test('refused cleanly: an empty command, a huge one, a folder that is gone', async () => {
  const d = tmp();
  try {
    const t = T.createTerm({ cwd: d });
    assert.match(t.run('   ').error, /Type a command/);
    assert.match(t.run('x'.repeat(T.MAX_COMMAND + 1)).error, /too long/);
    rm(d); assert.match(t.run('echo hi').error, /is gone/);
  } finally { rm(d); }
});

test('the shell starts with the command in the environment, never in its argument list', () => {
  const secret = 'echo "needs quotes" && curl --token=abc123';
  for (const kind of ['powershell', 'bash', 'sh']) {
    const inv = T.invocation(kind, secret, 'tok');
    assert.ok(!inv.args.join(' ').includes('abc123'), kind + ' put the command in its arguments');
    assert.equal(inv.env.TM_TERM_CMD, secret);
  }
  assert.equal(T.pickShell('', 'win32'), 'powershell'); assert.equal(T.pickShell('cmd', 'win32'), 'cmd'); assert.equal(T.pickShell('cmd', 'linux', () => true), 'bash');
  assert.equal(T.pickShell('', 'linux', () => false), 'sh'); assert.deepEqual(T.shellsFor('win32'), ['powershell', 'cmd']);
});

test('the folder marker is cut out of the output, even when a chunk ends inside it', () => {
  const f = T.markerFilter('abc'); const M = '\u0001TMabc:C:\\work\u0001';
  assert.equal(f.push('done\n' + M), 'done\n'); assert.equal(f.cwd, 'C:\\work');
  const g = T.markerFilter('abc'); let out = '';
  for (const piece of ['out ', '\u0001T', 'Mabc:/ho', 'me/x\u0001', 'tail']) out += g.push(piece);
  assert.equal(out, 'out tail'); assert.equal(g.cwd, '/home/x');
  const h = T.markerFilter('abc'); assert.equal(h.push('a\u0001b'), 'a\u0001b'); // an unrelated control character is kept
  const k = T.markerFilter('abc'); assert.equal(k.push('x\u0001TM'), 'x'); assert.equal(k.end(), '\u0001TM');
});

test('cmd keeps its folder by following cd (and cd /d, a drive letter, chains)', () => {
  const dirs = new Set(['C:\\a', 'C:\\a\\b', 'C:\\x', 'D:\\']);
  const ex = (p) => dirs.has(p); const dir = (p) => dirs.has(p);
  const R = (cwd, cmd) => { const real = path.resolve; return T.afterCd(cwd, cmd, ex, dir); };
  if (!WIN) return; // path.resolve is Windows-style only on Windows
  assert.equal(R('C:\\a', 'cd b'), 'C:\\a\\b'); assert.equal(R('C:\\a\\b', 'cd ..'), 'C:\\a'); assert.equal(R('C:\\a', 'cd /d C:\\x'), 'C:\\x');
  assert.equal(R('C:\\a', 'cd nowhere'), 'C:\\a'); assert.equal(R('C:\\a', 'cd b && dir'), 'C:\\a\\b'); assert.equal(R('C:\\a', 'D:'), 'D:\\');
});

test('on Windows, Command Prompt works too', { skip: !WIN }, async () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'sub'));
  try {
    const t = T.createTerm({ cwd: d, kind: 'cmd' });
    await runIn(t, 'echo from cmd'); assert.ok(lines(t).some((x) => x.trim() === 'from cmd'));
    await runIn(t, 'cd sub'); assert.equal(t.cwd, path.join(d, 'sub'));
    await runIn(t, 'exit /b 4'); assert.equal(t.exit.code, 4);
  } finally { rm(d); }
});
