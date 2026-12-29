// Limit resets in the hub (Dec 8, 2026; Tasmeer: "I want to see and when I want to activate it, I want to activate it
// from over here"). Each case runs a real hub in a child Node with a copy of test/fixtures/home, two Claude logins and
// two Codex logins (made-up login files and made-up sign-in tokens), a stand-in for Claude's account service on this
// computer (TM_CLAUDE_API_BASE, loopback only) answering as it did on Dec 8, 2026, and the fake Codex app server
// (TM_CODEX_EXE). Nothing reaches a real account; no real reset is ever used.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const TOK = { main: 'tok-main-SECRET-0001', two: 'tok-two-SECRET-0002' }; // made up
const ORG = { main: '11111111-2222-4333-8444-555555555555', two: '66666666-7777-4888-9999-aaaaaaaaaaaa' };
const ACCOUNTS = [
  { id: 'main-claude', engine: 'claude', name: 'Claude', main: true },
  { id: 'main-codex', engine: 'codex', name: 'Codex', main: true },
  { id: 'c-two', engine: 'claude', name: 'Claude two' },
  { id: 'x-two', engine: 'codex', name: 'Codex two' },
  { id: 'c-key', engine: 'claude', name: 'Key', byok: { provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-x' } },
];
const CODEX_RESETS = { availableCount: 2, credits: [
  { id: 'cr_1', resetType: 'codexRateLimits', status: 'available', grantedAt: 1794524201, expiresAt: 4102444800, title: 'Full reset', description: "Thanks for using Codex! You've been granted one free rate limit reset." },
  { id: 'cr_2', resetType: 'codexRateLimits', status: 'available', grantedAt: 1795736869, expiresAt: 4102444800, title: 'Full reset', description: null },
] };

// codexOnPath: the `codex` the usage check starts (it does not use TM_CODEX_EXE) is the fake Codex app server too.
// claudeOnPath: the `claude` the usage check starts answers /usage the way Claude Code does, and like it first renews a
// sign-in that has run out (a fresh expiry in the account's .credentials.json).
const CLAUDE_USAGE = `const fs = require('fs'); const path = require('path');
const dir = process.env.CLAUDE_CONFIG_DIR;
if (dir) { const f = path.join(dir, '.credentials.json'); try { const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (c.claudeAiOauth.expiresAt < Date.now() + 300e3) { c.claudeAiOauth.expiresAt = Date.now() + 8 * 3600e3; fs.writeFileSync(f, JSON.stringify(c)); } } catch { /* no sign-in */ } }
process.stdin.resume(); process.stdin.on('end', () => process.stdout.write(JSON.stringify({ type: 'result',
  result: 'Current session: 13% used \\u00b7 resets 12:10am (Asia/Karachi)\\nCurrent week (all models): 25% used \\u00b7 resets Dec 13, 4pm (Asia/Karachi)\\nsubscription' }) + '\\n'));`;
function inChild(body, { staleTwo = false, codexOnPath = false, claudeOnPath = false, env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubresets-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const shims = path.join(tmp, 'bin'); const mark = path.join(tmp, 'real-cli-started');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(shims); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  const fake = path.join(__dirname, 'fixtures', 'fake-codex.cjs');
  const usage = path.join(tmp, 'claude-usage.cjs'); fs.writeFileSync(usage, CLAUDE_USAGE);
  for (const c of ['claude', 'codex']) {
    if ((c === 'codex' && codexOnPath) || (c === 'claude' && claudeOnPath)) {
      const to = c === 'codex' ? fake : usage;
      fs.writeFileSync(path.join(shims, c + '.cmd'), `@node "${to}" %*\r\n`);
      fs.writeFileSync(path.join(shims, c), `#!/bin/sh\nexec node "${to}" "$@"\n`, { mode: 0o755 });
      continue;
    }
    fs.writeFileSync(path.join(shims, c + '.cmd'), `@echo ${c} [%CLAUDE_CONFIG_DIR%%CODEX_HOME%] %*>> "${mark}"\r\n@exit /b 97\r\n`);
    fs.writeFileSync(path.join(shims, c), `#!/bin/sh\necho ${c} "[$CLAUDE_CONFIG_DIR$CODEX_HOME]" "$@" >> "${mark}"\nexit 97\n`, { mode: 0o755 });
  }
  const later = Date.now() + 6 * 3600e3;
  const cred = (tok, exp) => JSON.stringify({ claudeAiOauth: { accessToken: tok, refreshToken: 'refresh-made-up', expiresAt: exp, subscriptionType: 'team' } });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), cred(TOK.main, later));
  fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { organizationUuid: ORG.main, emailAddress: 'main@example.com' } }));
  fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  const two = path.join(data, 'accounts', 'claude', 'c-two'); fs.mkdirSync(two, { recursive: true });
  fs.writeFileSync(path.join(two, '.credentials.json'), cred(TOK.two, staleTwo ? Date.now() - 60e3 : later));
  fs.writeFileSync(path.join(two, '.claude.json'), JSON.stringify({ oauthAccount: { organizationUuid: ORG.two, emailAddress: 'two@example.com' } }));
  fs.mkdirSync(path.join(data, 'accounts', 'codex', 'x-two'), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', 'codex', 'x-two', 'auth.json'), '{}');
  fs.mkdirSync(path.join(data, 'accounts', 'claude', 'c-key'), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', 'claude', 'c-key', 'byok-key'), 'sk-test-made-up-0123456789');
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ accounts: ACCOUNTS }));
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const ARGV = ${JSON.stringify(argvFile)};
    const TOK = ${JSON.stringify(TOK)}; const ORG = ${JSON.stringify(ORG)};
    const codexCalls = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.method && x.method.startsWith('account/')); } catch { return []; } };
    // the stand-in account service: Claude's answers of Dec 8, 2026, per sign-in; a used grant has none left after, and
    // for a moment after a use (FAKE_COOL_MS, 60 s unless set) the others cannot be used ("cooldown"), as seen live
    const seen = []; const used = new Set(); const coolUntil = {}; const COOL_MS = Number(process.env.FAKE_COOL_MS || 60000);
    const grants = (who) => grantsOf(who).map((g) => (Date.now() < (coolUntil[who] || 0) && g.resets_left > 0 ? { ...g, usable_now: false, blocking: ['cooldown'], unavailable_reason: 'cooldown' } : g));
    const grantsOf = (who) => [
      { id: 'full-reset-2611', label: 'One full limit reset (November 2026)', resets_total: 1, resets_left: used.has(who + ':full-reset-2611') ? 0 : 1, starts_at: '2026-11-10T21:30:00+00:00', ends_at: '2099-12-10T22:00:00+00:00', clears: ['five_hour', 'seven_day', 'seven_day_overage_included'], paused: false, usable_now: true, use_requires_limit: false, blocking: [], type: 'full', unavailable_reason: null, gives_back_weekly: false },
      { id: 'launch-2610-fable', label: 'New model launch: one Fable reset', resets_total: 1, resets_left: 1, starts_at: '2026-11-09T18:00:00+00:00', ends_at: '2099-03-09T07:59:00+00:00', clears: ['five_hour', 'seven_day_overage_included'], paused: false, usable_now: true, use_requires_limit: false, blocking: [], type: 'full', unavailable_reason: null, gives_back_weekly: true },
    ];
    const whoOf = (auth) => (auth === 'Bearer ' + TOK.main ? 'main' : auth === 'Bearer ' + TOK.two ? 'two' : null);
    const api = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      const who = whoOf(req.headers.authorization || ''); seen.push({ method: req.method, url: req.url, who, beta: req.headers['anthropic-beta'] || '', body: b ? JSON.parse(b) : null });
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (!who) return send(401, { error: { type: 'authentication_error' } });
      if (req.method === 'GET' && req.url === '/api/oauth/usage?cedar_ember=1&skip_spend=1') return send(200, { five_hour: { utilization: 27 }, cedar_ember: { eligible: true, grants: grants(who) }, juniper_tide: null });
      const m = /^\\/api\\/organizations\\/([0-9a-f-]{36})\\/reset_rate_limits$/.exec(req.url);
      if (req.method === 'POST' && m) { if (m[1] !== ORG[who]) return send(403, { error: { type: 'permission_error' } });
        const g = JSON.parse(b || '{}'); const k = who + ':' + g.grant_id; if (used.has(k)) return send(200, { result: 'already_used' });
        used.add(k); coolUntil[who] = Date.now() + COOL_MS; return send(200, { result: 'reset', resets_left: 0, cleared: ['five_hour', 'seven_day'], weekly_resets_at: null }); }
      send(404, { error: { type: 'not_found_error' } }); }); });
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await new Promise((r) => api.listen(0, '127.0.0.1', r)); process.env.TM_CLAUDE_API_BASE = 'http://127.0.0.1:' + api.address().port;
      await hub.handlers.init(); await wait(300); ${body} })().then(async (v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); api.closeAllConnections(); api.close(); await wait(150); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    PATH: shims + path.delimiter + process.env.PATH,
    TM_FREE_MB: '9000', TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`,
    TM_FAKE_ARGV_FILE: argvFile, FAKE_CODEX_RESETS: JSON.stringify(CODEX_RESETS), TM_BG_GRACE_MS: '300', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME; delete env.TM_CLAUDE_API_BASE;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  if (out && out.threw) throw new Error(out.threw);
  out.files = { prefs: fs.readFileSync(path.join(data, 'prefs.json'), 'utf8'), log: (() => { try { return fs.readFileSync(path.join(data, 'usage.log'), 'utf8'); } catch { return ''; } })() };
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ }
  return out;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const leaks = (o) => [TOK.main, TOK.two, 'refresh-made-up'].filter((t) => JSON.stringify(o).includes(t));

test('a Claude account\'s resets: read with its own sign-in from its own service, shown as items; the sign-in reaches nothing else', () => {
  const got = inChild(`
    const r = await hub.handlers.resets(null, 'main-claude'); await wait(400);
    const acc = (ev('accounts').pop() || { accounts: [] }).accounts.find((a) => a.id === 'main-claude');
    return { r, seen, accResets: acc && acc.resets, events: rec.filter(([c]) => c !== '(menu)') };`);
  assert.equal(got.r.engine, 'claude');
  assert.deepEqual(got.r.items.map((i) => [i.id, i.title, i.left, i.usableNow]), [['full-reset-2611', 'One full limit reset (November 2026)', 1, true], ['launch-2610-fable', 'New model launch: one Fable reset', 1, true]]);
  assert.equal(got.r.items[0].clears, 'Clears the 5-hour and the weekly limit');
  assert.deepEqual(got.seen.map((s) => [s.method, s.url, s.who, s.beta]), [['GET', '/api/oauth/usage?cedar_ember=1&skip_spend=1', 'main', 'oauth-2025-04-20']]);
  assert.equal(got.accResets.count, 2, 'the account row gets the count');
  assert.deepEqual(leaks([got.r, got.events]), [], 'no sign-in token in anything the window gets');
  assert.deepEqual(leaks(got.files), [], 'nor in the settings or the log');
});

test('using a Claude reset: exactly what Claude Code sends, to the account\'s own organization; once used it is gone, and a second try sends nothing', () => {
  const got = inChild(`
    const a = await hub.handlers['use-reset'](null, 'main-claude', 'full-reset-2611');
    const posts1 = seen.filter((s) => s.method === 'POST').length;
    const b = await hub.handlers['use-reset'](null, 'main-claude', 'full-reset-2611');
    return { a, b, posts1, seen };`);
  assert.equal(got.a.ok, true, JSON.stringify(got.a));
  assert.match(got.a.text, /Reset used: the 5-hour and the weekly limit are back/);
  assert.deepEqual(got.a.items.map((i) => i.id), ['launch-2610-fable'], 'the list is read again after');
  const posts = got.seen.filter((s) => s.method === 'POST');
  assert.equal(got.posts1, 1); assert.equal(posts.length, 1, 'the second try sent nothing');
  assert.equal(posts[0].url, `/api/organizations/${ORG.main}/reset_rate_limits`); assert.equal(posts[0].who, 'main');
  assert.deepEqual(Object.keys(posts[0].body).sort(), ['grant_id', 'program', 'request_id']);
  assert.equal(posts[0].body.program, 'cedar_ember'); assert.equal(posts[0].body.grant_id, 'full-reset-2611'); assert.match(posts[0].body.request_id, UUID);
  assert.equal(got.b.ok, false); assert.match(got.b.error, /not available/i);
  assert.match(got.files.log, /reset USED: .*main-claude.*One full limit reset/);
  assert.deepEqual(leaks([got.a, got.b]), []); assert.deepEqual(leaks(got.files), []);
});

test('each Claude account uses its own sign-in and its own organization', () => {
  const got = inChild(`
    const r = await hub.handlers.resets(null, 'c-two');
    const u = await hub.handlers['use-reset'](null, 'c-two', 'launch-2610-fable');
    return { r: r.items.length, u, seen };`);
  assert.equal(got.r, 2);
  assert.equal(got.u.ok, true);
  assert.deepEqual([...new Set(got.seen.map((s) => s.who))], ['two']);
  assert.equal(got.seen.find((s) => s.method === 'POST').url, `/api/organizations/${ORG.two}/reset_rate_limits`);
});

test('an expired sign-in is never sent: the app asks Claude Code to renew it first, and says so when it cannot', () => {
  const got = inChild(`const r = await hub.handlers.resets(null, 'c-two'); const u = await hub.handlers['use-reset'](null, 'c-two', 'full-reset-2611'); return { r, u, seen };`, { staleTwo: true });
  assert.deepEqual(got.seen, [], 'nothing went out with the old sign-in');
  assert.match(got.r.error, /sign-in/i); assert.equal(got.u.ok, false);
});

test('a Codex account\'s resets: read and used through Codex itself, with a new idempotency key each time', () => {
  const got = inChild(`
    const r = await hub.handlers.resets(null, 'main-codex');
    const u = await hub.handlers['use-reset'](null, 'main-codex', 'cr_1');
    return { r, u, calls: codexCalls() };`);
  assert.equal(got.r.engine, 'codex');
  assert.deepEqual(got.r.items.map((i) => [i.id, i.title, i.usableNow]), [['cr_1', 'Full reset', true], ['cr_2', 'Full reset', true]]);
  assert.equal(got.u.ok, true, JSON.stringify(got.u)); assert.match(got.u.text, /Reset used/);
  const consume = got.calls.filter((c) => c.method === 'account/rateLimitResetCredit/consume');
  assert.equal(consume.length, 1); assert.equal(consume[0].params.creditId, 'cr_1'); assert.match(consume[0].params.idempotencyKey, UUID);
  assert.match(got.files.log, /reset USED: .*main-codex/);
});

test('a Codex account\'s count comes with its usage check: Codex is not started again for it, and the usage keeps no list', () => {
  const got = inChild(`
    await hub.handlers['refresh-usage']();
    const row = () => (ev('accounts').pop() || { accounts: [] }).accounts.find((a) => a.id === 'main-codex');
    for (let i = 0; i < 80 && !(row() && row().resets); i++) await wait(100);
    const acc = row();
    return { resets: acc && acc.resets, usage: acc && acc.usage, calls: codexCalls().map((c) => c.method) };`, { codexOnPath: true });
  assert.equal(got.resets && got.resets.count, 2, JSON.stringify(got));
  assert.ok(got.usage && got.usage.windows && !('resets' in got.usage), 'the usage numbers carry no list: ' + JSON.stringify(got.usage));
  assert.ok(got.calls.length && got.calls.every((m) => m === 'account/rateLimits/read'), 'only the usage check asked Codex: ' + got.calls);
});

// Dec 8, 2026: after the update one account's row stayed empty. Its sign-in had run out overnight, the first read
// (20 s after the start) found it so and left it for the next 15-minute round; its usage check renewed it 13 s later.
test('a Claude account whose sign-in had run out gets its count right after its usage check renews it, not 15 minutes later', () => {
  const got = inChild(`
    const row = (id) => (ev('accounts').pop() || { accounts: [] }).accounts.find((a) => a.id === id);
    await hub.handlers['refresh-usage']();
    for (let i = 0; i < 100 && !(row('c-two') && row('c-two').resets); i++) await wait(100);
    return { resets: row('c-two') && row('c-two').resets, usage: row('c-two') && row('c-two').usage, gets: seen.filter((s) => s.method === 'GET').map((s) => s.who) };`, { staleTwo: true, claudeOnPath: true });
  assert.ok(got.usage && got.usage.windows && got.usage.windows.length, 'its usage check ran: ' + JSON.stringify(got.usage));
  assert.equal(got.resets && got.resets.count, 2, JSON.stringify(got));
  assert.ok(got.gets.includes('two'), 'read with the renewed sign-in');
  assert.deepEqual(leaks(got), []);
});

// Dec 8, 2026: a reset used on a live account worked, but its row then said 0 while 2 were left: right after a use
// Claude reports the others cooling down for a moment, and the row counted only what could be used that minute.
test('right after a use the others cool down for a moment: the row still counts every reset held, and that none is usable now', () => {
  const got = inChild(`
    const u = await hub.handlers['use-reset'](null, 'main-claude', 'full-reset-2611');
    const acc = (ev('accounts').pop() || { accounts: [] }).accounts.find((a) => a.id === 'main-claude');
    return { ok: u.ok, items: u.items.map((i) => [i.id, i.usableNow, i.why]), resets: acc && acc.resets };`);
  assert.equal(got.ok, true);
  assert.deepEqual(got.items, [['launch-2610-fable', false, 'cooling down after the last reset']]);
  assert.equal(got.resets && got.resets.count, 1, JSON.stringify(got.resets));
  assert.equal(got.resets.usable, 0);
});

test('after a use the count is read again with the next usage check, so the row shows when the cooldown is over', () => {
  const got = inChild(`
    const row = () => (ev('accounts').pop() || { accounts: [] }).accounts.find((a) => a.id === 'main-claude');
    await hub.handlers['use-reset'](null, 'main-claude', 'full-reset-2611');
    const right = row().resets;
    await wait(500); // the stand-in's cooldown (FAKE_COOL_MS) is over
    await hub.handlers['refresh-usage']();
    for (let i = 0; i < 80 && !(row().resets && row().resets.usable === 1); i++) await wait(100);
    return { right, later: row().resets };`, { claudeOnPath: true, env: { FAKE_COOL_MS: '300' } });
  assert.equal(got.right && got.right.usable, 0, JSON.stringify(got.right));
  assert.equal(got.later && got.later.usable, 1, JSON.stringify(got.later));
  assert.equal(got.later.count, 1);
});

test('Codex says the limits had room: the reset is kept, and the window says so', () => {
  const got = inChild(`return await hub.handlers['use-reset'](null, 'main-codex', 'cr_2');`, { env: { FAKE_CODEX_CONSUME: 'nothingToReset' } });
  assert.equal(got.ok, false); assert.match(got.text, /Nothing to reset/);
});

test('no resets for a key account, an unknown account, or a reset that is not on the list (nothing is sent)', () => {
  const got = inChild(`
    const key = await hub.handlers.resets(null, 'c-key'); const gone = await hub.handlers.resets(null, 'nope');
    const bad = await hub.handlers['use-reset'](null, 'main-claude', 'no-such-grant'); const odd = await hub.handlers['use-reset'](null, 'main-claude', '../../x');
    return { key, gone, bad, odd, posts: seen.filter((s) => s.method === 'POST').length };`);
  assert.deepEqual(got.key.items, []); assert.match(got.key.note, /own API key/);
  assert.match(got.gone.error, /not here/);
  assert.equal(got.bad.ok, false); assert.equal(got.odd.ok, false);
  assert.equal(got.posts, 0);
});
