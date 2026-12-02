// What startRun does with a chat's live Claude process when a new message arrives (Dec 2, 2026): take it into
// that process (reuse), wait for it to end (queue), or start a new process (new).
const test = require('node:test');
const assert = require('node:assert/strict');
const { decideStart, sameSettings } = require('../src/reuse.js');

const S = { accountId: 'a1', mode: 'edit', model: '', effort: '', chrome: false, browserTools: true, cwd: 'C:/x' };

test('no live process that can take a message: a new process', () => {
  assert.equal(decideStart({ canTake: false, held: S, want: S }), 'new');
  assert.equal(decideStart({ canTake: false, held: null, want: S }), 'new');
});
test('a live idle process with the same settings: reuse it', () => {
  assert.equal(decideStart({ canTake: true, held: S, want: { ...S } }), 'reuse');
});
test('empty and missing values count the same (no model picked)', () => {
  assert.equal(decideStart({ canTake: true, held: { ...S, model: undefined, effort: null }, want: S }), 'reuse');
});
test('any changed setting while helpers work: queue, never kill them', () => {
  for (const k of ['accountId', 'mode', 'model', 'effort', 'chrome', 'browserTools', 'cwd']) {
    const want = { ...S, [k]: k === 'chrome' || k === 'browserTools' ? !S[k] : 'changed' };
    assert.equal(decideStart({ canTake: true, held: S, want }), 'queue', k);
  }
});
test('"send now" forces a changed-settings message through: a new process', () => {
  assert.equal(decideStart({ canTake: true, held: S, want: { ...S, mode: 'full' }, force: true }), 'new');
  assert.equal(decideStart({ canTake: true, held: S, want: S, force: true }), 'reuse');
});
test('sameSettings', () => {
  assert.equal(sameSettings(S, { ...S }), true);
  assert.equal(sameSettings(S, { ...S, cwd: 'C:/y' }), false);
  assert.equal(sameSettings(null, S), false);
});

test('the same folder written two ways is the same folder (draft vs the chat file)', () => {
  const { normCwd } = require('../src/reuse.js');
  assert.equal(normCwd('C:\\Work\\Repo\\', true), normCwd('c:/work/repo', true));
  assert.notEqual(normCwd('C:\\Work\\Repo', true), normCwd('C:\\Work\\Other', true));
  // decideStart uses this machine's own rules: Windows paths on Windows, POSIX paths on a Linux server
  if (process.platform === 'win32') assert.equal(decideStart({ canTake: true, held: { ...S, cwd: 'C:\\Work\\Repo\\' }, want: { ...S, cwd: 'c:/work/repo' } }), 'reuse');
  else {
    assert.equal(decideStart({ canTake: true, held: { ...S, cwd: '/home/demo/repo/' }, want: { ...S, cwd: '/home/demo/repo' } }), 'reuse');
    assert.notEqual(normCwd('/home/demo/Repo'), normCwd('/home/demo/repo')); // Linux folders differ by case
  }
});
test('changedKeys names what changed, and queueNote says why a message waits', () => {
  const { changedKeys, queueNote } = require('../src/reuse.js');
  assert.deepEqual(changedKeys(S, { ...S, model: 'x', cwd: 'C:/y' }), ['model', 'cwd']);
  assert.equal(queueNote(['model']), 'Waits for the helpers to finish (you changed the model). Send now stops them.');
  assert.equal(queueNote(['mode', 'accountId']), 'Waits for the helpers to finish (you changed the mode and the account). Send now stops them.');
});
