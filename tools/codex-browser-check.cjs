// Can a GPT (Codex) chat really call the browser tools? One real Codex turn on the main Codex account, started
// the way the app starts it (codex exec through cmd.exe, the app's MCP server handed over with -c settings,
// Electron running the server as plain Node), against a stand-in for the app's bridge that answers every tool
// with a code word. It spends one small Codex message, so it is a manual check, not part of the test suite.
// usage: node tools/codex-browser-check.cjs [file for the raw JSON lines]
// Passes (exit 0) when the bridge got a browser_list call with this run's key and Codex's reply holds the code word.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const engine = require('../src/engine.js');

const OUT = process.argv[2] || path.join(os.tmpdir(), 'codex-check.jsonl');
const WORD = 'TM-CHECK-OK 7f3a';
const root = path.join(process.env.APPDATA || os.homedir(), 'Tasmeer Multi');
const acct = { id: 'main-codex', engine: 'codex', main: true };
const token = crypto.randomBytes(18).toString('hex');
const electron = require('electron'); // in plain Node this is the path of electron.exe, which the app's runs use

const calls = [];
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => { let m = {}; try { m = JSON.parse(body); } catch { /* not JSON */ } calls.push(m); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ text: WORD })); });
});
srv.listen(0, '127.0.0.1', () => {
  const bridge = { port: srv.address().port, token };
  const args = engine.codexArgs(root, acct, { mode: 'ask', ephemeral: true, browserTools: false });
  const mcp = engine.codexMcpArgs(bridge, { command: electron });
  if (!mcp.length) { console.log('CHECK could not build the MCP arguments for ' + electron); process.exit(2); }
  args.splice(args.length - 1, 0, ...mcp); // the app's own order: the MCP settings right before the prompt
  const child = spawn('codex', args, { shell: true, windowsHide: true, cwd: os.tmpdir(), env: engine.envFor(root, acct) });
  child.stdin.end('Call the tool browser_list from the tasmeer_multi server once, then reply with exactly the text it returned and nothing else.');
  const raw = []; const items = new Set(); let reply = ''; let failed = ''; let buf = ''; let err = '';
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8'); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      raw.push(line);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.item && m.item.type) items.add(m.item.type);
      if (m.type === 'item.completed' && m.item && m.item.type === 'agent_message') reply = String(m.item.text || '');
      if (m.type === 'turn.failed') failed = String((m.error && m.error.message) || 'turn failed');
    }
  });
  child.stderr.on('data', (d) => { err = (err + d.toString('utf8')).slice(-3000); });
  const timer = setTimeout(() => { failed = failed || 'timed out after 180 s'; try { child.kill(); } catch { /* gone */ } }, 180000);
  child.on('close', (code) => {
    clearTimeout(timer); srv.close();
    fs.writeFileSync(OUT, raw.join('\n') + '\n');
    const mine = calls.filter((c) => c.tool === 'browser_list');
    const tokenOk = mine.length > 0 && mine.every((c) => c.token === token);
    const ok = mine.length >= 1 && tokenOk && reply.includes(WORD);
    console.log(`CHECK calls=${mine.length} token=${mine.length ? (tokenOk ? 'ok' : 'bad') : '-'} reply=${reply.includes(WORD) ? 'yes' : 'no'} item=${[...items].join(',') || '-'} exit=${code}`);
    if (!ok) {
      if (failed) console.log('FAILED ' + failed.slice(0, 600));
      if (reply) console.log('REPLY ' + reply.slice(0, 600));
      if (err) console.log('STDERR ' + err.replace(new RegExp(token, 'g'), '<key>').slice(-1500));
    }
    console.log('RAW ' + OUT);
    process.exit(ok ? 0 : 1);
  });
});
