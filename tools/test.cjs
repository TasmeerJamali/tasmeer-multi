// The whole test suite, some files at a time, slowest first (Dec 24, 2026). Before each file a lane waits until enough memory is free, so
// the PC never gets near its limit; files that use a browser or fixed ports share one lane. A file that fails is run once more alone at the
// end, to tell a real failure from a busy PC; one that hangs is ended first. The tests' own folders go into one folder in Temp, which is deleted with everything in it.
// usage: node tools/test.cjs [only files matching] [--lanes=3] [--free=1700] [--limit=240]      (--free: MB that must be free before a file starts; --limit: seconds one file may take)
const { spawn, execFile } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const root = path.join(__dirname, '..'); const opt = (name, or) => Number((process.argv.find((a) => a.startsWith('--' + name + '=')) || '').split('=')[1]) || or; const LANES = opt('lanes', 3); const MIN = opt('free', 1700) * 1024 * 1024; const LIMIT = opt('limit', 240) * 1000; const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const times = path.join(os.tmpdir(), 'tasmeer-multi-test-times.json'); let was = {}; try { was = JSON.parse(fs.readFileSync(times, 'utf8')); } catch { /* first time */ }
const files = fs.readdirSync(path.join(root, 'test')).filter((f) => f.endsWith('.test.cjs') && (!only || new RegExp(only).test(f))).sort((a, b) => (was[b] || 5) - (was[a] || 5));
const single = (f) => /^browser-|^desktop-|^long-chat|^net-client|^worktrees|^hub-term|^term/.test(f);
const alone = files.filter(single); const rest = files.filter((f) => !single(f)); const out = {}; const t0 = Date.now(); let low = Infinity;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-suite-')); const ENV = { ...process.env, TEMP: TMP, TMP, TMPDIR: TMP }; // the tests' own folders go in here and are deleted with it (Dec 22: 15,000 old ones, 2.5 GB, were lying in Temp)
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.log('left behind: ' + TMP); } });
async function room() { let said = false; while (os.freemem() < MIN) { if (!said) { said = true; console.log(`waiting: ${Math.round(os.freemem() / 1048576)} MB free`); } await wait(1500); } }
function run(f) {
  return new Promise((resolve) => {
    const t = Date.now(); const c = spawn(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=60000', path.join('test', f)], { cwd: root, windowsHide: true, env: ENV }); let b = '';
    const late = setTimeout(() => { b += '\n\u2716 it hung: ended after ' + LIMIT / 1000 + ' s\n'; if (process.platform === 'win32') execFile('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {}); else c.kill('SIGKILL'); }, LIMIT);
    c.stdout.on('data', (d) => { b += d; low = Math.min(low, os.freemem()); }); c.stderr.on('data', (d) => { b += d; });
    c.on('close', (code) => { clearTimeout(late); const n = (k) => Number((b.match(new RegExp('^\u2139 ' + k + ' (\\d+)', 'm')) || [0, 0])[1]); resolve({ code, s: (Date.now() - t) / 1000, tests: n('tests'), pass: n('pass'), fail: n('fail'), skipped: n('skipped'), log: b }); });
  });
}
async function lane(q) { for (;;) { const f = q.shift(); if (!f) return; await room(); out[f] = await run(f); if (out[f].code) console.log(`FAILED ${f} (${out[f].fail} of ${out[f].tests})`); const n = Object.keys(out).length; if (n % 15 === 0) console.log(`${n} of ${files.length} files, ${Math.round((Date.now() - t0) / 1000)} s, ${Math.round(os.freemem() / 1048576)} MB free`); } }
(async () => {
  await Promise.all([lane(alone).then(() => lane(rest)), ...Array.from({ length: LANES - 1 }, async (_x, i) => { await wait(400 * (i + 1)); await lane(rest); })]);
  const again = Object.keys(out).filter((f) => out[f].code); const real = [];
  for (const f of again) { await room(); const r = await run(f); console.log(`${f} alone: ${r.code ? 'FAILS AGAIN' : 'passes, so the PC was busy'}`); if (r.code) real.push([f, r]); out[f] = r; }
  const sum = (k) => Object.values(out).reduce((n, r) => n + r[k], 0);
  for (const [f, r] of real) console.log(`--- ${f}\n` + r.log.split('\n').filter((l) => /^\u2716|Error|actual|expected/.test(l)).slice(0, 12).join('\n').slice(0, 1500));
  fs.writeFileSync(times, JSON.stringify(Object.fromEntries(Object.entries(out).map(([f, r]) => [f, Math.round(r.s * 10) / 10]))));
  console.log(`SUITE ${files.length} files, ${sum('tests')} tests: ${sum('pass')} pass, ${sum('fail')} fail, ${sum('skipped')} skipped, in ${Math.round((Date.now() - t0) / 1000)} s; least free memory ${Math.round(low / 1048576)} MB; run again alone: ${again.length}`);
  process.exit(real.length ? 1 : 0);
})();
