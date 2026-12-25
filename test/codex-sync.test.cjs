// The GPT chats in our list are the ones ChatGPT shows, with the same names and times (Dec 26, 2026; src/history.js, src/codexlist.js,
// src/packed.js). Tasmeer: "chatgpt and multi chats are not syncing ... there was a chat i interacted today, still all shows as 1d old".
// Each case is a chat as Codex 0.180.0 really writes it (looked up in real files, the words are made up), in a made-up home.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const ID = (n) => `01a2a5a9-2745-7641-8f6b-${String(n).padStart(12, '0')}`; const AT = (min) => new Date(Date.parse('2026-12-25T10:00:00.000Z') + min * 60000).toISOString();
const line = (min, type, payload) => JSON.stringify({ timestamp: AT(min), type, payload }); const say = (min, role, text) => line(min, 'response_item', { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] });
const meta = (n, more = {}) => line(0, 'session_meta', { id: ID(n), timestamp: AT(0), cwd: 'C:\\code\\app' + n, originator: 'Codex Desktop', source: 'vscode', thread_source: 'user', ...more });
const RULES = say(0, 'user', '# AGENTS.md instructions\n\n<INSTRUCTIONS>\nBe kind.\n</INSTRUCTIONS>'); const SETTINGS = (min) => line(min, 'event_msg', { type: 'thread_settings_applied', settings: {} });
const DELEGATED = line(0, 'response_item', { type: 'function_call_output', id: 'x', name: 'create_thread', output: '<codex_delegation>\n  <source_thread_id>01a26ad5-4f01-7750-9474-52dec0c7a0e1</source_thread_id>\n  <input>Build the app, end to end.\nKeep 1 < 2 & "quotes".</input>\n</codex_delegation>' });
const chat = (n, ...lines) => ({ name: `sessions/2026/12/25/rollout-2026-12-25T10-00-00-${ID(n)}.jsonl`, id: ID(n), text: lines.join('\n') + '\n' });

// a made-up home with these chats; body runs in a child Node, H = src/history.js
function inHome(chats, body, { names = {}, env = {} } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxsync-')); const cx = path.join(home, '.codex'); fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true }); fs.mkdirSync(path.join(cx, 'sessions'), { recursive: true }); const at = new Date(AT(500));
  for (const c of chats) { const f = path.join(cx, c.name + (c.packed ? '.zst' : '')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c.packed ? zlib.zstdCompressSync(Buffer.from(c.text)) : c.text); fs.utimesSync(f, at, at); }
  fs.writeFileSync(path.join(cx, 'session_index.jsonl'), Object.entries(names).map(([n, name]) => JSON.stringify({ id: ID(n), thread_name: name, updated_at: AT(1) }) + '\n').join(''));
  const script = `const fs = require('fs'); const path = require('path'); const HOME = ${JSON.stringify(home)}; const CX = path.join(HOME, '.codex'); const SRC = ${JSON.stringify(SRC)}; const H = require(path.join(SRC, 'history.js')); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const short = (l) => l.filter((s) => s.engine === 'codex').map((s) => [Number(s.id.slice(-12)), s.title, new Date(s.updated).toISOString().slice(5, 16), ...(s.archived ? ['archived'] : []), ...(s.packed ? ['packed'] : [])]); const items = (n) => H.readBefore('codex', H.list().find((s) => Number(s.id.slice(-12)) === n).file).items.map((i) => [i.role, i.text, ...(i.via ? [i.via] : [])]);
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); }, (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  try { const out = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '-e', script], { env: { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'none'), APPDATA: path.join(home, 'roaming'), CODEX_HOME: '', ...env }, encoding: 'utf8', windowsHide: true, timeout: 60000 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('a chat that another ChatGPT chat started is listed, and shows the task it was given', () => {
  const c = chat(1, meta(1, { thread_source: 'agent_created_thread' }), RULES, DELEGATED, say(5, 'assistant', 'I will check the pitch first.'));
  assert.deepEqual(inHome([c], 'return [short(H.list()), items(1)];', { names: { 1: 'Twenty Into One' } }), [[[1, 'Twenty Into One', '12-25T10:05']], [['user', 'Build the app, end to end.\nKeep 1 < 2 & "quotes".', 'another ChatGPT chat'], ['assistant', 'I will check the pitch first.']]]);
  assert.deepEqual(inHome([c], 'return short(H.list());'), [[1, 'Build the app, end to end. Keep 1 < 2 & "quotes".', '12-25T10:05']], 'without a name, its task is the title');
});

test('a chat you spoke instead of typed is listed, with your words', () => {
  const v = (min, t) => say(min, 'user', `<realtime_delegation>\n  <input>${t}</input>\n  <transcript_delta>user: Hey, how's it going\nassistant: Good!</transcript_delta>\n</realtime_delegation>`);
  assert.deepEqual(inHome([chat(2, meta(2), RULES, v(1, 'Can you read my other chats'), say(2, 'assistant', 'Yes.'), v(3, 'Okay, open the newest'))], 'return [short(H.list()), items(2)];'), [[[2, 'Can you read my other chats', '12-25T10:03']], [['user', 'Can you read my other chats', 'a voice chat'], ['assistant', 'Yes.'], ['user', 'Okay, open the newest', 'a voice chat']]]);
});

