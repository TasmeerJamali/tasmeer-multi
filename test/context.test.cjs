// "Context nearly full" (Dec 18, 2026): how full a chat's context is, from the CLI's own numbers. Pure parts: the window
// of a Claude model, the numbers in a Claude and a Codex chat line, the last number in a file, and the chip's words.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ctx = require('../src/context.js');

const claudeLine = (usage, o = {}) => ({ type: 'assistant', isSidechain: false, message: { role: 'assistant', model: 'claude-opus-4-5', content: [], usage, ...(o.message || {}) }, ...o });
const codexLine = (info) => ({ type: 'event_msg', payload: { type: 'token_count', info } });

test('claudeWindow: 200,000, or 1,000,000 for a model name ending [1m]', () => {
  assert.equal(ctx.claudeWindow('claude-opus-4-5'), 200000);
  assert.equal(ctx.claudeWindow('opus[1m]'), 1000000);
  assert.equal(ctx.claudeWindow('claude-sonnet-4-5[1m]'), 1000000);
  assert.equal(ctx.claudeWindow('claude-sonnet-4-5[1M]'), 1000000, 'case does not matter');
  assert.equal(ctx.claudeWindow(''), 200000); assert.equal(ctx.claudeWindow(undefined), 200000);
});

test('claudeWindow: more tokens than a 200,000 window can hold can only be a 1,000,000 window', () => {
  assert.equal(ctx.claudeWindow('claude-opus-4-5', 350000), 1000000);
  assert.equal(ctx.claudeWindow('claude-opus-4-5', 200000), 200000);
});

test('fromClaudeLine: input + cache read + cache creation tokens of the latest assistant message (output is not counted)', () => {
  const c = ctx.fromClaudeLine(claudeLine({ input_tokens: 10, cache_read_input_tokens: 150000, cache_creation_input_tokens: 5000, output_tokens: 999 }));
  assert.deepEqual(c, { tokens: 155010, window: 200000, model: 'claude-opus-4-5' });
});

test('fromClaudeLine: a model hint ending [1m] (the chat\'s own setting) sets the big window', () => {
  const c = ctx.fromClaudeLine(claudeLine({ input_tokens: 5, cache_read_input_tokens: 100000 }), 'opus[1m]');
  assert.equal(c.window, 1000000);
});

test('fromClaudeLine: not the main conversation, no numbers, or a made-up error reply: nothing', () => {
  assert.equal(ctx.fromClaudeLine({ type: 'user', message: {} }), null);
  assert.equal(ctx.fromClaudeLine(claudeLine({ input_tokens: 5 }, { isSidechain: true })), null, 'a helper agent has its own window');
  assert.equal(ctx.fromClaudeLine({ ...claudeLine({ input_tokens: 5 }), parent_tool_use_id: 'toolu_1' }), null);
  assert.equal(ctx.fromClaudeLine(claudeLine(undefined)), null);
  assert.equal(ctx.fromClaudeLine(claudeLine({ input_tokens: 0, cache_read_input_tokens: 0 })), null, 'zero is no reading');
  assert.equal(ctx.fromClaudeLine(claudeLine({ input_tokens: 5 }, { message: { model: '<synthetic>' } })), null);
  assert.equal(ctx.fromClaudeLine(null), null);
});

test('fromClaudeLine: a compact boundary says the context was just emptied', () => {
  assert.deepEqual(ctx.fromClaudeLine({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'manual', preTokens: 180000 } }), { reset: true });
});

test('fromCodexLine: the last turn\'s tokens against the model_context_window of the token_count event', () => {
  const c = ctx.fromCodexLine(codexLine({ total_token_usage: { total_tokens: 900000 }, last_token_usage: { input_tokens: 200000, cached_input_tokens: 100000, output_tokens: 2000, total_tokens: 202000 }, model_context_window: 258400 }));
  assert.deepEqual(c, { tokens: 202000, window: 258400, model: '' });
});

