// The phone's menu sheet gets the desktop menu as plain items (server/host.js serialize). Dec 6, 2026: the account menu's
// "Switch accounts at 2% left" is a checkbox, so a checkbox must reach the phone with whether it is ticked.
const test = require('node:test');
const assert = require('node:assert/strict');
const { serialize } = require('../server/host');

test('a checkbox item reaches the phone with its type and whether it is ticked; its click stays on the server', () => {
  const clicks = new Map(); let hit = 0;
  const out = serialize([
    { label: 'Switch accounts at 2% left', type: 'checkbox', checked: true, click: () => { hit += 1; } },
    { type: 'separator' },
    { label: 'Another', type: 'checkbox', checked: false, click() {} },
    { label: 'Plain', click() {} },
  ], clicks);
  assert.deepEqual(out[0], { id: '0', label: 'Switch accounts at 2% left', type: 'checkbox', checked: true });
  assert.deepEqual(out[2], { id: '2', label: 'Another', type: 'checkbox', checked: false });
  assert.deepEqual(out[3], { id: '3', label: 'Plain' });
  clicks.get('0')(); assert.equal(hit, 1);
});

test('radio items are as before', () => {
  const out = serialize([{ label: 'Work', type: 'radio', checked: true, click() {} }], new Map());
  assert.deepEqual(out[0], { id: '0', label: 'Work', type: 'radio', checked: true });
});
