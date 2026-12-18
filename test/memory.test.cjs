// Memory and learning, the parts that need nothing else of the app (Dec 18, 2026, package I): the notes file and how Claude and
// Codex are given it, the skill proposal (reading, writing, the difference, .bak, undo), the chat bundle, the recipes store.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const N = require('../src/notes');
const K = require('../src/skills');
const B = require('../src/bundle');
const R = require('../src/recipes');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-mem-'));

// ---------- notes ----------
test('notes: saved whole, cleaned, capped at 2,000 characters with a plain refusal (nothing is cut silently)', () => {
  const dir = tmp();
  assert.equal(N.read(dir), '', 'no file yet: empty');
  const r = N.write(dir, '  Call me Tas.\r\n\r\n\r\n\r\nUse plain words.  \u0007');
  assert.equal(r.ok, true); assert.equal(N.read(dir), 'Call me Tas.\n\nUse plain words.');
  const big = N.write(dir, 'x'.repeat(2001));
  assert.match(big.error, /2001 characters; the most is 2000/); assert.equal(N.read(dir), 'Call me Tas.\n\nUse plain words.', 'the old notes stay');
  assert.equal(N.write(dir, 'x'.repeat(2000)).ok, true);
});
test('notes: a proposed note becomes a line; a repeat or a full file is refused with the reason', () => {
  assert.equal(N.addLine('', 'Prefer tabs').text, '- Prefer tabs');
  assert.equal(N.addLine('- Prefer tabs', 'prefer TABS').same, true);
  const full = N.addLine('x'.repeat(1990), 'a note that does not fit'); assert.equal(full.full, true); assert.match(full.error, /Settings > Notes/);
  assert.match(N.addLine('', '   ').error, /empty/); assert.match(N.addLine('', 'y'.repeat(401)).error, /400/);
});
test('notes for Claude: one system file holding the run note, then the notes; none without notes; the same notes share a file', () => {
  const dir = tmp(); const runNote = path.join(dir, 'run-note.txt'); fs.writeFileSync(runNote, 'RUN NOTE LINE\n');
  assert.equal(N.claudeFile(dir, runNote, ''), runNote, 'without notes the run note itself is used');
  const f = N.claudeFile(dir, runNote, 'Always answer in plain words.');
  const text = fs.readFileSync(f, 'utf8');
  assert.ok(text.startsWith('RUN NOTE LINE')); assert.match(text, /Notes from the user[^\n]*\nAlways answer in plain words\./);
  assert.equal(N.claudeFile(dir, runNote, 'Always answer in plain words.'), f); assert.notEqual(N.claudeFile(dir, runNote, 'Other'), f);
});
test('notes for Codex: the text on the command line holds only safe characters (everything else is a \\u escape); a very long one goes in front of the message', () => {
  const nasty = 'say "hi" & %PATH% | <x> ^ ! \' `ls` $HOME\nline two \u2019 \ud83d\ude00';
  const c = N.codexNotes(nasty);
  assert.match(c.arg, /^"developer_instructions=\\"[A-Za-z0-9 .,;:/_?\\-]*\\""$/, c.arg);
  assert.ok(!/[&%|<>^!'`$]/.test(c.arg), 'no shell character is left in it'); assert.match(c.arg, /\\u0022hi\\u0022/); assert.match(c.arg, /\\U0001f600/);
  assert.equal(N.codexNotes('').arg, undefined);
  const long = N.codexNotes('#!$%'.repeat(500)); assert.equal(long.arg, undefined); assert.match(long.prefix, /^\[Notes from the user/);
});

// ---------- skills ----------
test('skill proposal: read from a fenced JSON reply, the name cleaned, secrets hidden; a bad reply is said plainly', () => {
  const key = 'sk-' + 'a1'.repeat(16);
  const reply = 'Here it is:\n```json\n' + JSON.stringify({ name: 'Deploy The Site!', description: 'Deploy.\nWhen asked.', body: '# Steps\n1. Run it with token ' + key }) + '\n```';
  const p = K.parseProposal(reply);
  assert.equal(p.skill.name, 'deploy-the-site'); assert.equal(p.skill.description, 'Deploy. When asked.');
  assert.ok(!p.skill.body.includes(key) && p.skill.body.includes('[hidden]')); assert.equal(p.skill.hidden, true);
  assert.match(K.parseProposal('no json at all').error, /did not give a skill/);
  assert.match(K.parseProposal('{"name":"x","body":""}').error, /nothing in it/); assert.match(K.parseProposal('{ not json }').error, /could not be read/);
});
test('skill file: text with a header Claude Code reads; a description with a colon is quoted', () => {
  const t = K.render({ name: 'My Skill', description: 'Does X: and Y', body: 'Body\r\ntext' });
  assert.equal(t, '---\nname: my-skill\ndescription: "Does X: and Y"\n---\n\nBody\ntext\n');
  assert.match(K.render({ name: 'a', description: 'Plain one', body: 'b' }), /description: Plain one\n/);
});
test('skill save: a new one is written; Undo removes it and its folder; an existing one is shown as a difference, kept as SKILL.md.bak, and Undo puts it back', () => {
  const claude = tmp(); const s1 = { name: 'tidy', description: 'Tidy up', body: 'one\ntwo' };
  const pv = K.preview(claude, s1); assert.equal(pv.exists, false); assert.equal(pv.diff, null);
  const w = K.save(claude, s1); assert.equal(w.ok, true); assert.equal(w.replaced, false);
  const f = path.join(claude, 'skills', 'tidy', 'SKILL.md'); assert.equal(fs.readFileSync(f, 'utf8'), K.render(s1)); assert.equal(fs.existsSync(f + '.bak'), false);
  assert.equal(K.undo(w.undo).ok, true); assert.equal(fs.existsSync(path.join(claude, 'skills', 'tidy')), false, 'the folder it made is gone too');
  // again, then a changed one
  K.save(claude, s1); const s2 = { ...s1, body: 'one\nthree' };
  const pv2 = K.preview(claude, s2); assert.equal(pv2.exists, true);
  assert.deepEqual(pv2.diff.filter((x) => x.t !== ' ').map((x) => x.t + x.line), ['-two', '+three']);
  const w2 = K.save(claude, s2); assert.equal(w2.replaced, true); assert.equal(fs.readFileSync(f + '.bak', 'utf8'), K.render(s1), 'the old version is kept');
  assert.equal(fs.readFileSync(f, 'utf8'), K.render(s2));
  assert.equal(K.undo(w2.undo).ok, true); assert.equal(fs.readFileSync(f, 'utf8'), K.render(s1)); assert.equal(fs.existsSync(f + '.bak'), false);
  // a file the person edited after saving is not touched by Undo
  const w3 = K.save(claude, s2); fs.writeFileSync(f, 'my own edit'); assert.match(K.undo(w3.undo).error, /changed after it was saved/); assert.equal(fs.readFileSync(f, 'utf8'), 'my own edit');
});
test('skill save: a name cannot leave the skills folder, and a link folder is left alone', () => {
  const claude = tmp();
  const w = K.save(claude, { name: '../../evil', description: 'x', body: 'b' }); assert.equal(w.name, 'evil');
  assert.ok(path.resolve(w.path).startsWith(path.resolve(claude, 'skills') + path.sep));
  assert.match(K.save(claude, { name: '...', description: 'x', body: 'b' }).error, /name/);
  assert.match(K.save(claude, { name: 'ok', description: 'x', body: '  ' }).error, /nothing in it/);
});

// ---------- bundle ----------
const claudeFile = (id) => ['{"type":"user","uuid":"u1","parentUuid":null,"sessionId":"' + id + '","cwd":"C:\\\\work\\\\app","message":{"role":"user","content":"hello"}}', '{"type":"assistant","uuid":"u2","parentUuid":"u1","sessionId":"' + id + '","message":{"role":"assistant","content":[{"type":"text","text":"hi"}]}}', ''].join('\n');
test('bundle: a Claude chat is exported whole and imported under a NEW id in the folder\'s encoded project; nothing is overwritten', () => {
  const home = tmp(); const src = path.join(home, 'old.jsonl'); fs.writeFileSync(src, claudeFile('OLD'));
  const e = B.exportBundle({ engine: 'claude', file: src, cwd: 'C:\\work\\app', title: 'My chat', id: 'OLD' });
  const dirs = { claude: path.join(home, '.claude'), codex: path.join(home, '.codex') };
  const r = B.importBundle(e.text, dirs);
  assert.ok(r.id && r.id !== 'OLD'); assert.equal(r.key, 'claude:' + r.id); assert.equal(r.title, 'My chat');
  assert.equal(r.file, path.join(dirs.claude, 'projects', 'C--work-app', r.id + '.jsonl'));
  const lines = fs.readFileSync(r.file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2); assert.ok(lines.every((l) => l.sessionId === r.id), 'its own id inside'); assert.equal(lines[1].message.content[0].text, 'hi');
  const again = B.importBundle(e.text, dirs); assert.notEqual(again.id, r.id, 'a second import is a second chat'); assert.ok(fs.existsSync(r.file));
});
test('bundle: a Codex chat goes under sessions/YYYY/MM/DD with the new id in its name and header', () => {
  const home = tmp(); const src = path.join(home, 'rollout.jsonl');
  fs.writeFileSync(src, JSON.stringify({ type: 'session_meta', payload: { id: 'OLDX', cwd: '/w' } }) + '\n' + JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'yo' }] } }) + '\n');
  const e = B.exportBundle({ engine: 'codex', file: src, cwd: '/w', title: 'T', id: 'OLDX' });
  const dirs = { claude: path.join(home, '.claude'), codex: path.join(home, '.codex') };
  const r = B.importBundle(e.text, dirs, { now: new Date(2026, 11, 18, 9, 5, 7) });
  assert.match(r.file.replace(/\\/g, '/'), new RegExp('/\\.codex/sessions/2026/12/18/rollout-2026-12-18T09-05-07-' + r.id + '\\.jsonl$'));
  assert.equal(JSON.parse(fs.readFileSync(r.file, 'utf8').split('\n')[0]).payload.id, r.id);
});
test('bundle: a file that is not a bundle is refused in plain words', () => {
  const dirs = { claude: tmp(), codex: tmp() };
  for (const bad of ['', 'plain text', '{"a":1}', JSON.stringify({ kind: 'something-else' }), JSON.stringify({ kind: B.KIND, version: 9, engine: 'claude' }), JSON.stringify({ kind: B.KIND, version: 1, engine: 'claude', file: { content: 'x' } })]) {
    const r = B.importBundle(bad, dirs); assert.ok(r.error && !r.file, JSON.stringify(bad)); assert.ok(!/SyntaxError|undefined|Unexpected/.test(r.error), r.error);
  }
  assert.match(B.importBundle('plain text', dirs).error, /not a Tasmeer Multi chat bundle/);
  assert.deepEqual(fs.readdirSync(dirs.claude), [], 'nothing was written');
});
test('markdown export hides secrets', () => {
  const key = 'ghp_' + 'A1b2'.repeat(6);
  const md = B.markdown({ title: 'T', engine: 'claude', cwd: '/w' }, [{ role: 'user', text: 'my token is ' + key }, { role: 'assistant', text: 'ok' }, { role: 'tool', name: 'Bash', detail: 'curl -H "Authorization: Bearer ' + 'z9'.repeat(15) + '"' }]);
  assert.ok(!md.includes(key) && !md.includes('z9z9z9z9z9')); assert.match(md, /\[hidden\]/); assert.match(md, /## You/);
});

// ---------- recipes ----------
test('recipes: made, changed, listed, removed; a nameless or folderless one is refused', () => {
  const dir = tmp(); const store = R.createRecipes({ dir: () => dir });
  assert.match(store.add({ name: '', folder: '/w' }).error, /name/); assert.match(store.add({ name: 'x', folder: '' }).error, /folder/);
  const a = store.add({ name: 'Weekly review', folder: '/w', accountId: 'main-claude', model: 'sonnet', effort: 'high', mode: 'ask', text: 'Review the week' }).recipe;
  assert.equal(a.mode, 'ask'); assert.equal(store.add({ name: 'B', folder: '/w', mode: 'weird' }).recipe.mode, 'edit');
  store.update(a.id, { text: 'Review it' }); assert.equal(R.createRecipes({ dir: () => dir }).get(a.id).text, 'Review it', 'kept on disk');
  assert.equal(store.list().length, 2); assert.equal(store.remove(a.id).id, a.id); assert.equal(store.list().length, 1); assert.equal(store.remove('nope'), null);
});

// ---------- Codex gets the notes; the quiet offer ----------
test('Codex: the notes are one -c developer_instructions argument (never the raw text); no notes, no argument', () => {
  const E = require('../src/engine');
  const acct = { id: 'main-codex', engine: 'codex', main: true };
  const withNotes = E.codexArgs(tmp(), acct, { mode: 'edit', model: 'gpt-test', notes: 'Use "plain" words & stay calm' });
  const i = withNotes.indexOf('-c'); const arg = withNotes.filter((a, k) => withNotes[k - 1] === '-c' && /^"developer_instructions=/.test(a));
  assert.equal(arg.length, 1, JSON.stringify(withNotes)); assert.ok(i >= 0); assert.ok(!/plain" words|&/.test(arg[0]));
  assert.ok(!E.codexArgs(tmp(), acct, { mode: 'edit', model: 'gpt-test' }).some((a) => /developer_instructions/.test(a)));
});
test('auto mode: off by default; on, a chat with 15 or more steps gets ONE quiet offer when it goes idle; a failed, short or unattended run gets none', () => {
  const { createMemHub } = require('../src/memhub');
  const prefs = {}; const sent = [];
  const d = { prefs: () => prefs, save() {}, send: (c, x) => sent.push([c, x]), handle() {}, root: () => tmp(), log() {}, sessions: () => [{ key: 'claude:a' }], renamed: new Map(), titleFor: () => 'A chat', schedCtl: () => ({}), claudeDir: () => tmp() };
  const m = createMemHub(d); const run = (o, ev) => m.onRunDone({ key: 'claude:a', live: { steps: 20 }, ...o }, ev || {});
  run({}); assert.equal(sent.length, 0, 'off by default');
  prefs.learnAuto = true;
  run({ live: { steps: 14 } }); run({}, { error: 'x' }); run({ unattended: true }); run({ schedule: { id: 's' } }); assert.equal(sent.length, 0);
  run({}); assert.equal(sent.length, 1); assert.deepEqual(sent[0], ['learn-offer', { key: 'claude:a', title: 'A chat', steps: 20 }]);
  run({}); assert.equal(sent.length, 1, 'a chat is offered once');
});
