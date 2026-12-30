// Search in every chat (Dec 18, 2026): the index (src/search-core.cjs), its child process (src/search.js), and what
// is shown. All with made-up chats in a temp folder; nothing of the real ~/.claude or ~/.codex is read.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let core = null;
try { require('node:sqlite'); core = require('../src/search-core.cjs'); } catch { /* no node:sqlite here */ }
const skip = core ? false : 'this Node.js has no node:sqlite';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-search-'));
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400000;
const NOW = Date.parse('2026-12-18T12:00:00Z');
const user = (text, t) => JSON.stringify({ type: 'user', message: { role: 'user', content: text }, timestamp: iso(t), sessionId: 's', cwd: '/x' }) + '\n';
const asst = (blocks, t) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-x', content: blocks }, timestamp: iso(t) }) + '\n';
const say = (text, t) => asst([{ type: 'text', text }], t);
const toolUse = (t) => asst([{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'echo zebrafishtool' } }], t);
const toolResult = (text, t) => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: text }] }, timestamp: iso(t) }) + '\n';
const think = (text, t) => asst([{ type: 'thinking', thinking: text }], t);
const codexMsg = (role, text, t) => JSON.stringify({ type: 'response_item', timestamp: iso(t), payload: { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] } }) + '\n';
const codexCall = (t) => JSON.stringify({ type: 'response_item', timestamp: iso(t), payload: { type: 'function_call', name: 'shell', arguments: '{"command":"echo narwhalcall"}' } }) + '\n';
const makeFile = (dir, name, ...lines) => { const f = path.join(dir, name); fs.writeFileSync(f, lines.join('')); return f; };
const open = (dir) => core.openCore(path.join(dir, 'search.db'));
const keys = (r) => r.results.map((x) => x.key);

test('the index holds your messages and the answers, not tool output or thinking, from Claude and Codex chats', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const a = makeFile(dir, 'a.jsonl', user('How do I deploy the garden app?', NOW - DAY), toolUse(NOW - DAY), toolResult('zebrafishresult listing', NOW - DAY), think('pelicanthought hmm', NOW - DAY), say('Run the deploy script, then check the staging site.', NOW - DAY));
  const b = makeFile(dir, 'b.jsonl', JSON.stringify({ type: 'session_meta', payload: { id: 'cx1', cwd: '/x' } }) + '\n', codexMsg('user', 'Please summarise the invoice backlog', NOW - 2 * DAY), codexCall(NOW - 2 * DAY), codexMsg('assistant', 'The invoice backlog has 14 open items.', NOW - 2 * DAY));
  const r = await c.sync([{ key: 'claude:a', engine: 'claude', file: a }, { key: 'codex:cx1', engine: 'codex', file: b }]);
  assert.equal(r.total, 2);
  assert.deepEqual(keys(c.search('deploy', { now: NOW })), ['claude:a', 'claude:a'], 'both the question and the answer');
  assert.deepEqual(c.search('deploy', { now: NOW }).results.map((x) => x.role).sort(), ['assistant', 'user']);
  assert.deepEqual(keys(c.search('invoice', { now: NOW })).sort(), ['codex:cx1', 'codex:cx1']);
  for (const w of ['zebrafishresult', 'zebrafishtool', 'pelicanthought', 'narwhalcall']) assert.equal(c.search(w, { now: NOW }).results.length, 0, w + ' is not indexed');
  const hit = c.search('staging', { now: NOW }).results[0];
  assert.equal(hit.key, 'claude:a'); assert.equal(hit.role, 'assistant'); assert.equal(hit.ts, NOW - DAY);
  assert.deepEqual(c.counts(), { files: 2, messages: 4 });
  c.close();
});

test('a message is cut to 4,000 characters', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const f = makeFile(dir, 'a.jsonl', user('alpha ' + 'x'.repeat(5000) + ' omegaword', NOW));
  await c.sync([{ key: 'claude:a', engine: 'claude', file: f }]);
  assert.equal(c.search('alpha', { now: NOW }).results.length, 1);
  assert.equal(c.search('omegaword', { now: NOW }).results.length, 0, 'past the cap');
  c.close();
});

