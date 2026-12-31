// One heavy run at a time for all the chats of all jams (Dec 31, 2026; src/heavy.cjs): the script they start such a command with.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src', 'heavy.cjs');
const place = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-heavy-')); fs.copyFileSync(SRC, path.join(d, 'heavy.cjs')); return d; };
const go = (dir, args, env = {}) => new Promise((res) => { const c = spawn(process.execPath, [path.join(dir, 'heavy.cjs'), ...args], { cwd: dir, windowsHide: true, env: { ...process.env, TM_HEAVY_LOOK_MS: '40', TM_FREE_MB: '9000', ...env } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => res({ code, out })); });
const NODE = `"${process.execPath}"`;

test('it runs the command, gives its output and its end code, and lets go', async () => {
  const d = place(); fs.writeFileSync(path.join(d, 'a.js'), 'console.log("ran", process.argv[2]); process.exit(3)'); const r = await go(d, [`${NODE} a.js one`]);
  assert.equal(r.code, 3); assert.match(r.out, /ran one/); assert.ok(!fs.existsSync(path.join(d, 'heavy.lock')));
});
test('two at once go one after the other, and the second one says whom it waits for', async () => {
  const d = place(); fs.writeFileSync(path.join(d, 'b.js'), `const fs = require('fs'); fs.appendFileSync('log', 'in' + process.argv[2] + ' '); setTimeout(() => fs.appendFileSync('log', 'out' + process.argv[2] + ' '), 500);`);
  const first = go(d, [`${NODE} b.js 1`]); await new Promise((r) => { const t = setInterval(() => { if (fs.existsSync(path.join(d, 'log'))) { clearInterval(t); r(); } }, 10); }); const second = await go(d, [`${NODE} b.js 2`]); await first;
  assert.equal(fs.readFileSync(path.join(d, 'log'), 'utf8'), 'in1 out1 in2 out2 '); assert.match(second.out, /Waits for its turn.*b\.js 1/);
});
test('a lock whose owner is gone does not hold anybody up; little memory does, for a while', async () => {
  const d = place(); fs.writeFileSync(path.join(d, 'c.js'), 'console.log("ran")'); fs.mkdirSync(path.join(d, 'heavy.lock')); fs.writeFileSync(path.join(d, 'heavy.lock', 'who.json'), JSON.stringify({ pid: 999999, at: Date.now(), what: 'gone' }));
  assert.match((await go(d, [`${NODE} c.js`])).out, /ran/); const t0 = Date.now(); const r = await go(d, [`${NODE} c.js`], { TM_FREE_MB: '300', TM_HEAVY_MEM_MS: '400' }); assert.ok(Date.now() - t0 >= 400); assert.match(r.out, /memory[\s\S]*ran/);
});
test('without a command it says how it is used', async () => { const r = await go(place(), []); assert.equal(r.code, 2); assert.match(r.out, /node .*heavy\.cjs/); });
