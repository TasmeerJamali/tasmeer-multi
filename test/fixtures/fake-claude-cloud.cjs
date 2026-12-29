// A stand-in `claude` for src/cloud.js (Dec 24, 2026): no real CLI, no account, no cloud. FAKE_CLOUD_LOG: a file that gets
// one JSON line for what it was given. FAKE_CLOUD_MODE: ok | auth | org | branch | other | hang | refuse | error | empty.
// FAKE_CLOUD_ASK: 'trust,upload', the questions to ask first, answered with real keys (arrow down + Enter = yes, Esc = no).
const fs = require('fs');
const { spawn } = require('child_process');

const args = process.argv.slice(2);
const mode = process.env.FAKE_CLOUD_MODE || 'ok';
const note = (x) => { if (process.env.FAKE_CLOUD_LOG) fs.appendFileSync(process.env.FAKE_CLOUD_LOG, JSON.stringify(x) + '\n'); };
const vars = () => Object.keys(process.env).filter((k) => /^(CLAUDE|TM_PTY|ENABLE_TOOL)/i.test(k)).sort();
const out = (s) => process.stdout.write(s);
const bye = (code) => setTimeout(() => process.exit(code), 100);
const hang = () => {
  const kid = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
  note({ pids: [process.pid, kid.pid] });
  setInterval(() => {}, 1000);
};
const stdin = (then) => { let b = ''; process.stdin.setEncoding('utf8'); process.stdin.on('data', (d) => { b += d; }); process.stdin.on('end', () => then(b)); };

const DIALOGS = {
  trust: ['Accessing workspace:', 'Is this a project you created or one you trust?', 'Yes, I trust this folder'],
  upload: ['Upload this repository to Anthropic?', 'There is no GitHub remote.', 'Yes, upload it'],
};
// words are placed with cursor moves, as the real screen does
const draw = (kind, sel) => out('\x1b[2J\x1b[H' + [...DIALOGS[kind].slice(0, 2), (sel ? '  ' : '> ') + 'No, cancel', (sel ? '> ' : '  ') + DIALOGS[kind][2], 'Enter to confirm · Esc to cancel'].map((l) => l.replace(/ /g, '\x1b[1C')).join('\r\n') + '\r\n');
const question = (kind) => new Promise((resolve) => {
  let sel = 0; draw(kind, sel);
  const on = (d) => {
    for (const key of String(d).match(/\x1b\[B|\x1bOB|\r|\x1b/g) || []) {
      if (key === '\x1b[B' || key === '\x1bOB') { sel = 1; draw(kind, sel); continue; }
      process.stdin.off('data', on); const yes = key === '\r' && sel === 1; note({ answered: kind, yes }); resolve(yes); return;
    }
  };
  process.stdin.on('data', on);
});

async function cloudStart(text) {
  note({ text, tty: !!process.stdout.isTTY && !!process.stdin.isTTY, cwd: process.cwd(), vars: vars(), args, bundle: process.env.CCR_FORCE_BUNDLE || '' });
  if (mode === 'hang') { out('Creating cloud session...\r\n'); hang(); return; }
  const fails = {
    auth: 'Error: Not logged in. Please run /login to sign in.',
    org: 'Error: Cloud sessions are disabled by your organization.',
    branch: "Error: Branch 'topic/x' is not on GitHub. Push it first.",
    other: 'Error: something odd happened (code 42)',
  };
  if (fails[mode]) { out('\x1b[31m' + fails[mode] + '\x1b[0m\r\n'); bye(1); return; }
  const asks = String(process.env.FAKE_CLOUD_ASK || '').split(',').filter(Boolean);
  if (asks.length) process.stdin.setRawMode(true);
  for (const kind of asks) if (!(await question(kind))) { out('Cancelled.\r\n'); bye(1); return; }
  out('\x1b]0;claude\x07Created cloud session: Fix the list\r\nView: https://claude.ai/code/session_01FakeAbc123?from=cli&m=0\r\nResume with: claude --teleport session_01FakeAbc123\r\n');
  bye(0);
}

const flag = args.find((a) => a === '--cloud' || a.startsWith('--cloud='));
if (args[0] === '-p' && args.includes('stream-json')) {
  stdin((input) => {
    note({ read: input, args, vars: vars(), toolSearch: process.env.ENABLE_TOOL_SEARCH, pid: process.pid });
    if (mode === 'hang') { hang(); return; }
    const line = (x) => out(JSON.stringify(x) + '\n');
    const result = (content, is_error) => line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content, is_error }] } });
    line({ type: 'system', subtype: 'init', tools: ['RemoteTrigger'] });
    if (mode === 'loggedout') { line({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' }); bye(1); return; }
    if (mode === 'silent') { line({ type: 'result', subtype: 'success', is_error: false, result: 'There is no such tool.' }); bye(0); return; }
    if (process.env.FAKE_CLOUD_PAGE && mode === 'ok') { result([{ type: 'text', text: process.env.FAKE_CLOUD_PAGE }], false); if (process.env.FAKE_CLOUD_STAY) { setInterval(() => {}, 1000); return; } } // FAKE_CLOUD_PAGE: what list_events answers; FAKE_CLOUD_STAY: the run goes on until it is ended
    else if (mode === 'error') result('HTTP 404\n{"error":"session not found"}', true);
    else if (mode === 'empty') result('', false);
    else { result([{ type: 'text', text: '' }], false); result([{ type: 'text', text: 'HTTP 200\n[2026-01-01T00:00:00Z] user: héllo 🌱' }, { type: 'text', text: '[2026-01-01T00:00:01Z] assistant: done' }], false); }
    line({ type: 'assistant', message: { content: [{ type: 'text', text: 'ok, the model says something else' }] } });
    line({ type: 'result', subtype: 'success', is_error: false, result: 'ok, the model says something else' });
    bye(0);
  });
} else if (args[0] === '-p') {
  stdin((input) => {
    note({ sent: input, args, vars: vars() });
    if (mode === 'hang') { hang(); return; }
    process.stderr.write('note: an update is available\n');
    const id = args[args.indexOf('--cloud') + 1];
    out(JSON.stringify(mode === 'refuse' ? { ok: false, session_id: id, error: 'Session is archived' } : { ok: true, session_id: id, url: 'https://claude.ai/code/' + id + '?from=cli' }) + '\n');
    bye(mode === 'refuse' ? 1 : 0);
  });
} else if (flag) cloudStart(flag === '--cloud' ? args[args.indexOf(flag) + 1] : flag.slice('--cloud='.length));
else { out('unknown\r\n'); bye(2); }
