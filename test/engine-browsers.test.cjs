// How a run gets the browser tools (Nov 30, 2026). Claude runs: the app's MCP server is told to list them and
// they are pre-allowed, so no approval card ever stops a browser step, in any chat mode. GPT runs: Codex is
// handed the app's MCP server on its command line (-c mcp_servers...), with only the browser tools, and its
// MCP steps show in the window like its shell steps.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('../src/engine.js');
const { BROWSER_TOOL_NAMES } = require('../src/browsers/schema.js');

const CMD = 'C:\\x\\electron.exe'; const SCRIPT = 'C:\\x\\tm-tools.cjs';

test('codexMcpArgs hands Codex the app server with only the browser tools and this run key', () => {
  assert.deepEqual(engine.codexMcpArgs({ port: 5123, token: 'abc' }, { command: CMD, script: SCRIPT }), [
    '-c', `"mcp_servers.tasmeer_multi.command='C:\\x\\electron.exe'"`,
    '-c', `"mcp_servers.tasmeer_multi.args=['C:\\x\\tm-tools.cjs']"`,
    '-c', `"mcp_servers.tasmeer_multi.env={ELECTRON_RUN_AS_NODE='1',TM_BRIDGE_PORT='5123',TM_BRIDGE_TOKEN='abc',TM_TOOLSET='browsers',TM_BROWSERS='1',TM_ENGINE='codex'}"`,
    '-c', '"mcp_servers.tasmeer_multi.tool_timeout_sec=900"',
    // codex exec never asks, so without this every MCP call was refused ("MCP tool call requires approval,
    // but approval policy is never", real run Nov 30, 2026, Codex 0.155)
    '-c', `"mcp_servers.tasmeer_multi.default_tools_approval_mode='approve'"`,
  ]);
});

test('codexMcpArgs gives nothing for a path that cmd.exe or TOML would break', () => {
  for (const bad of ["C:\\o'x\\e.exe", 'C:\\a"b\\e.exe', 'C:\\%TEMP%\\e.exe']) {
    assert.deepEqual(engine.codexMcpArgs({ port: 1, token: 't' }, { command: bad, script: SCRIPT }), [], bad);
    assert.deepEqual(engine.codexMcpArgs({ port: 1, token: 't' }, { command: CMD, script: bad }), [], bad);
  }
});

test('a GPT chat of a jam in Edit mode may write into the jam\'s folder; in Ask it may not, in Bypass it need not be said', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-root-')); const acct = { id: 'main-codex', engine: 'codex', main: true };
  const at = (mode, dirs) => engine.codexArgs(root, acct, { model: 'gpt-x', mode, addDirs: dirs }).filter((a) => /writable_roots/.test(a));
  assert.deepEqual(at('edit', ['C:\\data\\jams\\a1']), [`"sandbox_workspace_write.writable_roots=['C:\\data\\jams\\a1']"`]); assert.deepEqual(at('full', ['C:\\x']), []); assert.deepEqual(at('ask', ['C:\\x']), []); assert.deepEqual(at('edit', ["C:\\it's"]), [], 'a path that would break the command line is left out');
});
test('codexArgs adds the MCP server only when the chat has browser tools and a bridge', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-root-'));
  const acct = { id: 'main-codex', engine: 'codex', main: true };
  const bridge = { port: 1, token: 't' };
  const base = ['exec', '--json', '--skip-git-repo-check', '-c', 'sandbox_mode="read-only"', '-m', 'gpt-x'];
  assert.deepEqual(engine.codexArgs(root, acct, { model: 'gpt-x', mode: 'ask', browserTools: true, bridge }), [...base, ...engine.codexMcpArgs(bridge), '-']);
  assert.deepEqual(engine.codexArgs(root, acct, { model: 'gpt-x', mode: 'ask', browserTools: false, bridge }), [...base, '-']);
  assert.deepEqual(engine.codexArgs(root, acct, { model: 'gpt-x', mode: 'ask', browserTools: true }), [...base, '-']);
  // today's order kept: resume, the mode, the model, ephemeral, the effort, then the prompt from stdin
  assert.deepEqual(engine.codexArgs(root, acct, { model: 'gpt-x', mode: 'full', sessionId: 'abc-1', effort: 'high' }),
    ['exec', 'resume', 'abc-1', '--json', '--skip-git-repo-check', '--dangerously-bypass-approvals-and-sandbox', '-m', 'gpt-x', '-c', 'model_reasoning_effort="high"', '-']);
  assert.deepEqual(engine.codexArgs(root, acct, { model: 'gpt-x', mode: 'edit', ephemeral: true }),
    ['exec', '--json', '--skip-git-repo-check', '-c', 'sandbox_mode="workspace-write"', '-m', 'gpt-x', '--ephemeral', '-']);
});

