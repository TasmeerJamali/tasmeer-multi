// The rules of "Watch this PR" and of review comments (Dec 18, 2026): plain functions, no hub, no clock but the one handed in.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/prwatch');
const R = require('../src/review');

const snap = (o = {}) => ({ state: 'OPEN', number: 12, checks: [], comments: [], ...o });
const fail = (name, at = 't1') => ({ name, bucket: 'fail', workflow: 'CI', link: 'https://x/' + name, at });
const cm = (id, body = 'hi') => ({ id, who: 'ann', body });

test('the first reading is the baseline: old comments are not told, a failing check is', () => {
  const rec = W.newRecord({ number: 12, url: 'u', branch: 'b' });
  const a = W.decide(rec, snap({ comments: [cm('c1'), cm('c2')], checks: [fail('test'), { name: 'lint', bucket: 'pass' }] }));
  assert.equal(a.rec.baselined, true); assert.deepEqual(a.rec.seenComments, ['c1', 'c2']);
  assert.match(a.message, /^PR #12: 1 check failed: test\. Please fix it\./); assert.match(a.message, /- test \(CI\): https:\/\/x\/test/); assert.doesNotMatch(a.message, /comment/);
  const quiet = W.decide(W.newRecord({ number: 12 }), snap({ comments: [cm('c1')] })); assert.equal(quiet.message, undefined); assert.equal(quiet.stop, undefined);
});

test('each failure and each comment is told once; a re-run that fails again is new', () => {
  let rec = W.decide(W.newRecord({ number: 12 }), snap()).rec;
  const s1 = snap({ checks: [fail('test', 't1'), fail('lint', 't1')] });
  const a = W.decide(rec, s1); assert.match(a.message, /2 checks failed: test, lint\. Please fix them\./); rec = a.rec;
  assert.equal(W.decide(rec, s1).message, undefined, 'the same failures again: silence');
  const s2 = snap({ checks: [fail('test', 't2'), fail('lint', 't1')] });
  const b = W.decide(rec, s2); assert.match(b.message, /1 check failed: test\./); assert.doesNotMatch(b.message, /lint/); rec = b.rec;
  const s3 = snap({ checks: s2.checks, comments: [cm('c9', 'please\nrename it')] });
  const c = W.decide(rec, s3); assert.match(c.message, /PR #12: a new comment arrived/); assert.match(c.message, /ann wrote:\n> please\n> rename it/);
  assert.equal(W.decide(c.rec, s3).message, undefined);
  const both = W.decide(W.decide(W.newRecord({ number: 12 }), snap()).rec, snap({ checks: [fail('x')], comments: [{ id: 'i1', who: 'bob', body: 'typo', file: 'a.js', line: 4 }] }));
  assert.match(both.message, /1 check failed: x[\s\S]*PR #12: a new comment arrived[\s\S]*bob on a\.js:4 wrote:/, 'one message holds both');
});

test('three wake-ups in a row that held only comments stop the watch; a failure in between starts the count again', () => {
  let rec = W.decide(W.newRecord({ number: 12 }), snap()).rec; const out = [];
  for (let i = 1; i <= 3; i++) { const r = W.decide(rec, snap({ comments: Array.from({ length: i }, (_, k) => cm('c' + k)) })); out.push(r); rec = r.rec; }
  assert.deepEqual(out.map((r) => !!r.message), [true, true, true]); assert.equal(out[1].stop, undefined); assert.equal(out[2].stop.why, 'quiet');
  assert.match(out[2].stop.text, /last 3 wake-ups in a row were only comments/);
  let r2 = W.decide(W.newRecord({ number: 12 }), snap()).rec;
  r2 = W.decide(r2, snap({ comments: [cm('a')] })).rec; r2 = W.decide(r2, snap({ comments: [cm('a'), cm('b')] })).rec;
  const f = W.decide(r2, snap({ comments: [cm('a'), cm('b')], checks: [fail('t')] })); assert.equal(f.rec.quiet, 0); assert.equal(f.stop, undefined);
  const after = W.decide(f.rec, snap({ comments: [cm('a'), cm('b'), cm('c')], checks: f.rec && [fail('t')] })); assert.equal(after.rec.quiet, 1);
});

test('merged or closed ends the watch, and says which', () => {
  const rec = W.decide(W.newRecord({ number: 12 }), snap()).rec;
  assert.equal(W.decide(rec, snap({ state: 'MERGED', checks: [fail('t')] })).stop.why, 'merged');
  const c = W.decide(rec, snap({ state: 'CLOSED' })); assert.equal(c.stop.why, 'closed'); assert.match(c.stop.text, /PR #12 was closed/);
});

test('many comments are cut to ten in one message; the view carries what the window shows', () => {
  const rec = W.decide(W.newRecord({ number: 12 }), snap()).rec;
  const r = W.decide(rec, snap({ comments: Array.from({ length: 14 }, (_, i) => cm('c' + i, 'x'.repeat(3000))) }));
  assert.match(r.message, /14 new comments arrived/); assert.match(r.message, /\(4 more are on the pull request\.\)/); assert.ok(r.message.length < 20000);
  assert.equal(W.view(null), null);
  assert.deepEqual(W.view({ on: false, number: 12, url: 'u', ended: { why: 'merged', text: 't', at: 5 }, wakes: 2 }).ended, { why: 'merged', text: 't', at: 5 });
});

test('review comments: kept clean, added, removed, and composed in front of what was typed', () => {
  assert.equal(R.clean({ file: '', line: 3, comment: 'x' }), null); assert.equal(R.clean({ file: 'a', line: 0, comment: 'x' }), null); assert.equal(R.clean({ file: 'a', line: 2, comment: '  ' }), null); assert.equal(R.clean(null), null);
  let list = [];
  list = R.add(list, { file: 'src/a.js', line: 12, side: 'new', text: 'const x = 1;', comment: 'Use let here.' });
  list = R.add(list, { file: 'src/b.js', line: 3, side: 'old', text: 'old line\nsecond', comment: 'Why was this removed?\nIt was used.' });
  list = R.add(list, { file: '', line: 1, comment: 'bad' }); assert.equal(list.length, 2);
  assert.equal(R.label(1), '1 review comment'); assert.equal(R.label(3), '3 review comments');
  const text = R.compose(list, 'Please fix both.');
  assert.equal(text, 'Review comments on the changes (2). Each is a line of a changed file, then what I want about it:\n\n'
    + '1. src/a.js:12\n   line: const x = 1;\n   comment: Use let here.\n\n'
    + '2. src/b.js:3 (a removed line)\n   line: old line second\n   comment: Why was this removed?\n   It was used.\n\n---\n\nPlease fix both.');
  assert.equal(R.compose(list, '').endsWith('It was used.'), true, 'with nothing typed there is no divider');
  assert.equal(R.compose([], '  hello  '), 'hello');
  assert.deepEqual(R.remove(list, list[0].id).map((c) => c.file), ['src/b.js']);
  assert.deepEqual(R.listOf({ review: { k: [list[0], { nope: 1 }, null] } }, 'k').length, 1);
  let big = []; for (let i = 0; i < 120; i++) big = R.add(big, { file: 'f', line: i + 1, comment: 'c' }); assert.equal(big.length, R.MAX);
});
