// A chat's browser steps, as its history shows them (Nov 30, 2026): what it did in words (Open page, Click,
// Type) and on what (the address, the element, the first words typed), not the tool's raw name.
const test = require('node:test');
const assert = require('node:assert/strict');
const { toolItem } = require('../src/history.js');

const step = (name, input) => toolItem({ name, input, id: 't1' }, 5);

test('browser steps read as what they did, with what they did it on', () => {
  assert.deepEqual(step('mcp__tasmeer_multi__browser_open', { url: 'https://example.com/orders' }), { role: 'tool', name: 'Open page', detail: 'https://example.com/orders', ts: 5, id: 't1' });
  assert.equal(step('mcp__tasmeer_multi__browser_click', { element: 4 }).detail, 'element 4');
  assert.equal(step('mcp__tasmeer_multi__browser_click', { x: 120, y: 48 }).detail, '120, 48');
  assert.equal(step('mcp__tasmeer_multi__browser_type', { text: 'x'.repeat(80) }).detail, 'x'.repeat(60));
  assert.equal(step('mcp__tasmeer_multi__browser_keys', { keys: 'ctrl+a' }).detail, 'ctrl+a');
  assert.equal(step('mcp__tasmeer_multi__browser_scroll', { direction: 'down' }).detail, 'down');
  assert.equal(step('mcp__tasmeer_multi__browser_close', { tab: 41 }).detail, 'tab 41');
  assert.deepEqual(['list', 'read', 'screenshot', 'type', 'keys', 'scroll', 'close'].map((t) => step('mcp__tasmeer_multi__browser_' + t, {}).name),
    ['List browsers', 'Read page', 'Screenshot', 'Type', 'Press keys', 'Scroll', 'Close tab']);
  assert.equal(step('mcp__tasmeer_multi__browser_read', { browser: "Chrome 'Personal'" }).detail, "Chrome 'Personal'");
});

test('browser_wait reads as Wait for page', () => {
  assert.deepEqual(step('mcp__tasmeer_multi__browser_wait', { text: 'Result is ready' }), { role: 'tool', name: 'Wait for page', detail: 'Result is ready', ts: 5, id: 't1' });
  assert.equal(step('mcp__tasmeer_multi__browser_wait', { seconds: 5 }).detail, '5 s');
});

test('the dotted names some Codex versions use read the same', () => {
  assert.equal(step('tasmeer_multi.browser_open', { url: 'https://example.com' }).name, 'Open page');
});
