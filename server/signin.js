// Signing an account in from the phone (Dec 3, 2026). The server runs the CLI's own login for that account's folder
// and passes on only what the person needs: the sign-in link, the device code, and how far it got. A code the
// person pastes back (Claude) is written into the login. The sign-in itself stays in the account's folder on the
// server, and no line of the CLI's output besides the link, the code and a short error ever leaves the server.
// Plain pipes, no pseudo-terminal: the sign-in spike (Dec 3, 2026, Ubuntu x64 and arm64) showed `claude auth login`,
// `codex login --device-auth` and `gh auth login --web` all show their link or code and take a paste that way.
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { killTree, GROUP } = require('../src/kill-tree');

const HOSTS = { claude: ['claude.ai', 'claude.com', 'console.anthropic.com'], codex: ['auth.openai.com'], gh: ['github.com'] };
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[=>()][0-9A-Za-z]?/g;
const URL_RE = /https:\/\/[^\s"'<>)\]]+/g;
const CODE_RE = /\b([A-Z0-9]{4}-[A-Z0-9]{4,5})\b/;
const PASTE_RE = /paste (?:the |your )?code|code here/i;
const OK_CODE = /^[A-Za-z0-9#_.~-]{1,512}$/;
const TEN_MIN = 10 * 60e3;
// each CLI's own sign-in: the server runs these, and CI checks at every pin change that they still show a link or code
const LOGIN_COMMANDS = {
  claude: ['claude', ['auth', 'login']],
  codex: ['codex', ['login', '--device-auth']],
  gh: ['gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web']],
};

// what the CLI has said so far -> { url, code, wantsPaste }; a link to any other place is dropped
function parseLogin(kind, raw) {
  const text = String(raw || '').replace(ANSI, '').replace(/\r/g, '');
  const out = {};
  for (const u of text.match(URL_RE) || []) {
    let x; try { x = new URL(u); } catch { continue; }
    if (!(HOSTS[kind] || []).includes(x.host)) continue;
    if (kind === 'gh' && x.pathname !== '/login/device') continue;
    out.url = x.href; break;
  }
  if (kind !== 'claude') { const c = text.match(CODE_RE); if (c) out.code = c[1]; }
  if (kind === 'claude' && PASTE_RE.test(text)) out.wantsPaste = true;
  return out;
}

// the CLI's own words for why it stopped: its last line that says so (never a line holding a token)
function lastError(text) {
  const lines = String(text || '').replace(ANSI, '').split(/\r?\n/).map((l) => l.replace(/^.*Paste code here if prompted >\s*/, '').trim()).filter(Boolean);
  const said = lines.filter((l) => /couldn't|could not|error|failed|denied|invalid|expired|not accepted|wasn't accepted/i.test(l) && !/sk-|token|secret|\bey[A-Za-z0-9_-]{20,}/i.test(l));
  return said.length ? said[said.length - 1].slice(0, 240) : '';
}

// command(kind, account) -> { cmd, args, env, shell }; loginFile(kind, account) -> the file a finished sign-in
// leaves (null: the exit code alone says it worked); who(kind, account) -> "Signed in as ..." words, or null
function createSignIns({ emit, command, loginFile = () => null, who = () => null, afterDone = () => {}, timeoutMs = TEN_MIN }) {
  const flows = new Map();     // flow id -> its state
  const byAccount = new Map(); // "kind:account" -> flow id (one at a time)
  const finals = new Map();    // flow id -> { u, at }: how it ended, kept 10 minutes for a phone that was away

  function end(f, update) {
    if (f.done) return; f.done = true;
    clearTimeout(f.timer);
    if (f.proc.exitCode === null) killTree(f.proc.pid);
    flows.delete(f.flow); if (byAccount.get(f.slot) === f.flow) byAccount.delete(f.slot);
    if (update) { const u = { flow: f.flow, kind: f.kind, label: f.label, ...update }; finals.set(f.flow, { u, at: Date.now() }); emit(u); }
  }
  // What a device coming back (or a reloaded page) needs: each running sign-in's last step, and how the ones of
  // the last 10 minutes ended (the phone shows an ending only for a sheet it still has open). A cancel leaves none.
  function current() {
    for (const [id, x] of finals) if (Date.now() - x.at > TEN_MIN) finals.delete(id);
    return [...[...flows.values()].filter((f) => f.last).map((f) => f.last), ...[...finals.values()].map((x) => x.u)];
  }

  function start({ kind, account = null, label = '' }) {
    const slot = kind + ':' + (account ? account.id : '-');
    if (byAccount.has(slot)) cancel(byAccount.get(slot));
    const flow = crypto.randomBytes(6).toString('hex');
    const c = command(kind, account);
    const proc = spawn(c.cmd, c.args, { env: c.env, shell: !!c.shell, windowsHide: true, ...GROUP, stdio: ['pipe', 'pipe', 'pipe'] });
    proc.stdin.on('error', () => {}); // the CLI may end before a write reaches it
    const f = { flow, kind, label: String(label || ''), account, proc, slot, out: '', said: '', done: false, timer: null };
    flows.set(flow, f); byAccount.set(slot, flow);
    const take = (d) => {
      f.out = (f.out + d).slice(-20000);
      const p = parseLogin(kind, f.out);
      const sig = JSON.stringify(p);
      if (!f.done && sig !== f.said && (p.url || p.code)) {
        f.said = sig;
        f.last = { flow, kind, label: f.label, step: 'link', url: p.url, code: p.code, paste: p.wantsPaste ? true : undefined };
        emit(f.last);
      }
    };
    proc.stdout.on('data', take); proc.stderr.on('data', take);
    proc.on('error', (e) => end(f, { step: 'error', message: 'Could not start the sign-in: ' + e.message }));
    proc.on('exit', (code) => {
      if (f.done) return;
      const file = loginFile(kind, account);
      if (code === 0 && (!file || fs.existsSync(file))) {
        end(f, { step: 'done', message: who(kind, account) || 'Signed in.' });
        try { afterDone(kind, account); } catch { /* best effort */ }
      } else end(f, { step: 'error', message: lastError(f.out) || `The sign-in stopped (exit ${code}).` });
    });
    f.timer = setTimeout(() => end(f, { step: 'error', message: 'The sign-in took too long. Start it again.' }), timeoutMs);
    return flow;
  }

  function code(flow, text) {
    const f = flows.get(String(flow)); if (!f || f.done) return false;
    const t = String(text == null ? '' : text).trim();
    if (!OK_CODE.test(t)) return false;
    try { f.proc.stdin.write(t + '\r'); } catch { return false; }
    return true;
  }
  function cancel(flow) { const f = flows.get(String(flow)); if (!f) return false; end(f, null); return true; }
  const stopAll = () => { for (const f of [...flows.values()]) end(f, null); };

  return { start, code, cancel, stopAll, current };
}

module.exports = { parseLogin, lastError, createSignIns, HOSTS, LOGIN_COMMANDS };
