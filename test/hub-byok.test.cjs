// Key accounts in the hub (Dec 5, 2026; Tasmeer: "peopel can bring there own keys too," "of any model they want").
// Each case runs a real hub in a child Node with a copy of test/fixtures/home, the fake CLIs, and stand-in `claude` and
// `codex` first on PATH (they only write a mark), so nothing here can reach a real CLI or a real account.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const KEY = 'sk-test-0123456789abcdef'; const KEY2 = 'sk-test-fedcba9876543210'; // made up

function inChild(body, { confirm = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubbyok-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const shims = path.join(tmp, 'bin'); const mark = path.join(tmp, 'real-cli-started');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(shims);
  for (const c of ['claude', 'codex']) {
    // each line names the account folder it was started for (the app's own limit checks of the MAIN accounts land here too)
    fs.writeFileSync(path.join(shims, c + '.cmd'), `@echo ${c} [%CLAUDE_CONFIG_DIR%%CODEX_HOME%] %*>> "${mark}"\r\n@exit /b 97\r\n`);
    fs.writeFileSync(path.join(shims, c), `#!/bin/sh\necho ${c} "[$CLAUDE_CONFIG_DIR$CODEX_HOME]" "$@" >> "${mark}"\nexit 97\n`, { mode: 0o755 });
  }
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: ${confirm ? 1 : 0} }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => true, signIn: (a) => rec.push(['(signIn)', a.id]), restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const accounts = () => (ev('accounts').pop() || { accounts: [] }).accounts;
    const DATA = ${JSON.stringify(data)}; const MARK = ${JSON.stringify(mark)}; const ARGV = ${JSON.stringify(argvFile)};
    const KEY = ${JSON.stringify(KEY)}; const KEY2 = ${JSON.stringify(KEY2)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)); } catch { return []; } };
    const keyFileOf = (a) => path.join(DATA, 'accounts', a.engine, a.id, 'byok-key');
    const everything = () => JSON.stringify(rec.filter(([c]) => c !== '(menu)'));
    // a stand-in model service on this computer: lists two models to the right key, says 401 to any other
    const seen = [];
    const svc = http.createServer((req, res) => { seen.push({ url: req.url, auth: req.headers.authorization || '' });
      if (req.headers.authorization !== 'Bearer ' + KEY) { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"error":{"message":"Invalid API key"}}'); return; }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: [{ id: 'local-model-b' }, { id: 'local-model-a' }] })); });
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await new Promise((r) => svc.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + svc.address().port + '/v1';
      await hub.handlers.init(); await wait(300); ${body} })().then(async (v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v));
        svc.closeAllConnections(); svc.close(); await wait(150); process.exit(0); }, // Node on Windows can crash at exit with a fetch connection still open
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    PATH: shims + path.delimiter + process.env.PATH,
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`,
    TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300' };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  out.realCliStarted = fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8') : '';
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ }
  return out;
}

test('the window gets the provider list, OpenRouter (any model) first', () => {
  const got = inChild(`return { ids: (await hub.handlers['key-providers']()).map((p) => p.id) };`);
  assert.deepEqual(got.ids, ['openrouter', 'anthropic', 'openai', 'anthropic-compatible', 'openai-compatible']);
});

test('checking a key lists the service\'s models; the key goes as a header, never in the address; a refused key says so', () => {
  const got = inChild(`
    const ok = await hub.handlers['key-models'](null, { provider: 'openai-compatible', baseUrl: BASE, key: KEY });
    const bad = await hub.handlers['key-models'](null, { provider: 'openai-compatible', baseUrl: BASE, key: 'sk-test-wrong-key-123' });
    const off = await hub.handlers['key-models'](null, { provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:9/v1', key: KEY });
    return { ok, bad, off, seen, keyInUrl: seen.some((s) => s.url.includes(KEY)) };`);
  assert.deepEqual(got.ok, { models: ['local-model-a', 'local-model-b'] });
  assert.match(got.bad.error, /refused the key|401/i);
  assert.doesNotMatch(got.bad.error, new RegExp(KEY));
  assert.match(got.off.error, /could not reach|connect/i);
  assert.equal(got.seen[0].url, '/v1/models');
  assert.equal(got.seen[0].auth, 'Bearer ' + KEY);
  assert.equal(got.keyInUrl, false);
});

test('adding a key account: it shows signed in with its provider and model; the key is in its own folder and nowhere the window sees', () => {
  const got = inChild(`
    const r = await hub.handlers['add-key-account'](null, { provider: 'openrouter', engine: 'codex', key: KEY, model: 'openai/gpt-5', models: ['openai/gpt-5', 'x-ai/grok-4'] });
    await wait(150);
    const a = accounts().find((x) => x.id === r.id);
    return { r: !!r.id, a: a && { engine: a.engine, label: a.label, signedIn: a.signedIn, byok: a.byok, models: a.models.options.map((o) => o.value) },
      keyFile: fs.readFileSync(keyFileOf(a), 'utf8'), leaked: everything().includes(KEY), prefsLeak: fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8').includes(KEY) };`);
  assert.equal(got.r, true);
  assert.deepEqual(got.a, { engine: 'codex', label: 'OpenRouter, openai/gpt-5', signedIn: true,
    byok: { provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5', models: ['openai/gpt-5', 'x-ai/grok-4'] },
    models: ['openai/gpt-5', 'x-ai/grok-4'] });
  assert.equal(got.keyFile, KEY);
  assert.equal(got.leaked, false, 'the key is in no event sent to the window');
  assert.equal(got.prefsLeak, false, 'nor in the app\'s settings file');
});

test('what does not fit is refused with the reason, and nothing is added', () => {
  const got = inChild(`
    const n0 = accounts().length;
    const noModel = await hub.handlers['add-key-account'](null, { provider: 'openrouter', key: KEY, model: '' });
    const badKey = await hub.handlers['add-key-account'](null, { provider: 'openrouter', key: 'sk test spaces', model: 'openai/gpt-5' });
    const badUrl = await hub.handlers['add-key-account'](null, { provider: 'anthropic-compatible', baseUrl: 'http://api.example.com', key: KEY, model: 'x' });
    await wait(100);
    return { noModel, badKey, badUrl, same: accounts().length === n0 && !fs.existsSync(path.join(DATA, 'accounts', 'claude')) };`);
  assert.match(got.noModel.error, /model/i);
  assert.match(got.badKey.error, /spaces/i);
  assert.match(got.badUrl.error, /https/i);
  assert.equal(got.same, true);
});

test('a chat answered by a key account (Codex through OpenRouter): the provider settings and the key reach codex exec; no real CLI starts', () => {
  const got = inChild(`
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'openrouter', engine: 'codex', key: KEY, model: 'openai/gpt-5' });
    await hub.handlers['set-prefs'](null, 'new', { accountId: id });
    await hub.handlers.send(null, 'new', 'hello there');
    await until(() => argvs().some((x) => x.argv && x.argv[0] === 'exec'), 10000, 'codex exec');
    await until(() => ev('live').some((d) => d.live === null), 10000, 'the reply to end');
    await wait(1500); // the after-reply limit check would run by now
    const x = argvs().find((y) => y.argv && y.argv[0] === 'exec');
    return { id, model: x.argv[x.argv.indexOf('-m') + 1], provider: x.argv.includes('model_provider=tm_byok') || x.argv.includes('model_provider="tm_byok"'), key: x.env.TM_BYOK_KEY, onLine: x.argv.join(' ').includes(KEY) };`);
  assert.equal(got.model, 'openai/gpt-5');
  assert.equal(got.provider, true);
  assert.equal(got.key, KEY);
  assert.equal(got.onLine, false);
  assert.ok(!got.realCliStarted.includes(got.id), 'nothing started a real CLI for the key account: ' + got.realCliStarted);
});

test('a Claude Code key account answers through the fake Claude with its service and token; no limit check after the reply', () => {
  const got = inChild(`
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'anthropic-compatible', baseUrl: 'https://api.deepseek.com/anthropic', key: KEY, model: 'deepseek-chat' });
    await hub.handlers['set-prefs'](null, 'new', { accountId: id });
    await hub.handlers.send(null, 'new', 'hello there');
    await until(() => argvs().length > 0, 10000, 'claude started');
    await until(() => ev('live').some((d) => d.live === null), 10000, 'the reply to end');
    await wait(2500); // the after-reply limit check runs 1.5 s after a Claude reply
    const x = argvs()[0];
    return { id, base: x.env.ANTHROPIC_BASE_URL, token: x.env.ANTHROPIC_AUTH_TOKEN, model: x.argv[x.argv.indexOf('--model') + 1], runs: argvs().length };`);
  assert.equal(got.base, 'https://api.deepseek.com/anthropic');
  assert.equal(got.token, KEY);
  assert.equal(got.model, 'deepseek-chat');
  assert.equal(got.runs, 1, 'only the chat ran');
  assert.ok(!got.realCliStarted.includes(got.id), 'no limit check started a real CLI for the key account: ' + got.realCliStarted);
});

test('changing a key account: a new model; an empty key keeps the old one; a new key replaces it', () => {
  const got = inChild(`
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'openrouter', key: KEY, model: 'openai/gpt-5' });
    const a = () => accounts().find((x) => x.id === id);
    const r1 = await hub.handlers['edit-key-account'](null, { id, model: 'x-ai/grok-4', key: '' }); await wait(100);
    const afterModel = { model: a().byok.model, key: fs.readFileSync(keyFileOf(a()), 'utf8') };
    const r2 = await hub.handlers['edit-key-account'](null, { id, key: KEY2 }); await wait(100);
    const bad = await hub.handlers['edit-key-account'](null, { id, model: 'bad model' });
    return { r1, r2, afterModel, key2: fs.readFileSync(keyFileOf(a()), 'utf8'), bad, model: a().byok.model, leaked: everything().includes(KEY2) };`);
  assert.deepEqual(got.r1, { ok: true });
  assert.deepEqual(got.afterModel, { model: 'x-ai/grok-4', key: KEY });
  assert.deepEqual(got.r2, { ok: true });
  assert.equal(got.key2, KEY2);
  assert.match(got.bad.error, /model/i);
  assert.equal(got.model, 'x-ai/grok-4');
  assert.equal(got.leaked, false);
});

test('its menu offers changing the key or model and removing it; removing deletes the key with the account', () => {
  const got = inChild(`
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'openrouter', key: KEY, model: 'openai/gpt-5' });
    const a = accounts().find((x) => x.id === id); const file = keyFileOf(a);
    hub.handlers['account-menu'](null, id);
    const items = rec.filter(([c]) => c === '(menu)').pop()[1];
    const labels = items.map((i) => i.label || i.type);
    items.find((i) => i.label === 'Change key or model...').click();
    const asked = ev('ask').pop();
    items.find((i) => i.label === 'Remove...').click();
    await wait(400);
    return { labels, asked, gone: !accounts().some((x) => x.id === id), fileGone: !fs.existsSync(file), signIns: rec.filter(([c]) => c === '(signIn)').length };`, { confirm: true });
  assert.ok(got.labels.includes('Change key or model...'));
  assert.ok(!got.labels.some((l) => /sign in/i.test(l)), 'no sign-in for a key account');
  assert.equal(got.asked.kind, 'edit-key');
  assert.equal(got.asked.byok.model, 'openai/gpt-5');
  assert.equal(JSON.stringify(got.asked).includes(KEY), false);
  assert.equal(got.gone, true);
  assert.equal(got.fileGone, true);
  assert.equal(got.signIns, 0);
});

// ---------- review fixes (Dec 5, 2026) ----------
test('the saved key goes only to its own account\'s service, whatever address the call names', () => {
  const got = inChild(`
    const other = []; const decoy = http.createServer((req, res) => { other.push(req.headers.authorization || ''); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"data":[{"id":"x"}]}'); });
    await new Promise((r) => decoy.listen(0, '127.0.0.1', r));
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'openai-compatible', baseUrl: BASE, key: KEY, model: 'local-model-a' });
    const r = await hub.handlers['key-models'](null, { id, provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:' + decoy.address().port + '/v1', key: '' });
    decoy.closeAllConnections(); decoy.close();
    return { r, decoySaw: other.length, ownSaw: seen.filter((s) => s.auth === 'Bearer ' + KEY).length };`);
  assert.deepEqual(got.r, { models: ['local-model-a', 'local-model-b'] }, 'its own service answered');
  assert.equal(got.decoySaw, 0, 'the other address never got a request');
  assert.equal(got.ownSaw, 1);
});

test('a redirect is not followed with the key: the list stops there and says why', () => {
  const got = inChild(`
    const other = []; const far = http.createServer((req, res) => { other.push(req.headers['x-api-key'] || req.headers.authorization || ''); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"data":[{"id":"x"}]}'); });
    await new Promise((r) => far.listen(0, '127.0.0.1', r));
    const hop = http.createServer((req, res) => { res.writeHead(307, { location: 'http://127.0.0.1:' + far.address().port + '/v1/models' }); res.end(); });
    await new Promise((r) => hop.listen(0, '127.0.0.1', r));
    const r = await hub.handlers['key-models'](null, { provider: 'anthropic-compatible', baseUrl: 'http://127.0.0.1:' + hop.address().port, key: KEY });
    for (const s of [far, hop]) { s.closeAllConnections(); s.close(); }
    return { r, farSaw: other.length };`);
  assert.match(got.r.error, /redirect/i);
  assert.equal(got.farSaw, 0, 'the key never reached the address it pointed to');
});

const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
test('model picks keep OpenRouter-style names; a name that is not plain is dropped, for a new chat too', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, ${JSON.stringify(CHAT)}, { model: 'google/gemini-3-pro' });
    const a = ev('chat-prefs').filter((d) => d.key === ${JSON.stringify(CHAT)}).pop();
    await hub.handlers['set-prefs'](null, 'new', { model: 'x & calc', effort: 'high; rm' });
    const b = ev('chat-prefs').filter((d) => d.key === 'new').pop();
    return { kept: a && a.model, newModel: b && b.model, newEffort: b && b.effort };`);
  assert.equal(got.kept, 'google/gemini-3-pro');
  assert.equal(got.newModel, '');
  assert.equal(got.newEffort, 'highrm');
});

test('switching a chat to or from a key account clears the model and effort picked for the other one', () => {
  const got = inChild(`
    const { id } = await hub.handlers['add-key-account'](null, { provider: 'openrouter', key: KEY, model: 'google/gemini-3-pro' });
    const K = ${JSON.stringify(CHAT)}; const last = () => ev('chat-prefs').filter((d) => d.key === K).pop();
    await hub.handlers['set-prefs'](null, K, { model: 'claude-opus-5-5', effort: 'max' });
    await hub.handlers['set-prefs'](null, K, { accountId: id }); const toKey = last();
    await hub.handlers['set-prefs'](null, K, { model: 'x-ai/grok-4' });
    await hub.handlers['set-prefs'](null, K, { accountId: 'main-claude' }); const back = last();
    await hub.handlers['set-prefs'](null, 'new', { model: 'claude-opus-5-5' });
    await hub.handlers['set-prefs'](null, 'new', { accountId: id }); const fresh = ev('chat-prefs').filter((d) => d.key === 'new').pop();
    return { toKey: [toKey.model, toKey.effort], back: [back.model, back.effort], fresh: fresh.model };`);
  assert.deepEqual(got.toKey, ['', '']);
  assert.deepEqual(got.back, ['', '']);
  assert.equal(got.fresh, '');
});
