// Search in every chat, through the whole app (Dec 18, 2026): the hub's 'search-chats' call (what the window and the phone
// make), the search_chats chat tool through the app's bridge, and what happens with no node:sqlite. Each case runs a real
// hub in a child Node with a copy of test/fixtures/home (made-up chats), the fake Claude, and its own search child.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync, spawn } = require('node:child_process');

let hasSqlite = true; try { require('node:sqlite'); } catch { hasSqlite = false; }
const skip = hasSqlite ? false : 'this Node.js has no node:sqlite';
const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const MIX = 'abcdef012345';
const line = (type, role, content, t) => JSON.stringify({ type, message: { role, content }, timestamp: new Date(t).toISOString(), sessionId: 'x', cwd: '/tmp/demo' }) + '\n';
const T0 = Date.parse('2026-12-10T10:00:00Z');

function inChild(body, { env: extra = {}, records = [], setup = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubsearch-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  for (const r of records) fs.writeFileSync(path.join(data, 'mixed', r.id + '.json'), JSON.stringify(r));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const proj = path.join(home, '.claude', 'projects', '-tmp-demo');
  // a chat with words nothing else has, a secret, a tool result and a thought
  fs.writeFileSync(path.join(proj, '77777777-7777-4777-8777-777777777777.jsonl'),
    line('user', 'user', 'Where did we put the hydrangea cuttings? My key is sk-abcdefghijklmnop1234567890 by the way', T0)
    + line('assistant', 'assistant', [{ type: 'text', text: 'The hydrangea cuttings are in the greenhouse, second shelf.' }], T0 + 1000)
    + line('assistant', 'assistant', [{ type: 'thinking', thinking: 'pelicanthought secret reasoning' }, { type: 'tool_use', id: 'a', name: 'Bash', input: { command: 'ls' } }], T0 + 2000)
    + line('user', 'user', [{ type: 'tool_result', tool_use_id: 'a', content: 'zebrafishresult' }], T0 + 3000));
  if (setup) setup({ home, proj });
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 20000, what = 'it') => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(50); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const HOME = ${JSON.stringify(home)}; const PROJ = ${JSON.stringify(proj)}; const ARGV = ${JSON.stringify(argvFile)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => Array.isArray(x.argv)); } catch { return []; } };
    const post = (port, body) => new Promise((res, rej) => { const req = http.request({ host: '127.0.0.1', port: Number(port), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }); req.on('error', rej); req.end(JSON.stringify(body)); });
    const find = async (q) => hub.handlers['search-chats'](null, q);
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); ${body} })().then(async (v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); await wait(100); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    TM_SEARCH_DELAY_MS: '50', TM_SEARCH_EVERY_MS: '200', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a child still closing */ }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}
const ready = `await until(async () => { const r = await find('hydrangea'); return r.ok && r.results.length && !r.building; }, 20000, 'the index');`;

test('searching from the window: your words and the answers are found, with the chat title, who said it, when, and a marked snippet; tool output and thinking are not', { skip }, () => {
  const got = inChild(`${ready}
    const r = await find('hydrangea cuttings'); const none = await find('pelicanthought'); const none2 = await find('zebrafishresult'); const nothing = await find('quokkas');
    const status = ev('search-status');
    return { r, none, none2, nothing, states: [...new Set(status.map((s) => s.state))], last: status.pop() };`);
  assert.equal(got.r.ok, true);
  assert.deepEqual(got.r.results.map((x) => x.role).sort(), ['assistant', 'user']);
  const a = got.r.results.find((x) => x.role === 'assistant');
  assert.equal(a.key, 'claude:77777777-7777-4777-8777-777777777777');
  assert.match(a.title, /^Where did we put the hydrangea cuttings\? My key is \[hidden\] by the/, 'the chat is named as the list names it, a pasted key hidden');
  assert.equal(a.ts, T0 + 1000);
  assert.ok(a.snippet.includes('greenhouse') && a.hl.length >= 1);
  assert.equal(a.snippet.slice(...a.hl[0]).toLowerCase(), 'hydrangea');
  assert.equal(got.none.ok && got.none.results.length, 0); assert.equal(got.none2.results.length, 0); assert.equal(got.nothing.results.length, 0);
  assert.equal(got.last.state, 'ready');
  assert.ok(got.states.includes('building'), 'progress was shown while the first build ran: ' + got.states);
});

test('a key pasted into a chat is hidden in the snippet, but the chat is still found by its other words', { skip }, () => {
  const got = inChild(`${ready}
    const r = await find('hydrangea'); return r.results.map((x) => x.snippet);`);
  assert.ok(got.some((s) => s.includes('[hidden]')), JSON.stringify(got));
  assert.ok(got.every((s) => !s.includes('abcdefghijklmnop')), JSON.stringify(got));
});

test('a mixed chat is found through its parts, under the mixed chat\'s own key and title', { skip }, () => {
  const rec = { v: 1, id: MIX, cwd: '/tmp/demo', title: 'Shed and garden together', created: T0, sessions: { claude: MAIN }, turns: [] };
  const got = inChild(`await until(async () => { const r = await find('shed'); return r.ok && r.results.length; }, 20000, 'the index'); return find('frame roof');`, { records: [rec] });
  assert.equal(got.ok, true);
  assert.equal(got.results[0].key, 'mixed:' + MIX);
  assert.equal(got.results[0].title, 'Shed and garden together');
});