test('your answer to a question of ChatGPT is shown, with the question', () => {
  const a = say(3, 'user', '<send_user_message_question_reply>\n[{"questionItemId":"[\\"request_user_input_async\\",\\"call_1\\",0]","question":"Which key should I use?","answer":"no idea, create one"},{"questionItemId":"x","question":"And the region?","answer":"US"}]\n</send_user_message_question_reply>');
  assert.deepEqual(inHome([chat(3, meta(3), say(1, 'user', 'Start.'), a)], 'return items(3);'), [['user', 'Start.'], ['user', '> Which key should I use?\n\nno idea, create one\n\n> And the region?\n\nUS']]);
  assert.deepEqual(inHome([chat(3, meta(3), say(1, 'user', 'Start.'), say(2, 'user', '<send_user_message_question_reply>\nnot json\n</send_user_message_question_reply>'))], 'return items(3);'), [['user', 'Start.']], 'one it cannot read is left out, as before');
});

test('a first message longer than what the list reads does not hide the chat', () => {
  const big = say(1, 'user', 'Files: ' + 'x'.repeat(700 * 1024)); const more = Array.from({ length: 30 }, (_x, i) => say(2 + i, 'assistant', 'y'.repeat(12000))).join('\n');
  assert.deepEqual(inHome([chat(4, meta(4), big, more)], 'return short(H.list());', { names: { 4: 'TASKS (2)' } }), [[4, 'TASKS (2)', '12-25T10:31']]);
  assert.deepEqual(inHome([chat(4, meta(4), big, more)], 'return short(H.list());'), [[4, 'Chat in app4', '12-25T10:31']], 'and one without a name says where it is');
});

test('opening a chat in ChatGPT does not make it look new: settings lines are not talk', () => {
  assert.deepEqual(inHome([chat(5, meta(5), say(1, 'user', 'Hello'), say(2, 'assistant', 'Hi.'), SETTINGS(300), SETTINGS(400), line(410, 'event_msg', { type: 'thread_goal_updated' }))], 'const s = H.list()[0]; return [short([s]), new Date(H.lastTalk("codex", s.file, s.mtime)).toISOString().slice(5, 16)];'), [[[5, 'Hello', '12-25T10:02']], '12-25T10:02']);
});

test('helpers stay out of the list, with or without a name; so does a chat in which nothing was said yet', () => {
  const chats = [chat(6, meta(6, { parent_thread_id: ID(1), source: { subagent: { thread_spawn: {} } }, thread_source: 'subagent' }), say(1, 'user', 'Look at a file')), chat(7, meta(7, { source: { subagent: { other: 'guardian' } }, thread_source: 'guardian_review' }), say(1, 'user', 'Review this')), chat(8, meta(8), RULES, SETTINGS(1))];
  assert.deepEqual(inHome(chats, 'return short(H.list());', { names: { 6: 'A helper', 7: 'A guard' } }), []);
});

test('an old "this is not a chat" in the saved index is looked at again', () => {
  const c = chat(1, meta(1, { thread_source: 'agent_created_thread' }), RULES, DELEGATED, say(5, 'assistant', 'On it.'));
  const got = inHome([c], `const f = path.join(CX, ${JSON.stringify(c.name)}); const st = fs.statSync(f); const idx = path.join(HOME, 'index.json'); fs.writeFileSync(idx, JSON.stringify({ [f]: { size: st.size, mtime: st.mtimeMs, info: null } })); H.loadCache(idx); const first = H.list().length;
    const g = f.replace(${JSON.stringify(ID(1))}, ${JSON.stringify(ID(9))}); fs.writeFileSync(g, fs.readFileSync(f, 'utf8').replace(/agent_created_thread"/, 'subagent","parent_thread_id":"p"')); H.list(); H.saveCache(idx); const saved = JSON.parse(fs.readFileSync(idx, 'utf8')); return [first, saved[g].info, saved[g].v === saved[f].info.v];`);
  assert.deepEqual(got, [1, null, true]);
});
