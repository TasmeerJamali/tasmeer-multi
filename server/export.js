// A backup of the server (Dec 3, 2026): the chats (Claude Code's and Codex's own files), the mixed chats and this
// app's settings, as one .tar.gz the owner downloads. Never a sign-in (signing in again is quick), never the
// paired devices' keys or a pairing code.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const NEVER = ['devices.json', 'pairing.json', '.credentials.json', 'auth.json', '.tm-oauth-token', 'byok-key', 'runs', '*.log', 'accounts',
  'telegram.json', 'push-vapid.json', 'push-subs.json']; // the Telegram bot token and the push keys (Dec 18, 2026)

function exportArchive({ home, dataDir, out }) {
  const inside = (p) => p === home || p.startsWith(home + path.sep);
  const want = [
    path.join(dataDir, 'prefs.json'), path.join(dataDir, 'commands.json'), path.join(dataDir, 'mixed'),
    path.join(home, '.claude', 'projects'), path.join(home, '.claude', 'archived-sessions'),
    path.join(home, '.codex', 'sessions'), path.join(home, '.codex', 'archived_sessions'), path.join(home, '.codex', 'session_index.jsonl'),
  ].filter((p) => inside(p) && fs.existsSync(p));
  if (!want.length) throw new Error('Nothing to export yet.');
  const rel = (p) => path.relative(home, p).split(path.sep).join('/');
  execFileSync('tar', ['-czf', out, '-C', home, ...NEVER.map((e) => '--exclude=' + e), ...want.map(rel)], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  try { fs.chmodSync(out, 0o600); } catch { /* Windows */ } // every chat is in it: the owner's eyes only
  return { out, parts: want.map(rel) };
}

module.exports = { exportArchive, NEVER };
