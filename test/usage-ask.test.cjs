// A Claude account's limits, asked the light way (Dec 22, 2026; src/engine.js probeUsage). `/usage` also adds up the whole local chat
// history: 7 to 88 s and about 15 s of CPU a time on the author's PC, for 3 accounts every 3 minutes. Claude Code's own request
// `get_usage` with skip_behaviors gives the same numbers in half a second. A stand-in `claude` first on PATH: no real CLI, no account.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ENGINE = path.join(__dirname, '..', 'src', 'engine.js'); const WIN = process.platform === 'win32';
// shaped like the real answer of Claude Code 2.1.354 (numbers made up, cut to what matters)
const ANSWER = { session: { total_cost_usd: 0 }, subscription_type: 'team', rate_limits_available: true, rate_limits: { five_hour: { utilization: 28, resets_at: '2026-12-22T18:50:00+00:00' }, seven_day: { utilization: 87, resets_at: '2026-12-23T06:00:00+00:00' }, seven_day_opus: null,
  limits: [{ kind: 'session', group: 'session', percent: 28, resets_at: '2026-12-22T18:50:00+00:00', scope: null }, { kind: 'weekly_all', group: 'weekly', percent: 87, resets_at: '2026-12-23T06:00:00+00:00', scope: null },
    { kind: 'weekly_scoped', group: 'weekly', percent: 0, resets_at: '2026-12-23T06:00:00+00:00', scope: { model: { display_name: 'Fable', id: null }, surface: null } }] } };
const TEXT = 'You are using your subscription\n\nCurrent session: 28% used · resets Dec 22, 11:50pm (Asia/Karachi)\nCurrent week (all models): 87% used · resets Dec 23, 11am (Asia/Karachi)\nCurrent week (Fable): 0% used · resets Dec 23, 11am (Asia/Karachi)';

// mode: what the stand-in knows. It writes one line per start: 'ask' (the stream-json question) or 'text' (/usage).
function probe(mode, extra = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-usage-')); const bin = path.join(tmp, 'bin'); const home = path.join(tmp, 'home'); fs.mkdirSync(bin); fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); const log = path.join(tmp, 'log.txt'); const js = path.join(tmp, 'claude.js');
  fs.writeFileSync(js, `const fs = require('fs'); const stream = process.argv.includes('--input-format'); fs.appendFileSync(${JSON.stringify(log)}, (stream ? 'ask' : 'text') + ' ' + process.argv.slice(2).join(' ') + '\\n'); let b = '';
    process.stdin.on('data', (d) => { b += d; if (stream && b.includes('\\n')) { const m = JSON.parse(b.split('\\n')[0]); const out = (r) => process.stdout.write(JSON.stringify({ type: 'control_response', response: { request_id: m.request_id, ...r } }) + '\\n');
      if (${JSON.stringify(mode)} === 'old') { out({ subtype: 'error', error: 'Unsupported control request subtype: get_usage' }); return; } if (m.request.subtype !== 'get_usage' || m.request.skip_behaviors !== true) { out({ subtype: 'error', error: 'wrong question' }); return; }
      out({ subtype: 'success', response: ${JSON.stringify(mode)} === 'none' ? { rate_limits_available: false, rate_limits: null } : ${JSON.stringify(ANSWER)} }); } });
    process.stdin.on('end', () => { if (!stream) { process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', result: ${JSON.stringify(TEXT)} }) + '\\n'); process.exit(0); } });`);
  fs.writeFileSync(path.join(bin, 'claude.cmd'), `@node "${js}" %*\r\n`); fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 });
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...extra }; const old = env.PATH || env.Path; for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|path$)/i.test(k)) delete env[k]; env.PATH = bin + path.delimiter + old;
  try { const out = execFileSync(process.execPath, ['-e', `const e = require(${JSON.stringify(ENGINE)}); e.probeUsage(${JSON.stringify(tmp)}, { id: 'main-claude', engine: 'claude', main: true }).then((r) => { process.stdout.write(JSON.stringify(r)); setTimeout(() => process.exit(0), 300); });`], { env, encoding: 'utf8', windowsHide: true, timeout: 40000 });
    return { r: JSON.parse(out), starts: fs.readFileSync(log, 'utf8').trim().split('\n') }; } finally { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a stand-in still closing */ } }
}
const short = (u) => u.windows.map((w) => [w.label, w.used]);

test('the limits come from the light question alone, with the exact reset times', () => {
  const { r, starts } = probe('new');
  assert.deepEqual(short(r), [['5-hour', 28], ['Weekly', 87], ['Week Fable', 0]]); assert.deepEqual(r.windows.map((w) => new Date(w.resetsAt).toISOString()), ['2026-12-22T18:50:00.000Z', '2026-12-23T06:00:00.000Z', '2026-12-23T06:00:00.000Z']);
  assert.equal(r.source, 'usage'); assert.equal(r.extra, ''); assert.ok(Date.now() - r.at < 60000);
  assert.equal(starts.length, 1, 'one start, and /usage was not needed'); assert.match(starts[0], /^ask /); assert.match(starts[0], /--strict-mcp-config/, 'none of the login\'s tool servers are started'); assert.match(starts[0], /--no-session-persistence/);
});

test('it says the same as /usage did, word for word in the names', () => {
  assert.deepEqual(short(probe('new').r), short(probe('old').r));
});

test('a Claude Code that does not know the question, or has no limits to give at that moment, is asked the old way', () => {
  for (const mode of ['old', 'none']) { const { r, starts } = probe(mode); assert.deepEqual(short(r), [['5-hour', 28], ['Weekly', 87], ['Week Fable', 0]], mode); assert.deepEqual(starts.map((s) => s.split(' ')[0]), ['ask', 'text'], mode); }
});
