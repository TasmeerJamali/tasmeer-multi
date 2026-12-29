// The words and the memory of a chat that is in Claude's cloud (Dec 29, 2026; src/cloudchat.js): what goes along, what comes back, what the
// window shows, which project the chat works on. No cloud, no app here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const K = require('../src/cloudchat');
const { stripCatchUp } = require('../src/mixed');

const tmpdir = (t) => { const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cchat-'))); t.after(() => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }); } catch { /* temp */ } }); return d; };
const at = (n) => new Date(Date.UTC(2026, 11, 28, 20, n)).toISOString(); const date = (ms) => new Date(ms).toISOString().slice(11, 16);
const user = (text, n) => ({ role: 'user', text, ts: at(n) }); const claude = (text, n) => ({ role: 'assistant', text, ts: at(n) }); const step = (name, detail, n) => ({ role: 'tool', name, detail, ts: at(n) });

test('handover: a short chat goes along whole, in one message, with where it is now and what is not there', () => {
  const h = K.handover({ title: 'Fix the list', items: [user('The list jumps.', 1), step('Read', 'src/list.js', 1), step('Edit', 'src/list.js', 2), claude('Fixed: it was the sort.', 3), { role: 'thinking', text: 'hmm secret thought', ts: at(3) }], prompt: 'Now the same for the grid.', date, mode: 'full',
    project: { name: 'web-shop', branch: 'fix/list', top: 'C:\\code\\web-shop', changed: 2, left: 0, history: true } });
  assert.equal(h.more, ''); assert.ok(h.start.length < 28000); const t = h.start;
  for (const re of [/moved it to Claude's cloud/, /web-shop/, /fix\/list/, /2 files that are not committed/, /USER \(20:01\): The list jumps\./, /YOU: Fixed: it was the sort\./, /Read src\/list\.js; Edit src\/list\.js/, /AskUserQuestion/, /mcp__tasmeer_multi__/, /when the user moves the chat back/]) assert.match(t, re);
  assert.ok(!t.includes('secret thought')); assert.ok(t.endsWith('\n\nNow the same for the grid.')); assert.equal(K.ownWords(t), 'Now the same for the grid.'); assert.ok(!/ask only/i.test(t));
  assert.match(K.handover({ items: [], prompt: 'hi', date, mode: 'ask', project: null }).start, /change no files/); assert.match(K.handover({ items: [], prompt: 'hi', date, project: null }).start, /No project/);
  const p = { name: 'web-shop', branch: 'main', top: '/w', changed: 0, left: 0, history: true }; assert.match(K.handover({ items: [], prompt: 'hi', date, project: { ...p, keys: ['.env', 'run/token.txt'] } }).start, /Files that hold keys or a login, by their name or by what stands in them, are not in it as they are on the PC: \.env, run\/token\.txt\./); assert.ok(!/hold keys/.test(K.handover({ items: [], prompt: 'hi', date, project: { ...p, keys: [] } }).start));
  const b = K.handover({ items: [], prompt: 'hi', date, project: { ...p, history: false, big: { n: 212, mb: 236, where: ['attached_assets (200)', 'docs/img (12)'] } } }).start; assert.match(b, /212 large pictures, videos and the like \(236 MB\) stayed on the PC, because the cloud takes only so much: attached_assets \(200\), docs\/img \(12\)\. They are not deleted/); assert.match(b, /begins with one commit, so nothing can be pushed from here/);
  const many = K.handover({ items: [], prompt: 'hi', date, project: { ...p, many: 45375, went: 3, left: 45372 } }).start; assert.match(many, /45,375 files in the folder on the PC are not known to git yet: only the 3 this chat worked on went along\. When you miss a file, say so/); assert.ok(!/too large/.test(many)); const u = K.handover({ items: [], prompt: 'hi', date, project: p, uses: ['GitHub with your login', 'PowerShell'], others: [{ name: 'neo', top: 'E:\\w\\neo' }] }).start; assert.match(u, /This chat worked with these on the PC, and you do not have them here: GitHub with the user's login, PowerShell, the project "neo" \(E:\\w\\neo\)\. When what the user wants needs one of them, do not try around it: say in a line or two what is missing, and end your turn\./); assert.match(u, /Never use a tool whose name begins with mcp__claude-code-remote__/); assert.ok(!/worked with these/.test(K.handover({ items: [], prompt: 'hi', date, project: p }).start)); assert.match(K.handover({ items: [], prompt: 'hi', date, project: { ...p, nested: ['Inventory', 'apps/x'] } }).start, /Folders in it that are git projects of their own did not go along: Inventory, apps\/x\./);
});

test('handover: a long chat goes in a second message, the newest part in full, and Claude Code\'s own summary first', () => {
  const items = []; for (let i = 0; i < 400; i += 1) items.push(user(`question ${i} ` + 'q'.repeat(300), i % 60), claude(`answer ${i} ` + 'a'.repeat(1500), i % 60)); const h = K.handover({ items, summary: 'SUMMARY of the older part. ' + 's'.repeat(3000), prompt: 'And now?', date, project: null });
  assert.ok(h.start.length < 2000, 'only a word that the rest is coming'); assert.match(h.start, /next message/); assert.match(h.start, new RegExp(K.READY)); assert.ok(h.more.length > 60000 && h.more.length <= 150000, String(h.more.length));
  assert.match(h.more, /SUMMARY of the older part/); assert.match(h.more, new RegExp('answer 399 a{1500}')); assert.match(h.more, /older messages? (is|are) not shown/); assert.ok(h.more.indexOf('answer 398') < h.more.indexOf('answer 399'), 'oldest first'); assert.equal(K.ownWords(h.more), 'And now?');
  const one = K.handover({ items: [user('x'.repeat(400000), 1), claude('short', 2)], prompt: 'go', date, project: null }); assert.ok((one.start + one.more).length < 150000); assert.match(one.start + one.more, /YOU: short/);
});

test('handover: the user\'s standing instructions go along, before what was said', () => {
  const t = K.handover({ items: [user('Hi', 1)], rules: 'Always answer in tables.', summary: 'Older part.', prompt: 'go', date, project: null }).start; assert.match(t, /standing instructions[\s\S]*Always answer in tables\.[\s\S]*Older part\.[\s\S]*USER/); assert.ok(!K.handover({ items: [], prompt: 'go', date }).start.includes('standing'));
});

test('handover: keys and passwords in the talk do not go along', () => {
  const key = 'sk-ant-' + 'api03-' + 'Ab1'.repeat(12); const h = K.handover({ items: [user('use ' + key, 1)], prompt: 'go', date, project: null, redact: (t) => t.replace(/sk-ant-\S+/g, '[hidden]') }); assert.ok(!(h.start + h.more).includes(key)); assert.match(h.start, /use \[hidden\]/);
});

test('catchUp: Claude or GPT here hears what the cloud did, and how its files came back; the window shows only your words', () => {
  const items = [user('Now the grid.', 10), step('Bash', 'npm test', 11), claude('The grid is fixed too.', 12)]; const c = K.catchUp({ items, date, files: { written: ['a.js', 'b.js'], removed: ['old.js'], both: ['c.js'], keep: 'C:\\data\\theirs' } });
  for (const re of [/went on in Claude's cloud/, /USER \(20:10\): Now the grid\./, /CLAUDE IN THE CLOUD: The grid is fixed too\./, /Bash npm test/, /a\.js, b\.js/, /old\.js/, /c\.js/, /C:\\data\\theirs/]) assert.match(c, re); assert.deepEqual(stripCatchUp(c + '\n\nThanks!'), { text: 'Thanks!', caughtUp: true });
  assert.equal(K.catchUp({ items: [], date }), ''); assert.match(K.catchUp({ items, date, files: { error: 'It was too big.' } }), /not come back.*It was too big\./s); assert.ok(K.catchUp({ items: Array.from({ length: 300 }, (_, i) => claude('w'.repeat(900) + i, i % 60)), date }).length < 45000);
  assert.deepEqual(stripCatchUp(c + '\n\n' + c + '\n\nTwice'), { text: 'Twice', caughtUp: true }, 'two of them, one after the other');
});

const row = (who, text, n = 1, x = {}) => ({ who, text, at: Date.parse(at(n)), ...x });
test('take: what a page of the session adds to the chat', () => {
  const rec = K.fresh(); K.expect(rec, 'Now the grid, "please" <b>.'); const r = K.take(rec, [row('either', '<\\tasmeer-multi-handover>\nlong long', 1, { cut: true }), row('user', 'Now the grid, "please" <\\b>.'), row('tool', '{"command":"npm test","description":"Run"}', 2, { name: 'Bash' }), row('result', 'ok'), row('assistant', 'Half way.', 3)]);
  assert.deepEqual(r.items.map((x) => [x.role, x.name || '', x.text || x.detail]), [['tool', 'Bash', 'npm test'], ['assistant', '', 'Half way.']]); assert.deepEqual([r.end, r.step.name, r.steps, r.reply], ['', 'Bash', 1, 'Half way.']);
  const s = K.take(rec, [row('user', 'typed on the phone', 4), row('assistant', 'Done.', 5), row('end', '', 5)]); assert.deepEqual(s.items.map((x) => [x.role, x.text, x.via || '']), [['user', 'typed on the phone', 'claude.ai'], ['assistant', 'Done.', '']]); assert.deepEqual([s.end, s.reply], ['end', 'Done.']);
});

test('take: the word that it is ready is not part of the chat, in whatever order it comes', () => {
  const rec = K.fresh(); K.expect(rec, 'Go on.'); rec.ready = true; const a = K.take(rec, [row('user', 'The user moved a chat ... ' + K.READY), row('assistant', K.READY), row('end', '')]); assert.deepEqual([a.items, a.end], [[], '']); const b = K.take(rec, [row('either', '<\\tasmeer-multi-handover> x', 1, { cut: true }), row('assistant', 'Real.'), row('end', '')]); assert.deepEqual([b.items.length, b.end], [1, 'end']);
  const rec2 = K.fresh(); K.expect(rec2, 'Go on.'); rec2.ready = true; const c = K.take(rec2, [row('user', 'x ' + K.READY), row('either', '<\\tasmeer-multi-handover> x', 1, { cut: true }), row('assistant', 'Real, at once.'), row('end', '')]); assert.deepEqual([c.items.length, c.end], [1, 'end'], 'it read both at once and said no such word');
  const rec3 = K.fresh(); K.expect(rec3, 'Go on.'); rec3.ready = true; const d = K.take(rec3, [row('user', 'x ' + K.READY), row('either', '<\\tasmeer-multi-handover> x', 1, { cut: true }), row('assistant', K.READY + '\n\nReal too.'), row('end', '')]); assert.deepEqual([d.items.map((x) => x.text), d.end], [['Real too.'], 'end']);
});

test('take: the order a real session showed (2.1.358): both messages first, then the word, then the answer', () => {
  const rows = [row('user', 'The user is moving a chat ... ' + K.READY), row('either', '<tasmeer-multi-handover>\nlong', 1, { cut: true }), row('assistant', K.READY), row('end', ''), row('assistant', 'TURQUOISE', 2), row('end', '', 2)];
  const whole = K.fresh(); whole.ready = true; const a = K.take(whole, rows); assert.deepEqual([a.items.map((x) => x.text), a.end], [['TURQUOISE'], 'end']); const rec = K.fresh(); rec.ready = true; const b = K.take(rec, rows.slice(0, 4)); assert.deepEqual([b.items, b.end, b.ready], [[], '', true], 'its answer is still to come'); const c = K.take(rec, rows.slice(4)); assert.deepEqual([c.items.length, c.end], [1, 'end']);
});

test('take: a command of the app\'s own and its answer are not part of the chat, also when they come on two pages', () => {
  const rec = K.fresh(); rec.own = ['/model haiku', '/effort low']; K.expect(rec, 'Go'); const a = K.take(rec, [row('user', '/model haiku'), row('assistant', 'Set model to `Haiku`'), row('end', ''), row('user', '/effort low')]); assert.deepEqual([a.items, a.end], [[], '']); const b = K.take(rec, [row('assistant', 'Set effort level'), row('end', ''), row('user', 'Go'), row('assistant', 'Gone.'), row('end', '')]); assert.deepEqual([b.items.map((x) => x.text), b.end, rec.own], [['Gone.'], 'end', []]); const odd = K.fresh(); odd.own = ['/model haiku']; K.expect(odd, 'Go'); const c = K.take(odd, [row('user', '/model haiku'), row('user', 'Go'), row('assistant', 'The old answer.'), row('end', ''), row('assistant', 'Set model to `Haiku 5.5` for this session only'), row('end', ''), row('assistant', 'Gone.'), row('end', '')]); assert.deepEqual([c.items.map((x) => x.text), c.end], [['The old answer.', 'Gone.'], 'end'], 'listed when it was sent, answered later');
  assert.equal(K.take(K.fresh(), [row('user', '/model haiku')]).items[0].text, '/model haiku', 'typed by you elsewhere: shown');
});

test('take: a notice of the session itself is a small note, not your words', () => {
  const note = '<\\task-notification>\n<task-id>b3</task-id>\n<status>completed</status>\n<summary>Background command "npm test" completed (exit code 0)</summary>\n<\\/task-notification>'; const r = K.take(K.fresh(), [row('user', note), row('assistant', 'The tests pass.'), row('end', '')]); assert.deepEqual(r.items.map((x) => [x.role, x.text]), [['note', 'Background command "npm test" completed (exit code 0)'], ['assistant', 'The tests pass.']]); assert.equal(r.end, 'end');
  assert.deepEqual(K.take(K.fresh(), [row('user', '<\\system-reminder>x<\\/system-reminder>')]).items, []); assert.equal(K.take(K.fresh(), [row('user', '<div>why is this wrong?</div> tell me')]).items[0].role, 'user');
});

test('take: the request for the files in every order the cloud may list it', () => {
    const ask = row('user', K.packText('b'.repeat(40))); const cat = row('tool', '{"command":"cat /tmp/tm-files/p000"}', 1, { name: 'Bash' }); const done = row('assistant', 'Done.'); const end = row('end', ''); const said = (r) => r.items.map((x) => x.text || x.name);
    const a = K.fresh(); a.open = a.turn = true; const r1 = K.take(a, [ask, row('assistant', 'The old answer.'), end, cat, done, end]); assert.deepEqual([said(r1), r1.end, r1.packed], [['The old answer.'], 'end', true], 'it was still at something: that answer is shown and ends, the request is not');
    const b = K.fresh(); K.expect(b, 'My next words'); const r2 = K.take(b, [ask, row('user', 'My next words'), cat, done, end]); assert.deepEqual([said(r2), r2.end, r2.packed], [[], '', true], 'your words wait for their own answer'); const r3 = K.take(b, [row('assistant', 'And the answer.'), end]); assert.deepEqual([said(r3), r3.end], [['And the answer.'], 'end']);
    const c = K.fresh(); K.expect(c, 'My next words'); const r4 = K.take(c, [ask, cat, row('user', 'My next words'), row('assistant', 'Yes: it is the marigold.'), end]); assert.deepEqual([said(r4), r4.end, r4.packed], [['Yes: it is the marigold.'], 'end', true], 'answered in the same turn');
    const d = K.fresh(); const r5 = K.take(d, [ask]); const r6 = K.take(d, [cat]); const r7 = K.take(d, [done, end]); assert.deepEqual([r5, r6, r7].map((r) => [said(r), r.end, r.packed]), [[[], '', false], [[], '', false], [[], '', true]], 'one row at a time');
    const e = K.fresh(); const r8 = K.take(e, [ask, row('assistant', "You've hit your session limit"), row('failed', '')]); assert.deepEqual([said(r8), r8.packed, r8.end], [["You've hit your session limit"], false, 'failed']);
    const f = K.fresh(); const r9 = K.take(f, [ask, row('assistant', 'My own turn.'), end, row('assistant', 'I pack the files now.'), cat, done, end]); assert.deepEqual([said(r9), r9.packed, r9.end], [['My own turn.'], true, 'end'], 'it began something of its own just then: shown; what it says around the packing: not');
    const g = K.fresh(); g.open = g.turn = true; const r10 = K.take(g, [ask, cat, row('assistant', 'The answer you wanted.'), end]); assert.deepEqual([said(r10), r10.packed, r10.end], [['The answer you wanted.'], true, 'end'], 'packed in the middle of a turn that answers you');
  });

test('take: you wrote right after the app had asked for the files: nothing of that request is shown, whatever it said meanwhile', () => {
  const rec = K.fresh(); rec.sent = []; K.expect(rec, 'Still there?'); rec.open = true; // the message is sent, and no look has seen it yet
  const got = K.take(rec, [row('user', K.packText('git status')), row('assistant', 'I pack the files now.'), row('tool', JSON.stringify({ command: 'D=/tmp/tm-files; git diff' }), 1, { name: 'Bash' }), row('result', 'TM-FILES base a final b'), row('assistant', 'Both ids are the same.'), row('end', ''), row('user', 'Still there?'), row('assistant', 'Yes, I am.'), row('end', '')]);
  assert.deepEqual(got.items.map((i) => i.role + ': ' + (i.text || i.name)), ['assistant: Yes, I am.']); assert.deepEqual([got.end, got.packed, rec.open], ['end', true, false]);
});

test('the request for the files says why, and how much may be printed; a copy for safety does not say that the chat moves back', () => {
  const back = K.packText('git diff'); const copy = K.packText('git diff', { copy: true, parts: 8 }); assert.match(back, /The user moves this chat back to their PC\.\]/); assert.match(back, /more than 24 parts/); assert.match(copy, /only a copy for safety: the chat goes on here/); assert.match(copy, /more than 8 parts/); assert.ok(!/moves this chat back/.test(copy));
  for (const t of [back, copy]) { const rec = K.fresh(); const got = K.take(rec, [row('user', t), row('tool', '{"command":"D=/tmp/tm-files; split"}', 1, { name: 'Bash' }), row('result', 'TM-FILES base a final b'), row('assistant', 'done'), row('end', '')]); assert.deepEqual([got.items, got.packed], [[], true]); }
});

test('take: your message is listed before the end of what it was doing', () => {
  const rec = K.fresh(); K.expect(rec, 'Next'); const a = K.take(rec, [row('assistant', 'Old.'), row('end', ''), row('user', 'Next')]); assert.equal(a.end, '', 'your message waits'); const two = K.fresh(); K.expect(two, 'Next'); const b = K.take(two, [row('user', 'Next'), row('assistant', 'Old.'), row('end', '')]); assert.equal(b.end, 'end'); const c = K.take(two, []); assert.deepEqual([c.end, c.rows], ['end', 0]); const m = K.fresh(); m.own = ['/model a', '/effort b']; K.expect(m, 'Go'); const d = K.take(m, [row('user', '/model a'), row('user', '/effort b'), row('user', 'Go'), row('assistant', 'Set model to `A`'), row('end', ''), row('assistant', 'Set effort level to b'), row('end', '')]); assert.deepEqual([d.items, d.end], [[], ''], 'the commands are answered, your words are not yet');
});

test('take: a question, a failure, a step that is cut, what the app itself asked for', () => {
  const rec = K.fresh(); const q = K.take(rec, [row('tool', '{"questions":[{"question":"Red or blue?","header":"Colour","options":[{"label":"Red"},{"label":"Blue"}]}]}', 1, { name: 'AskUserQuestion' })]); assert.equal(q.items[0].role, 'ask'); assert.equal(q.asks, 'Red or blue?'); assert.equal(K.take(rec, [row('result', 'answered'), row('assistant', 'Blue then.')]).asks, '');
  const f = K.take(K.fresh(), [row('assistant', "You've hit your limit"), row('failed', '')]); assert.deepEqual([f.end, f.reply], ['failed', "You've hit your limit"]); assert.equal(K.take(K.fresh(), [row('tool', '{"command":"echo abc', 1, { name: 'Step', cut: true })]).items[0].role, 'tool');
  const p = K.fresh(); p.touched = 3; const PACK = [row('user', K.packText('a'.repeat(40))), row('tool', '{"command":"D=/tmp/tm-files; split"}', 1, { name: 'Bash' }), row('result', 'TM-FILES base'), row('tool', '{"command":"cat /tmp/tm-files/p000"}', 1, { name: 'Bash' }), row('result', 'H4sI'), row('assistant', 'done'), row('end', '')]; const x = K.take(p, PACK); assert.deepEqual([x.items, x.end, x.packed, x.packedAt, x.hidden, p.packing], [[], '', true, 3, 'done', false]);
  const late = K.take(p, [row('user', 'typed later'), row('tool', '{"command":"make"}', 1, { name: 'Bash' })]); assert.deepEqual([late.items.length, p.touched], [2, 4], 'what comes after it counts again');
});

test('the cloud\'s part is kept in a file that reads like any chat of Claude Code', (t) => {
  const d = tmpdir(t); const s = K.createStore({ dir: d, now: () => Date.parse(at(9)) }); const rec = s.rec('claude:abc'); assert.equal(rec.place, 'pc'); assert.equal(s.has('claude:abc'), false, 'asking is not keeping'); rec.place = 'cloud'; s.put('claude:abc', rec); s.say('claude:abc', 'My words'); s.add('claude:abc', [claude('Answer', 12), step('Bash', 'npm test', 11), { role: 'ask', questions: [{ question: 'Q?', header: '', options: ['A'] }], ts: at(12) }], { model: 'claude-opus-5-6' }); s.note('claude:abc', 'Back on this PC.');
  const again = K.createStore({ dir: d }); assert.equal(again.rec('claude:abc').place, 'cloud'); assert.deepEqual(again.items('claude:abc').map((x) => [x.role, x.text || x.detail || x.questions[0].question]), [['user', 'My words'], ['assistant', 'Answer'], ['tool', 'npm test'], ['ask', 'Q?'], ['note', 'Back on this PC.']]);
  assert.deepEqual(again.items('claude:abc', Date.parse(at(11))).map((x) => x.role), ['assistant', 'ask'], 'only what came after'); assert.ok(fs.existsSync(again.fileOf('claude:abc'))); again.move('claude:abc', 'mixed:1'); assert.equal(again.items('mixed:1').length, 5); assert.equal(again.has('claude:abc'), false); again.remove('mixed:1'); assert.deepEqual(again.items('mixed:1'), []); assert.deepEqual(again.keys(), []);
  fs.writeFileSync(path.join(d, 'cloud-chats.json'), '{broken'); assert.deepEqual(K.createStore({ dir: d }).keys(), []); assert.deepEqual(K.createStore({ dir: path.join(d, 'nowhere') }).items('x'), []);
});

test('which project a chat works on: where it changes files counts most, and the newest work', (t) => {
  const d = tmpdir(t); const repo = (n) => { const p = path.join(d, n); fs.mkdirSync(path.join(p, 'src'), { recursive: true }); execFileSync('git', ['init', '-q'], { cwd: p, windowsHide: true }); fs.writeFileSync(path.join(p, 'src', 'a.js'), ''); return p; }; const home = repo('work space'); const app = repo('app one'); const old = repo('older'); const bashPath = (p) => (process.platform === 'win32' ? '/' + p[0].toLowerCase() + p.slice(2).replace(/\\/g, '/') : p);
  const call = (name, input) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } }); const lines = [...Array(30).fill(call('Edit', { file_path: path.join(old, 'src', 'a.js') })), ...Array(60).fill(call('Read', { file_path: path.join(home, 'src', 'a.js') })), ...Array(12).fill(call('Bash', { command: `cd "${bashPath(app)}" && npm test` })), ...Array(6).fill(call('Edit', { file_path: path.join(app, 'src', 'a.js') })), JSON.stringify({ type: 'user', message: { content: 'look at ' + path.join(old, 'src') } })];
  const f = path.join(d, 'chat.jsonl'); fs.writeFileSync(f, lines.join('\n') + '\n'); const list = K.projectsOf({ files: [f], cwd: path.join(home, 'src'), skip: [] }); assert.equal(list[0], app); assert.deepEqual(new Set(list), new Set([app, home, old]));
  assert.deepEqual(K.projectsOf({ files: [], cwd: home, skip: [] }), [home]); assert.deepEqual(K.projectsOf({ files: [path.join(d, 'none')], cwd: d, skip: [] }), []); assert.ok(!K.projectsOf({ files: [f], cwd: home, skip: [d] }).length, 'not in the temp folder or the app\'s own');
});

test('which files of a project a chat names: whole paths, words of a command, your last words', (t) => {
  const d = tmpdir(t); const top = path.join(d, 'My Work'); const f = path.join(d, 'chat.jsonl'); const call = (name, input) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
  fs.writeFileSync(f, [call('Write', { file_path: path.join(top, 'Reports', 'one two.html'), content: 'see secret/plan.txt' }), call('Bash', { command: 'node ./tools/build.cjs > reports/out.html && ls "reports"' }), call('Read', { file_path: path.join(d, 'elsewhere', 'x.md') })].join('\n') + '\n');
  const s = K.touchedIn({ files: [f, path.join(d, 'none')], top, text: 'and look at `notes/today.md`, please' }); const low = (x) => (process.platform === 'win32' ? x.toLowerCase() : x); for (const x of ['Reports/one two.html', 'tools/build.cjs', 'reports/out.html', 'reports', 'notes/today.md']) assert.ok(s.has(low(x)), x + ' in ' + [...s].join(' | ')); assert.ok(![...s].some((x) => /elsewhere|\.\./.test(x)));
});

test('what a chat lately used that stays on the PC', (t) => {
  const d = tmpdir(t); const f = path.join(d, 'chat.jsonl'); const call = (name, input) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } }); const put = (l) => fs.writeFileSync(f, l.join('\n') + '\n'); const sh = (command) => call('Bash', { command });
  put([sh('cd x && gh pr checks 12'), sh('git push origin main'), sh('curl http://127.0.0.1:5058/stop'), sh('curl -s localhost:5055/'), call('mcp__tasmeer_multi__browser_open', { url: 'https://example.com' }), call('mcp__tasmeer_multi__browser_read', {}), call('PowerShell', { command: 'Get-Process' }), call('PowerShell', { command: 'Get-Date' }), call('mcp__clickup__getTaskById', {}), call('mcp__clickup__addComment', {}), call('mcp__tasmeer_multi__read_chat', {})]);
  assert.deepEqual(K.usesOf({ files: [f] }), ['GitHub with your login', 'your browsers', 'a server on this PC (localhost)', 'PowerShell', 'the tools of clickup']);
  put([sh('npm test'), sh('git status'), call('Edit', { file_path: path.join(d, 'a.js') }), sh('echo "open a localhost:3000 page"')]); assert.deepEqual(K.usesOf({ files: [f, path.join(d, 'none')] }), []); put([...Array(200).fill(sh('npm test'))].concat([sh('gh pr list'), sh('gh pr view 1')]).reverse()); assert.deepEqual(K.usesOf({ files: [f] }), [], 'long ago does not count');
});