test('a second pass reads only what was added, and leaves a half-written last line for later', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const first = user('first topic is kiwi', NOW - 3000) + say('kiwi noted', NOW - 2000);
  const f = makeFile(dir, 'a.jsonl', first);
  const files = [{ key: 'claude:a', engine: 'claude', file: f }];
  let bytes = 0; const count = (o) => c.sync(files, o);
  const r1 = await c.sync(files); bytes = r1.bytes;
  assert.equal(bytes, Buffer.byteLength(first)); assert.equal(c.counts().messages, 2);
  const r0 = await c.sync(files); assert.equal(r0.total, 0, 'nothing changed: nothing to do');
  const more = user('second topic is mango', NOW - 1000); const half = say('mango noted', NOW);
  fs.appendFileSync(f, more + half.slice(0, 40));
  const r2 = await c.sync(files);
  assert.equal(r2.bytes, Buffer.byteLength(more) + 40, 'only the new bytes were read');
  assert.equal(c.search('mango', { now: NOW }).results.length, 1, 'the whole new line is in; the half line is not');
  fs.appendFileSync(f, half.slice(40));
  const r3 = await c.sync(files);
  assert.equal(r3.bytes, Buffer.byteLength(half), 'the half line is read once it is whole');
  assert.equal(c.search('mango', { now: NOW }).results.length, 2);
  assert.equal(c.search('kiwi', { now: NOW }).results.length, 2, 'the old messages are still there, once each');
  assert.equal(c.counts().messages, 4);
  c.close(); void count;
});

test('a file that got shorter is read again from the start, and its old messages go', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const f = makeFile(dir, 'a.jsonl', user('old plan about walnuts', NOW - 5000), say('walnuts it is, with a long answer to make this file bigger', NOW - 4000), user('more about walnuts later', NOW - 3000));
  const files = [{ key: 'claude:a', engine: 'claude', file: f }];
  await c.sync(files); assert.equal(c.search('walnuts', { now: NOW }).results.length, 3);
  fs.writeFileSync(f, user('a new start about pecans', NOW)); // rewritten, shorter
  const r = await c.sync(files);
  assert.equal(c.search('walnuts', { now: NOW }).results.length, 0);
  assert.equal(c.search('pecans', { now: NOW }).results.length, 1);
  assert.equal(r.bytes, fs.statSync(f).size, 'all of it was read again');
  // longer again but with a different beginning: also read again
  fs.writeFileSync(f, user('totally different first line about cashews', NOW) + say('and a long reply about cashews and many other nuts to be longer than before', NOW));
  await c.sync(files);
  assert.equal(c.search('pecans', { now: NOW }).results.length, 0);
  assert.equal(c.search('cashews', { now: NOW }).results.length, 2);
  c.close();
});

test('a chat file that was deleted leaves the index; a chat that gets a new key keeps its messages', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const f = makeFile(dir, 'a.jsonl', user('remember the lighthouse', NOW));
  const g = makeFile(dir, 'b.jsonl', user('remember the harbour', NOW));
  await c.sync([{ key: 'claude:a', engine: 'claude', file: f }, { key: 'claude:b', engine: 'claude', file: g }]);
  fs.unlinkSync(f);
  await c.sync([{ key: 'mixed:m1', engine: 'claude', file: g }]);
  assert.equal(c.search('lighthouse', { now: NOW }).results.length, 0);
  assert.deepEqual(keys(c.search('harbour', { now: NOW })), ['mixed:m1']);
  c.close();
});

test('lines of tool results are skipped without being parsed, and an oversize line never breaks the pass', { skip }, async () => {
  const dir = tmp(); const c = open(dir);
  const big = toolResult('filler '.repeat(60000) + ' hiddenbulk', NOW); // over 100 KB
  const f = makeFile(dir, 'a.jsonl', user('before the bulk', NOW - 2), big, JSON.stringify({ type: 'user', message: { role: 'user', content: 'x'.repeat(9 * 1024 * 1024) }, timestamp: iso(NOW) }) + '\n', user('after the bulk', NOW));
  const r = await c.sync([{ key: 'claude:a', engine: 'claude', file: f }]);
  assert.equal(r.bytes, fs.statSync(f).size);
  assert.equal(c.search('bulk', { now: NOW }).results.length, 2);
  assert.equal(c.search('hiddenbulk', { now: NOW }).results.length, 0);
  c.close();
});

