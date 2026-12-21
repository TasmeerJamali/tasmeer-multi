// The "/" menu's pure parts (Dec 21, 2026, round 2): where the word is, what is listed, what a pick does, prompt expansion.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/ui/slash-core.js');

const CMDS = [
  { name: 'unslop-ui', kind: 'skill', desc: 'Make it alive' },
  { name: 'compact', kind: 'command', desc: 'Shrink the chat' },
  { name: 'team:review', kind: 'skill', desc: 'Review a PR' },
  { name: 'my-voice', kind: 'skill', desc: 'Codex voice', engine: 'codex' },
  { name: 'draftpr', kind: 'prompt', desc: 'Draft a PR', engine: 'codex', body: 'PR for $1 about $2. All: $ARGUMENTS. Named: $FILE. Cost $$5' },
  { name: 'plain', kind: 'prompt', engine: 'codex', body: 'Just do it' },
  { name: 'my-voice', kind: 'skill', desc: 'Gemini voice', engine: 'antigravity' },
];

test('a "/" word is found at the start, after a space, or after a new line, up to the caret', () => {
  assert.deepEqual(S.wordAt('/un', 3), { start: 0, end: 3, query: 'un', atStart: true });
  assert.deepEqual(S.wordAt('please use /un', 14), { start: 11, end: 14, query: 'un', atStart: false });
  assert.deepEqual(S.wordAt('line one\n/re more', 12), { start: 9, end: 12, query: 're', atStart: false });
  assert.deepEqual(S.wordAt('/', 1), { start: 0, end: 1, query: '', atStart: true });
  assert.deepEqual(S.wordAt('  /co', 5), { start: 2, end: 5, query: 'co', atStart: true }); // only spaces before: still the start
});

test('it is not a "/" word inside a path, a url or a date, nor once a space was typed', () => {
  assert.equal(S.wordAt('src/app.js', 10), null);
  assert.equal(S.wordAt('see https://x.dev/un', 20), null);
  assert.equal(S.wordAt('on 12/21', 8), null);
  assert.equal(S.wordAt('/un ', 4), null); // the space closed it
  assert.equal(S.wordAt('hello', 5), null);
  assert.equal(S.wordAt('/usr/bin', 8), null);
});

test('the caret in the middle of the word: the whole word is replaced, the rest is kept', () => {
  const w = S.wordAt('use /unsl and more', 7); // caret after "/un"
  assert.deepEqual(w, { start: 4, end: 9, query: 'un', atStart: false });
  assert.equal(S.wordAt('use /unsl and more', 8).query, 'uns');
});

test('Claude: at the start skills and commands, mid-text skills only (commands only run at the start)', () => {
  const start = S.list(CMDS, 'claude', { query: '', atStart: true });
  assert.deepEqual(start.items.map((i) => i.name), ['team:review', 'unslop-ui', 'compact']);
  assert.deepEqual(start.items.map((i) => i.kind), ['skill', 'skill', 'command']);
  assert.equal(start.note, '');
  const mid = S.list(CMDS, 'claude', { query: '', atStart: false });
  assert.deepEqual(mid.items.map((i) => i.kind), ['skill', 'skill']);
  assert.match(mid.note, /only work at the start of a message/i);
  assert.equal(S.list(CMDS, 'claude', { query: 'comp', atStart: false }).items.length, 0);
  assert.equal(S.list(CMDS, 'claude', { query: 'comp', atStart: false }).note, '/compact only works at the start of a message.');
});

test('Codex lists its own skills ($name anywhere) and prompts (start only); Gemini its own skills', () => {
  const cx = S.list(CMDS, 'codex', { query: '', atStart: true });
  assert.deepEqual(cx.items.map((i) => i.label), ['$my-voice', '/prompts:draftpr', '/prompts:plain']);
  assert.deepEqual(S.list(CMDS, 'codex', { query: '', atStart: false }).items.map((i) => i.label), ['$my-voice']);
  const g = S.list(CMDS, 'antigravity', { query: '', atStart: false });
  assert.deepEqual(g.items.map((i) => [i.label, i.insert]), [['my-voice', 'use the my-voice skill']]);
  assert.deepEqual(S.list(CMDS, 'nothing', { query: '', atStart: true }).items, []);
});

