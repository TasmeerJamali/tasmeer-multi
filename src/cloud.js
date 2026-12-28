// Claude Code cloud sessions, with Claude Code's own commands (Dec 24, 2026; proven with 2.1.357).
// The app holds no login and calls no web address itself: `claude` does, with the account in `env`.
//   start  `claude --cloud "<text>"` in an invisible terminal (it refuses a pipe); it may ask two things that are the user's to answer
//   send   `claude -p --cloud <id>`, the text on stdin (no model)
//   read   the smallest model presses RemoteTrigger; only the RAW tool result is taken, never the model's words
//   page   the same with list_events (Dec 29, 2026): a sixth of the tokens, long answers in full, only what is new since the last look
// Nothing is written to disk here, and neither the text nor a session's log ever goes to log().
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { killTree, killTreeSync, GROUP } = require('./kill-tree');

const WIN = process.platform === 'win32';
const WIN_MAX = 32000; // Windows cuts a command line at 32,767 characters
const UNIX_MAX = 120000; // Linux: one argument holds 128 KB at most
const ASK_CAP = 3600000; // the terminal's own last limit: the time limit here does not run while the person is being asked
const DOWN = '\x1b[B'; const ENTER = '\r'; const ESC = '\x1b';
const PS1 = path.join(__dirname, 'pty-win.ps1');

const SAID_NO = 'You said no, so no cloud session was started.';
const STOPPED = 'The app stopped this before it finished.';
const NO_CLI = 'Claude Code could not be started on this computer.';
const NO_ID = 'That is not a cloud session id or link.';
const READER = 'mcp__claude-code-remote__list_events'; const OTHERS = 'Agent,Artifact,AskUserQuestion,Bash,BashOutput,CronCreate,CronDelete,CronList,Edit,EnterPlanMode,EnterWorktree,ExitPlanMode,ExitWorktree,Glob,Grep,KillShell,LSP,ListAgents,ListMcpResourcesTool,McpTaskCheck,Monitor,NotebookEdit,PowerShell,PublishPlugin,PushNotification,Read,ReadMcpResourceDirTool,ReadMcpResourceTool,ReportFindings,SavePlugin,ScheduleWakeup,SendMessage,SendUserFile,ShareOnboardingGuide,Skill,StructuredOutput,Task,TaskCreate,TaskGet,TaskList,TaskOutput,TaskStop,TaskUpdate,TodoWrite,ToolSearch,WebFetch,WebSearch,Workflow,Write,RemoteTrigger';
const KNOWN = [ // matched without spaces and punctuation: cursor moves eat spaces in a terminal
  ['signin', /notloggedin|notsignedin|pleaserunlogin|pleaselogin|runclaude(auth)?login|invalidapikey|oauthtoken(has)?(expired|revoked)|authentication(error|failed|required|isrequired)|requiresaclaudeai|signinwithyourclaude/, 'Claude Code is not signed in for this account. Sign in, then try again.'],
  ['org', /(cloud|remote)sessions?(are|is|have been|hasbeen|havebeen)?(currently)?(disabled|turnedoff|switchedoff|notallowed|notenabled)|disabledbyyourorgani[sz]ation|organi[sz]ationspolicy/, 'Your organization has switched cloud sessions off.'],
  ['branch', /isnotongithub/, 'This branch is not on GitHub yet. Push it, then try again.'],
];