test('a Codex MCP tool call shows as a step and its end', () => {
  const item = { id: 'i1', type: 'mcp_tool_call', server: 'tasmeer_multi', tool: 'browser_open', arguments: { url: 'https://example.com' } };
  const start = engine.codexItemEvent({ type: 'item.started', item });
  assert.equal(start.kind, 'tool');
  assert.equal(start.name, 'mcp__tasmeer_multi__browser_open');
  assert.equal(start.id, 'i1');
  assert.match(start.detail, /example\.com/);
  assert.deepEqual(engine.codexItemEvent({ type: 'item.completed', item: { ...item, status: 'completed' } }), { kind: 'tool-done', id: 'i1' });
});

test('the Codex steps it showed before still show the same', () => {
  const ev = (type, item) => engine.codexItemEvent({ type, item });
  assert.deepEqual(ev('item.completed', { type: 'agent_message', text: 'Done.' }), { kind: 'text', text: 'Done.' });
  assert.deepEqual(ev('item.completed', { type: 'reasoning', text: 'x'.repeat(1500) }), { kind: 'thinking', text: 'x'.repeat(1200) });
  assert.deepEqual(ev('item.started', { id: 'c1', type: 'command_execution', command: 'npm test' }), { kind: 'tool', name: 'Shell', detail: 'npm test', id: 'c1' });
  assert.deepEqual(ev('item.completed', { id: 'c1', type: 'command_execution' }), { kind: 'tool-done', id: 'c1' });
  assert.deepEqual(ev('item.completed', { id: 'f1', type: 'file_change', changes: [{ path: 'a.js' }, { path: 'b.js' }] }), { kind: 'tool', name: 'Edit', detail: 'a.js, b.js', id: 'f1', done: true });
  assert.deepEqual(ev('item.started', { id: 'w1', type: 'web_search', query: 'q' }), { kind: 'tool', name: 'Web search', detail: 'q', id: 'w1' });
  assert.deepEqual(ev('item.completed', { id: 'w1', type: 'web_search' }), { kind: 'tool-done', id: 'w1' });
  assert.equal(ev('item.started', { id: 'm1', type: 'agent_message' }), null);
  assert.equal(engine.codexItemEvent({ type: 'thread.started', thread_id: 't' }), null);
});

test('Claude runs pre-allow the browser tools only when they are on', () => {
  assert.deepEqual(engine.claudeBrowserArgs(false), []);
  assert.deepEqual(engine.claudeBrowserArgs(true), ['--allowedTools', '"' + BROWSER_TOOL_NAMES.map((n) => 'mcp__tasmeer_multi__' + n).join(',') + '"']);
  assert.equal(BROWSER_TOOL_NAMES.length, 21);
});

test('a Claude run with browser tools tells its MCP server so', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-mcp-'));
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).mcpServers.tasmeer_multi.env;
  const on = read(engine.mcpConfigFile({ port: 1, token: 't', file: path.join(dir, 'on.json'), browsers: true }));
  assert.equal(on.TM_BROWSERS, '1');
  assert.equal(on.TM_ENGINE, 'claude');
  assert.equal(on.TM_BRIDGE_TOKEN, 't');
  const off = read(engine.mcpConfigFile({ port: 1, token: 't', file: path.join(dir, 'off.json') }));
  assert.equal(off.TM_BROWSERS, undefined);
});

test('GPT runs give the browser tools 900 s', () => {
  const a = engine.codexMcpArgs({ port: 5123, token: 'abc' }, { command: CMD, script: SCRIPT });
  assert.ok(a.includes('"mcp_servers.tasmeer_multi.tool_timeout_sec=900"'));
});
