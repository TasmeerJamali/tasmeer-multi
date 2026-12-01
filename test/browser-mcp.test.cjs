// The browser tools as a chat sees them: listed by the app's MCP server (src/mcp/tm-tools.cjs) only for runs
// that may use them, answered by the app through its local bridge, and a screenshot handed back as a picture
// to Claude and as a file path to Codex (Nov 30, 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const SCRIPT = path.join(__dirname, '..', 'src', 'mcp', 'tm-tools.cjs');

// The MCP server as Claude Code or Codex starts it: stdio, one JSON-RPC message per line.
function server(env) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('TM_')));
  const child = spawn(process.execPath, [SCRIPT], { env: { ...base, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map(); let buf = ''; let next = 1;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); const m = JSON.parse(line); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } }
  });
  const ask = (method, params) => new Promise((resolve) => { const id = next++; waiting.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { ask, close: () => child.kill() };
}
async function toolNames(env) {
  const s = server(env);
  try { await s.ask('initialize', { protocolVersion: '2025-06-18' }); return (await s.ask('tools/list', {})).result.tools.map((t) => t.name); } finally { s.close(); }
}
// The app's bridge, faked: records each call and answers with `reply`.
async function bridge(reply) {
  const calls = [];
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; });
    req.on('end', () => { calls.push(JSON.parse(body)); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(reply)); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { port: srv.address().port, calls, close: () => srv.close() };
}

test('lists the browser tools only when TM_BROWSERS=1', async () => {
  const on = await toolNames({ TM_BROWSERS: '1', TM_BRIDGE_PORT: '1', TM_BRIDGE_TOKEN: 'k' });
  const off = await toolNames({ TM_BRIDGE_PORT: '1', TM_BRIDGE_TOKEN: 'k' });
  for (const n of ['browser_list', 'browser_open', 'browser_read', 'browser_screenshot', 'browser_click', 'browser_type', 'browser_keys', 'browser_scroll', 'browser_close', 'browser_wait', 'browser_find', 'browser_hover', 'browser_drag', 'browser_select', 'browser_upload', 'browser_nav', 'browser_dialog', 'browser_batch', 'browser_console', 'browser_network']) assert.ok(on.includes(n), n);
  assert.ok(on.includes('send_user_file') && on.includes('list_chats'), 'the other tools stay');
  assert.ok(!off.some((n) => n.startsWith('browser_')), 'no browser tools without TM_BROWSERS');
});

test('TM_TOOLSET=browsers lists only the browser tools', async () => {
  const names = await toolNames({ TM_BROWSERS: '1', TM_TOOLSET: 'browsers', TM_BRIDGE_PORT: '1', TM_BRIDGE_TOKEN: 'k' });
  assert.equal(names.length, 21);
  assert.ok(names.every((n) => n.startsWith('browser_')));
});

test('a browser tool call goes to the bridge with the run key', async () => {
  const b = await bridge({ text: 'Chrome \'Personal\', tab 5: "Orders"' });
  const s = server({ TM_BROWSERS: '1', TM_BRIDGE_PORT: String(b.port), TM_BRIDGE_TOKEN: 'k1', TM_ENGINE: 'claude' });
  try {
    const r = (await s.ask('tools/call', { name: 'browser_read', arguments: { tab: 5 } })).result;
    assert.deepEqual(b.calls, [{ token: 'k1', tool: 'browser_read', args: { tab: 5 } }]);
    assert.deepEqual(r.content, [{ type: 'text', text: 'Chrome \'Personal\', tab 5: "Orders"' }]);
    assert.ok(!r.isError);
  } finally { s.close(); b.close(); }
});

test('a screenshot comes back as a picture for Claude and as a path for Codex', async () => {
  const png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-shot-')), 'shot.png');
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  fs.writeFileSync(png, bytes);
  const b = await bridge({ text: 'saved at ' + png, image: png });
  try {
    for (const engine of ['claude', 'codex']) {
      const s = server({ TM_BROWSERS: '1', TM_BRIDGE_PORT: String(b.port), TM_BRIDGE_TOKEN: 'k1', TM_ENGINE: engine });
      try {
        const r = (await s.ask('tools/call', { name: 'browser_screenshot', arguments: {} })).result;
        assert.deepEqual(r.content[0], { type: 'text', text: 'saved at ' + png });
        if (engine === 'claude') assert.deepEqual(r.content[1], { type: 'image', data: bytes.toString('base64'), mimeType: 'image/png' });
        else assert.equal(r.content.length, 1);
      } finally { s.close(); }
    }
  } finally { b.close(); }
});

test('a .jpg picture is sent as image/jpeg', async () => {
  const jpg = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-shot-')), 'shot.jpg');
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  fs.writeFileSync(jpg, bytes);
  const b = await bridge({ text: 'saved at ' + jpg, image: jpg });
  try {
    const s = server({ TM_BROWSERS: '1', TM_BRIDGE_PORT: String(b.port), TM_BRIDGE_TOKEN: 'k1', TM_ENGINE: 'claude' });
    try {
      const r = (await s.ask('tools/call', { name: 'browser_screenshot', arguments: {} })).result;
      assert.deepEqual(r.content[1], { type: 'image', data: bytes.toString('base64'), mimeType: 'image/jpeg' });
    } finally { s.close(); }
  } finally { b.close(); }
});

test('without the app the browser tools say they are off', async () => {
  const s = server({ TM_BROWSERS: '1' });
  try {
    const r = (await s.ask('tools/call', { name: 'browser_list', arguments: {} })).result;
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /not started by Tasmeer Multi, so the browser tools are off here/);
  } finally { s.close(); }
});

test('browser calls may wait 15 minutes and carry several pictures', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-shot-'));
  const a = path.join(dir, 'a.jpg'); const b2 = path.join(dir, 'b.jpg');
  fs.writeFileSync(a, Buffer.from([0xff, 0xd8, 1])); fs.writeFileSync(b2, Buffer.from([0xff, 0xd8, 2]));
  const b = await bridge({ text: '1. shot\n2. shot', images: [a, b2] });
  try {
    const s = server({ TM_BROWSERS: '1', TM_BRIDGE_PORT: String(b.port), TM_BRIDGE_TOKEN: 'k1', TM_ENGINE: 'claude' });
    try {
      const r = (await s.ask('tools/call', { name: 'browser_batch', arguments: { steps: [] } })).result;
      assert.equal(r.content.length, 3);
      assert.deepEqual(r.content.slice(1).map((c) => [c.type, c.mimeType]), [['image', 'image/jpeg'], ['image', 'image/jpeg']]);
    } finally { s.close(); }
    assert.match(fs.readFileSync(SCRIPT, 'utf8'), /isBrowserTool\(tool\) \? 900000/);
  } finally { b.close(); }
});

test('a failed batch gives the pictures to Claude with the error text', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-shot-'));
  const a = path.join(dir, 'a.jpg'); fs.writeFileSync(a, Buffer.from([0xff, 0xd8, 1]));
  const b = await bridge({ error: '1. shot\nStep 2 (browser_click) failed: Nope.', images: [a] });
  try {
    const s = server({ TM_BROWSERS: '1', TM_BRIDGE_PORT: String(b.port), TM_BRIDGE_TOKEN: 'k1', TM_ENGINE: 'claude' });
    try {
      const r = (await s.ask('tools/call', { name: 'browser_batch', arguments: { steps: [] } })).result;
      assert.equal(r.isError, true);
      assert.match(r.content[0].text, /failed: Nope/);
      assert.equal(r.content[1].type, 'image');
    } finally { s.close(); }
  } finally { b.close(); }
});