test('ranking: the better fit first, a recent message a little ahead of an old one, a few hits per chat, phrases and prefixes', { skip }, async () => {
  const dir = tmp(); const c = open(dir); const files = [];
  const filler = (n) => Array.from({ length: n }, (_, i) => user(`unrelated chatter number ${i} about weather and lunch plans`, NOW - 400 * DAY)).join('');
  const add = (name, key, body) => { files.push({ key, engine: 'claude', file: makeFile(dir, name + '.jsonl', body) }); };
  add('filler', 'claude:filler', filler(80));
  add('strong', 'claude:strong', user('quartz quartz quartz renovation', NOW - 300 * DAY));         // old but a strong fit
  add('weak', 'claude:weak', user('we talked about many things and once, in passing, quartz came up in a really long rambling sentence with lots of other words', NOW));
  add('same-old', 'claude:old', user('the marble countertop decision', NOW - 300 * DAY));
  add('same-new', 'claude:new', user('the marble countertop decision', NOW - DAY));
  add('many', 'claude:many', Array.from({ length: 9 }, (_, i) => user(`opal ring number ${i}`, NOW - i * 1000)).join(''));
  add('phrase', 'claude:phrase', user('we chose the red barn door for the shed', NOW) + user('the barn was painted red and the door blue', NOW));
  await c.sync(files);
  const q = c.search('quartz', { now: NOW });
  assert.deepEqual(keys(q), ['claude:strong', 'claude:weak'], 'a strong fit beats a weak one that is newer');
  const m = c.search('marble countertop', { now: NOW });
  assert.deepEqual(keys(m), ['claude:new', 'claude:old'], 'same fit: the recent one first');
  assert.equal(c.search('opal', { now: NOW }).results.length, core.PER_CHAT, 'a long chat cannot fill the list');
  assert.deepEqual(keys(c.search('"red barn door"', { now: NOW })), ['claude:phrase'], 'a quoted phrase must be there as written');
  assert.equal(c.search('red door', { now: NOW }).results.length, 2, 'without quotes the words may be apart');
  assert.equal(c.search('reno', { now: NOW }).results.length, 1, 'the word being typed matches as a start');
  assert.equal(c.search('', { now: NOW }).results.length, 0);
  for (const bad of ['"', '"unterminated phrase', 'AND OR NOT', 'C++ (', 'NEAR(', "it's", 'a:b', '*', 'col:"x"', '- + ^']) { assert.doesNotThrow(() => c.search(bad, { now: NOW }), bad); assert.ok(Array.isArray(c.search(bad, { now: NOW }).results), bad); }
  assert.equal(c.search('weather', { now: NOW, limit: 50 }).results.length, core.PER_CHAT, 'one chat, a few hits');
  c.close();
});

test('the list of hits holds at most 50, each with the matched words marked in a short snippet', { skip }, async () => {
  const dir = tmp(); const c = open(dir); const files = [];
  for (let i = 0; i < 70; i += 1) files.push({ key: 'claude:c' + i, engine: 'claude', file: makeFile(dir, `c${i}.jsonl`, user(`item ${i} mentions the telescope ${'and some padding words '.repeat(40)} end`, NOW - i * 1000)) });
  await c.sync(files);
  const r = c.search('telescope', { now: NOW });
  assert.equal(r.results.length, 50);
  const hit = r.results[0];
  assert.ok(hit.snippet.length <= 215, 'a long message gives a short snippet: ' + hit.snippet.length);
  assert.match(hit.snippet, /^\.\.\. |telescope/);
  const [s, e] = hit.hl[0]; assert.equal(hit.snippet.slice(s, e).toLowerCase(), 'telescope');
  c.close();
});

