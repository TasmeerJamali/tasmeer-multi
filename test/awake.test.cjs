// Keep the PC awake while chats work (Dec 18, 2026): the small controller between "is anything working" and the host.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAwake } = require('../src/awake.js');

const mk = (hostHas = true) => { const calls = []; const host = hostHas ? { keepAwake: (on) => calls.push(on) } : {}; return { calls, a: createAwake(() => host) }; };

test('holds when something works and the switch is on; lets go when everything is idle', () => {
  const { calls, a } = mk();
  a.sync(true, true); a.sync(true, true); a.sync(false, true);
  assert.deepEqual(calls, [true, false], 'told once per change, not per check');
});

test('the switch off means never held, and turning it off while held lets go at once', () => {
  const { calls, a } = mk();
  a.sync(true, false); assert.deepEqual(calls, []);
  a.sync(true, true); a.sync(true, false); assert.deepEqual(calls, [true, false]);
});

test('a host without keepAwake (the phone server) is ignored, never an error', () => {
  const { a } = mk(false);
  assert.doesNotThrow(() => { a.sync(true, true); a.sync(false, true); });
  assert.equal(a.held(), false);
});

test('a host that throws does not break the hub; the state is tried again next time', () => {
  let n = 0; const a = createAwake(() => ({ keepAwake: () => { n += 1; if (n === 1) throw new Error('no'); } }));
  assert.doesNotThrow(() => a.sync(true, true)); assert.equal(a.held(), false);
  a.sync(true, true); assert.equal(a.held(), true);
});

test('release(): lets go for good (the app is closing)', () => {
  const { calls, a } = mk(); a.sync(true, true); a.release(); a.release();
  assert.deepEqual(calls, [true, false]);
});
