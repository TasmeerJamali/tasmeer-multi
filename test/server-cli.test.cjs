// The server's command (Dec 3, 2026): tasmeer-multi-server start | setup | pair | devices | export | update | status.
// Setup is checked with --dry-run (it prints every command and the service file, and changes nothing); export is
// checked by listing what the archive holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { unitText } = require('../server/setup.js');

const CLI = path.join(__dirname, '..', 'server', 'cli.js');
function run(args, env = {}) {
  const home = env.HOME || fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cli-'));
  try {
    return { home, out: execFileSync(process.execPath, [CLI, ...args], { env: { ...process.env, HOME: home, USERPROFILE: home, TM_SKIP_TAILSCALE: '1', ...env }, encoding: 'utf8', windowsHide: true, timeout: 30000 }) };
  } catch (e) { return { home, out: String(e.stdout || '') + String(e.stderr || ''), code: e.status }; }
}

test('the service file holds exactly what systemd needs', () => {
  const t = unitText({ user: 'demo', home: '/home/demo', node: '/home/demo/.tasmeer-multi/node/bin/node', app: '/home/demo/.tasmeer-multi/app', cliBin: '/home/demo/.tasmeer-multi/cli/bin', dataDir: '/home/demo/.tasmeer-multi/data', tz: 'UTC', port: 7878 });
  assert.equal(t, `[Unit]
Description=Tasmeer Multi server
After=network-online.target
Wants=network-online.target

[Service]
User=demo
WorkingDirectory=/home/demo
Environment=PATH=/home/demo/.tasmeer-multi/cli/bin:/home/demo/.tasmeer-multi/node/bin:/usr/local/bin:/usr/bin:/bin
Environment=TM_DATA=/home/demo/.tasmeer-multi/data
Environment=TM_PORT=7878
Environment=DISABLE_AUTOUPDATER=1
Environment=TZ=UTC
ExecStart=/home/demo/.tasmeer-multi/node/bin/node /home/demo/.tasmeer-multi/app/server/cli.js start
Restart=always
RestartSec=2
KillMode=control-group

[Install]
WantedBy=multi-user.target
`);
});

test('setup --dry-run prints every step in order and changes nothing', () => {
  const { home, out } = run(['setup', '--dry-run', '--tz', 'UTC']);
  // enable, then restart: a service that already runs picks up an update (re-running the installer)
  const steps = ['sudo tee /etc/systemd/system/tasmeer-multi.service', 'sudo systemctl daemon-reload', 'sudo systemctl enable tasmeer-multi', 'sudo systemctl restart tasmeer-multi'];
  let at = -1; for (const s of steps) { const i = out.indexOf(s); assert.ok(i > at, 'in order: ' + s + '\n' + out); at = i; }
  assert.match(out, /ExecStart=.*server[\\/]cli\.js start/);
  assert.match(out, /Tailscale/);
  assert.equal(fs.existsSync(path.join(home, '.tasmeer-multi', 'data', 'pairing.json')), false, 'no pairing code made in a dry run');
});

test('pair prints a one-time code in the right shape, and its link', () => {
  const { home, out } = run(['pair']);
  assert.match(out, /^Pairing code: [A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4} \(valid 10 minutes\)$/m);
  assert.match(out, /#pair=[A-HJ-NP-Z2-9]{8}/);
  assert.ok(fs.existsSync(path.join(home, '.tasmeer-multi', 'data', 'pairing.json')));
});

test('devices lists the paired devices without keys, and removes one', () => {
  const { home } = run(['pair']);
  const { createAuth } = require('../server/auth.js');
  const dataDir = path.join(home, '.tasmeer-multi', 'data');
  const auth = createAuth({ dataDir });
  const d = auth.pair(auth.newPairing().code, 'Pixel 9 Pro');
  const list = run(['devices'], { HOME: home }).out;
  assert.match(list, /Pixel 9 Pro/); assert.ok(list.includes(d.deviceId)); assert.ok(!list.includes(d.key));
  assert.match(run(['devices', 'remove', d.deviceId], { HOME: home }).out, /Removed/);
  assert.deepEqual(createAuth({ dataDir }).devices(), []);
});

test('export holds the chats and settings and leaves every sign-in out', { skip: process.platform === 'win32' && 'GNU tar on the server' }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-export-'));
  const w = (rel, text = '{}') => { fs.mkdirSync(path.dirname(path.join(home, rel)), { recursive: true }); fs.writeFileSync(path.join(home, rel), text); };
  w('.claude/projects/-tmp-demo/one.jsonl', '{"type":"user"}\n'); w('.claude/.credentials.json'); w('.codex/sessions/2026/12/03/rollout.jsonl', '{}\n'); w('.codex/auth.json');
  w('.tasmeer-multi/data/prefs.json'); w('.tasmeer-multi/data/devices.json', '[]'); w('.tasmeer-multi/data/pairing.json');
  w('.tasmeer-multi/data/accounts/claude/a1/.credentials.json'); w('.tasmeer-multi/data/accounts/codex/a2/auth.json'); w('.tasmeer-multi/data/mixed/abc.json');
  const out = path.join(home, 'backup.tar.gz');
  run(['export', '--out', out], { HOME: home });
  const list = execFileSync('tar', ['-tzf', out], { encoding: 'utf8' });
  for (const want of ['one.jsonl', 'prefs.json', 'rollout.jsonl', 'abc.json']) assert.ok(list.includes(want), 'holds ' + want + '\n' + list);
  for (const never of ['credentials', 'auth.json', 'devices.json', 'pairing.json', 'accounts/']) assert.ok(!list.includes(never), 'leaves out ' + never + '\n' + list);
  assert.equal(fs.statSync(out).mode & 0o777, 0o600, 'only the owner can read the backup');
});

test('update runs the installer for the chosen release (it keeps the old app until the new one is ready)', () => {
  const { out, code } = run(['update', '--main', '--dry-run'], { TM_SKIP_SYSTEMD: '1' });
  assert.equal(code, undefined, out);
  assert.match(out, /would run: TM_REF=main sh .*install\.sh/);
});

test('status without a service says so, and never throws', () => {
  const { out, code } = run(['status'], { TM_SKIP_SYSTEMD: '1' });
  assert.equal(code, undefined, out);
  assert.match(out, /Service: not installed/);
  assert.match(out, /Devices: 0/);
});

test('an unknown command prints the usage', () => {
  const { out, code } = run(['fly']);
  assert.equal(code, 2);
  assert.match(out, /usage: tasmeer-multi-server/);
});