test('secrets are hidden in what is shown', { skip }, () => {
  const R = core.redact;
  const cases = [
    ['key sk-abcdefghijklmnop1234567890 here', 'sk-abcdefghijklmnop'], ['sk-ant-api03-AbCdEf_ghIJ-klmnopqrstuv', 'AbCdEf'],
    ['token ghp_abcdefghijklmnopqrstuvwxyz0123456789', 'ghp_abc'], ['gho_abcdefghijklmnopqrstuvwxyz0123456789', 'gho_abc'],
    ['slack xoxb-1234567890-abcdefghij', 'xoxb-1234'], ['xoxp-1234567890-abcdefghij', 'xoxp-1234'], ['aws AKIAIOSFODNN7EXAMPLE ok', 'AKIAIOSFODNN7'],
    ['jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk ok', 'eyJhbGci'],
    ['the api key is 5f4dcc3b5aa765d61d8327deb882cf995f4dcc3b', '5f4dcc3b5aa765'], ['password: Xk9fLq2Zp7Rt4Vb8Nm3Cd6Hs1', 'Xk9fLq2Zp7'],
    ['SECRET="aGVsbG8gd29ybGQgdGhpcyBpcyBiYXNlNjQ="', 'aGVsbG8gd29ybGQ'], ['Authorization: Bearer abcDEF1234567890abcdefGHIJ', 'abcDEF1234567890'],
    ['-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----', 'MIIEowIBAAKC'],
  ];
  for (const [text, secret] of cases) { const out = R(text); assert.ok(!out.includes(secret), `still shows ${secret}: ${out}`); assert.match(out, /\[hidden\]/); }
  for (const keep of ['the password reset page is broken', 'token budget is large', 'a key point: everythingiswritteninonelongwordwithoutdigits', 'commit 5f4dcc3b5aa7 fixed it', 'see sk-learn docs', 'the secret sauce recipe']) assert.equal(R(keep), keep, keep);
  const sn = core.snippetOf('use my key sk-abcdefghijklmnop1234567890 for the deploy', core.parseQuery('deploy'));
  assert.ok(!sn.snippet.includes('abcdefghijklmnop') && sn.snippet.includes('deploy'));
  assert.equal(sn.snippet.slice(...sn.hl[0]), 'deploy');
});

test('the index is rebuilt when it is deleted, or damaged', { skip }, async () => {
  const dir = tmp(); const f = makeFile(dir, 'a.jsonl', user('remember the compass', NOW));
  const files = [{ key: 'claude:a', engine: 'claude', file: f }];
  let c = open(dir); await c.sync(files); c.close();
  for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(path.join(dir, 'search.db' + x)); } catch { /* none */ } }
  c = open(dir); const r = await c.sync(files); assert.equal(r.firstBuild, true);
  assert.equal(c.search('compass', { now: NOW }).results.length, 1); c.close();
  fs.writeFileSync(path.join(dir, 'search.db'), 'this is not a database at all'.repeat(100));
  c = open(dir); await c.sync(files); assert.equal(c.search('compass', { now: NOW }).results.length, 1); c.close();
});

test('a snippet carries no control characters or direction marks that could scramble the list', { skip }, () => {
  const sn = core.snippetOf('start ‮ reversed words ⁦ and\u0007 bell\u0000 end search', core.parseQuery('search'));
  assert.ok(!/[\u0000-\u0008‪-‮⁦-⁩]/.test(sn.snippet), JSON.stringify(sn.snippet));
  assert.equal(sn.snippet.slice(...sn.hl[0]), 'search');
});

// ---- the child process, as the app runs it (src/search.js) ----
const { createSearch, NEEDS_NODE } = require('../src/search.js');
const until = async (f, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 40)); } };