test('fromCodexLine: without total_tokens it adds input and output; with no window or no info: nothing', () => {
  assert.equal(ctx.fromCodexLine(codexLine({ last_token_usage: { input_tokens: 1000, output_tokens: 50 }, model_context_window: 10000 })).tokens, 1050);
  assert.equal(ctx.fromCodexLine(codexLine(null)), null);
  assert.equal(ctx.fromCodexLine(codexLine({ last_token_usage: { total_tokens: 5 } })), null, 'no window: no percentage');
  assert.equal(ctx.fromCodexLine(codexLine({ last_token_usage: { total_tokens: 5 }, model_context_window: 0 })), null);
  assert.equal(ctx.fromCodexLine({ type: 'event_msg', payload: { type: 'agent_message' } }), null);
  assert.equal(ctx.fromCodexLine({ type: 'response_item' }), null);
});

test('lastIn: the newest reading wins; a compact boundary after it clears the chip', () => {
  const lines = [claudeLine({ input_tokens: 100000 }), claudeLine({ input_tokens: 170000 }), { type: 'user', message: {} }];
  const text = lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
  assert.equal(ctx.lastIn('claude', text).tokens, 170000);
  const after = text + JSON.stringify({ type: 'system', subtype: 'compact_boundary' }) + '\n';
  assert.equal(ctx.lastIn('claude', after), null);
  assert.equal(ctx.lastIn('claude', after + JSON.stringify(claudeLine({ input_tokens: 9000 })) + '\n').tokens, 9000, 'a reply after the compaction counts again');
});

test('lastIn: Codex reads its token_count lines; a half-written last line and junk are skipped', () => {
  const a = JSON.stringify(codexLine({ last_token_usage: { total_tokens: 1000 }, model_context_window: 10000 }));
  const b = JSON.stringify(codexLine({ last_token_usage: { total_tokens: 8800 }, model_context_window: 10000 }));
  assert.equal(ctx.lastIn('codex', a + '\nnot json\n' + b + '\n{"type":"event_msg","pay').tokens, 8800);
  assert.equal(ctx.lastIn('codex', ''), null); assert.equal(ctx.lastIn('antigravity', a), null);
});

test('readLast: reads the end of a big chat file, finds the number even far from the end, and says nothing for a missing file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-ctx-')); const f = path.join(dir, 'c.jsonl');
  const filler = JSON.stringify({ type: 'user', message: { role: 'user', content: 'y'.repeat(2000) } }) + '\n';
  fs.writeFileSync(f, JSON.stringify(claudeLine({ input_tokens: 150000 })) + '\n' + filler.repeat(1500)); // about 3 MB after the reading
  assert.equal(ctx.readLast('claude', f).tokens, 150000);
  assert.equal(ctx.readLast('claude', path.join(dir, 'nope.jsonl')), null);
  fs.writeFileSync(f, filler.repeat(10)); assert.equal(ctx.readLast('claude', f), null);
});

test('chip: nothing under 80 %, quiet from 80 %, amber from 90 %; Compact only where it works', () => {
  const at = (pct, eng, canCompact) => ctx.chip({ tokens: pct * 2000, window: 200000 }, eng, canCompact);
  assert.equal(at(79, 'claude', true), null);
  assert.deepEqual(at(80, 'claude', true), { pct: 80, level: 'quiet', text: 'Context 80% full', compact: false });
  assert.deepEqual(at(86, 'claude', true), { pct: 86, level: 'quiet', text: 'Context 86% full', compact: false });
  assert.deepEqual(at(90, 'claude', true), { pct: 90, level: 'warn', text: 'Context 90% full', compact: true });
  assert.equal(at(95, 'codex', true).compact, false, 'Codex has no /compact in this app');
  assert.equal(at(95, 'claude', false).compact, false, 'the caller says whether it can');
  assert.equal(at(120, 'claude', true).pct, 100, 'never over 100');
  assert.equal(ctx.chip(null, 'claude', true), null); assert.equal(ctx.chip({ tokens: 5, window: 0 }, 'claude', true), null);
});
