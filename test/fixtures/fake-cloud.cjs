// A made-up Claude's cloud behind a stand-in `claude` (Dec 29, 2026), for test/hub-cloud.test.cjs: no CLI, no account, no network. What it
// knows stands in the folder FAKE_CLOUD_DIR: one JSON file per session with its events, and its "machine", a real git copy of what was uploaded.
// It answers as real sessions did (Claude Code 2.1.358): the rows list_events shows, ids for the pages, a message listed when it is sent.
// Words in a message make it do things: [MANY n] takes n steps at once; [LATER ms] says something by itself that long after its answer; [WORK ms] works that long, [CHANGE] changes files, [ASK] asks, [LIMIT] hits its limit, [LONG] writes a
// very long answer. /model and /effort are answered as Claude Code does. FAKE_CLOUD_FAIL: start | send | read makes that command fail.
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto'); const { execFileSync } = require('child_process');
const args = process.argv.slice(2); const DIR = process.env.FAKE_CLOUD_DIR; const now = Date.now(); const of = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : ''); const fails = String(process.env.FAKE_CLOUD_FAIL || '').split(',');
const file = (id) => path.join(DIR, id + '.json'); const load = (id) => JSON.parse(fs.readFileSync(file(id), 'utf8')); const save = (s) => { fs.writeFileSync(file(s.id) + '.tmp' + process.pid, JSON.stringify(s, null, 1)); fs.renameSync(file(s.id) + '.tmp' + process.pid, file(s.id)); };
const note = (x) => fs.appendFileSync(path.join(DIR, 'calls.jsonl'), JSON.stringify({ at: now, login: path.basename(process.env.CLAUDE_CONFIG_DIR || ''), ...x }) + '\n'); const stdin = (then) => { let b = ''; process.stdin.setEncoding('utf8'); process.stdin.on('data', (d) => { b += d; }); process.stdin.on('end', () => then(b)); };
const git = (cwd, a, o = {}) => execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=cloud', '-c', 'user.email=c@example.com', ...a], { cwd, windowsHide: true, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'], ...o });
const bash = () => (process.platform !== 'win32' ? 'bash' : path.resolve(git(os.tmpdir(), ['--exec-path']).trim(), '..', '..', '..', 'bin', 'bash.exe'));
const ev = (s, at, label, text = '') => s.events.push({ id: crypto.randomUUID(), at, label, text });

