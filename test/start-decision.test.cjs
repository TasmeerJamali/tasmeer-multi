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

// Dec 3, 2026: model, effort and mode change in the live process itself (Claude Code's set_model, apply_flag_settings,
// set_permission_mode between turns), so a message no longer waits for the helpers over those.
const { inPlaceChange } = require('../src/reuse.js');
test('model, effort and mode changes can be made in place, with the values the chat has now', () => {
  assert.deepEqual(inPlaceChange(S, { ...S, model: 'sonnet' }), { model: 'sonnet' });
  assert.deepEqual(inPlaceChange(S, { ...S, effort: 'max', mode: 'ask' }), { effort: 'max', mode: 'ask' });
  assert.deepEqual(inPlaceChange({ ...S, mode: 'full' }, { ...S, mode: 'edit' }), { mode: 'edit' }, 'leaving full access is fine');
});
test('nothing changed: nothing to change in place', () => {
  assert.equal(inPlaceChange(S, { ...S }), null);
});
test('the account, the folder and the browser tools cannot change in place, nor can anything with them', () => {
  for (const k of ['accountId', 'cwd', 'chrome', 'browserTools']) {
    const want = { ...S, model: 'sonnet', [k]: k === 'cwd' ? 'C:/y' : typeof S[k] === 'boolean' ? !S[k] : 'other' };
    assert.equal(inPlaceChange(S, want), null, k);
  }
});
test('a switch to full access, or back to the default model or effort, waits as before', () => {
  assert.equal(inPlaceChange(S, { ...S, mode: 'full' }), null, 'full access needs a process started with it');
  assert.equal(inPlaceChange({ ...S, model: 'sonnet' }, S), null, 'no model picked: no name to switch to');
  assert.equal(inPlaceChange({ ...S, effort: 'high' }, S), null);
});
const { inPlaceNote } = require('../src/reuse.js');
test('while a change is made in place, the waiting message says what is changing and that it goes in a moment', () => {
  assert.equal(inPlaceNote(['model', 'effort']), 'Changing the model and the effort in the process its helpers run in. It goes in a moment.');
  assert.equal(inPlaceNote(['mode']), 'Changing the mode in the process its helpers run in. It goes in a moment.');
});