const plainTerminal = (text) => String(text || '')
  .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '')
  .replace(/\x1b\[(\d*)C/g, (_, n) => ' '.repeat(Math.min(Number(n) || 1, 200))) // "move right" stands for spaces
  .replace(/\x1b\[[0-9;]*[Hf]/g, '\n') // "go to row, column" starts another piece of the screen
  .replace(/\x1b\[\d*G/g, ' ')
  .replace(/\x1b\[[0-9;?<>=]*[ -/]*[@-~]/g, '')
  .replace(/\x1b[()][A-Z0-9]|\x1b[=>78]/g, '')
  .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const known = (s) => { const t = squash(s); const hit = KNOWN.find(([, re]) => re.test(t)); return hit ? { kind: hit[0], error: hit[2] } : null; };
const tail = (s) => String(s || '').split('\n').map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).slice(-8).join('\n').slice(-600);
const noQuery = (url) => String(url || '').split(/[?#]/)[0];

function sessionId(text) {
  const m = String(text || '').trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?claude\.ai\/code\/)?(?:session|cse)_([A-Za-z0-9]+)\/?(?:[?#]\S*)?$/);
  return m ? 'session_' + m[1] : '';
}

// The app may itself be running under Claude Code: its variables would make the child think it is a part of that session.
function cleanEnv(env, extra) {
  const out = { ...(env || process.env) };
  for (const k of Object.keys(out)) if (/^(CLAUDE_CODE_.*|CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT)$/i.test(k) && k.toUpperCase() !== 'CLAUDE_CONFIG_DIR') delete out[k];
  return Object.assign(out, extra);
}

// One argument of a Windows command line, as a .exe reads it back (the MSVC rules): backslashes count only before a quote.
const winArg = (a) => '"' + String(a).replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"';
const shWord = (a) => "'" + String(a).replace(/'/g, "'\\''") + "'";

// The terminal for this platform around [program, ...args], or { error }.
function terminal(argv, env) {
  if (WIN) {
    const line = argv.map(winArg).join(' ');
    if (line.length > WIN_MAX) return { error: 'This text is too long to start a cloud session on Windows (the limit is about 32,000 characters). Shorten it.' };
    // In a built app src/ sits inside app.asar, which PowerShell cannot open: the script then goes on the command line.
    const how = /app\.asar[\\/]/.test(PS1) ? ['-EncodedCommand', Buffer.from(fs.readFileSync(PS1, 'utf8'), 'utf16le').toString('base64')] : ['-File', PS1];
    // the full path: Windows would look for a bare "powershell.exe" in the project folder first
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return { file: ps, args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...how], env: { ...env, TM_PTY_CMD: line, TM_PTY_MS: String(ASK_CAP) } };
  }
  if (argv.some((a) => Buffer.byteLength(a) > UNIX_MAX)) return { error: 'This text is too long to start a cloud session. Shorten it.' };
  if (process.platform === 'darwin') return { file: 'script', args: ['-q', '/dev/null', ...argv], env };
  return { file: 'script', args: ['-qec', 'stty cols 220 rows 60 2>/dev/null; exec ' + argv.map(shWord).join(' '), '/dev/null'], env: { ...env, SHELL: '/bin/sh' } };
}

function createCloud({ exe, log = () => {} }) {
  const running = new Set(); // every child that has not ended: { stop() }
  const argvOf = () => { const e = exe(); return Array.isArray(e) ? e : [e]; };
  const say = (what) => { try { log('cloud ' + what); } catch { /* a log must not break the work */ } };

  // One child with a time limit that can be held. done -> { code, out, err, timedOut, stopped, failed }; kill(): it said what was wanted
  function launch(file, args, { env, cwd, input, ms, onOut }) {
    const r = { code: null, out: '', err: '', timedOut: false, stopped: false, failed: false };
    let child; let timer = null; let left = ms; let since = 0; let over = false; let finish; let entry = null;
    const done = new Promise((resolve) => { finish = () => { if (over) return; over = true; clearTimeout(timer); running.delete(entry); resolve(r); }; });
    try { child = spawn(file, args, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], ...GROUP }); } catch { r.failed = true; finish(); return { done, hold() {}, go() {}, type() {}, end() {}, kill() {} }; }
    // after a kill 'close' waits for the pipes: something left holding one must not hold the answer too
    const end = (sync) => { if (over) return; (sync ? killTreeSync : killTree)(child.pid); setTimeout(() => { child.stdout.destroy(); child.stderr.destroy(); finish(); }, 3000).unref(); };
    const go = () => { if (over || timer) return; since = Date.now(); timer = setTimeout(() => { r.timedOut = true; end(); }, Math.max(left, 0)); };
    const hold = () => { if (!timer) return; clearTimeout(timer); timer = null; left -= Date.now() - since; };
    entry = { stop() { r.stopped = true; end(true); finish(); } }; running.add(entry);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { r.out = (r.out + d).slice(-4000000); if (onOut) onOut(r.out); });
    child.stderr.on('data', (d) => { r.err = (r.err + d).slice(-100000); });
    child.stdin.on('error', () => {});
    child.on('error', () => { r.failed = true; finish(); });
    child.on('close', (code) => { r.code = code; finish(); });
    if (input !== undefined) child.stdin.end(input);
    go();
    return { done, hold, go, end, kill: () => { if (!over) child.kill(); }, type: (s) => { if (!over && child.stdin.writable) child.stdin.write(s); } };
  }

  // name, model, effort: as the chat has them. upload: send the folder as it is (its unsaved changes too) instead of letting the cloud fetch it from GitHub.
  async function start({ env, cwd, text, ask, name = '', model = '', effort = '', upload = false, ms = 90000 } = {}) {
    text = String(text || '').replace(/\0/g, '');
    if (!text.trim()) return { error: 'Write what the cloud session should do first.', detail: '' };
    const folder = path.resolve(cwd || process.cwd());
    // a text that begins with a dash would be read as another option
    const how = [...(model ? ['--model', String(model)] : []), ...(effort ? ['--effort', String(effort)] : []), ...(name ? ['-n', String(name).replace(/\s+/g, ' ').trim().replace(/^-+/, '').slice(0, 120)] : [])];
    const t = terminal([...argvOf(), ...how, ...(text.startsWith('-') ? ['--cloud=' + text] : ['--cloud', text])], cleanEnv(env, upload ? { CCR_FORCE_BUNDLE: '1' } : {}));
    if (t.error) return { error: t.error, detail: '' };
    let saidNo = false; let asking = false; let from = 0; const asked = new Set(); let p = null;
    const QUESTIONS = { trust: /trustthisfolder|doyoutrust|itrustthis|oneyoutrust/, upload: /uploadthisrepo|upload[a-z]{0,40}toanthropic/ };
    const answer = async (kind) => {
      asking = true; asked.add(kind); p.hold(); say('start: asking about ' + kind);
      let yes = false; try { yes = (await ask(kind, { folder })) === true; } catch { /* no answer is a no */ }
      from = seen.length; // what was on the screen for this question does not count for the next one
      saidNo = !yes;
      // a moment first: a dialog that is drawn may not be listening yet
      if (yes) { setTimeout(() => p.type(DOWN), 300); setTimeout(() => { p.type(ENTER); asking = false; look(); }, 700); }
      else { setTimeout(() => p.type(ESC), 300); setTimeout(() => p.end(), 1200); }
      p.go();
    };
    let seen = '';
    const look = (out) => {
      if (out !== undefined) seen = out;
      if (asking || saidNo || !p) return;
      const screen = squash(plainTerminal(seen.slice(from)));
      if (screen.includes('createdcloudsession')) return; // the title repeats the user's own words
      for (const kind of ['trust', 'upload']) {
        const m = !asked.has(kind) && screen.match(QUESTIONS[kind]);
        if (m && screen.indexOf('cancel', m.index) >= 0) { answer(kind); return; } // "Esc to cancel": the whole dialog is there
      }
    };
    p = launch(t.file, t.args, { env: t.env, cwd: folder, ms, onOut: look });
    const r = await p.done;
    const screen = plainTerminal(r.out);
    const fail = (kind, error) => { say('start: failed (' + kind + ')'); return { error, detail: tail(screen + '\n' + plainTerminal(r.err)) }; };
    if (saidNo) return fail('said no', SAID_NO);
    // Once it is printed the session exists, however the program ended: saying "failed" would make a second one.
    const at = screen.lastIndexOf('Created cloud session:');
    if (at >= 0) {
      const made = screen.slice(at); const url = made.match(/View:\s*(https:\/\/claude\.ai\/code\/(?:session|cse)_[A-Za-z0-9]+)/);
      const id = sessionId(url ? url[1] : (made.match(/--teleport\s+((?:session|cse)_[A-Za-z0-9]+)/) || [])[1]);
      if (id) { say('start: ' + id); return { id, url: url ? url[1] : 'https://claude.ai/code/' + id, title: made.split('\n')[0].slice('Created cloud session:'.length).trim() }; }
    }
    if (r.stopped) return fail('stopped', STOPPED);
    if (r.failed) return fail('not started', NO_CLI);
    const k = known(screen + r.err); if (k) return fail(k.kind, k.error);
    if (r.timedOut) return fail('time', 'Claude Code took too long to start the cloud session.');
    return fail('exit ' + r.code, 'Claude Code could not start the cloud session.');
  }

  async function send({ env, id, text, ms = 30000 } = {}) {
    const sid = sessionId(id); if (!sid) return { error: NO_ID, detail: '' };
    if (!String(text || '').trim()) return { error: 'Write a message first.', detail: '' };
    const [file, ...pre] = argvOf();
    const r = await launch(file, [...pre, '-p', '--cloud', sid, '--output-format', 'json'], { env: cleanEnv(env), cwd: os.tmpdir(), input: String(text), ms }).done;
    let j = null; for (const l of r.out.split('\n')) { try { const x = JSON.parse(l); if (x && typeof x.ok === 'boolean') j = x; } catch { /* a note */ } }
    if (j && j.ok) { say('send: ' + sid + ' ok'); return { ok: true, url: noQuery(j.url) || 'https://claude.ai/code/' + sid }; }
    const words = String((j && j.error) || '') + '\n' + r.err + (j ? '' : '\n' + r.out);
    const k = known(words);
    const error = r.stopped ? STOPPED : r.failed ? NO_CLI : k ? k.error
      : r.timedOut ? 'Claude Code took too long to send the message. Look at the session before you send it again.'
        : 'The cloud session did not take the message.';
    say('send: ' + sid + ' failed');
    return { error, detail: tail(words) };
  }

  async function read({ env, id, ms = 45000 } = {}) {
    const sid = sessionId(id); if (!sid) return { error: NO_ID, detail: '' };
    const [file, ...pre] = argvOf();
    const args = [...pre, '-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--model', 'haiku', '--effort', 'low', '--tools', 'RemoteTrigger', '--allowedTools', 'RemoteTrigger', '--strict-mcp-config',
      '--system-prompt', 'Call the one tool as told, then reply ok.', '--setting-sources', '', '--disable-slash-commands'];
    const r = await launch(file, args, { env: cleanEnv(env, { ENABLE_TOOL_SEARCH: 'false' }), cwd: os.tmpdir(), input: `Call RemoteTrigger with action "get_run_log" and session_id "${sid}".`, ms }).done;
    const good = []; const bad = []; let ended = '';
    for (const l of r.out.split('\n')) {
      let j; try { j = JSON.parse(l); } catch { continue; }
      if (j && j.type === 'user' && j.message && Array.isArray(j.message.content)) {
        for (const x of j.message.content) {
          if (!x || x.type !== 'tool_result') continue;
          const s = typeof x.content === 'string' ? x.content : (Array.isArray(x.content) ? x.content.map((y) => (y && y.text) || '').filter(Boolean).join('\n') : '');
          if (s.trim()) (x.is_error || /^HTTP [45]\d\d/.test(s) ? bad : good).push(s);
        }
      } else if (j && j.type === 'result' && j.is_error) ended = String(j.result || j.subtype || '');
    }
    // the log is all that is wanted: what the model did after fetching it does not matter
    if (good.length) return { raw: good.join('\n') };
    const words = [...bad, ended, r.err].filter(Boolean).join('\n');
    const k = known(ended + '\n' + r.err);
    const error = r.stopped ? STOPPED : r.failed ? NO_CLI : k ? k.error
      : r.timedOut ? 'Claude Code took too long to read the cloud session.'
        : 'The cloud session could not be read.';
    say('read: ' + sid + ' failed');
    return { error, detail: tail(words) };
  }

  // One page of what a session wrote, in its own words and in full: { rows, more, first, last } (rowsOf below) or { error, detail }. after: only
  // what came after that event id; before: what came before it; neither: the newest. The reader is a tool Claude Code has built in, so a model has to press it: the smallest one, with nothing else
  // to load or to read, ended the moment the raw answer is there (2.5 s and about 2,700 tokens; tried with 2.1.358). --tools and
  // --strict-mcp-config would hide the tool: so everything else is taken away by name. One that is new in a later version costs a few tokens.
  async function page({ env, id, after = '', before = '', limit = 40, ms = 45000 } = {}) {
    const sid = sessionId(id); if (!sid) return { error: NO_ID, detail: '' };
    const [file, ...pre] = argvOf(); let good = null; const bad = []; let ended = ''; let seen = 0; let p = null;
    const args = [...pre, '-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--model', 'haiku', '--effort', 'low', '--allowedTools', READER, '--disallowedTools', OTHERS,
      '--system-prompt', 'Call the one tool you are told to call, once, with exactly the given input. Say nothing.', '--setting-sources', '', '--disable-slash-commands'];
    const look = (out) => { // whole lines only: the last one may still be on its way
      for (let i; good === null && (i = out.indexOf('\n', seen)) >= 0; seen = i + 1) {
        let j; try { j = JSON.parse(out.slice(seen, i)); } catch { continue; }
        for (const x of (j && j.type === 'user' && j.message && Array.isArray(j.message.content) ? j.message.content : [])) {
          if (!x || x.type !== 'tool_result') continue; const s = typeof x.content === 'string' ? x.content : (Array.isArray(x.content) ? x.content.map((y) => (y && y.text) || '').filter(Boolean).join('\n') : '');
          if (x.is_error || !/^\[/m.test(s)) { if (s.trim()) bad.push(s); } else good = s;
        }
        if (j && j.type === 'result' && j.is_error) ended = String(j.result || j.subtype || '');
      }
      if (good !== null && p) p.kill();
    };
    p = launch(file, args, { env: cleanEnv(env, { ENABLE_TOOL_SEARCH: 'false' }), cwd: os.tmpdir(), input: `Call ${READER} with session_id "${sid}" and limit ${Math.max(1, Math.min(100, Number(limit) || 40))}${/^[\w-]+$/.test(after) ? ` and after_id "${after}"` : /^[\w-]+$/.test(before) ? ` and before_id "${before}"` : ''}.`, ms, onOut: look });
    const r = await p.done; look(r.out + '\n'); if (good !== null) return rowsOf(good);
    const words = [...bad, ended, r.err].filter(Boolean).join('\n'); const k = known(ended + '\n' + r.err);
    const error = r.stopped ? STOPPED : r.failed ? NO_CLI : k ? k.error : r.timedOut ? 'Claude Code took too long to read the cloud session.' : 'The cloud session could not be read.';
    say('page: ' + sid + ' failed'); return { error, detail: tail(words) };
  }

  const stop = () => { for (const c of [...running]) c.stop(); };
  return { start, send, read, page, stop };
}

// What list_events answers, as rows: { who, name, text, at, cut }. who: user | assistant | tool (name: which) | result (what a tool gave back) |
// end (the turn is over) | failed (it was stopped, or it broke) | either (a cut row that may be a tool's result or a message) | other. The lines
// of a text are indented, so nothing written in a session can pass for a row. at: to the minute; 0 when the row has no time. cut: only the start.
const ROW = /^\[(.+?)(?: (\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC)?(, start only)?\]$/; const FOOT = /^\[(no )?more pages(?: \S+ first (\S+) \S+ last (\S+))?\]$/;
const WHO = { 'message to Claude': 'user', Claude: 'assistant', 'tool output': 'result', 'turn ended': 'end', 'the turn was stopped or failed': 'failed', 'tool output or message to Claude': 'either', 'Claude or its tool call': 'assistant' };
function rowsOf(raw) {
  const out = { rows: [], more: false, first: '', last: '' }; let cur = null;
  for (const line of String(raw || '').split(/\r?\n/)) {
    if (line[0] !== '[') { if (cur && (line === '' || line.startsWith('  '))) cur.text += '\n' + line.slice(2); else if (line) cur = null; continue; }
    cur = null; const f = FOOT.exec(line); if (f) { out.more = !f[1]; out.first = f[2] || ''; out.last = f[3] || ''; continue; }
    const m = ROW.exec(line); if (!m || line === '[no messages on this page]') continue; const call = /^Claude calls (.+)$/.exec(m[1]);
    cur = { who: call ? 'tool' : WHO[m[1]] || 'other', ...(call ? { name: call[1] } : {}), text: '', at: m[2] ? Date.parse(`${m[2]}T${m[3]}:00Z`) : 0, ...(m[4] ? { cut: true } : {}) }; out.rows.push(cur);
  }
  for (const r of out.rows) { r.text = r.text.replace(/^\n/, '').replace(/\s+$/, ''); if (r.who === 'assistant' && r.cut && /^\{\s*"/.test(r.text)) { r.who = 'tool'; r.name = 'Step'; } } // a cut row does not say which of the two it is
  return out;
}

// The run log as get_run_log gives it: a few header lines, then `[time] kind: text`, one line an event. It cuts long texts
// (an answer after about 2,000 characters, a result line after about 1,000) and says so at the end: `… [+2935 chars]`.
const EVENT = /^\[(\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:?\d\d)?)\] ([A-Za-z_]+)(\[[a-z_]+\])?(?: ([^\s:][^:]*(?::[^\s:]+)*))?:(?: |$)(.*)$/;
const CUT = /\s*… \[\+(\d+) chars\]\s*$/;
const WORK = new Set(['user', 'assistant', 'tool_use', 'tool_result', 'init']); // env notes after a result are not work

// turns: how many turns the log shows (the open one too). startedAt, lastAt and steps: of the newest turn.
function parseLog(raw) {
  const events = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const m = line.match(EVENT);
    if (m) events.push({ at: m[1], who: m[2], text: m[4] ? m[4] + ': ' + m[5] : m[5] });
    else if (events.length) events[events.length - 1].text += '\n' + line; // a message over several lines
  }
  for (const e of events) {
    e.text = e.text.replace(/\n+$/, '');
    const c = e.text.match(CUT); if (c) { e.text = e.text.slice(0, c.index); e.cut = true; e.missing = Number(c[1]); }
  }
  const turns = []; let open = [];
  for (const e of events) {
    open.push(e);
    if (e.who === 'result') { turns.push(open); open = []; }
  }
  if (open.some((e) => WORK.has(e.who))) turns.push(open);
  const newest = turns[turns.length - 1] || open;
  const result = newest.length && newest[newest.length - 1].who === 'result' ? newest[newest.length - 1] : null;
  let state = 'working'; let error = ''; let ending = '';
  if (result) {
    const head = result.text.split(' \u2014 ')[0]; ending = result.text.slice(head.length + 3); // the log puts a long dash before the answer
    const flag = head.match(/is_error=(\w+)/);
    state = (flag ? flag[1] === 'true' : !/^success\b/.test(head)) ? 'failed' : 'idle';
    if (state === 'failed') error = ending || head.split(' ')[0];
  }
  // the assistant's own line is cut later than the result line's copy of it
  const said = [...newest].reverse().find((e) => e.who === 'assistant') || (state === 'idle' && ending ? { text: ending, cut: result.cut, missing: result.missing } : null);
  const first = newest.find((e) => WORK.has(e.who)) || newest[0];
  const out = { state, reply: said ? said.text : '', error, turns: turns.length, steps: newest.filter((e) => e.who === 'tool_use').length,
    startedAt: first ? first.at : '', lastAt: events.length ? events[events.length - 1].at : '', events };
  if (said && said.cut) { out.cut = true; out.missing = said.missing; }
  return out;
}

module.exports = { createCloud, parseLog, sessionId, plainTerminal, rowsOf };
