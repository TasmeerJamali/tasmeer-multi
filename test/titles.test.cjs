// Renaming a chat when the Claude desktop app also has a name for it (Nov 30, 2026). The chat list shows the
// Claude app's name for chats it knows, so a rename made here was written to the chat's file and then hidden:
// Tasmeer renamed one chat three times and it kept the name he had given it in the Claude app on Nov 27.
// The name given here now wins until the Claude app's name changes again (renamed there since).
const test = require('node:test');
const assert = require('node:assert/strict');
const { renameMeta, staleRenames } = require('../src/titles.js');

test('a rename of a chat the Claude app also names is kept here, with the name the Claude app had then', () => {
  assert.deepEqual(renameMeta({ title: 'PDF fix (SPJ)', synced: true, appTitle: 'PDF fix (rachel bug)' }), { title: 'PDF fix (SPJ)', appTitle: 'PDF fix (rachel bug)' });
});

test("a rename of a chat only in its own file lives in that file, as before", () => {
  assert.deepEqual(renameMeta({ title: 'Release checklist', synced: true, appTitle: undefined }), { title: null, appTitle: null });
});

test('a Gemini rename stays in this app, as before', () => {
  assert.deepEqual(renameMeta({ title: 'Trip plan', synced: false, appTitle: undefined }), { title: 'Trip plan', appTitle: null });
});

test('an empty name goes back to the name from the file or the Claude app', () => {
  assert.deepEqual(renameMeta({ title: '   ', synced: true, appTitle: 'PDF fix (rachel bug)' }), { title: null, appTitle: null });
});

test('the name given here stays while the Claude app still has the same name, and gives way once it is renamed there', () => {
  const meta = {
    'claude:a': { title: 'PDF fix (SPJ)', appTitle: 'PDF fix (rachel bug)' }, // renamed here; the Claude app unchanged
    'claude:b': { title: 'Old name from here', appTitle: 'Name in the app then' }, // renamed in the Claude app since
    'claude:c': { title: 'Gemini only' }, // a name kept here with nothing to compare (Gemini, or from before)
  };
  const sessions = [
    { key: 'claude:a', appTitle: 'PDF fix (rachel bug)' },
    { key: 'claude:b', appTitle: 'A newer name, given in the Claude app' },
    { key: 'claude:c' },
  ];
  assert.deepEqual(staleRenames(sessions, meta), ['claude:b']);
});

test('a chat the Claude app no longer lists keeps the name given here', () => {
  assert.deepEqual(staleRenames([{ key: 'claude:a' }], { 'claude:a': { title: 'PDF fix (SPJ)', appTitle: 'PDF fix (rachel bug)' } }), []);
});
