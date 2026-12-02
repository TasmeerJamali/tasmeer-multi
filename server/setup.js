// Setting the server up on a Linux computer (Dec 3, 2026): a systemd service that starts on boot and comes back
// after a crash or an update, Tailscale serve in front of it (HTTPS on the owner's private network, a real
// certificate, nothing on a public port), then the first pairing code. --dry-run prints every command and the
// service file and changes nothing. TM_SKIP_SYSTEMD / TM_SKIP_TAILSCALE skip those steps (containers, CI).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

function unitText({ user, home, node, app, cliBin, dataDir, tz, port }) {
  return [
    '[Unit]', 'Description=Tasmeer Multi server', 'After=network-online.target', 'Wants=network-online.target', '',
    '[Service]', `User=${user}`, `WorkingDirectory=${home}`,
    `Environment=PATH=${cliBin}:${path.posix.dirname(node.split(path.sep).join('/'))}:/usr/local/bin:/usr/bin:/bin`,
    `Environment=TM_DATA=${dataDir}`, `Environment=TM_PORT=${port}`, 'Environment=DISABLE_AUTOUPDATER=1', `Environment=TZ=${tz}`,
    `ExecStart=${node} ${app}/server/cli.js start`,
    'Restart=always', 'RestartSec=2', 'KillMode=control-group', '',
    '[Install]', 'WantedBy=multi-user.target', '',
  ].join('\n');
}

function machineTz() {
  try { const z = execFileSync('timedatectl', ['show', '-p', 'Timezone', '--value'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (z) return z; } catch { /* no systemd */ }
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

// this machine on the owner's Tailscale network, or null
function tailscaleInfo() {
  if (process.env.TM_SKIP_TAILSCALE) return null;
  try {
    const j = JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }));
    return { running: j.BackendState === 'Running', name: String(j.Self && j.Self.DNSName || '').replace(/\.$/, '') };
  } catch { return null; }
}
const address = (port) => { const ts = tailscaleInfo(); return ts && ts.running && ts.name ? `https://${ts.name}` : `http://127.0.0.1:${port}`; };

function sh(cmd, args, input) {
  const r = spawnSync(cmd, args, { input, stdio: [input == null ? 'inherit' : 'pipe', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.error ? r.error.message : 'exit ' + r.status})`);
}

function setup({ dryRun = false, tz, port = 7878, dataDir, pair }) {
  const home = os.homedir(); const user = os.userInfo().username;
  const app = path.resolve(__dirname, '..');
  const unit = unitText({ user, home, node: process.execPath, app, cliBin: path.join(home, '.tasmeer-multi', 'cli', 'bin'), dataDir, tz: tz || machineTz(), port });
  const say = (s) => console.log(s);
  const step = (label, fn) => { say((dryRun ? 'would run: ' : 'running: ') + label); if (!dryRun) fn(); };
  if (process.env.TM_SKIP_SYSTEMD) say('Service: skipped (TM_SKIP_SYSTEMD)');
  else {
    step('sudo tee /etc/systemd/system/tasmeer-multi.service', () => sh('sudo', ['tee', '/etc/systemd/system/tasmeer-multi.service'], unit));
    if (dryRun) say('\n' + unit);
    step('sudo systemctl daemon-reload', () => sh('sudo', ['systemctl', 'daemon-reload']));
    step('sudo systemctl enable tasmeer-multi', () => sh('sudo', ['systemctl', 'enable', 'tasmeer-multi']));
    // restart, not just start: re-running the installer (an update) must bring the new version up
    step('sudo systemctl restart tasmeer-multi', () => sh('sudo', ['systemctl', 'restart', 'tasmeer-multi']));
  }
  if (process.env.TM_SKIP_TAILSCALE) say('Tailscale: skipped (TM_SKIP_TAILSCALE)');
  else {
    const ts = tailscaleInfo();
    if (!ts || !ts.running) {
      say('Tailscale is not set up on this machine yet. It gives the server a private https address only your devices reach:');
      say('  1. curl -fsSL https://tailscale.com/install.sh | sh');
      say('  2. sudo tailscale up   (sign in with your own Tailscale account)');
      say('Then run tasmeer-multi-server setup again.');
      return { unit, ready: false };
    }
    step(`sudo tailscale serve --bg --https=443 http://127.0.0.1:${port}`, () => sh('sudo', ['tailscale', 'serve', '--bg', '--https=443', `http://127.0.0.1:${port}`]));
    say(`The server is at https://${ts.name}`);
  }
  if (!dryRun && pair) pair();
  return { unit, ready: true };
}

module.exports = { unitText, setup, address, tailscaleInfo, machineTz };
