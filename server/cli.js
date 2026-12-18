#!/usr/bin/env node
// tasmeer-multi-server (Dec 3, 2026): run and look after the Tasmeer Multi server on a Linux computer.
// Data (settings, mixed chats, paired devices, each account's sign-in folder) lives in ~/.tasmeer-multi/data
// (TM_DATA to change it); the chats themselves stay in Claude Code's and Codex's own folders (~/.claude, ~/.codex).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const USAGE = `usage: tasmeer-multi-server <command>
  start                 run the server (systemd runs this)
  setup [--dry-run] [--tz <zone>]
                        the service that starts on boot, Tailscale serve in front, the first pairing code
  pair                  a new one-time code to pair a phone (10 minutes); then it shows the phone's check code to confirm
  devices               the paired devices, and phones waiting for your confirmation
  devices confirm <id>  trust a waiting phone whose check code matches
  devices remove <id>   unpair one (it is cut off at once), or refuse a waiting one
  export [--out <file>] the chats and settings in one file, never a sign-in
  update [--main] [--dry-run]
                        move to the newest release (or main) and restart
  status                the service, the address, the devices, the accounts, the CLI versions
  terminal [on|off]     let paired phones open a terminal on this computer (off unless you turn it on; it runs with your rights)`;

const dataDir = () => process.env.TM_DATA || path.join(os.homedir(), '.tasmeer-multi', 'data');
const port = () => Number(process.env.TM_PORT) || 7878;
const flag = (args, name) => args.includes(name);
const opt = (args, name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const when = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHECK_HELP = 'The same six digits must show on the phone. If they do not, someone else may be pairing: say no.';
// After the code: wait for the phone, show its check code, and ask (Dec 18, 2026). Without a keyboard there is nothing to wait for:
// `devices` shows the waiting phone and `devices confirm <id>` trusts it.
async function pair() {
  const { createAuth } = require('./auth');
  const { address } = require('./setup');
  const { code } = createAuth({ dataDir: dataDir() }).newPairing();
  const link = `${address(port())}/#pair=${code.replace('-', '')}`;
  console.log(`Pairing code: ${code} (valid 10 minutes)`);
  console.log(`Open ${link} on your phone, or open the address and type the code.`);
  try { require('qrcode-terminal').generate(link, { small: true }); } catch { /* the QR library is optional: the link and the code are enough */ }
  if (!(process.stdin.isTTY && process.stdout.isTTY)) { console.log('When the phone shows a check code, run: tasmeer-multi-server devices   (then: devices confirm <id>)'); return; }
  const auth = createAuth({ dataDir: dataDir() }); const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
  console.log('Waiting for the phone... (Ctrl+C to stop; you can confirm later with: tasmeer-multi-server devices confirm <id>)');
  try {
    for (const end = Date.now() + 10 * 60e3 + 5 * 60e3; Date.now() < end; await sleep(700)) {
      const p = auth.pending()[0]; if (!p) continue;
      console.log(`"${p.name}" is pairing. Check code: ${p.check}`); console.log(CHECK_HELP);
      const yes = await new Promise((r) => rl.question('Does the phone show the same code? [y/N] ', (a) => r(/^y/i.test(String(a).trim()))));
      if (yes && auth.confirm(p.id)) console.log(`Trusted ${p.name}. It can connect now.`);
      else { auth.remove(p.id); console.log(`Refused ${p.name}. It cannot connect.`); }
      return;
    }
    console.log('No phone paired. Run tasmeer-multi-server pair for a new code.');
  } finally { rl.close(); }
}

function devices(args) {
  const { createAuth } = require('./auth');
  const auth = createAuth({ dataDir: dataDir() });
  if (args[0] === 'remove') {
    const id = String(args[1] || ''); const d = auth.devices().find((x) => x.id === id) || auth.pending().find((x) => x.id === id);
    if (!d) { console.log(`No paired device ${id}.`); process.exitCode = 1; return; }
    auth.remove(id); console.log(`Removed ${d.name}. It needs a new pairing code to come back.`); return;
  }
  if (args[0] === 'confirm') {
    const id = String(args[1] || ''); const p = auth.pending().find((x) => x.id === id);
    if (!p) { console.log(`No phone is waiting with id ${id}. Run tasmeer-multi-server devices.`); process.exitCode = 1; return; }
    auth.confirm(id); console.log(`Trusted ${p.name}. It can connect now.`); return;
  }
  const waiting = auth.pending();
  for (const p of waiting) console.log(`${p.id}  ${p.name}  WAITING for you: check code ${p.check}  (the phone must show the same; then: devices confirm ${p.id}, or devices remove ${p.id})`);
  const list = auth.devices();
  if (!list.length && waiting.length) return;
  if (!list.length) { console.log('No devices paired yet. Run tasmeer-multi-server pair.'); return; }
  for (const d of list) console.log(`${d.id}  ${d.name}  paired ${when(d.pairedAt)}, last used ${when(d.lastSeen)}`);
}