test('a message added to a chat later is found after the next list refresh', { skip }, () => {
  const got = inChild(`${ready}
    const before = await find('persimmon');
    fs.appendFileSync(path.join(PROJ, '77777777-7777-4777-8777-777777777777.jsonl'), ${JSON.stringify(line('user', 'user', 'Also buy a persimmon tree', T0 + 9000))});
    const seen = await until(async () => { await hub.handlers.init(); const r = await find('persimmon'); return r.results.length ? r : null; }, 20000, 'the new message');
    return { before: before.results.length, seen: seen.results.length };`);
  assert.deepEqual(got, { before: 0, seen: 1 });
});

test('with no Node.js that has node:sqlite, search says so in plain words and nothing else changes', { skip }, () => {
  for (const env of [{ TM_TEST_NO_SQLITE: '1' }, { TM_NODE: path.join(os.tmpdir(), 'no-such-node-' + process.pid + (process.platform === 'win32' ? '.exe' : '')) }]) {
    const got = inChild(`
      const r = await until(async () => { const x = await find('hydrangea'); return x.ok === false && x.state === 'unavailable' ? x : null; }, 20000, 'the answer');
      await until(() => ev('search-status').some((s) => s.state === 'unavailable'), 5000, 'the status');
      return { r, listed: (ev('sessions').pop() || []).length };`, { env });
    assert.equal(got.r.message, 'Search needs Node.js 22.5 or newer on this PC', JSON.stringify(env));
    assert.ok(got.listed >= 3, 'the chat list is not affected');
  }
});

test('the search_chats tool answers a run through the bridge: titles, keys, dates, redacted snippets; and says when it is still indexing', { skip }, () => {
  const got = inChild(`${ready}
    await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' });
    await hub.handlers.send(null, 'new', '[STEP] work a while');
    await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 15000, 'claude started with its tools');
    const a = argvs().find((x) => x.argv.includes('--mcp-config'));
    const cfg = JSON.parse(fs.readFileSync(a.argv[a.argv.indexOf('--mcp-config') + 1], 'utf8'));
    const env = cfg.mcpServers.tasmeer_multi.env;
    const call = (args) => post(env.TM_BRIDGE_PORT, { token: env.TM_BRIDGE_TOKEN, tool: 'search_chats', args });
    return { hit: await call({ query: 'hydrangea' }), none: await call({ query: 'quokkas' }), empty: await call({ query: '  ' }), one: await call({ query: 'hydrangea', limit: 1 }), phrase: await call({ query: '"second shelf"' }) };`, { env: { TM_FAKE_STEP_MS: '12000' } });
  assert.match(got.hit.text, /^2 messages matching "hydrangea"/);
  assert.match(got.hit.text, /key claude:77777777-7777-4777-8777-777777777777/);
  assert.match(got.hit.text, /Dec 10, 2026/);
  assert.match(got.hit.text, /the user said/); assert.match(got.hit.text, /Claude said/);
  assert.ok(got.hit.text.includes('[hidden]') && !got.hit.text.includes('abcdefghijklmnop'));
  assert.match(got.none.text, /^0 messages matching "quokkas"[\s\S]*\(nothing found\)/);
  assert.match(got.empty.error, /Say what to look for/);
  assert.match(got.one.text, /^1 message matching/);
  assert.match(got.phrase.text, /^1 message matching "\\"second shelf\\""|1 message matching/);
});

// ---- the MCP server a chat runs: it lists the tool and hands the call to the app's bridge ----
const SCRIPT = path.join(__dirname, '..', 'src', 'mcp', 'tm-tools.cjs');
function server(env) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('TM_')));
  const child = spawn(process.execPath, [SCRIPT], { env: { ...base, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map(); let buf = ''; let next = 1;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); const m = JSON.parse(l); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } } });
  const ask = (method, params) => new Promise((resolve) => { const id = next++; waiting.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { ask, close: () => child.kill() };
}
test('search_chats is listed with its query and limit, only for runs the app started, and its call reaches the bridge', async () => {
  const bridge = []; const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { bridge.push(JSON.parse(b)); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ text: '1 message matching "march"' })); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const on = server({ TM_BRIDGE_PORT: String(srv.address().port), TM_BRIDGE_TOKEN: 'k1' }); const off = server({});
  try {
    await on.ask('initialize', { protocolVersion: '2025-06-18' }); await off.ask('initialize', { protocolVersion: '2025-06-18' });
    const tool = (await on.ask('tools/list', {})).result.tools.find((t) => t.name === 'search_chats');
    assert.ok(tool, 'listed'); assert.deepEqual(Object.keys(tool.inputSchema.properties), ['query', 'limit']); assert.deepEqual(tool.inputSchema.required, ['query']);
    assert.ok(!(await off.ask('tools/list', {})).result.tools.some((t) => t.name === 'search_chats'), 'not without the app');
    const r = (await on.ask('tools/call', { name: 'search_chats', arguments: { query: 'what we decided in March', limit: 5 } })).result;
    assert.equal(r.content[0].text, '1 message matching "march"'); assert.ok(!r.isError);
    assert.deepEqual(bridge[0], { token: 'k1', tool: 'search_chats', args: { query: 'what we decided in March', limit: 5 } });
    const gone = (await off.ask('tools/call', { name: 'search_chats', arguments: { query: 'x' } })).result;
    assert.equal(gone.isError, true);
  } finally { on.close(); off.close(); srv.close(); }
});
