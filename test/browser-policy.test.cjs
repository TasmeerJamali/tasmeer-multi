// Which browser tools a run gets (Nov 30, 2026). Once one of the user's own browsers is plugged in and switched
// on, Claude runs drop the official Claude in Chrome (it pairs by account and once drove a browser on another
// PC), and every Claude or GPT chat follows its own globe switch. Before that, nothing changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { runBrowserSetup, CODEX_BROWSER_TOOLS } = require('../src/browsers/policy.js');

test('Claude chats: our browsers in use hide Claude in Chrome and follow the chat switch', () => {
  assert.deepEqual(runBrowserSetup({ engine: 'claude', inUse: true, chatOn: true, chromePref: true }), { chrome: false, tools: true });
  assert.deepEqual(runBrowserSetup({ engine: 'claude', inUse: true, chatOn: false, chromePref: true }), { chrome: false, tools: false });
});

test('Claude chats: with no browser plugged in the old Claude in Chrome switch decides', () => {
  assert.deepEqual(runBrowserSetup({ engine: 'claude', inUse: false, chatOn: true, chromePref: true }), { chrome: true, tools: false });
  assert.deepEqual(runBrowserSetup({ engine: 'claude', inUse: false, chatOn: true, chromePref: false }), { chrome: false, tools: false });
});

test('GPT chats get browser tools only when our browsers are in use and the chat switch is on', () => {
  assert.equal(CODEX_BROWSER_TOOLS, true, 'a real Codex run called them (tools/codex-browser-check.cjs, Nov 30, 2026)');
  assert.deepEqual(runBrowserSetup({ engine: 'codex', inUse: true, chatOn: true, chromePref: true }), { chrome: false, tools: true });
  assert.deepEqual(runBrowserSetup({ engine: 'codex', inUse: false, chatOn: true, chromePref: true }), { chrome: false, tools: false });
  assert.deepEqual(runBrowserSetup({ engine: 'codex', inUse: true, chatOn: false, chromePref: true }), { chrome: false, tools: false });
});

test('Gemini chats never get them', () => {
  assert.deepEqual(runBrowserSetup({ engine: 'antigravity', inUse: true, chatOn: true, chromePref: true }), { chrome: false, tools: false });
  assert.deepEqual(runBrowserSetup({ engine: undefined, inUse: true, chatOn: true, chromePref: true }), { chrome: false, tools: false });
});