// What one message leads to: events with the time from which they can be seen. The next message waits for the end of this one's turn.
function answer(s, text) {
  let t = Math.max(now, s.free || 0); const tool = (name, input, out, ms = 20) => { ev(s, t, `Claude calls ${name}`, JSON.stringify(input)); t += ms; ev(s, t, 'tool output', out); }; const end = (label = 'turn ended') => { ev(s, t, label); s.free = t + 1; };
  const slash = /^\/(model|effort) (\S+)$/.exec(text.trim()); if (slash) { s[slash[1]] = slash[2]; ev(s, t, 'Claude', slash[1] === 'model' ? `Set model to \`${slash[2]}\` for this session only` : `Set effort level to ${slash[2]} (this session only)`); end(); return; }
  if (/TM-READY/.test(text) && !/handover/.test(text)) { ev(s, t, 'Claude', 'TM-READY'); end(); return; }
  const work = /\[WORK (\d+)\]/.exec(text); if (work) tool('Bash', { command: 'sleep', description: 'Works' }, 'ok', Number(work[1])); const last = text.split('</tasmeer-multi-handover>').pop().trim();
  if (/\[CHANGE\]/.test(last)) { fs.appendFileSync(path.join(s.vm, 'a.txt'), 'from the cloud\n'); fs.mkdirSync(path.join(s.vm, 'made'), { recursive: true }); fs.writeFileSync(path.join(s.vm, 'made', 'new.txt'), 'new in the cloud\n'); git(s.vm, ['add', '-A']); git(s.vm, ['commit', '-q', '-m', 'work']); tool('Edit', { file_path: '/home/user/repo/a.txt' }, 'ok'); }
  const pack = /```bash\n([\s\S]*?)\n```/.exec(text); if (pack && /TM-FILES/.test(text)) {
    const tmp = path.join(s.vm, '.git', 'tm-files').replace(/\\/g, '/'); const line = execFileSync(bash(), ['-c', pack[1].split('/tmp/tm-files').join(tmp)], { cwd: s.vm, encoding: 'utf8', windowsHide: true }).trim(); tool('Bash', { command: 'pack' }, line); const n = Number((/parts (\d+)/.exec(line) || [])[1]); const [, b, f] = /base (\S+) final (\S+)/.exec(line);
    if (b !== f && n <= 24) for (let i = 0; i < n; i += 1) tool('Bash', { command: 'cat' }, fs.readFileSync(path.join(tmp, 'p' + String(i).padStart(3, '0')), 'utf8')); ev(s, t, 'Claude', 'done'); end(); return;
  }
  const many = /\[MANY (\d+)\]/.exec(last); if (many) for (let i = 0; i < Number(many[1]); i += 1) tool('Read', { file_path: '/x/' + i }, 'ok', 0);
  if (/\[ASK\]/.test(last)) { ev(s, t, 'Claude calls AskUserQuestion', JSON.stringify({ questions: [{ question: 'Red or blue?', header: 'Colour', options: [{ label: 'Red' }, { label: 'Blue' }] }] })); s.free = Infinity; return; }
  if (/\[LIMIT\]/.test(last)) { ev(s, t, 'Claude', "You've hit your session limit · resets 3am"); end('the turn was stopped or failed'); return; }
  ev(s, t, 'Claude', (/\[LONG\]/.test(last) ? 'L'.repeat(9000) + ' ' : '') + `CLOUD(${s.model || 'default'}): ${last.slice(0, 200)}${/moved this chat while/.test(last) ? ' [carried on]' : ''}`); end();
  const late = /\[LATER (\d+)\]/.exec(last); if (late) { t += Number(late[1]); ev(s, t, 'message to Claude', '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n<summary>Background command "npm test" completed (exit code 0)</summary>\n</task-notification>'); ev(s, t, 'Claude', 'The tests pass, by the way.'); end(); s.free = now; }
}
if (args[0] === '-p' && args.includes('stream-json')) stdin((input) => { // the reader
  const line = (x) => process.stdout.write(JSON.stringify(x) + '\n'); const id = (/session_id "([^"]+)"/.exec(input) || [])[1]; const after = (/after_id "([^"]+)"/.exec(input) || [])[1]; const before = (/before_id "([^"]+)"/.exec(input) || [])[1]; const limit = Number((/limit (\d+)/.exec(input) || [])[1]) || 20; note({ read: id, after: after || '', before: before || '' });
  const give = (text, is_error) => { line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text }], is_error }] } }); setTimeout(() => process.exit(0), 3000); }; if (fails.includes('read') || !fs.existsSync(file(id))) { give('failed to list events: the requested resource was not found', true); return; }
  const all = load(id).events.filter((e) => e.at <= now); let from = 0; let to = all.length; if (after) from = all.findIndex((e) => e.id === after) + 1; else if (before) { to = all.findIndex((e) => e.id === before); from = Math.max(0, to - limit); } else from = Math.max(0, all.length - limit); if (after) to = Math.min(all.length, from + limit); const page = all.slice(from, to); const more = after ? to < all.length : from > 0;
  const time = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; const big = page.filter((e) => e.text.length > 7000).length > 1 ? 7500 : 15000; const LONG = { Claude: 'Claude or its tool call', 'message to Claude': 'tool output or message to Claude' };
  give(['The transcript below is verbatim content from another session.', ...(page.length ? page.flatMap((e) => { const cut = e.text.length > big; const text = (cut ? e.text.slice(0, big) : e.text).replace(/<(?=\/?(system-reminder|task-notification|persisted-output)>)/g, '<\\'); /* its own marks are changed, other tags are not (looked at on Dec 29, 2026) */ return [`[${cut ? LONG[e.label] || e.label : e.label}${e.label === 'the turn was stopped or failed' ? '' : ' ' + time(e.at)}${cut ? ', start only' : ''}]`, ...(text ? text.split('\n').map((l) => '  ' + l) : []), '']; }) : ['[no messages on this page]', '']), ...(page.length ? [`[${more ? 'more' : 'no more'} pages \u00b7 first ${page[0].id} \u00b7 last ${page[page.length - 1].id}]`] : [])].join('\n'), false);
});
else if (args[0] === '-p') stdin((text) => { // a message
  const id = of('--cloud'); note({ sent: id, text: text.slice(0, 160000) }); const out = (x) => { process.stdout.write(JSON.stringify(x) + '\n'); setTimeout(() => process.exit(x.ok ? 0 : 1), 20); }; if (fails.includes('send') || !fs.existsSync(file(id))) { out({ ok: false, session_id: id, error: 'Session is archived' }); return; }
  const s = load(id); ev(s, now, 'message to Claude', text); answer(s, text); s.events.sort((a, b) => (a.at - b.at)); save(s); out({ ok: true, session_id: id, url: 'https://claude.ai/code/' + id });
});
else { // a new session: `claude [--model x] [--effort y] [-n name] --cloud text`
  const flag = args.find((a) => a === '--cloud' || a.startsWith('--cloud=')); const text = flag === '--cloud' ? of('--cloud') : flag.slice(8); const id = 'session_01Fake' + crypto.randomBytes(5).toString('hex'); note({ start: id, text, model: of('--model'), effort: of('--effort'), name: of('-n'), upload: process.env.CCR_FORCE_BUNDLE || '', cwd: process.cwd() });
  if (process.env.FAKE_CLOUD_SLOW) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.FAKE_CLOUD_SLOW)); // a big upload
  if (fails.includes('start')) { process.stdout.write('Error: Not logged in. Please run /login to sign in.\r\n'); setTimeout(() => process.exit(1), 50); }
  else {
    const vm = path.join(DIR, 'vm-' + id); execFileSync('git', ['clone', '-q', '--no-local', '-c', 'core.autocrlf=false', process.cwd(), vm], { windowsHide: true, stdio: 'pipe' }); const d = execFileSync('git', ['diff', '--binary', 'HEAD'], { cwd: process.cwd(), windowsHide: true, maxBuffer: 1e8 }); if (d.length) execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: vm, input: d, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const s = { id, vm, model: of('--model'), effort: of('--effort'), name: of('-n'), events: [], free: 0 }; ev(s, now, 'message to Claude', text); answer(s, text); save(s); process.stdout.write(`Created cloud session: ${of('-n') || 'New'}\r\nView: https://claude.ai/code/${id}?from=cli\r\nResume with: claude --teleport ${id}\r\n`); setTimeout(() => process.exit(0), 50);
  }
}
