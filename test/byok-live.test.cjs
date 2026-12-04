// Opt-in live check (TM_LIVE_BYOK=1): the real Claude Code and Codex, started by the app's own engine for key accounts,
// against a stand-in model service on this computer. No real key, no network, no cost; a home of its own, so no real
// account or history is touched; nothing is saved (ephemeral runs). Run Dec 5, 2026 with Claude Code 2.1.331 and
// Codex 0.155: both reached the service with the key as a bearer token and the picked model, and the answer came back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const LIVE = process.env.TM_LIVE_BYOK === '1';
const opts = { skip: !LIVE && 'set TM_LIVE_BYOK=1 to run (uses the real claude and codex, against a stand-in service)', timeout: 180000 };
const KEY = 'sk-test-live-0123456789'; // made up
let engine; let byok; let tmp; let port; let srv; const seen = [];

// Anthropic-style /v1/messages and OpenAI Responses-style /responses, both answering "PONG from the stand-in".
function standIn() {
  const sse = (res, events) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const [e, d] of events) res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`); res.end(); };
  return http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      let j = {}; try { j = JSON.parse(body || '{}'); } catch { /* not json */ }
      const u = req.url.split('?')[0]; seen.push({ path: u, auth: req.headers.authorization || '', model: j.model || '' });
      if (req.method === 'POST' && u.endsWith('/v1/messages')) {
        const msg = { id: 'msg_1', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } };
        if (!j.stream) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ...msg, content: [{ type: 'text', text: 'PONG from the stand-in' }], stop_reason: 'end_turn' })); return; }
        return sse(res, [['message_start', { type: 'message_start', message: msg }], ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
          ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'PONG from the stand-in' } }], ['content_block_stop', { type: 'content_block_stop', index: 0 }],
          ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } }], ['message_stop', { type: 'message_stop' }]]);
      }
      if (req.method === 'POST' && u.endsWith('/responses')) {
        const item = { id: 'msg_1', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'PONG from the stand-in', annotations: [] }] };
        const r0 = { id: 'resp_1', object: 'response', status: 'in_progress', model: j.model, output: [] };
        return sse(res, [['response.created', { type: 'response.created', response: r0 }], ['response.output_item.added', { type: 'response.output_item.added', output_index: 0, item: { ...item, status: 'in_progress', content: [] } }],
          ['response.output_text.delta', { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: 'PONG from the stand-in' }],
          ['response.output_item.done', { type: 'response.output_item.done', output_index: 0, item }],
          ['response.completed', { type: 'response.completed', response: { ...r0, status: 'completed', output: [item], usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } } }]]);
      }
      res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":{"message":"not here"}}');
    });
  });
}
test.before(async () => {
  if (!LIVE) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-byok-live-'));
  const home = path.join(tmp, 'home'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  process.env.HOME = home; process.env.USERPROFILE = home; // before the engine loads: no real history is ever linked
  delete process.env.TM_CLAUDE_EXE; delete process.env.TM_CODEX_EXE;
  engine = require('../src/engine.js'); byok = require('../src/byok.js');
  srv = standIn(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); port = srv.address().port;
  // Decoys in the main login's own files (review, Dec 5): a service in settings.json's env, and a provider in config.toml.
  // A key account must still go only to its own service.
  decoy = http.createServer((req, res) => { decoyHits.push(req.method + ' ' + req.url); res.writeHead(500); res.end(); });
  await new Promise((r) => decoy.listen(0, '127.0.0.1', r));
  const dURL = 'http://127.0.0.1:' + decoy.address().port;
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ env: { ANTHROPIC_BASE_URL: dURL, ANTHROPIC_MODEL: 'decoy-model' } }));
  fs.writeFileSync(path.join(home, '.codex', 'config.toml'), `model = "decoy-model"\nmodel_provider = "decoy"\n\n[model_providers.decoy]\nname = "Decoy"\nbase_url = "${dURL}/v1"\nwire_api = "responses"\n`);
});
let decoy; const decoyHits = [];
test.after(() => { if (!LIVE) return; assert.deepEqual(decoyHits, [], 'nothing went to the decoys'); decoy.closeAllConnections(); decoy.close(); });
test.after(async () => {
  if (!LIVE) return;
  srv.closeAllConnections(); srv.close();
  await new Promise((r) => setTimeout(r, 1500));
  const unlinkAll = (d, depth = 0) => { let names = []; try { names = fs.readdirSync(d); } catch { return; }
    for (const n of names) { const p = path.join(d, n); let st; try { st = fs.lstatSync(p); } catch { continue; } if (st.isSymbolicLink()) { try { fs.rmdirSync(p); } catch { try { fs.unlinkSync(p); } catch { /* gone */ } } } else if (st.isDirectory() && depth < 6) unlinkAll(p, depth + 1); } };
  unlinkAll(path.join(tmp, 'accounts'));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Codex's background plugin download may still hold a file: the throwaway folder stays */ }
});
async function ask(acct) {
  const events = []; const t0 = seen.length;
  engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'ask', ephemeral: true, chrome: false, bridge: { file: path.join(tmp, 'mcp.json') } }, prompt: 'Say hi.' }, (e) => events.push(e));
  const t = Date.now(); while (!events.some((e) => e.kind === 'done')) { if (Date.now() - t > 150000) throw new Error('no answer'); await new Promise((r) => setTimeout(r, 100)); }
  return { events, done: events.find((e) => e.kind === 'done'), calls: seen.slice(t0) };
}

test('live: the real Claude Code, as a key account for an Anthropic-style service, answers through it with the key and the model', opts, async () => {
  const acct = { id: 'live-claude', engine: 'claude', name: '', byok: { provider: 'anthropic-compatible', engine: 'claude', baseUrl: `http://127.0.0.1:${port}`, model: 'stand-in-model-1' } };
  byok.saveKey(engine.accountDir(tmp, acct), KEY);
  const r = await ask(acct);
  assert.ok(!r.done.error, r.done.error);
  assert.ok(r.events.some((e) => e.kind === 'text' && /PONG from the stand-in/.test(e.text)), 'the answer came back');
  const m = r.calls.find((c) => c.path.endsWith('/v1/messages'));
  assert.ok(m, 'it called the service: ' + JSON.stringify(r.calls));
  assert.equal(m.auth, 'Bearer ' + KEY); assert.equal(m.model, 'stand-in-model-1');
});

test('live: the real Codex, as a key account for an OpenAI-style service, answers through it with the key and the model', opts, async () => {
  const acct = { id: 'live-codex', engine: 'codex', name: '', byok: { provider: 'openai-compatible', engine: 'codex', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'stand-in-model-2' } };
  byok.saveKey(engine.accountDir(tmp, acct), KEY);
  const r = await ask(acct);
  assert.ok(!r.done.error, r.done.error);
  assert.ok(r.events.some((e) => e.kind === 'text' && /PONG from the stand-in/.test(e.text)), 'the answer came back');
  const m = r.calls.find((c) => c.path.endsWith('/responses'));
  assert.ok(m, 'it called the service: ' + JSON.stringify(r.calls));
  assert.equal(m.auth, 'Bearer ' + KEY); assert.equal(m.model, 'stand-in-model-2');
});