test('a session that says nothing: when that is worth a word, and when it waits for an OK', () => {
  const M = 60000; const q = (waits, ms) => K.quiet({ heard: 1e6, waits }, 1e6 + ms); assert.equal(q([], 11 * M), null); assert.deepEqual(q([], 13 * M), { asks: false, tool: '', ms: 13 * M }); assert.equal(q(['Bash'], 11 * M), null); assert.deepEqual(q(['Bash'], 13 * M), { asks: false, tool: 'Bash', ms: 13 * M });
  assert.equal(q(['mcp__claude-code-remote__check_repo_access'], 50000), null); assert.deepEqual(q(['mcp__claude-code-remote__check_repo_access', 'Bash'], 70000), { asks: true, tool: 'check_repo_access', ms: 70000 }); assert.equal(q(['mcp__drive__search'], 3 * M), null); assert.equal(q(['mcp__drive__search'], 5 * M).asks, true); assert.equal(K.quiet({ at: 5 }, 14 * M).asks, false, 'one from before this was noted'); assert.equal(K.quiet({}, 14 * M), null);
});

test('take: which steps have no answer yet', () => {
  const rec = K.fresh(); const tool = (name) => row('tool', '{}', 1, { name }); K.take(rec, [tool('Bash'), tool('mcp__claude-code-remote__check_repo_access'), tool('Read')]); assert.deepEqual(rec.waits, ['Bash', 'mcp__claude-code-remote__check_repo_access', 'Read']); K.take(rec, [row('result', 'ok')]); assert.deepEqual(rec.waits, ['mcp__claude-code-remote__check_repo_access', 'Read']); K.take(rec, [row('result', 'x'), row('result', 'y')]); assert.deepEqual(rec.waits, []); K.take(rec, [tool('Bash'), row('assistant', 'Said something.')]); assert.deepEqual(rec.waits, []); K.take(rec, [tool('Bash'), row('failed', '')]); assert.deepEqual(rec.waits, []);
});

test('the summary Claude Code wrote when a chat got long, and only what came after it', (t) => {
  const f = path.join(tmpdir(t), 'c.jsonl'); const e = (o) => JSON.stringify({ timestamp: at(1), ...o }); fs.writeFileSync(f, [e({ type: 'user', uuid: '1', message: { content: 'very old' } }), e({ type: 'system', subtype: 'compact_boundary', uuid: '2' }), e({ type: 'user', uuid: '3', isCompactSummary: true, message: { content: 'This session is being continued. Summary: all of it.' }, timestamp: at(5) }), e({ type: 'user', uuid: '4', message: { content: 'new' }, timestamp: at(6) })].join('\n') + '\n');
  assert.deepEqual(K.summaryOf(f), { text: 'This session is being continued. Summary: all of it.', at: Date.parse(at(5)) }); assert.equal(K.summaryOf(path.join(os.tmpdir(), 'nope.jsonl')), null);
});