test('the first build runs in the background: progress counts up while searching already works, then it settles', { skip }, async () => {
  const dir = tmp(); const files = [];
  for (let i = 0; i < 40; i += 1) files.push({ key: 'claude:c' + i, engine: 'claude', file: makeFile(dir, `c${i}.jsonl`, user(`chat ${i} talks about the lantern festival ${'padding '.repeat(2000)}`, NOW - i * 1000)) });
  const seen = [];
  process.env.TM_SEARCH_DELAY_MS = '10'; process.env.TM_SEARCH_EVERY_MS = '100';
  const s = createSearch({ dbFile: path.join(dir, 'search.db'), onStatus: (st) => seen.push(st) });
  try {
    s.sync(files);
    await until(() => seen.some((x) => x.state === 'building'));
    const early = await s.query('lantern', 50);
    assert.equal(early.ok, true, 'a search while it builds is answered');
    await until(() => seen.length && seen[seen.length - 1].state === 'ready' && seen[seen.length - 1].messages === 40);
    const building = seen.filter((x) => x.state === 'building');
    assert.ok(building.every((x) => x.total === 40 && x.first === true), JSON.stringify(building[0]));
    const dones = building.map((x) => x.done); assert.deepEqual(dones, [...dones].sort((a, b) => a - b), 'progress only goes up');
    const late = await s.query('lantern festival', 50);
    assert.equal(late.ok, true); assert.equal(late.building, false); assert.equal(late.results.length, 40 > 50 ? 50 : 40);
    // a changed list: one more chat, found without a rebuild of the others
    seen.length = 0;
    fs.appendFileSync(files[3].file, user('and a quince jam recipe', NOW));
    s.sync(files); await until(async () => (await s.query('quince', 5)).results.length === 1);
    assert.ok(!seen.some((x) => x.state === 'building'), 'one changed chat is not shown as an "indexing" job');
  } finally { s.close(); delete process.env.TM_SEARCH_DELAY_MS; delete process.env.TM_SEARCH_EVERY_MS; }
});

test('with no node:sqlite (or no node at all) the search says so, in plain words, and stays that way', { skip }, async () => {
  for (const env of [{ TM_TEST_NO_SQLITE: '1' }, { TM_NODE: path.join(os.tmpdir(), 'no-such-node-x') }]) {
    const saved = {}; for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
    const dir = tmp(); const seen = [];
    const s = createSearch({ dbFile: path.join(dir, 'search.db'), onStatus: (st) => seen.push(st) });
    try {
      const r = await s.query('anything', 50);
      assert.equal(r.ok, false); assert.equal(r.state, 'unavailable'); assert.equal(r.message, NEEDS_NODE); assert.equal(NEEDS_NODE, 'Search needs Node.js 22.5 or newer on this PC');
      assert.equal(seen[seen.length - 1].state, 'unavailable'); assert.equal(s.available(), false);
      assert.equal((await s.query('again', 50)).ok, false);
    } finally { s.close(); for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  }
});

// Talk to type (Dec 30, 2026): the names this person uses, for the words they say (src/dictation/words.js picks them).
test('the names of this person come out of their newest chats, without a word leaving the index', { skip }, async () => {
  const dir = tmp(); const c = open(dir); const files = [];
  for (let i = 0; i < 3; i += 1) files.push({ key: 'claude:n' + i, engine: 'claude', file: makeFile(dir, `n${i}.jsonl`, user('ask mireille about the skylark please', NOW - i * DAY), say('I asked Mireille about it. The Skylark thread has it, says Mireille, with key sk-abcdefghijklmnop1234567890.', NOW - i * DAY + 1000)) });
  await c.sync(files); let ticks = 0; assert.deepEqual(await c.names({ tick: async () => { ticks += 1; } }), ['Mireille', 'Skylark']); assert.equal(ticks, 3, 'it rests between two chats'); assert.deepEqual(await c.names({ files: 1 }), [], 'one chat alone says nothing about a person'); c.close();
  process.env.TM_SEARCH_DELAY_MS = '0'; const s = createSearch({ dbFile: path.join(dir, 'search.db') }); try { assert.deepEqual(await s.names(), ['Mireille', 'Skylark']); } finally { s.close(); delete process.env.TM_SEARCH_DELAY_MS; }
});