test('matching: the name first (also after a plugin prefix), then inside the name, then the description', () => {
  const q = (s) => S.list(CMDS, 'claude', { query: s, atStart: true }).items.map((i) => i.name);
  assert.deepEqual(q('rev'), ['team:review']);
  assert.deepEqual(q('slop'), ['unslop-ui']);
  assert.deepEqual(q('shrink'), ['compact']);
  assert.deepEqual(q('zzz'), []);
});

test('picking replaces only that word, keeps the rest and puts the caret after the new word', () => {
  const t = 'please use /unsl and more';
  const w = S.wordAt(t, 16);
  const r = S.apply(t, w, { insert: '/unslop-ui' });
  assert.equal(r.text, 'please use /unslop-ui and more');
  assert.equal(r.caret, 'please use /unslop-ui '.length);
  const e = S.apply('/un', S.wordAt('/un', 3), { insert: '$unslop-ui' });
  assert.deepEqual(e, { text: '$unslop-ui ', caret: 11 });
  const n = S.apply('a /\nnext', S.wordAt('a /\nnext', 3), { insert: '/x' });
  assert.equal(n.text, 'a /x \nnext');
});

test('the box says what works for the engine that answers', () => {
  assert.equal(S.hint('claude', CMDS), ', / for skills');
  assert.equal(S.hint('codex', CMDS), ', / for skills and prompts');
  assert.equal(S.hint('codex', CMDS.filter((c) => c.engine !== 'codex' || c.kind === 'skill')), ', / for skills');
  assert.equal(S.hint('antigravity', CMDS), ', / for skills');
  assert.equal(S.hint('codex', []), '');
  assert.equal(S.hint('antigravity', CMDS.filter((c) => c.engine !== 'antigravity')), '');
  assert.equal(S.hint('claude', []), ', / for skills'); // Claude's list loads in the background; it always has skills
});

test('Codex prompt expansion: $1..$9, $ARGUMENTS, named, $$', () => {
  const r = S.expand('/prompts:draftpr "the login" tidy FILE=a.js', 'codex', CMDS);
  assert.equal(r.expanded, true); assert.equal(r.name, 'draftpr');
  assert.equal(r.text, 'PR for the login about tidy. All: "the login" tidy FILE=a.js. Named: a.js. Cost $5');
  assert.equal(S.expand('/prompts:plain', 'codex', CMDS).text, 'Just do it');
  assert.equal(S.expand('/prompts:plain   with   extra', 'codex', CMDS).text, 'Just do it');
});

test('expansion leaves everything else alone', () => {
  for (const t of ['/prompts:nope x', 'hello /prompts:plain', '/compact', '$my-voice hi']) assert.equal(S.expand(t, 'codex', CMDS).expanded, false);
  assert.equal(S.expand('/prompts:plain', 'claude', CMDS).expanded, false);
  assert.equal(S.expand('/prompts:plain', 'antigravity', CMDS).expanded, false);
  assert.equal(S.expand('/prompts:plain', 'codex', CMDS).expanded, true);
});

test('a prompt that needs a named value that was not given is not sent half-filled', () => {
  const r = S.expand('/prompts:draftpr a b', 'codex', CMDS);
  assert.equal(r.expanded, false); assert.deepEqual(r.missing, ['FILE']);
  assert.match(r.why, /FILE=/);
});

test('the preview shows what will be sent, short', () => {
  const p = S.preview('/prompts:plain', 'codex', CMDS);
  assert.equal(p, 'Just do it');
  assert.equal(S.preview('hello', 'codex', CMDS), '');
  assert.ok(S.preview('/prompts:draftpr ' + 'x '.repeat(400) + 'FILE=a', 'codex', CMDS).length <= 301);
});
