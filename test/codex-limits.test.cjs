// Codex usage read straight from Codex (its app server's account/rateLimits/read), so the window shows the
// limits as they are now, not as they were at the last Codex reply (Nov 30, 2026: Codex moved to one weekly
// limit and reset credits; the app only learned new numbers when a GPT chat ran).
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');

// A stand-in for `codex app-server`: it answers initialize and account/rateLimits/read the way Codex 0.155 does.
const started = []; let reply = null; // reply(method, msg) -> the result object, an error object, or undefined (silence)
const cp = require('node:child_process');
cp.spawn = (exe, args, opts) => {
  const c = new EventEmitter(); c.stdin = new PassThrough(); c.stdout = new PassThrough(); c.stderr = new PassThrough();
  c.killed = false; c.kill = () => { c.killed = true; c.emit('close', null); return true; };
  const run = { exe, args, opts, sent: [], child: c }; started.push(run);
  let buf = '';
  c.stdin.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); run.sent.push(m.method);
      if (m.id === undefined) continue; // a notification
      const r = reply(m.method, m);
      if (r === undefined) continue;
      c.stdout.write(JSON.stringify(r.error ? { id: m.id, error: r.error } : { id: m.id, result: r }) + '\n');
    }
  });
  return c;
};
const engine = require('../src/engine.js');

const WEEKLY_ONLY = { rateLimits: { limitId: 'codex', planType: 'prolite', rateLimitReachedType: null, primary: { usedPercent: 66, windowDurationMins: 10080, resetsAt: 1796582344 }, secondary: null }, rateLimitResetCredits: { availableCount: 2 } };

test('maps a weekly-only snapshot, with reset credits beside the plan', () => {
  assert.deepEqual(engine.codexLimitsFrom(WEEKLY_ONLY), { windows: [{ label: 'Weekly', used: 66, resetsAt: 1796582344000 }], status: '', extra: 'plan: prolite, 2 reset credits' });
});

test('maps a 5-hour and a weekly window, and a reached limit', () => {
  const r = engine.codexLimitsFrom({ rateLimits: { planType: 'plus', rateLimitReachedType: 'rate_limit_reached', primary: { usedPercent: 12.4, windowDurationMins: 300, resetsAt: 1796500000 }, secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: null } } });
  assert.deepEqual(r.windows.map((w) => [w.label, w.used, w.resetsAt]), [['5-hour', 12, 1796500000000], ['Weekly', 40, null]]);
  assert.equal(r.status, 'rate_limit_reached');
  assert.equal(r.extra, 'plan: plus');
});

test('reads the limits through codex app-server, hidden, and closes it', async () => {
  reply = (method) => (method === 'initialize' ? { userAgent: 'codex' } : method === 'account/rateLimits/read' ? WEEKLY_ONLY : undefined);
  const before = started.length;
  const u = await engine.codexLimits('C:\\root', { id: 'main-codex', engine: 'codex', main: true });
  const run = started[before];
  assert.equal(run.exe, 'codex'); assert.deepEqual(run.args, ['app-server']); assert.equal(run.opts.windowsHide, true);
  assert.deepEqual(run.sent, ['initialize', 'initialized', 'account/rateLimits/read']);
  assert.equal(run.child.killed, true);
  assert.deepEqual(u.windows, [{ label: 'Weekly', used: 66, resetsAt: 1796582344000 }]);
  assert.ok(Math.abs(u.at - Date.now()) < 5000);
});

test('the same check brings the account\'s resets, so the account row needs no second Codex start (Dec 8, 2026)', async () => {
  const credit = { id: 'cr_1', resetType: 'codexRateLimits', status: 'available', grantedAt: 1794524201, expiresAt: 4102444800, title: 'Full reset', description: null };
  reply = (method) => (method === 'initialize' ? {} : method === 'account/rateLimits/read' ? { ...WEEKLY_ONLY, rateLimitResetCredits: { availableCount: 1, credits: [credit] } } : undefined);
  const before = started.length;
  const u = await engine.codexLimits('C:\\root', { id: 'main-codex', engine: 'codex', main: true });
  assert.equal(started.length - before, 1, 'one Codex start for both');
  assert.deepEqual(u.resets.items.map((i) => [i.id, i.title, i.usableNow, i.expiresAt]), [['cr_1', 'Full reset', true, 4102444800000]]);
});

test('an error reply becomes an error result, never a throw', async () => {
  reply = (method) => (method === 'initialize' ? {} : { error: { code: -32600, message: 'not signed in' } });
  const before = started.length;
  const u = await engine.codexLimits('C:\\root', { id: 'main-codex', engine: 'codex', main: true });
  assert.match(u.error, /not signed in/);
  assert.equal(started[before].child.killed, true);
});

test('no answer in time gives an error and closes the process', async () => {
  reply = () => undefined;
  const before = started.length;
  const u = await engine.codexLimits('C:\\root', { id: 'main-codex', engine: 'codex', main: true }, { timeoutMs: 150 });
  assert.match(u.error, /did not answer/);
  assert.equal(started[before].child.killed, true);
});
