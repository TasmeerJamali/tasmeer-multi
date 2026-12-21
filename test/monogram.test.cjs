// The project badge of the clean layout (Dec 21, 2026): two letters of the project folder's name in a small square, its
// colour picked from the name, so one project looks the same in the list and in the header.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/ui/monogram.js');

test('two letters: the first two words, or the first two letters of one word', () => {
  assert.equal(M.initialsOf('tasmeer-multi'), 'TM');
  assert.equal(M.initialsOf('land_ally ai'), 'LA');
  assert.equal(M.initialsOf('postplan'), 'PO');
  assert.equal(M.initialsOf('LandAllyAI'), 'LA', 'words inside a name written together');
  assert.equal(M.initialsOf('t3code'), 'T3');
  assert.equal(M.initialsOf('x'), 'X');
  assert.equal(M.initialsOf(''), '?');
  assert.equal(M.initialsOf('  ...  '), '?');
  assert.equal(M.initialsOf('éclair projet'), 'ÉP');
});

test('the colour comes from the name: the same name always the same, names spread over the hues', () => {
  assert.equal(M.hueOf('tasmeer-multi'), M.hueOf('tasmeer-multi'));
  const seen = new Set(['ops', 'notes', 'shed-planner', 'tasmeer-multi', 'land-ally-ai', 'neo', 'web', 'api', 'docs', 'infra'].map(M.hueOf));
  assert.ok(seen.size >= 5, 'ten names use at least five of the hues: ' + seen.size);
  for (const h of seen) assert.ok(Number.isInteger(h) && h >= 0 && h < M.HUES, String(h));
});
