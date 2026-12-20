// A hub menu -> plain items for a window or a phone, with the clicks kept where they run (Dec 20, 2026: src/menu-model.js,
// shared by the desktop's own menu and the phone server).
const test = require('node:test');
const assert = require('node:assert/strict');
const { serialize, run } = require('../src/menu-model.js');

test('items get ids by place ("4", "4.1"); what they look like goes along; the clicks stay behind', () => {
  const calls = [];
  const { items, actions } = serialize([
    { label: 'Open', icon: 'open', accel: 'Enter', click: () => calls.push('open') },
    { type: 'separator' },
    { label: 'Archive', note: 'Only in this list: Claude Code keeps no archive', click: () => calls.push('archive') },
    { label: 'Keep awake', type: 'checkbox', checked: true, click: () => calls.push('awake') },
    { label: 'Move to folder', icon: 'folder', submenu: [
      { label: 'Work', type: 'radio', checked: false, click: () => calls.push('work') },
      { label: 'Back to its project', enabled: false, click: () => calls.push('back') },
    ] },
    { label: 'Copy chat id', copy: 'abc-123' },
    { label: 'Delete permanently...', danger: true, click: () => calls.push('delete') },
  ]);
  assert.deepEqual(items, [
    { id: '0', label: 'Open', icon: 'open', accel: 'Enter' },
    { type: 'separator' },
    { id: '2', label: 'Archive', note: 'Only in this list: Claude Code keeps no archive' },
    { id: '3', label: 'Keep awake', type: 'checkbox', checked: true },
    { id: '4', label: 'Move to folder', icon: 'folder', sub: [
      { id: '4.0', label: 'Work', type: 'radio', checked: false },
      { id: '4.1', label: 'Back to its project', enabled: false },
    ] },
    { id: '5', label: 'Copy chat id', copy: 'abc-123' },
    { id: '6', label: 'Delete permanently...', danger: true },
  ]);
  assert.equal(JSON.stringify(items).includes('function'), false, 'nothing that cannot cross to a window');
  assert.equal(run(actions, '4.0'), null); assert.deepEqual(calls, ['work']);
  assert.equal(run(actions, '6'), null); assert.deepEqual(calls, ['work', 'delete']);
  assert.deepEqual(run(actions, '5'), { copy: 'abc-123' }, 'a copy item asks its host to write the clipboard');
});

test('a heading goes along as a heading, with its engine marks (only plain engine names), and cannot be picked', () => {
  const { items, actions } = serialize([{ label: '3 chats', head: true, marks: ['claude', 'codex', 'bad name"', 'antigravity'], enabled: false }, { label: 'Archive 3 chats', click() {} }]);
  assert.deepEqual(items[0], { id: '0', label: '3 chats', enabled: false, head: true, marks: ['claude', 'codex', 'antigravity'] });
  assert.equal(run(actions, '0'), null);
});

test('a pick that is not an item does nothing: a greyed-out item, a submenu, a separator, nothing, or something made up', () => {
  const calls = [];
  const { actions } = serialize([
    { label: 'A', enabled: false, click: () => calls.push('a') },
    { label: 'B', submenu: [{ label: 'C', click: () => calls.push('c') }] },
    { type: 'separator' },
  ]);
  for (const id of ['0', '1', '2', null, undefined, '', '9', '1.5', '__proto__', 'constructor']) assert.equal(run(actions, id), null, String(id));
  assert.deepEqual(calls, [], 'nothing ran');
  run(actions, '1.0'); assert.deepEqual(calls, ['c']);
});
