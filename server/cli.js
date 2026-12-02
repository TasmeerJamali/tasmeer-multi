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
  pair                  a new one-time code to pair a phone (10 minutes)
  devices               the paired devices
  devices remove <id>   unpair one (it is cut off at once)
  export [--out <file>] the chats and settings in one file, never a sign-in
  update [--main] [--dry-run]
                        move to the newest release (or main) and restart
  status                the service, the address, the devices, the accounts, the CLI versions`;

const dataDir = () => process.env.TM_DATA || path.join(os.homedir(), '.tasmeer-multi', 'data');
const port = () => Number(process.env.TM_PORT) || 7878;
const flag = (args, name) => args.includes(name);
const opt = (args, name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const when = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');

function pair() {
  const { createAuth } = require('./auth');
  const { address } = require('./setup');
  const { code } = createAuth({ dataDir: dataDir() }).newPairing();
  const link = `${address(port())}/#pair=${code.replace('-', '')}`;
  console.log(`Pairing code: ${code} (valid 10 minutes)`);
  console.log(`Open ${link} on your phone, or open the address and type the code.`);
  try { require('qrcode-terminal').generate(link, { small: true }); } catch { /* the QR library is optional: the link and the code are enough */ }
}

function devices(args) {
  const { createAuth } = require('./auth');
  const auth = createAuth({ dataDir: dataDir() });
  if (args[0] === 'remove') {
    const id = String(args[1] || ''); const d = auth.devices().find((x) => x.id === id);
    if (!d) { console.log(`No paired device ${id}.`); process.exitCode = 1; return; }
    auth.remove(id); console.log(`Removed ${d.name}. It needs a new pairing code to come back.`); return;
  }
  const list = auth.devices();
  if (!list.length) { console.log('No devices paired yet. Run tasmeer-multi-server pair.'); return; }
  for (const d of list) console.log(`${d.id}  ${d.name}  paired ${when(d.pairedAt)}, last used ${when(d.lastSeen)}`);
}

function exportCmd(args) {
  const { exportArchive } = require('./export');
  const day = new Date().toISOString().slice(0, 10);
  const out = path.resolve(opt(args, '--out') || path.join(os.homedir(), `tasmeer-multi-export-${day}.tar.gz`));
  exportArchive({ home: os.homedir(), dataDir: dataDir(), out });
  console.log(`Wrote ${out} (${Math.round(fs.statSync(out).size / 1024)} KB): the chats and settings, no sign-ins.`);
  console.log(`To copy it to your computer: scp ${os.userInfo().username}@<this server>:${out} .`);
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

function update(args) {
  const app = path.resolve(__dirname, '..'); const dry = flag(args, '--dry-run');
  const run = (cmd, a, cwd = app) => { console.log((dry ? 'would run: ' : 'running: ') + [cmd, ...a].join(' ')); if (!dry) { const r = spawnSync(cmd, a, { cwd, stdio: 'inherit', shell: process.platform === 'win32' }); if (r.status !== 0) throw new Error(`${cmd} failed`); } };
  const before = pins();
  if (fs.existsSync(path.join(app, '.git'))) {
    run('git', ['fetch', '--tags', '--force', 'origin']);
    let ref = 'origin/main';
    if (!flag(args, '--main')) { try { ref = execFileSync('git', ['tag', '-l', 'v*', '--sort=-v:refname'], { cwd: app, encoding: 'utf8' }).split('\n').filter(Boolean)[0] || ref; } catch { /* no tags yet */ } }
    run('git', ['checkout', '--detach', ref]);
    run('npm', ['ci', '--omit=dev']);
  } else {
    const repo = String(require('../package.json').repository.url || '').replace(/^.*github\.com\//, '').replace(/\.git$/, '');
    run('npm', ['i', '-g', `github:${repo}${flag(args, '--main') ? '' : '#semver:*'}`]); // the newest release tag, or main
  }
  const after = dry ? before : pins();
  const cli = path.join(os.homedir(), '.tasmeer-multi', 'cli');
  const changed = [['claudeCode', '@anthropic-ai/claude-code'], ['codex', '@openai/codex']].filter(([k]) => before[k] !== after[k]);
  if (changed.length) run('npm', ['i', '-g', '--prefix', cli, ...changed.map(([k, pkg]) => `${pkg}@${after[k]}`)], os.homedir());
  if (before.gh !== after.gh) console.log(`The GitHub CLI pin moved to ${after.gh}: run server/install.sh again to update it.`);
  if (!process.env.TM_SKIP_SYSTEMD) run('sudo', ['systemctl', 'restart', 'tasmeer-multi'], os.homedir());
  console.log(dry ? 'Dry run: nothing changed.' : 'Updated. Phones pick up the new version the next time they open.');
}

async function main(argv) {
  const [cmd, ...args] = argv;
  switch (cmd) {
    case 'start': {
      const s = await require('./main').startServer({ dataDir: dataDir(), port: port() });
      console.log(`listening on 127.0.0.1:${s.port}`); return;
    }
    case 'setup': require('./setup').setup({ dryRun: flag(args, '--dry-run'), tz: opt(args, '--tz'), port: port(), dataDir: dataDir(), pair }); return;
    case 'pair': pair(); return;
    case 'devices': devices(args); return;
    case 'export': exportCmd(args); return;
    case 'update': update(args); return;
    case 'status': status(); return;
    default: console.error(USAGE); process.exitCode = 2;
  }
}

main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