// Terminals on the phone (Dec 19, 2026): off unless this file says so. The app reads it on every call, so a change applies at once.
function terminalCmd(args) {
  const file = path.join(dataDir(), 'server-settings.json');
  let s = {}; try { s = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* none yet */ }
  if (args[0] === 'on' || args[0] === 'off') {
    s.terminal = args[0] === 'on'; fs.mkdirSync(dataDir(), { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
  } else if (args[0]) { console.log('usage: tasmeer-multi-server terminal [on|off]'); process.exitCode = 2; return; }
  console.log(s.terminal === true
    ? 'Terminals on the phone: ON. A paired phone can run commands on this computer with your rights.'
    : 'Terminals on the phone: OFF. Turn them on with: tasmeer-multi-server terminal on');
}

function exportCmd(args) {
  const { exportArchive } = require('./export');
  const day = new Date().toISOString().slice(0, 10);
  const out = path.resolve(opt(args, '--out') || path.join(os.homedir(), `tasmeer-multi-export-${day}.tar.gz`));
  exportArchive({ home: os.homedir(), dataDir: dataDir(), out });
  console.log(`Wrote ${out} (${Math.round(fs.statSync(out).size / 1024)} KB): the chats and settings, no sign-ins.`);
  console.log(`To copy it to your computer: scp ${os.userInfo().username}@<this server>:${out} .   Then delete it from the server.`);
}

const pins = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'pins.json'), 'utf8'));
function version(cmd) {
  const r = spawnSync(cmd, ['--version'], { encoding: 'utf8', timeout: 15000, shell: process.platform === 'win32', windowsHide: true });
  if (r.error || r.status !== 0) return 'missing';
  return (String(r.stdout).match(/\d+\.\d+\.\d+/) || ['?'])[0];
}

function status() {
  const { createAuth } = require('./auth');
  const { address } = require('./setup');
  const unit = '/etc/systemd/system/tasmeer-multi.service';
  let service = 'not installed';
  if (!process.env.TM_SKIP_SYSTEMD && fs.existsSync(unit)) {
    const r = spawnSync('systemctl', ['is-active', 'tasmeer-multi'], { encoding: 'utf8' });
    service = String(r.stdout || '').trim() || 'unknown';
  }
  console.log(`Service: ${service}`);
  console.log(`Address: ${address(port())}`);
  console.log(`Devices: ${createAuth({ dataDir: dataDir() }).devices().length}`);
  let accounts = []; try { accounts = JSON.parse(fs.readFileSync(path.join(dataDir(), 'prefs.json'), 'utf8')).accounts || []; } catch { /* first run */ }
  try { const engine = require('../src/engine'); const signed = accounts.filter((a) => a.engine !== 'antigravity' && engine.isSignedIn(dataDir(), a)).length; console.log(`Accounts: ${signed} of ${accounts.filter((a) => a.engine !== 'antigravity').length} signed in`); } catch { console.log('Accounts: unknown'); }
  const p = pins();
  for (const [name, cmd, pin] of [['Claude Code', 'claude', p.claudeCode], ['Codex', 'codex', p.codex], ['GitHub CLI', 'gh', p.gh]]) {
    const v = version(cmd); console.log(`${name}: ${v}${v === pin ? '' : ` (pinned ${pin})`}`);
  }
}

// The newest release tag (v1.2.3, never a pre-release like v1.3.0-rc1), or null when there is none yet.
function newestTag() {
  const repo = process.env.TM_REPO || String(require('../package.json').repository.url || '').replace(/^git\+/, '');
  try {
    const tags = execFileSync('git', ['ls-remote', '--tags', '--refs', repo, 'v*'], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').map((l) => l.replace(/^.*refs\/tags\//, '').trim()).filter((v) => /^v\d+\.\d+\.\d+$/.test(v));
    const num = (v) => v.slice(1).split('.').map(Number);
    tags.sort((a, b) => { const x = num(a); const y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
    return tags.pop() || null;
  } catch { return null; }
}
// An update is the installer again, for the chosen release: it builds the new app beside the old one and swaps
// only once it is ready, installs any Node or CLI version the new pins name, and restarts the service.
function update(args) {
  const installer = path.join(path.resolve(__dirname, '..'), 'server', 'install.sh');
  const ref = flag(args, '--main') ? 'main' : (newestTag() || 'main');
  console.log((flag(args, '--dry-run') ? 'would run: ' : 'running: ') + `TM_REF=${ref} sh ${installer}`);
  if (flag(args, '--dry-run')) { console.log('Dry run: nothing changed.'); return; }
  const r = spawnSync('sh', [installer], { env: { ...process.env, TM_REF: ref }, stdio: 'inherit' });
  process.exitCode = r.status || 0;
}

async function main(argv) {
  const [cmd, ...args] = argv;
  switch (cmd) {
    case 'start': {
      const s = await require('./main').startServer({ dataDir: dataDir(), port: port() });
      console.log(`listening on 127.0.0.1:${s.port}`); return;
    }
    case 'setup': require('./setup').setup({ dryRun: flag(args, '--dry-run'), tz: opt(args, '--tz'), port: port(), dataDir: dataDir(), pair }); return;
    case 'pair': await pair(); return;
    case 'devices': devices(args); return;
    case 'export': exportCmd(args); return;
    case 'update': update(args); return;
    case 'status': status(); return;
    case 'terminal': terminalCmd(args); return;
    default: console.error(USAGE); process.exitCode = 2;
  }
}

main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
