// Runs Claude Code and Codex for one chat, under whichever account is picked.
// The idea (same as Orca): every account has its own login folder, but all accounts share
// ONE chat history folder. So a chat started on account A can be resumed on account B.
//   Claude Code: CLAUDE_CONFIG_DIR=<account dir>; <account dir>/projects -> ~/.claude/projects
//   Codex:       CODEX_HOME=<account dir>;        <account dir>/sessions -> ~/.codex/sessions
// The "Main" account of each engine is your normal login (~/.claude, ~/.codex), untouched.
const { spawn, execFile } = require('child_process');
const { killTree, endChild, GROUP } = require('./kill-tree');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { BROWSER_TOOL_NAMES } = require('./browsers/schema');
const byok = require('./byok'); // key accounts: the person's own API key, any model (Dec 5, 2026)
const notesLib = require('./notes'); // the shared notes every run is given (Dec 18, 2026)
const codexlive = require('./codexlive'); // a GPT turn that can be joined (Dec 31, 2026)
const resets = require('./resets'); // limit resets: what each service says an account holds (Dec 8, 2026)
const modelLists = require('./models'); // each Claude login's models, from Claude Code itself (Dec 22, 2026)
// A key account whose model is not the maker's own (OpenRouter, a compatible service): Claude or OpenAI effort levels
// mean nothing there, and a thinking setting it does not know could fail the request.
const foreignModel = (acct) => !!(acct.byok && acct.byok.provider !== 'anthropic' && acct.byok.provider !== 'openai');

const HOME = os.homedir();
const MAIN = { claude: path.join(HOME, '.claude'), codex: path.join(HOME, '.codex') };

// Folders shared from the main login into every extra account (history, skills, plugins...).
const SHARED_DIRS = {
  claude: ['projects', 'skills', 'agents', 'commands', 'plugins', 'todos', 'file-history', 'shell-snapshots', 'session-env', 'hooks', 'output-styles'],
  codex: ['sessions', 'archived_sessions', 'skills', 'prompts', 'memories', 'rules'],
};
// Files kept in step with the main login (hard links, re-made before each run if an editor replaced them).
const SHARED_FILES = {
  claude: ['settings.json', 'CLAUDE.md', 'keybindings.json'],
  codex: ['config.toml', 'AGENTS.md'],
};
// The login itself. Never shared, never copied.
const LOGIN_FILE = { claude: '.credentials.json', codex: 'auth.json' };
const SAFE_ID = /^[A-Za-z0-9-]{1,80}$/; // a session id or entry uuid that goes on a command line (runs start through a shell)

function accountDir(root, acct) {
  return acct.main ? MAIN[acct.engine] : path.join(root, 'accounts', acct.engine, acct.id);
}

function prepare(root, acct) {
  if (acct.engine === 'antigravity') return; // Antigravity keeps its own login inside the Antigravity app
  if (acct.main) return;
  const dir = accountDir(root, acct);
  fs.mkdirSync(dir, { recursive: true });
  const main = MAIN[acct.engine];
  for (const d of SHARED_DIRS[acct.engine]) {
    const src = path.join(main, d);
    const dst = path.join(dir, d);
    if (!fs.existsSync(src)) fs.mkdirSync(src, { recursive: true });
    let ok = false;
    try { ok = fs.realpathSync(dst) === fs.realpathSync(src); } catch { /* missing */ }
    if (!ok) {
      try { fs.rmSync(dst, { recursive: false, force: true }); } catch { /* ignore */ }
      try { fs.symlinkSync(src, dst, 'junction'); } catch (e) { console.error('junction failed', dst, e.message); }
    }
  }
  for (const f of SHARED_FILES[acct.engine]) {
    if (acct.byok && acct.engine === 'claude' && f === 'settings.json') continue; // a key account gets its own copy (keySettings)
    const src = path.join(main, f);
    const dst = path.join(dir, f);
    if (!fs.existsSync(src)) continue;
    try {
      const a = fs.statSync(src); const b = fs.existsSync(dst) ? fs.statSync(dst) : null;
      if (!b || a.ino !== b.ino) { try { fs.unlinkSync(dst); } catch { /* none */ } fs.linkSync(src, dst); }
    } catch { try { fs.copyFileSync(src, dst); } catch { /* ignore */ } }
  }
  if (acct.byok && acct.engine === 'claude') keySettings(dir);
  if (acct.engine === 'claude') syncClaudeJson(dir);
}

// A Claude key account's settings.json (review, Dec 5, 2026): the main login's, without anything that picks the service,
// the key or the model. Claude Code puts settings.json's "env" above the environment it is started with (tested that
// day with Claude Code 2.1.331: a request meant for service A went to the B named in settings.json), so a shared main
// settings.json could have sent a key account, with its key, elsewhere. Rewritten on every run; never written through
// a link to the main file (an old link is removed first).
const PICKS_SERVICE = /^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_SUBAGENT_MODEL$|AWS_|GOOGLE_|VERTEX_|CLOUD_ML_)/;
function keySettings(dir) {
  let s = {}; try { s = JSON.parse(fs.readFileSync(path.join(MAIN.claude, 'settings.json'), 'utf8')) || {}; } catch { /* none or unreadable */ }
  for (const k of ['apiKeyHelper', 'model', 'forceLoginMethod', 'awsAuthRefresh', 'awsCredentialExport']) delete s[k];
  if (s.env && typeof s.env === 'object') { for (const k of Object.keys(s.env)) if (PICKS_SERVICE.test(k)) delete s.env[k]; }
  const dst = path.join(dir, 'settings.json');
  try { fs.unlinkSync(dst); } catch { /* none yet */ }
  fs.writeFileSync(dst, JSON.stringify(s, null, 2));
}

// ~/.claude.json holds your MCP servers. Give each extra account the same servers, keep its own sign-in data.
function syncClaudeJson(dir) {
  const mainFile = path.join(HOME, '.claude.json');
  const acctFile = path.join(dir, '.claude.json');
  let main = {}; let mine = {};
  try { main = JSON.parse(fs.readFileSync(mainFile, 'utf8')); } catch { return; }
  try { mine = JSON.parse(fs.readFileSync(acctFile, 'utf8')); } catch { /* new */ }
  const next = { ...mine, mcpServers: main.mcpServers || {}, hasCompletedOnboarding: true };
  if (JSON.stringify(next) === JSON.stringify(mine)) return;
  fs.writeFileSync(acctFile + '.tmp', JSON.stringify(next, null, 2));
  fs.renameSync(acctFile + '.tmp', acctFile);
}

function isSignedIn(root, acct) {
  if (acct.byok) return byok.ready(accountDir(root, acct), acct.byok); // its key is saved (none needed on this computer)
  if (acct.engine === 'antigravity') return require('./agy').installed();
  // A main account on Windows is this PC's own login (as before). Elsewhere (a server) it counts only once its
  // login file exists: a fresh server has none until someone signs in.
  if (acct.main && process.platform === 'win32') return true;
  return fs.existsSync(path.join(accountDir(root, acct), LOGIN_FILE[acct.engine]));
}

function envFor(root, acct) {
  const env = { ...process.env };
  // Start every run clean: drop anything inherited from whatever launched this app (another Claude Code,
  // the Claude desktop app, Orca). Those carry ITS account, proxy URL and session markers, which would
  // override the account picked here (wrong billing, 'not logged in', Chrome account mismatch).
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|ORCA_)/i.test(k) || k === 'CODEX_HOME') delete env[k];
  if (acct.engine === 'claude') {
    if (acct.main) delete env.CLAUDE_CONFIG_DIR; else env.CLAUDE_CONFIG_DIR = accountDir(root, acct);
  } else if (acct.main) { delete env.CODEX_HOME; } else { env.CODEX_HOME = accountDir(root, acct); }
  // A key account: its key (read from its own folder) and its service, in the environment only (src/byok.js)
  if (acct.byok) Object.assign(env, byok.env(acct.byok, byok.readKey(accountDir(root, acct))));
  return env;
}

// Opens a normal console window where you sign this account in. Your password never passes through the app.
function openSignIn(root, acct) {
  prepare(root, acct);
  const dir = accountDir(root, acct);
  const varName = acct.engine === 'claude' ? 'CLAUDE_CONFIG_DIR' : 'CODEX_HOME';
  const cmd = acct.engine === 'claude' ? 'claude auth login' : 'codex login';
  const title = `Sign in: ${acct.name}`;
  const line = `title ${title} && set "${varName}=${dir}" && echo Sign in to the account you want for "${acct.name}". Close this window when you are done. && ${cmd}`;
  spawn('cmd.exe', ['/c', 'start', '""', 'cmd.exe', '/k', line], { detached: true, stdio: 'ignore', windowsHide: false, env: envFor(root, acct) }).unref();
}

// Claude "Ask only" = default mode: in -p anything needing approval (edits, commands) is refused.
// Not plan mode: plan mode swaps in its own model and ignores the one you picked.
const MODES = {
  claude: { ask: ['--permission-mode', 'default'], edit: ['--permission-mode', 'acceptEdits'], full: ['--permission-mode', 'bypassPermissions'] },
  // -c sandbox_mode works for both a new run and "exec resume" (resume does not take -s).
  codex: { ask: ['-c', 'sandbox_mode="read-only"'], edit: ['-c', 'sandbox_mode="workspace-write"'], full: ['--dangerously-bypass-approvals-and-sandbox'] },
};

// ---------- the two-way channel (Claude Code) ----------
// A Claude run keeps stdin open as a stream of JSON messages (--input-format stream-json) and lets this
// app answer Claude Code's own prompts (--permission-prompt-tool stdio). AskUserQuestion, permission
// prompts in the Edit and Ask modes, and plan approvals arrive as control requests and go back as
// control responses. Without it Claude could not ask anything here: AskUserQuestion was not even in
// the run's tool list (tested Nov 24, 2026, Claude Code 2.1.331: plain -p fell back to text; this
// channel asked "Which color do you prefer?", took "Blue" back and went on with it).
const unattendedRules = require('./unattended'); // the never-allow list for unattended runs (Dec 18, 2026)
const MCP_SCRIPT = path.join(__dirname, 'mcp', 'tm-tools.cjs');
const RUN_NOTE = path.join(__dirname, 'mcp', 'run-note.txt'); // tells Claude what differs from the Claude app
// The app's own tools (send_user_file, and the chat-to-chat tools), started by Claude Code as an MCP
// server. A run that may talk to other chats gets its own config file with the address of the app's
// local bridge and a key that only this run knows; main.js deletes the file when the run ends.
function mcpConfigFile(bridge) {
  const env = { ELECTRON_RUN_AS_NODE: '1' };
  if (bridge && bridge.port && bridge.token) { env.TM_BRIDGE_PORT = String(bridge.port); env.TM_BRIDGE_TOKEN = String(bridge.token); }
  if (bridge && bridge.browsers) { env.TM_BROWSERS = '1'; env.TM_ENGINE = 'claude'; } // this run may use the plugged-in browsers
  if (bridge && bridge.project) env.TM_PROJECT = bridge.project; // 'lead' or 'worker' of a project: its tools (Dec 24, 2026)
  const f = bridge && bridge.file ? bridge.file : path.join(__dirname, 'mcp', 'tm-mcp.json');
  const want = JSON.stringify({ mcpServers: { tasmeer_multi: { type: 'stdio', command: process.execPath, args: [MCP_SCRIPT], env } } }, null, 2);
  let have = ''; try { have = fs.readFileSync(f, 'utf8'); } catch { /* first run */ }
  // the file holds this run's key to the app's bridge: for its owner only (a shared server's other users must not read it; Dec 18, 2026 audit)
  if (have !== want) { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(f, want, { mode: 0o600 }); try { fs.chmodSync(f, 0o600); } catch { /* Windows */ } }
  return f;
}
const quoted = (p) => `"${String(p).replace(/"/g, '')}"`; // the run goes through cmd.exe: paths with spaces need quotes
// A file, not the JSON itself on the command line: cmd.exe and sh quote it differently. In the data folder, which Claude Code
// can always read (the app's own folder may be inside app.asar).
function fastModeFile(root) {
  const f = path.join(root, 'claude-fast-mode.json');
  if (!fs.existsSync(f)) { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(f, JSON.stringify({ fastMode: true })); }
  return f;
}
// The speed a run of this model really gets: the picked one when the CLI offers it for this model, else '' (the normal one).
function offeredSpeed(root, acct, model, speed) {
  if (!speed || acct.byok || acct.engine === 'antigravity') return '';
  const info = accountModels(root, acct); const row = model ? info.options.find((o) => o.value === model) : null;
  const list = (model ? row && row.speeds : info.speeds) || [];
  return list.some((s) => s.value === speed) ? speed : '';
}

// ---------- the browser tools in a run (Nov 30, 2026) ----------
// Claude: pre-allowed, so no approval card stops a browser step in any chat mode (Tasmeer: "full access in
// every mode"). --allowedTools takes one comma-separated list.
const BROWSER_ALLOW = BROWSER_TOOL_NAMES.map((n) => 'mcp__tasmeer_multi__' + n).join(',');
const PROJECT_TOOLS = require('./mcp/project-tools.cjs'); // a lead's or a worker's own tools need no approval card either: making the project was the yes (Dec 24, 2026)
const JAM_TOOLS = ['mcp__tasmeer_multi__send_message', 'mcp__tasmeer_multi__read_chat']; // a chat of a jam speaks on its page without a card: putting it into the jam was the yes (Dec 31, 2026)
function claudeBrowserArgs(on, part = '', jam = false) { const names = [on && BROWSER_ALLOW, ...(jam ? JAM_TOOLS : []), ...(PROJECT_TOOLS[part] || []).map((t) => 'mcp__tasmeer_multi__' + t.name)].filter(Boolean); return names.length ? ['--allowedTools', `"${names.join(',')}"`] : []; }
// GPT: Codex is handed the app's MCP server on its command line, with only the browser tools and this run's
// key to the app's bridge. Each value is TOML, where literal strings ('...') keep Windows backslashes as they
// are; each -c value sits in one double-quoted argument for cmd.exe. A path holding ' " or % would break
// one or the other, so such a run goes without browser tools rather than with a broken command line.
function codexMcpArgs(bridge, { command = process.execPath, script = MCP_SCRIPT } = {}) {
  if (!bridge || !bridge.port || !bridge.token) return [];
  if ([command, script].some((p) => /['"%]/.test(String(p)))) return [];
  const port = String(bridge.port); const token = String(bridge.token);
  if (!/^\d+$/.test(port) || !/^[A-Za-z0-9]+$/.test(token)) return [];
  const env = `{ELECTRON_RUN_AS_NODE='1',TM_BRIDGE_PORT='${port}',TM_BRIDGE_TOKEN='${token}',TM_TOOLSET='browsers',TM_BROWSERS='1',TM_ENGINE='codex'}`;
  return [
    '-c', `"mcp_servers.tasmeer_multi.command='${command}'"`,
    '-c', `"mcp_servers.tasmeer_multi.args=['${script}']"`,
    '-c', `"mcp_servers.tasmeer_multi.env=${env}"`,
    '-c', '"mcp_servers.tasmeer_multi.tool_timeout_sec=900"', // a page may take a while to load, and a batch of browser steps longer
    // codex exec never asks, so without this every call was refused ("MCP tool call requires approval, but
    // approval policy is never", real run Nov 30, 2026, Codex 0.155). Tasmeer: full access in every mode.
    '-c', `"mcp_servers.tasmeer_multi.default_tools_approval_mode='approve'"`,
  ];
}
// The arguments of one Codex turn.
function codexArgs(root, acct, chat) {
  const args = ['exec'];
  if (chat.sessionId) args.push('resume', chat.sessionId);
  // An unattended run (a schedule, another chat, a continue at reset; Dec 18, 2026): Full access runs in the workspace-write
  // sandbox instead of with approvals and sandbox off, so it cannot write outside its folder or reach the network.
  const mode = chat.unattended && (chat.mode || 'edit') === 'full' ? 'edit' : chat.mode || 'edit';
  args.push('--json', '--skip-git-repo-check', ...MODES.codex[mode]);
  // A model this login can really use: the one picked, else config.toml's if the plan still lists it, else
  // the plan's top listed model. Without this every Codex turn failed on Nov 25, 2026: config.toml said
  // gpt-6.1-sol, which a ChatGPT login is refused ("not in accessible catalog").
  const cm = byok.cleanModel(chat.model) || byok.cleanModel(codexDefaultModel(root, acct)); // a plain name only: it goes on a shell command line
  if (cm) args.push('-m', cm);
  if (chat.ephemeral && !chat.sessionId) args.push('--ephemeral'); // a helper's one-off task: no chat saved
  if (chat.effort && !foreignModel(acct)) args.push('-c', `model_reasoning_effort="${String(chat.effort).replace(/[^\w-]/g, '')}"`);
  // The speed (Dec 31, 2026): the tier's id from Codex's own list. -c, because `exec resume` does not take --service-tier.
  const speed = offeredSpeed(root, acct, cm, chat.speed); if (speed) args.push('-c', `service_tier="${speed}"`);
  if (chat.browserTools && chat.bridge) args.push(...codexMcpArgs(chat.bridge));
  const cn = notesLib.codexNotes(chat.notes); if (cn.arg) args.push('-c', cn.arg); // the shared notes (Dec 18, 2026; see src/notes.js)
  args.push(...codexRoots(chat));
  if (acct.byok) args.push(...byok.codexConfig(acct.byok)); // a key account's service (its key goes by environment only)
  args.push('-'); // prompt from stdin
  return args;
}
// The command line of `codex app-server` for one turn (src/codexlive.js): the same -c settings exec is given. What exec
// takes as flags (model, resume, sandbox) goes in the calls instead, so the mode is said twice, here for Codex's own helpers.
const CODEX_SANDBOX = { ask: 'read-only', edit: 'workspace-write', full: 'danger-full-access' };
const codexMode = (chat) => (chat.unattended && (chat.mode || 'edit') === 'full' ? 'edit' : chat.mode || 'edit');
const codexEffort = (acct, chat) => (chat.effort && !foreignModel(acct) ? String(chat.effort).replace(/[^\w-]/g, '').slice(0, 24) : '');
// Folders outside its own that a run in the workspace-write sandbox may write to: a chat of a jam speaks by putting a file into its folder
// there (Dec 31, 2026). TOML literal strings keep Windows backslashes; a path with a quote or % in it would break the command line, so it is left out.
const codexRoots = (chat) => { const l = (chat.addDirs || []).filter((d) => d && !/['"%\r\n]/.test(d)); return l.length && codexMode(chat) === 'edit' ? ['-c', `"sandbox_workspace_write.writable_roots=[${l.map((d) => `'${d}'`).join(',')}]"`] : []; };
function codexServerArgs(acct, chat) {
  const args = ['-c', `sandbox_mode="${CODEX_SANDBOX[codexMode(chat)]}"`, '-c', 'approval_policy="never"'];
  const effort = codexEffort(acct, chat); if (effort) args.push('-c', `model_reasoning_effort="${effort}"`); args.push(...codexRoots(chat));
  if (chat.browserTools && chat.bridge) args.push(...codexMcpArgs(chat.bridge));
  const cn = notesLib.codexNotes(chat.notes); if (cn.arg) args.push('-c', cn.arg);
  if (acct.byok) args.push(...byok.codexConfig(acct.byok));
  return args;
}
// A normal Codex turn runs through the app server, so a message can join it (Dec 31, 2026). `exec` stays for one-off
// helpers and for a Codex too old for it (codexlive remembers that until the app starts again).
function codexTurn(root, { acct, chat, prompt }, env, cwd, on) {
  const model = byok.cleanModel(chat.model) || byok.cleanModel(codexDefaultModel(root, acct));
  const speed = typeof chat.speed === 'string' && chat.speed ? { serviceTier: chat.speed } : {};
  const thread = { cwd, ...(model ? { model } : {}), approvalPolicy: 'never', sandbox: CODEX_SANDBOX[codexMode(chat)], ...speed, ...(acct.byok ? { modelProvider: 'tm_byok' } : {}) };
  const effort = codexEffort(acct, chat);
  return codexlive.run({
    exe: process.env.TM_CODEX_EXE || 'codex', args: codexServerArgs(acct, chat), cwd, env, version: appVersion,
    sessionId: chat.sessionId || null, ephemeral: false, chatDir: path.join(accountDir(root, acct), 'sessions'),
    thread, turn: { ...(model ? { model } : {}), ...(effort ? { effort } : {}), ...speed }, prompt: (notesLib.codexNotes(chat.notes).prefix || '') + prompt,
    itemEvent: codexItemEvent, cleanErr, lastLines, outcome: (e) => (e.error ? { ...e, detail: e.detail || e.error, error: friendlyError(e.error) } : e),
    fallback: (to) => runOnce(root, { acct, chat, prompt, exec: true }, to),
  }, on);
}
// One line of `codex exec --json` about an item, as the window's event (or null: nothing to show).
function codexItemEvent(m) {
  if (!m || (m.type !== 'item.completed' && m.type !== 'item.started')) return null;
  const it = m.item || {}; const done = m.type === 'item.completed';
  if (done && it.type === 'agent_message') return { kind: 'text', text: it.text };
  if (done && it.type === 'reasoning' && it.text) return { kind: 'thinking', text: String(it.text).slice(-1200) };
  if (!done && it.type === 'command_execution') return { kind: 'tool', name: 'Shell', detail: String(it.command || '').slice(0, 200), id: it.id || '' };
  if (done && it.type === 'command_execution') return { kind: 'tool-done', id: it.id || '' };
  if (done && it.type === 'file_change') return { kind: 'tool', name: 'Edit', detail: (it.changes || []).map((c) => c.path).join(', ').slice(0, 200), id: it.id || '', done: true };
  if (!done && it.type === 'web_search') return { kind: 'tool', name: 'Web search', detail: it.query || '', id: it.id || '' };
  if (done && it.type === 'web_search') return { kind: 'tool-done', id: it.id || '' };
  // an MCP tool, the browser tools among them: named the way Claude's are (mcp__server__tool)
  if (!done && it.type === 'mcp_tool_call') return { kind: 'tool', name: `mcp__${it.server || 'mcp'}__${it.tool || 'tool'}`, detail: toolDetail(it.arguments && typeof it.arguments === 'object' ? it.arguments : {}), id: it.id || '' };
  if (done && it.type === 'mcp_tool_call') return { kind: 'tool-done', id: it.id || '' };
  return null;
}
let thinkingDisplayOk = true; // an older Claude Code that does not know --thinking-display: dropped after its first refusal

// Starts one turn. Calls on(event) with: {kind:'session', id} | {kind:'text', text, partial} |
// {kind:'rest', until} (GPT asleep inside its turn; 0: awake) |
// {kind:'thinking', text} | {kind:'tool-start', name, id} | {kind:'tool', name, detail, id, sub} |
// {kind:'tool-done', id, sub} | {kind:'ask', id, tool, input, detail} | {kind:'ask-cancel', id} |
// {kind:'done', error?, cost?} . Returns {stop(), answer(id, response)}.
// `sub` is the step of a helper agent (Agent tool) working inside the run, not the run's own step.
// Codex with no model picked: the default may be one this login is refused (the plan's catalog changes
// under it). Then this tries the next good model once, without the user seeing the refusal: the refused
// attempt's thread is reported as 'retired' so the app hides it, and its 'session' event is held back
// until a model really answers.
function run(root, opts, on) {
  // (a key account never retries: it has one model, and each try would be a paid call to its service)
  if (!opts || !opts.acct || opts.acct.engine !== 'codex' || opts.acct.byok || (opts.chat && opts.chat.model)) return runOnce(root, opts, on);
  const tried = new Set(); let inner = null; let stopped = false;
  const said = []; // typed into a try that is then refused: said again to the next one
  const outer = { pid: 0, alive: () => !!(inner && inner.alive()), answer: () => false, say(text, o) { const id = inner && inner.say ? inner.say(text, o) : false; if (id) said.push(String(text)); return id; }, stop() { stopped = true; if (inner) inner.stop(); } };
  const attempt = () => {
    const model = codexDefaultModel(root, opts.acct, tried); tried.add(model);
    let answered = false; let sid = null; const held = []; // its handbacks, until it is known that this try is the one
    inner = runOnce(root, { ...opts, chat: { ...opts.chat, model } }, (ev) => {
      if (ev.kind === 'session') { sid = ev.id; return; }
      if (!answered && ev.kind === 'handback') { held.push(ev); return; }
      if (ev.kind === 'said' || ev.kind === 'joins') { on(ev); return; } // no words of a model yet
      if (ev.kind !== 'done') { if (!answered) { answered = true; if (sid) on({ kind: 'session', id: sid }); on({ kind: 'model', model }); for (const h of held.splice(0)) on(h); } on(ev); return; }
      if (!answered && !stopped && tried.size < 3 && isModelRefusal(String(ev.detail || '') + ' ' + String(ev.error || ''))) {
        markRefused(root, opts.acct, model);
        if (sid && !(opts.chat && opts.chat.sessionId)) on({ kind: 'retired', engine: 'codex', id: sid });
        attempt(); for (const t of said) if (!inner.say || !inner.say(t)) on({ kind: 'handback', untaken: [t] });
        return;
      }
      if (!answered && sid) on({ kind: 'session', id: sid });
      for (const h of held.splice(0)) on(h);
      on(ev);
    });
    outer.pid = inner.pid;
  };
  attempt();
  return outer;
}
function runOnce(root, { acct, chat, prompt, exec }, on) {
  let emit = on; // swappable: a next message or a wake turn is reported to whoever is listening now
  if (acct.engine === 'antigravity') return require('./agy').run({ chat, prompt }, on);
  prepare(root, acct);
  const env = envFor(root, acct);
  if (chat.env) Object.assign(env, chat.env); // a chat in its own worktree: TM_PORT_BASE (Dec 18, 2026)
  const cwd = chat.cwd && fs.existsSync(chat.cwd) ? chat.cwd : HOME;
  if (acct.engine === 'codex' && !exec && !chat.ephemeral && codexlive.usable()) return codexTurn(root, { acct, chat, prompt }, env, cwd, on);
  let args; let exe;
  if (acct.engine === 'claude') {
    exe = process.env.TM_CLAUDE_EXE || 'claude'; // tests: a fake Claude Code (test/fixtures/fake-claude.cjs)
    // --replay-user-messages: Claude Code echoes each message from this app the moment it takes it, which is
    // how a message sent into a running reply ("Send now") is known to have reached Claude.
    args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--input-format', 'stream-json', '--replay-user-messages', '--permission-prompt-tool', 'stdio', ...MODES.claude[chat.mode || 'edit']];
    const model = byok.cleanModel(chat.model) || byok.cleanModel(defaultClaudeModel(root, acct)); // a plain name only: it goes on a shell command line
    if (model) args.push('--model', model);
    const effort = foreignModel(acct) ? '' : String(chat.effort || defaultClaudeEffort(root, acct) || '').replace(/[^\w-]/g, '').slice(0, 24);
    if (effort) args.push('--effort', effort);
    // Fast mode (Dec 31, 2026): a headless run has it off ("sdk_opt_in_required") until it is given the setting; checked with
    // `initialize` only on 2.1.358. It is billed from usage credits, so only for a chat that picked it.
    if (offeredSpeed(root, acct, chat.model, chat.speed) === 'fast') args.push('--settings', quoted(fastModeFile(root)));
    // Claude in Chrome: without --chrome, a headless Claude Code run does not load the browser tools.
    args.push(chat.chrome === false ? '--no-chrome' : '--chrome');
    // Thinking in words, as the Claude app shows it: a headless run gets its thinking with no words unless
    // it asks for summaries (tested Nov 24, 2026, Claude Code 2.1.331: 0 characters without, 229 with).
    if (thinkingDisplayOk) args.push('--thinking-display', 'summarized');
    args.push('--mcp-config', quoted(mcpConfigFile(chat.bridge)), '--append-system-prompt-file', quoted(notesLib.claudeFile(root, RUN_NOTE, chat.notes, chat.project))); // the run note, and the shared notes after it when there are some (Dec 18, 2026)
    args.push(...claudeBrowserArgs(!!(chat.browserTools && chat.bridge), (chat.bridge && chat.bridge.project) || '', !!(chat.jam && chat.bridge)));
    // The "never allow" list of an unattended run (Dec 18, 2026): Claude Code checks deny rules first, in Bypass mode too
    if (chat.unattended) args.push(...unattendedRules.disallowedArgs(chat.never));
    // A chat in a worktree may write next to it (sibling worktrees, the repo): the Claude app lets it, so
    // allow the repo here too (a run's screenshots were refused as "outside allowed roots").
    const wt = String(cwd).match(/^(.*?)[\\/]\.(claude|codex|orca)[\\/]worktrees[\\/]/i);
    if (wt && fs.existsSync(wt[1])) args.push('--add-dir', quoted(wt[1]));
    if (chat.sessionId) args.push('--resume', chat.sessionId);
    else if (/^session_[A-Za-z0-9]{8,80}$/.test(String(chat.teleport || ''))) args.push('--teleport', chat.teleport); // a project's worker comes back from Claude's cloud, with its whole conversation (Dec 24, 2026)
    else if (chat.fork && SAFE_ID.test(String(chat.fork.from || ''))) {
      // A side chat's first message (Dec 3, 2026): a copy of another chat up to one entry of it, under a new id.
      // Claude Code 2.1.331 keeps the other chat's file byte for byte, even while its own reply is running.
      args.push('--resume', chat.fork.from, '--fork-session');
      if (SAFE_ID.test(String(chat.fork.at || ''))) args.push('--resume-session-at', chat.fork.at);
    }
    if (chat.ephemeral) args.push('--no-session-persistence'); // tests only: leaves no chat behind
    env.CLAUDE_CODE_ENABLE_ASK_USER_QUESTION_TOOL = '1'; // the switch the Claude app sets for its own sessions
    env.MCP_TOOL_TIMEOUT = '3600000'; // a helper agent (run_agent) may work for many minutes inside one tool call
  } else {
    exe = process.env.TM_CODEX_EXE || 'codex'; // tests: a fake Codex (test/fixtures/fake-codex.cjs)
    args = codexArgs(root, acct, chat);
  }
  const child = spawn(exe, args, { cwd, env, shell: true, windowsHide: true, ...GROUP });
  child.stdin.on('error', () => {}); // a write to a process that just ended (EPIPE) must not become an unhandled stream error: idle processes live long now
  const twoWay = acct.engine === 'claude';
  const write = (m) => { try { if (child.stdin.writable) { child.stdin.write(JSON.stringify(m) + '\n'); return true; } } catch { /* closed */ } return false; };
  let inputEnded = false;
  const endInput = () => { inputEnded = true; clearTimeout(graceTimer); try { child.stdin.end(); } catch { /* closed */ } };
  // A Claude process outlives its turn while background helpers work (Dec 2, 2026; real runs of Claude Code
  // 2.1.331 are in .superpowers/sdd/bug5-spike). After a good result input stays OPEN (idle): a message written
  // then is answered by the same process while the helpers keep going, and a helper's notice starts a turn on
  // its own. Input closes once the background list has been empty for GRACE_MS and nothing started a turn.
  const GRACE_MS = Number(process.env.TM_BG_GRACE_MS) || 4000;
  let idle = false; let bg = []; let graceTimer = null; let stopping = false;
  let readingNow = false; // "Read it now" was asked: the turn it stops ends with error_during_execution, a pause
  const startGrace = () => {
    clearTimeout(graceTimer);
    graceTimer = setTimeout(() => { if (idle && !bg.length && !inputEnded) endInput(); }, GRACE_MS);
  };
  // Every message carries an id of its own (Dec 3, 2026): Claude Code withdraws a waiting message by its id.
  // priority "now" (Send now): Claude Code 2.1.331 cuts the step Claude is on when it has not ended 5 s later, and
  // Claude reads the message at once; without a priority the message waits for that step to end.
  const userMsg = (text, now) => { const m = { type: 'user', session_id: '', message: { role: 'user', content: String(text) }, parent_tool_use_id: null, uuid: crypto.randomUUID() }; if (now) m.priority = 'now'; return m; };
  if (twoWay) write(userMsg(prompt));
  else child.stdin.end((notesLib.codexNotes(chat.notes).prefix || '') + prompt);

  let buf = ''; let errText = ''; let finished = false; let partial = ''; let thinking = '';
  // Claude Code's own limit stop as the turn's last words (Dec 7, 2026): a <synthetic> reply, tagged error "rate_limit",
  // e.g. "You've hit your org's monthly spend limit ...". The turn then ends as that error even when its end is not
  // flagged as one, so the app moves the chat (auto-switch) instead of taking it for an answer.
  let limitText = null;
  // Messages sent into the running reply ("Send now") and which ones Claude has taken: each is echoed when taken.
  // Tested Nov 25, 2026, Claude Code 2.1.331: a message written while
  // a step runs is read at the next step, inside the same reply; one written while Claude writes its last
  // words waits, and Claude answers it as a next turn in the same process. So the run ends only when
  // every message sent into it has been taken and answered.
  // Dec 2, 2026: Claude Code echoes every queued item it takes, not only ours: a background task's notice queued
  // while a step runs comes back with isReplay too ("<task-notification>..."). So each message sent here waits in
  // this list until the echo of THAT message comes back; any other echo is not one of ours.
  const sentHere = []; // { text (as echoed), raw (as sent), uuid }
  const echoText = (c) => String(typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x && x.type === 'text').map((x) => x.text).join('\n') : '').replace(/\r\n/g, '\n').trim();
  // A run that ends while a message sent into it was never read hands that message back (Dec 3, 2026): the app sends
  // it next instead of losing it. Claude Code is first told to drop its copy, so it is never answered twice.
  const handBack = () => { const l = sentHere.splice(0); return l.map((s) => s.raw); };
  // Something this app asks Claude Code (a control request): resolves with its answer ({ error } when it refused), or
  // null when none came within `ms` (a late answer still reaches `late`).
  const asked = new Map(); // request id -> what to do with Claude Code's answer
  let askN = 0;
  const ask = (request, ms, late) => new Promise((resolve) => {
    const rid = request.subtype + '-' + Date.now() + '-' + (++askN);
    let done = false;
    const timer = setTimeout(() => { done = true; if (!late) asked.delete(rid); resolve(null); }, ms);
    asked.set(rid, (r) => {
      const a = r && r.subtype === 'error' ? { error: r.error || 'refused' } : (r && r.response) || {};
      if (late) late(a);
      if (!done) { done = true; clearTimeout(timer); resolve(a); }
    });
    if (!write({ type: 'control_request', request_id: rid, request })) { clearTimeout(timer); asked.delete(rid); resolve(null); }
  });
  // A reply that waits for Claude Code to take a message sent into it (its turn ended, a next one should start by
  // itself) must not wait forever (review, Dec 3, 2026: an echo that does not match, a withdrawal Claude Code answered
  // late). With no sign of a next turn for TURN_GAP_MS, the run withdraws what Claude has not taken and ends, handing it
  // back. A message Claude Code says it already took gets one more quiet spell to show up.
  const TURN_GAP_MS = Number(process.env.TM_TURN_GAP_MS) || 20000;
  let quiet = null; let lastEnd = null; let activity = 0;
  const turnActive = () => { activity += 1; if (quiet) { clearTimeout(quiet); quiet = null; } }; // a next turn shows signs of life
  const quietEnd = async () => {
    quiet = null;
    if (finished || stopping || !sentHere.length) return;
    const waiting = sentHere.slice(); const seen = activity;
    const answers = await Promise.all(waiting.map((s) => (s.uuid ? ask({ subtype: 'cancel_async_message', message_uuid: s.uuid }, 3000) : Promise.resolve(null))));
    if (finished || stopping || activity !== seen) return; // stopped meanwhile, or a next turn began after all
    const back = [];
    waiting.forEach((s, i) => {
      if (!sentHere.includes(s)) return; // taken meanwhile
      if (answers[i] && answers[i].cancelled === false && !s.keptOnce) { s.keptOnce = true; return; } // it says it has it: wait once more
      back.push(s); sentHere.splice(sentHere.indexOf(s), 1);
    });
    if (sentHere.length) { // one is still on its way into a turn: the others go back to the app's queue now
      if (back.length) emit({ kind: 'handback', untaken: back.map((s) => s.raw) });
      quiet = setTimeout(quietEnd, TURN_GAP_MS); return;
    }
    const end = lastEnd || {};
    idle = !end.error;
    finish({ error: end.error || null, cost: end.cost, untaken: back.map((s) => s.raw) });
    if (end.error) endInput(); else if (!bg.length) startGrace();
  };
  const taskEvent = (m) => {
    const ev = { kind: 'task', id: m.task_id };
    if (m.tool_use_id != null) ev.toolUseId = m.tool_use_id;
    if (m.task_type != null) ev.type = m.task_type;
    if (m.description != null) ev.description = m.description;
    if (m.last_tool_name != null) ev.lastTool = m.last_tool_name;
    if (m.usage) { if (m.usage.tool_uses != null) ev.toolUses = m.usage.tool_uses; if (m.usage.total_tokens != null) ev.tokens = m.usage.total_tokens; if (m.usage.duration_ms != null) ev.ms = m.usage.duration_ms; }
    const status = m.subtype === 'task_updated' ? m.patch && m.patch.status : m.subtype === 'task_notification' ? m.status : null;
    if (status != null) ev.status = status;
    return ev;
  };
  const finish = (e) => {
    if (finished) return; finished = true;
    if (e && e.error && /unknown option.*thinking-display/i.test(e.error + errText)) { thinkingDisplayOk = false; e.error = `This Claude Code is older than Tasmeer Multi expects (it does not know --thinking-display), so ${NOT_SENT}. Send again: the next run goes without thinking words.`; }
    if (e && e.error) { e.detail = e.detail || e.error; e.error = friendlyError(e.error); }
    emit({ kind: 'done', ...e });
  };

  // What the window shows while a run works comes from here, so every gap is covered: thinking (its
  // words as they stream), a step being written (a long file edit streams for a while before it runs),
  // a step running, a step finished (it is thinking about the result). Before Nov 24, 2026 only the
  // start of a step was reported, so "is working" kept showing a finished step, or nothing at all.
  const handleClaude = (m) => {
    // a next turn of the main conversation is on its way (quietEnd waits for one)
    if ((m.type === 'system' && m.subtype === 'init') || (m.type === 'user' && m.isReplay) || m.type === 'control_request'
      || ((m.type === 'assistant' || m.type === 'stream_event') && !m.parent_tool_use_id)) turnActive();
    if (m.type === 'system' && m.subtype === 'init') {
      if (typeof m.claude_code_version === 'string' && /^\d+\.\d+\.\d+$/.test(m.claude_code_version)) { claudeVersion = m.claude_code_version; claudeSeen = claudeVersion; } // resets ask as this Claude Code
      emit({ kind: 'session', id: m.session_id });
      if (idle) { // a turn Claude started by itself (a helper's notice): init only ever comes for the main conversation
        idle = false; finished = false; clearTimeout(graceTimer);
        partial = ''; thinking = ''; // no message of ours opens this turn
        emit({ kind: 'wake' });
      }
    } else if (m.type === 'system' && m.subtype === 'background_tasks_changed') {
      bg = (m.tasks || []).map((t) => ({ id: t.task_id, type: t.task_type, description: t.description, parent: t.parent_task_id }));
      emit({ kind: 'bg', tasks: bg });
      if (idle && !inputEnded) { if (bg.length) clearTimeout(graceTimer); else startGrace(); }
    } else if (m.type === 'system' && /^task_(started|progress|updated|notification)$/.test(m.subtype) && m.task_id) {
      emit(taskEvent(m));
    }    else if (m.type === 'stream_event') {
      if (m.parent_tool_use_id) return; // a helper agent's own words never stand in for the reply
      const ev = m.event || {};
      const block = ev.content_block || {};
      if (ev.type === 'message_start') { partial = ''; thinking = ''; }
      else if (ev.type === 'content_block_start' && block.type === 'thinking') { thinking = ''; emit({ kind: 'thinking', text: '' }); }
      else if (ev.type === 'content_block_start' && block.type === 'tool_use') emit({ kind: 'tool-start', name: block.name, id: block.id });
      else if (ev.type === 'content_block_delta' && ev.delta?.type === 'thinking_delta') { thinking += ev.delta.thinking || ''; emit({ kind: 'thinking', text: thinking.slice(-1200) }); }
      else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { partial += ev.delta.text; emit({ kind: 'text', text: partial, partial: true }); }
    } else if (m.type === 'system' && m.subtype === 'compact_boundary') {
      emit({ kind: 'context', reset: true }); // /compact (or auto-compact) just emptied the context (Dec 18, 2026)
    } else if (m.type === 'assistant') {
      const sub = m.parent_tool_use_id || null;
      { const cx = !sub && require('./context').fromClaudeLine(m, chat && chat.model); if (cx && !cx.reset) emit({ kind: 'context', tokens: cx.tokens, window: cx.window, model: cx.model }); } // how full the context is (Dec 18, 2026)
      if (!sub) { // the main conversation's latest words: Claude Code's limit stop, or a real reply after it
        const words = (m.message?.content || []).filter((c) => c && c.type === 'text').map((c) => c.text || '').join('\n').trim();
        if ((m.error || m.message?.model === '<synthetic>') && looksLikeLimit(words)) limitText = words;
        else if (m.message?.model !== '<synthetic>') limitText = null;
      }
      for (const c of m.message?.content || []) {
        if (c.type === 'thinking' && c.thinking && !sub && !thinking) emit({ kind: 'thinking', text: c.thinking.slice(-1200) }); // words that came only with the finished block
        // Claude Code's own cut-off line is not the chat's answer (history shows it as "Stopped here"); other <synthetic> text (an error) stays visible
        if (c.type === 'text' && c.text && !sub && !(m.message?.model === '<synthetic>' && c.text.trim() === 'No response requested.')) { emit({ kind: 'text', text: c.text }); partial = ''; }
        if (c.type === 'tool_use') emit({ kind: 'tool', name: c.name, detail: toolDetail(c.input), id: c.id || '', sub });
      }
    } else if (m.type === 'user' && m.isReplay) { // Claude took a message from this app
      const t = echoText(m.message && m.message.content); const i = sentHere.findIndex((s) => s.text === t);
      if (i >= 0) { sentHere.splice(i, 1); emit({ kind: 'said', text: t }); } // a notice, or the message that opened the turn: not ours to mark
    } else if (m.type === 'user') { // results coming back: a step finished
      const sub = m.parent_tool_use_id || null; const content = m.message?.content;
      if (Array.isArray(content)) for (const c of content) if (c && c.type === 'tool_result') emit({ kind: 'tool-done', id: c.tool_use_id || '', sub });
    } else if (m.type === 'rate_limit_event' && m.rate_limit_info) {
      emit({ kind: 'usage', usage: claudeUsage(m.rate_limit_info) });
    } else if (m.type === 'control_response') { // Claude Code answers something this app asked (takeBack waits for it)
      const r = m.response || {}; const f = asked.get(r.request_id);
      if (f) { asked.delete(r.request_id); f(r); }
    } else if (m.type === 'control_request') { // Claude Code asks this app something
      const r = m.request || {};
      if (r.subtype === 'can_use_tool') emit({ kind: 'ask', id: m.request_id, tool: r.tool_name, input: r.input || {}, detail: toolDetail(r.input || {}) });
      else write({ type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: `Tasmeer Multi does not handle "${r.subtype}" requests.` } });
    } else if (m.type === 'control_cancel_request') {
      emit({ kind: 'ask-cancel', id: m.request_id });
    } else if (m.type === 'result') {
      // A message sent late is answered next, in this same run: Claude Code takes it as its next turn by itself, after a
      // turn that ended, a step stopped for it (Read it now: error_during_execution) or a turn that failed. The run waits
      // for that turn; with no sign of one for TURN_GAP_MS it hands the message back (quietEnd).
      const stopText = limitText; limitText = null;
      const turnError = m.is_error ? (m.result || stopText || m.subtype) : stopText; // a limit stop is an error, flagged or not
      if (sentHere.length && !stopping) {
        readingNow = false; lastEnd = { error: turnError || null, cost: m.total_cost_usd };
        emit({ kind: 'turn-end' });
        if (quiet) clearTimeout(quiet);
        quiet = setTimeout(quietEnd, TURN_GAP_MS);
        return;
      }
      readingNow = false;
      const keepOpen = !turnError && !stopping; // keep input open: helpers may still work, or a follow-up may come
      idle = keepOpen; // set before `done` goes out, so the app sees canTake() when it handles the end of the turn
      finish({ error: turnError || null, cost: m.total_cost_usd });
      if (!keepOpen) endInput(); // the turn failed or was stopped: closing input lets Claude Code exit
      else if (!bg.length) startGrace();
    }
  };
  const handleCodex = (m) => {
    if (m.type === 'thread.started') emit({ kind: 'session', id: m.thread_id });
    else if (m.type === 'item.completed' || m.type === 'item.started') { const ev = codexItemEvent(m); if (ev) emit(ev); }
    else if (m.type === 'turn.failed') finish({ error: cleanErr(m.error?.message) });
    else if (m.type === 'error') errText = cleanErr(m.message);
    else if (m.type === 'turn.completed') finish({});
  };

  child.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (acct.engine === 'claude') handleClaude(m); else handleCodex(m);
    }
  });
  child.stderr.on('data', (d) => { errText += d.toString('utf8'); if (errText.length > 4000) errText = errText.slice(-4000); });
  child.on('error', (e) => finish({ error: `Could not start ${exe}: ${e.message}` }));
  child.on('close', (code) => {
    clearTimeout(graceTimer); clearTimeout(quiet); quiet = null; idle = false;
    for (const f of [...asked.values()]) f({ subtype: 'error', error: 'Claude Code ended' }); asked.clear(); // nobody answers any more
    const untaken = sentHere.length ? handBack() : null; // the process ended before Claude read them
    finish({ ...(code ? { error: lastLines(errText) || `${exe} stopped (code ${code}).` } : {}), ...(untaken ? { untaken } : {}) });
    if (twoWay) emit({ kind: 'exit', code });
  });
  const changeable = () => child.exitCode === null && child.signalCode === null && !inputEnded;

  return {
    pid: child.pid,
    alive: () => child.exitCode === null && child.signalCode === null,
    // Your answer to a question, a permission prompt or a plan: { behavior: 'allow', updatedInput } or
    // { behavior: 'deny', message }.
    answer: (id, response) => twoWay && write({ type: 'control_response', response: { subtype: 'success', request_id: id, response } }),
    // A message into the reply that is running now (Claude only). Without `now` Claude reads it after the step it is
    // on; with `now` (Send now) Claude Code cuts that step if it has not ended 5 s later and Claude reads it at once.
    // Gives the message's id (for takeBack), or false when the run can no longer take a message.
    say: twoWay ? (text, opts = {}) => {
      if (finished || inputEnded) return false;
      const m = userMsg(text, !!opts.now);
      if (!write(m)) return false;
      sentHere.push({ text: echoText(String(text)), raw: String(text), uuid: m.uuid });
      return m.uuid;
    } : undefined,
    // "Read it now" (Claude only): a message already sent waits for the step Claude is on (a watch or a build can take
    // many minutes). Claude Code's own send-now interrupt stops that step, and the waiting message opens the next turn
    // at once, in this same run (tested Dec 3, 2026, Claude Code 2.1.331). False when no message waits.
    readNow: twoWay ? () => {
      if (finished || inputEnded || !sentHere.length) return false;
      const ok = write({ type: 'control_request', request_id: 'read-now-' + Date.now(), request: { subtype: 'interrupt', send_now: true } });
      if (ok) readingNow = true;
      return ok;
    } : undefined,
    // "Take back" (Claude only): withdraw a message Claude has not read yet. Resolves true when Claude Code dropped it,
    // false when Claude already has it (or the process is gone).
    takeBack: twoWay ? (uuid) => {
      const s = sentHere.find((x) => x.uuid === uuid);
      if (!s || finished || !changeable()) return Promise.resolve(false);
      // dropped, even when Claude Code says so late: out of this run, which then no longer waits for it (quietEnd)
      const drop = (a) => { if (a && a.cancelled === true) { const j = sentHere.indexOf(s); if (j >= 0) sentHere.splice(j, 1); } };
      return ask({ subtype: 'cancel_async_message', message_uuid: uuid }, 10000, drop).then((a) => !!(a && a.cancelled === true));
    } : undefined,
    // Claude only: change the model, effort or mode of this process in place, between turns (a process kept alive for
    // its helpers): Claude Code takes them before the next message (tested Dec 3, 2026). Resolves true only when Claude
    // Code took every change (review, Dec 3: one it refuses, such as a model that needs usage-credits consent, must not
    // pass for made); false while a turn runs.
    setLive: twoWay ? (c = {}) => {
      if (!(changeable() && idle && child.stdin.writable)) return Promise.resolve(false);
      const asks = [];
      if (c.model) asks.push({ subtype: 'set_model', model: c.model });
      if (c.effort) asks.push({ subtype: 'apply_flag_settings', settings: { effortLevel: c.effort } });
      if (c.speed) asks.push({ subtype: 'apply_flag_settings', settings: { fastMode: c.speed === 'fast' } });
      if (c.mode) { const pm = (MODES.claude[c.mode] || [])[1]; if (!pm) return Promise.resolve(false); asks.push({ subtype: 'set_permission_mode', mode: pm }); }
      if (!asks.length) return Promise.resolve(true);
      return Promise.all(asks.map((request) => ask(request, 5000))).then((answers) => answers.every((a, i) => a && !a.error && (asks[i].subtype !== 'set_permission_mode' || !a.mode || a.mode === asks[i].mode)));
    } : undefined,
    // Claude only: can the next message go into this live process (input open, waiting between turns)?
    canTake: () => twoWay && child.exitCode === null && child.signalCode === null && !inputEnded && idle && child.stdin.writable,
    next: twoWay ? (text, on2) => {
      if (!(child.exitCode === null && child.signalCode === null && !inputEnded && idle)) return false;
      // write first: only when the process took the message does the turn state and the listener change
      if (!write(userMsg(text))) return false;
      emit = on2; idle = false; finished = false; clearTimeout(graceTimer);
      partial = ''; thinking = '';
      return true;
    } : undefined,
    _stdin: child.stdin, // tests only: break the pipe
    rebind: (on2) => { emit = on2; },
    bgTasks: () => bg.slice(),
    stop() {
      stopping = true; idle = false; clearTimeout(graceTimer); clearTimeout(quiet); quiet = null;
      // Messages sent into the reply that Claude has not read: Claude Code drops them with the interrupt (cancel_queued)
      // and the run hands them back, so the app sends them next, as it did when they waited in its own queue.
      const untaken = sentHere.length ? handBack() : null;
      // Claude: ask it to stop the turn (it records the interruption), then close input; force only if it lingers.
      const request = untaken ? { subtype: 'interrupt', cancel_queued: true } : { subtype: 'interrupt' };
      if (twoWay && child.exitCode === null && write({ type: 'control_request', request_id: 'stop-' + Date.now(), request })) {
        endInput();
        setTimeout(() => { if (child.exitCode === null) killTree(child.pid); }, 4000);
      } else if (child.exitCode === null) killTree(child.pid);
      finish({ error: 'Stopped.', ...(untaken ? { untaken } : {}) });
    },
  };
}

// The model to give Codex when none is picked: the newest one that really answered in this login's own
// Codex chats (on Nov 25, 2026: gpt-6.2-sol, gpt-6.2-astra in 36 chats), else config.toml's, else the
// plan's top listed one; never one this login was refused. The cached model list alone cannot be trusted:
// it flipped between 8 and 12 models in two minutes, and listed gpt-6.1-sol while the server refused it.
const refusedModels = new Map(); // account id -> models refused this session
let savedRefusals = null; // { account id: { model: when refused } }, kept in <data>/codex-refused.json across restarts
const refusalsFile = (root) => path.join(root, 'codex-refused.json');
function refusalsOn(root) { if (!savedRefusals) savedRefusals = readJson(refusalsFile(root)) || {}; return savedRefusals; }
function markRefused(root, acct, model) {
  if (!model) return; if (!refusedModels.has(acct.id)) refusedModels.set(acct.id, new Set()); refusedModels.get(acct.id).add(model);
  try { const all = refusalsOn(root); (all[acct.id] = all[acct.id] || {})[model] = Date.now(); fs.writeFileSync(refusalsFile(root), JSON.stringify(all, null, 1)); } catch { /* best effort: this session still remembers */ }
}
const isModelRefusal = (t) => /not supported when using Codex with a ChatGPT account|model_not_in_accessible_catalog|model_not_found|does not exist or you do not have access/i.test(String(t || ''));
const goodCache = new Map(); // account dir -> { at, list: { good, refused } }
const CLI_CLIENT = /^codex_(exec|cli_rs)$/; // the Codex CLI (this app runs `codex exec`); the desktop app is another, newer client
const REFUSAL_KEEP = 3 * 24 * 3600 * 1000; // a refusal on disk counts for 3 days: access can open up with a newer CLI or plan
// What this login's own CLI chats say, newest first: models that answered (good) and models Codex refused.
function recentCodexModels(root, acct) {
  const home = accountDir(root, acct); const c = goodCache.get(home);
  if (c && Date.now() - c.at < 5 * 60000) return c.list;
  const files = [];
  const walk = (d, depth) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } es.sort((a, b) => (a.name < b.name ? 1 : -1)); for (const e of es) { if (files.length >= 60) return; const p = path.join(d, e.name); if (e.isDirectory() && depth < 3) walk(p, depth + 1); else if (e.name.endsWith('.jsonl')) files.push(p); } };
  walk(path.join(home, 'sessions'), 0);
  const byUse = files.map((p) => { try { return [p, fs.statSync(p).mtimeMs]; } catch { return [p, 0]; } }).sort((x, y) => y[1] - x[1]).map((x) => x[0]); // last answered first
  const list = { good: [], refused: new Set(), when: {} }; const decided = new Set();
  for (const file of byUse) {
    try {
      const st = fs.statSync(file); const size = st.size; const len = Math.min(size, 256 * 1024); const b = Buffer.alloc(len);
      const head = Buffer.alloc(Math.min(size, 4096));
      const fd = fs.openSync(file, 'r'); fs.readSync(fd, head, 0, head.length, 0); fs.readSync(fd, b, 0, len, size - len); fs.closeSync(fd);
      // which program wrote it: the first line names it ("originator"); older files may not
      const client = (/"originator":"([^"]*)"/.exec(head.toString('utf8')) || [])[1] || '';
      if (client && !CLI_CLIENT.test(client)) continue;
      let model = ''; let answered = false; let refused = false;
      for (const l of b.toString('utf8').split('\n')) {
        if (!l.startsWith('{')) continue; let e; try { e = JSON.parse(l); } catch { continue; }
        const p = e.payload || {};
        if (e.type === 'turn_context' && p.model) { model = p.model; answered = false; refused = false; }
        if (e.type === 'response_item' && p.type === 'message' && p.role === 'assistant' && model) answered = true;
        if (e.type === 'event_msg' && p.type === 'task_complete' && p.error && model && isModelRefusal(JSON.stringify(p.error))) refused = true;
      }
      if (!model || decided.has(model)) continue; // the newest chat that used a model decides it
      if (answered) { decided.add(model); list.good.push(model); list.when[model] = st.mtimeMs; } else if (refused && Date.now() - st.mtimeMs < REFUSAL_KEEP) { decided.add(model); list.refused.add(model); list.when[model] = st.mtimeMs; }
    } catch { /* unreadable */ }
  }
  goodCache.set(home, { at: Date.now(), list });
  return list;
}
// The model a Codex run with none picked gets: the newest one that answered in this login's CLI chats,
// then config.toml's default, then the first in Codex's list; never one refused (this session or on disk).
// m = { default, options } as accountModels gives it.
function pickCodexModel(root, acct, skip, m) {
  const seen = recentCodexModels(root, acct); const refused = refusedModels.get(acct.id) || new Set();
  const saved = refusalsOn(root)[acct.id] || {};
  const savedNo = (x) => !!saved[x] && Date.now() - saved[x] < REFUSAL_KEEP && !(seen.good.includes(x) && seen.when[x] > saved[x]);
  const ok = (x) => !!x && !skip.has(x) && !refused.has(x) && !seen.refused.has(x) && !savedNo(x);
  for (const x of seen.good) if (ok(x)) return x;
  const listed = (m.options || []).map((o) => o.value);
  if (ok(m.default) && listed.includes(m.default)) return m.default;
  return listed.find(ok) || '';
}
function codexDefaultModel(root, acct, skip = new Set()) {
  if (acct.byok) return acct.byok.model; // a key account answers with the model it was set up with
  try { return pickCodexModel(root, acct, skip, accountModels(root, acct)); } catch { return ''; }
}
// run_agent's tasks on its step line: "3 tasks: fix the upload test | fix the avatar test | ..."
const tasksDetail = (tasks) => `${tasks.length} task${tasks.length === 1 ? '' : 's'}: ` + tasks.map((t) => String((typeof t === 'string' ? t : t && t.task) || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
function toolDetail(input = {}) {
  const v = input.command || input.file_path || input.path || input.pattern || input.url || input.query || input.description || input.task || (Array.isArray(input.tasks) && input.tasks.length ? tasksDetail(input.tasks) : '');
  return String(v).slice(0, Array.isArray(input.tasks) ? 400 : 200);
}
// Errors the app knows, in plain words (the raw text stays in `detail`, shown on hover).
// Codex lets one program write to a chat at a time; when the Codex app has the chat open, a send from
// here is refused before it starts ("thread-store conflict ... already has an active writer", Nov 24, 2026).
const NOT_SENT = 'nothing was sent';
function friendlyError(s) {
  const t = String(s || '');
  if (isModelRefusal(t)) { const m = /The '([^']+)' model/.exec(t); return `Codex refused the model ${m ? m[1] : 'picked'} for this login, so ${NOT_SENT}. Pick another model in the model menu and send again: your message is back in the box.`; }
  if (/already has an active writer|thread-store conflict/i.test(t)) return `Codex is using this chat somewhere else right now, most likely in the Codex app, and it lets only one program write to a chat at a time, so ${NOT_SENT}. Let it finish there or close the chat there, then send again: your message is back in the box.`;
  return t;
}
function cleanErr(s) {
  try { const j = JSON.parse(s); return j.error?.message || s; } catch { return s || ''; }
}
function lastLines(s) {
  return s.split(/\r?\n/).filter((l) => l.trim() && !/^Reading additional input/.test(l)).slice(-4).join('\n');
}
function looksLikeLimit(msg) { // "spend limit": the org's monthly extra-usage cap (Dec 7, 2026, missed until then)
  return /usage limit|rate limit|limit reached|out of (credits|usage)|quota|too many requests|429|hit your limit|spend limit/i.test(msg || '');
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// Where each login keeps its account file: the main Claude login uses ~/.claude.json, extra ones their own folder.
const claudeJsonFor = (root, acct) => (acct.main ? path.join(HOME, '.claude.json') : path.join(accountDir(root, acct), '.claude.json'));

// The email the login actually uses. Read from the login's own files; nothing is sent anywhere.
function accountEmail(root, acct) {
  if (acct.engine === 'antigravity' || acct.byok) return '';
  try {
    if (acct.engine === 'claude') return readJson(claudeJsonFor(root, acct))?.oauthAccount?.emailAddress || '';
    const auth = readJson(path.join(accountDir(root, acct), 'auth.json'));
    const tok = auth?.tokens?.id_token;
    if (!tok) return '';
    return JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString('utf8')).email || '';
  } catch { return ''; }
}

// The models this login can use right now, and its default.
// Claude: the built-in Opus / Sonnet / Haiku plus any extra ones Claude Code cached for this account (e.g. Fable).
// Codex: the list Codex cached for this account's plan (models_cache.json), and the default in config.toml.
function accountModels(root, acct, seenModels = []) {
  // A key account: the model it was set up with first, then the ones its provider listed when it was set up. Effort
  // levels only for the makers' own models (Claude through Anthropic, GPT through OpenAI).
  if (acct.byok) {
    const ids = [...new Set([acct.byok.model, ...(Array.isArray(acct.byok.models) ? acct.byok.models : [])].filter(Boolean))];
    const own = ['low', 'medium', 'high'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
    return { default: acct.byok.model, defaultLabel: acct.byok.model, options: ids.map((id) => ({ value: id, label: id, desc: id })), efforts: { default: '', options: foreignModel(acct) ? [] : own } };
  }
  // Antigravity: its own model list and default, as Antigravity names them (read from its local service, kept on disk).
  if (acct.engine === 'antigravity') { const agy = require('./agy'); const d = agy.defaultModel(); return { default: d ? d.value : '', defaultLabel: d ? d.label : 'Antigravity default', options: agy.models() }; }
  if (acct.engine === 'claude') {
    const cj = readJson(claudeJsonFor(root, acct)) || {};
    const settings = readJson(path.join(acct.main ? MAIN.claude : accountDir(root, acct), 'settings.json')) || {};
    const effortsOf = (m) => ({ default: settings.effortLevel || '', options: modelLists.claudeEfforts(m) });
    // Dec 22, 2026: Claude Code's own list for this login (src/models.js), once it has been read; without one, as before
    const kept = modelLists.official(root, acct.id);
    const rows = kept && modelLists.claudeOptions({ official: kept.models, seen: seenModels, cache: cj.additionalModelOptionsCache, installed: claudeInstalled(root, acct) });
    // efforts and speeds of the account are those of the model a run with no pick gets; each row has its own (Dec 31, 2026)
    const usual = rows && modelLists.findModel(kept.models, settings.model || 'opus');
    if (rows) return { default: settings.model || '', defaultLabel: modelLists.defaultLabel(kept.models, settings.model || ''), options: rows, efforts: effortsOf(usual), speeds: modelLists.claudeSpeeds(usual) };
    // Exact versions: the ones your chats were really answered by, plus extras Claude Code cached for this login.
    const ids = new Set(seenModels);
    for (const o of cj.additionalModelOptionsCache || []) if (o?.value) ids.add(o.value);
    const FAM = ['opus', 'sonnet', 'haiku', 'fable'];
    const parse = (id) => { const m = String(id).match(/^claude-([a-z]+)-([0-9][0-9-]*)(\[1m\])?$/); return m ? { fam: m[1], ver: m[2].split('-').map(Number), big: !!m[3] } : null; };
    const nice = (id) => { const p = parse(id); if (!p) return id; return `${p.fam[0].toUpperCase() + p.fam.slice(1)} ${p.ver.join('.')}${p.big ? ' (1M context)' : ''}`; };
    const cmp = (a, b) => { const x = parse(a); const y = parse(b); const fa = FAM.indexOf(x.fam); const fb = FAM.indexOf(y.fam);
      if (x.fam !== y.fam) return (fa < 0 ? 9 : fa) - (fb < 0 ? 9 : fb);
      for (let i = 0; i < Math.max(x.ver.length, y.ver.length); i++) { const d = (y.ver[i] || 0) - (x.ver[i] || 0); if (d) return d; }
      return Number(x.big) - Number(y.big); };
    const list = [...ids].filter(parse).sort(cmp);
    // Newest version in each family = what the short names (opus, sonnet, haiku) run today.
    const newest = {};
    for (const id of list) { const p = parse(id); if (!p.big && !newest[p.fam]) newest[p.fam] = id; }
    const extra = Object.fromEntries((cj.additionalModelOptionsCache || []).map((o) => [o.value, o.description || '']));
    const options = list.map((id) => ({ value: id, label: nice(id) + (newest[parse(id).fam] === id ? '' : parse(id).big ? '' : '  (older)'), desc: extra[id] || id }));
    if (!options.length) for (const f of ['opus', 'sonnet', 'haiku']) options.push({ value: f, label: f[0].toUpperCase() + f.slice(1) + ' (latest)', desc: f });
    const d = settings.model || '';
    const dId = newest[d] || d;
    return { default: d, defaultLabel: d ? nice(dId) : '', options, efforts: effortsOf(), speeds: [] };
  }
  const home = accountDir(root, acct);
  const cache = readJson(path.join(home, 'models_cache.json')) || readJson(path.join(MAIN.codex, 'models_cache.json'));
  const list = cache ? (cache.models || cache.data || cache) : [];
  const options = (Array.isArray(list) ? list : Object.values(list))
    .filter((m) => m && m.slug && m.visibility !== 'hide')
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
    .map((m) => ({ value: m.slug, label: m.display_name || m.slug, desc: m.description || '', efforts: (m.supported_reasoning_levels || []).map((e) => ({ value: e.effort, label: modelLists.levelLabel(e.effort), desc: e.description || '' })),
      speeds: (m.service_tiers || []).filter((t) => t && /^[\w-]+$/.test(String(t.id || ''))).map((t) => ({ value: t.id, label: t.name || modelLists.levelLabel(t.id), desc: t.description || '' })) }));
  let def = '';
  try { def = (fs.readFileSync(path.join(home, 'config.toml'), 'utf8').match(/^\s*model\s*=\s*"([^"]+)"/m) || [])[1] || ''; } catch { /* none */ }
  let defEff = '';
  try { defEff = (fs.readFileSync(path.join(home, 'config.toml'), 'utf8').match(/^\s*model_reasoning_effort\s*=\s*"([^"]+)"/m) || [])[1] || ''; } catch { /* none */ }
  // "Default" in the picker is the model a run will really get (config.toml's may be one this login is refused)
  let runs = ''; try { runs = pickCodexModel(root, acct, new Set(), { default: def, options }); } catch { /* none */ }
  const now = runs || def;
  const base = (options.find((o) => o.value === now) || options[0] || {}).efforts || ['low', 'medium', 'high'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
  const speeds = (options.find((o) => o.value === now) || {}).speeds || [];
  return { default: now, defaultLabel: now ? (options.find((o) => o.value === now) || {}).label || now : '', options, efforts: { default: defEff, options: base }, speeds };
}

const claudeSettings = (root, acct) => readJson(path.join(acct.main ? MAIN.claude : accountDir(root, acct), 'settings.json')) || {};
const defaultClaudeModel = (root, acct) => (acct.byok ? acct.byok.model : claudeSettings(root, acct).model || 'opus');
const defaultClaudeEffort = (root, acct) => (foreignModel(acct) ? '' : claudeSettings(root, acct).effortLevel || '');

// ---------- the models a login can use ----------
// Claude Code's own list: the answer to the `initialize` request of its stream-json mode (Dec 22, 2026; under a second on
// 2.1.354). No message is sent, so no model runs and no chat is kept; the MCP servers of the login are not started.
// { models, claude_code_version, ... } or null.
// own: { command, env } asks one certain copy of Claude Code, with an empty settings folder instead of a login's (src/cliup.js tries a
// new version this way before it goes in: does it still answer the way this app talks to it?).
const probeClaudeModels = (root, acct, ms = 45000, own = null) => askClaude(root, acct, { subtype: 'initialize' }, { ms, own, exe: process.env.TM_MODELS_EXE }).then((r) => (r && Array.isArray(r.models) ? r : null));
// One question to Claude Code over its stream-json mode, answered by Claude Code itself: no model is called, no chat is made, none
// of the login's tool servers are started. null: no answer, or a Claude Code that does not know the question.
function askClaude(root, acct, request, { ms = 45000, own = null, exe = '' } = {}) {
  return new Promise((resolve) => {
    if (!own) prepare(root, acct);
    const child = spawn(own ? own.command : exe || 'claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config'], { cwd: os.tmpdir(), env: own ? own.env : envFor(root, acct), shell: true, windowsHide: true, ...GROUP });
    child.stdin.on('error', () => {}); // the CLI is missing or ended at once (EPIPE)
    let buf = ''; let done = false; let timer = null;
    const finish = (v) => { if (done) return; done = true; clearTimeout(timer); if (child.exitCode === null) killTree(child.pid); resolve(v); };
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8'); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.includes('"control_response"')) continue;
        try { const j = JSON.parse(line); const r = j.response || {}; finish(r.subtype === 'success' && r.response ? r.response : null); } catch { /* keep reading */ }
      }
    });
    child.on('error', () => finish(null)); child.on('close', () => finish(null));
    timer = setTimeout(() => finish(null), ms);
    try { child.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'tm-ask', request }) + '\n'); } catch { finish(null); }
  });
}
// The installed versions, with no process started: Claude Code's from the newest thing that told it (a run, or its model
// list), Codex's from the list it keeps itself.
const claudeInstalled = (root, acct) => { const k = modelLists.official(root, acct.id); const v = (k && k.version) || ''; return claudeSeen && (!v || modelLists.newer(claudeSeen, v)) ? claudeSeen : v; };
function codexInstalled(root, acct) { const c = readJson(path.join(accountDir(root, acct), 'models_cache.json')) || readJson(path.join(MAIN.codex, 'models_cache.json')); return String((c && c.client_version) || ''); }
const installedVersion = (root, acct) => (!acct || acct.byok ? '' : acct.engine === 'claude' ? claudeInstalled(root, acct) : acct.engine === 'codex' ? codexInstalled(root, acct) : '');

// ---------- slash commands ----------
// Claude Code itself reports its commands and skills when a run starts. Start a tiny Haiku run, read that
// list, and stop the run straight away.
function probeCommands(root, acct) {
  return new Promise((resolve) => {
    prepare(root, acct);
    const child = spawn('claude', ['-p', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--model', 'haiku'], { cwd: HOME, env: envFor(root, acct), shell: true, windowsHide: true, ...GROUP });
    child.stdin.on('error', () => {}); // the CLI is missing or ended at once: writing to it must not crash the app (EPIPE)
    let buf = ''; let done = false;
    const finish = (v) => { if (done) return; done = true; if (child.exitCode === null) killTree(child.pid); resolve(v); };
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8'); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.includes('"subtype":"init"')) continue;
        try { const j = JSON.parse(line); finish({ commands: j.slash_commands || [], skills: j.skills || [], plugins: j.plugins || [] }); } catch { /* keep reading */ }
      }
    });
    child.on('error', () => finish(null)); child.on('close', () => finish(null));
    setTimeout(() => finish(null), 90000);
    // Claude Code only reports its list once a message arrives; the run is stopped as soon as the list is read.
    child.stdin.end('hi');
  });
}
// Built-ins that only make sense in a terminal (menus, settings screens).
const TERMINAL_ONLY = new Set(['clear', 'color', 'config', 'output-style', 'context', 'effort', 'fast', 'focus', 'heapdump', 'mcp', 'import', 'model', '__remote-workflow', 'workflow-launch-exec', 'reload-plugins', 'reload-skills', 'rename', 'usage-credits', 'extra-usage', 'usage', 'agents', 'auto-mode-setup', 'autocompact', 'advisor', 'doctor', 'design-consent', 'design-revoke', 'list-agents', 'hud', 'team-onboarding', 'skill-doctor', 'insights', 'recap']);
function describeFile(f) {
  try {
    const head = fs.readFileSync(f, 'utf8').slice(0, 4000);
    const m = head.match(/^description:\s*(.*)$/m); if (!m) return '';
    let d = m[1].trim();
    if (/^[>|][+-]?$/.test(d) || !d) d = (head.slice(head.indexOf(m[0]) + m[0].length).match(/^\s+(\S.*)$/m) || [])[1] || '';
    return d.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').slice(0, 160);
  } catch { return ''; }
}
function commandList(probe) {
  if (!probe) return [];
  const skills = new Set(probe.skills);
  const pluginPath = Object.fromEntries((probe.plugins || []).map((p) => [p.name, p.path]));
  const out = [];
  for (const name of probe.commands) {
    if (TERMINAL_ONLY.has(name)) continue;
    const [a, b] = name.includes(':') ? name.split(':') : [null, name];
    const places = a && pluginPath[a]
      ? [path.join(pluginPath[a], 'skills', b, 'SKILL.md'), path.join(pluginPath[a], 'commands', b + '.md')]
      : [path.join(MAIN.claude, 'skills', b, 'SKILL.md'), path.join(MAIN.claude, 'commands', b + '.md')];
    // skills synced from your Claude account live under skills/synced/<id>/<name>
    try { const syn = path.join(MAIN.claude, 'skills', 'synced'); for (const d of fs.readdirSync(syn)) places.push(path.join(syn, d, b, 'SKILL.md')); } catch { /* none */ }
    let desc = ''; for (const f of places) { if (fs.existsSync(f)) { desc = describeFile(f); break; } }
    out.push({ name, desc, kind: skills.has(name) ? 'skill' : 'command' });
  }
  return out;
}

// ---------- usage (read from what Claude Code and Codex report themselves; login tokens are never touched) ----------
function claudeUsage(info) {
  const w = info.unifiedWindows || {}; const windows = [];
  const add = (k, label) => { if (w[k]) windows.push({ label, used: Math.round((w[k].utilization || 0) * 100), resetsAt: (w[k].resetsAt || 0) * 1000, status: w[k].status || '' }); };
  add('five_hour', '5-hour'); add('seven_day', 'Weekly'); add('seven_day_opus', 'Weekly Opus'); add('seven_day_sonnet', 'Weekly Sonnet');
  if (!windows.length && info.resetsAt) windows.push({ label: info.rateLimitType === 'seven_day' ? 'Weekly' : '5-hour', used: null, resetsAt: info.resetsAt * 1000, status: info.status || '' });
  return { at: Date.now(), windows, status: info.status || '', extra: info.isUsingOverage ? 'using extra usage' : '' };
}
// One tiny Haiku message (not saved as a chat) just to get this account's current usage numbers.
// Claude Code's /usage text, e.g. "Current session: 21% used · resets Nov 24, 5:30am (Europe/London)".
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseResets(s) {
  const m = String(s).match(/([A-Z][a-z]{2})\s+(\d{1,2})(?:,\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm))?/i); if (!m) return 0;
  const now = new Date(); let h = m[3] ? Number(m[3]) % 12 + (/pm/i.test(m[5]) ? 12 : 0) : 0;
  const d = new Date(now.getFullYear(), MONTHS[m[1].toLowerCase()] ?? now.getMonth(), Number(m[2]), h, Number(m[4] || 0));
  if (d.getTime() < now.getTime() - 40 * 86400000) d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}
function parseUsageText(t) {
  const windows = [];
  for (const line of t.split('\n')) {
    const m = line.match(/^\s*Current (session|week(?: \(([^)]+)\))?):\s*(\d+)% used(?:\s*·\s*resets\s*(.+))?/i); if (!m) continue;
    const label = m[1].toLowerCase() === 'session' ? '5-hour' : m[2] && !/all models/i.test(m[2]) ? 'Week ' + m[2] : 'Weekly';
    windows.push({ label, used: Number(m[3]), resetsAt: parseResets(m[4] || ''), resetsText: (m[4] || '').replace(/\s*\([^)]*\)\s*$/, '').trim(), status: '' });
  }
  if (!windows.length) return null;
  return { at: Date.now(), windows, status: '', extra: /subscription/i.test(t) ? '' : 'not on a subscription', source: 'usage' };
}
// The limits in Claude Code's answer to `get_usage`, named as /usage names them. null when it gave none (a sign-in that has to be
// renewed first, a login without a plan).
function limitsFrom(r) {
  const l = (r && r.rate_limits) || {}; const windows = []; const add = (label, used, at) => windows.push({ label, used: Math.round(used), resetsAt: Date.parse(at || '') || 0, resetsText: '', status: '' });
  for (const x of Array.isArray(l.limits) ? l.limits : []) {
    const model = x.scope && x.scope.model && x.scope.model.display_name; const label = x.kind === 'session' ? '5-hour' : x.kind === 'weekly_all' ? 'Weekly' : x.group === 'weekly' && model ? 'Week ' + model : '';
    if (label && typeof x.percent === 'number') add(label, x.percent, x.resets_at);
  }
  if (!windows.length) for (const [k, label] of [['five_hour', '5-hour'], ['seven_day', 'Weekly']]) if (l[k] && typeof l[k].utilization === 'number') add(label, l[k].utilization, l[k].resets_at);
  return windows.length ? { at: Date.now(), windows, status: '', extra: r.subscription_type ? '' : 'not on a subscription', source: 'usage' } : null;
}
// An account's limits. Asked with `get_usage` (Dec 22, 2026): half a second. /usage gives the same numbers but adds up the whole local
// chat history each time (7 to 88 s, about 15 s of CPU), so it is only asked when the light question brings nothing; it also renews a
// sign-in that ran out.
async function probeUsage(root, acct) {
  if (acct.engine !== 'claude' || acct.byok) return null; // a key account has no plan limits; a probe would be a paid call
  if (!isSignedIn(root, acct)) return { error: 'not signed in' };
  return limitsFrom(await askClaude(root, acct, { subtype: 'get_usage', skip_behaviors: true }, { ms: 30000 })) || probeUsageText(root, acct);
}
function probeUsageText(root, acct) {
  return new Promise((resolve) => {
    prepare(root, acct);
    const child = spawn('claude', ['-p', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--model', 'haiku', '--effort', 'low'], { cwd: HOME, env: envFor(root, acct), shell: true, windowsHide: true, ...GROUP });
    child.stdin.on('error', () => {}); // the CLI is missing or ended at once: writing to it must not crash the app (EPIPE)
    let buf = ''; let done = false; let errText = ''; let resultText = null;
    child.stderr.on('data', (d) => { errText = (errText + d.toString('utf8')).slice(-2000); });
    const finish = (v) => { if (done) return; done = true; if (child.exitCode === null) killTree(child.pid); resolve(v); };
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8'); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.includes('"type":"result"')) continue;
        try { const j = JSON.parse(line); resultText = String(j.result || ''); finish(parseUsageText(resultText) || { error: 'no usage lines in: ' + resultText.replace(/\s+/g, ' ').slice(0, 200) }); } catch { /* keep reading */ }
      }
    });
    child.on('error', (e) => finish({ error: 'could not start claude: ' + e.message }));
    child.on('close', (code) => finish({ error: 'claude exited (' + code + ') without a usage reply. ' + errText.replace(/\(node:\d+\)[^\n]*\n?|\(Use `node[^\n]*\n?/g, '').replace(/\s+/g, ' ').trim().slice(0, 300) }));
    setTimeout(() => finish({ error: 'timed out after 90 s' }), 90000);
    child.stdin.end('/usage');
  });
}
// Codex writes its limits into the chat file after each turn.
const windowLabel = (mins, fallback) => (mins >= 10000 ? 'Weekly' : mins >= 1400 ? 'Daily' : mins ? Math.round(mins / 60) + '-hour' : fallback);
// Codex usage straight from Codex (Nov 30, 2026): its app server's account/rateLimits/read gives the limits as they
// are now. The chat file below only knows what was true at the last Codex reply, so a reset or a change on OpenAI's
// side stayed hidden until the next GPT message (Codex had just moved to one weekly limit and reset credits).
// Codex signs in by itself: this app never sees the login.
function codexLimitsFrom(r) {
  const s = (r && r.rateLimits) || {}; const windows = [];
  for (const k of ['primary', 'secondary']) {
    const w = s[k]; if (!w) continue;
    windows.push({ label: windowLabel(w.windowDurationMins || 0, k), used: Math.round(w.usedPercent || 0), resetsAt: w.resetsAt ? w.resetsAt * 1000 : null });
  }
  const credits = r && r.rateLimitResetCredits && r.rateLimitResetCredits.availableCount;
  const extra = [s.planType ? 'plan: ' + s.planType : '', credits ? `${credits} reset credit${credits === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
  return { windows, status: s.rateLimitReachedType || '', extra };
}
let appVersion = '0.0.0'; try { appVersion = require(path.join(__dirname, '..', 'package.json')).version || appVersion; } catch { /* unknown */ }
// One quiet check (about 1 to 4 s, no window, nothing left running): start `codex app-server`, ask, close it.
function codexLimits(root, acct, { timeoutMs = 30000 } = {}) {
  if (acct.byok) return Promise.resolve(null); // a key account has no plan limits
  return new Promise((resolve) => {
    let done = false; let buf = '';
    const child = spawn('codex', ['app-server'], { shell: true, windowsHide: true, ...GROUP, env: envFor(root, acct), stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.on('error', () => {}); // Codex is missing or ended at once: writing to it must not crash the app (EPIPE)
    const finish = (out) => { if (done) return; done = true; clearTimeout(timer); endChild(child); resolve(out); };
    const timer = setTimeout(() => finish({ error: 'Codex did not answer the usage check in time' }), timeoutMs);
    const send = (m) => { try { child.stdin.write(JSON.stringify(m) + '\n'); } catch { /* closed */ } };
    child.on('error', (e) => finish({ error: 'Could not start codex: ' + e.message }));
    child.on('close', () => finish({ error: 'Codex stopped before answering the usage check' }));
    if (child.stderr) child.stderr.on('data', () => {}); // keep its log from filling the pipe
    child.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.id === 0) {
          if (m.error) { finish({ error: String(m.error.message || 'Codex refused to start the usage check') }); return; }
          send({ method: 'initialized' }); send({ method: 'account/rateLimits/read', id: 1 });
        } else if (m.id === 1) finish(m.error ? { error: String(m.error.message || 'Codex refused the usage check') } : { at: Date.now(), ...codexLimitsFrom(m.result), source: 'codex', resets: resets.fromCodex(m.result) }); // its resets come in the same answer (Dec 8, 2026)
      }
    });
    send({ method: 'initialize', id: 0, params: { clientInfo: { name: 'tasmeer-multi', title: 'Tasmeer Multi', version: appVersion } } });
  });
}
// ---------- limit resets (Dec 8, 2026) ----------
// Tasmeer: "I want to see and when I want to activate it, I want to activate it from over here, whether that's the
// five-hour one or weekly one, whether that's for Codex or for Claude". src/resets.js reads the answers; here they are
// fetched and a reset is used, only ever on a click in the window (the hub's use-reset).
// Codex: through its own app server, as the account (Codex signs in by itself; this app never sees the login).
function codexResets(root, acct) {
  if (acct.byok || acct.engine !== 'codex') return Promise.resolve({ engine: 'codex', items: [], note: '' });
  return require('./sidechat').appServer([() => ({ method: 'account/rateLimits/read', params: {} })], { env: envFor(root, acct), keepHome: true })
    .then((r) => (r && r.error ? { engine: 'codex', items: [], note: '', error: r.error } : resets.fromCodex(r)));
}
function codexUseReset(root, acct, creditId) { // a new idempotency key per click: a retry of the same click is the caller's
  const params = { idempotencyKey: crypto.randomUUID(), ...(creditId ? { creditId: String(creditId) } : {}) };
  return require('./sidechat').appServer([() => ({ method: 'account/rateLimitResetCredit/consume', params })], { env: envFor(root, acct), keepHome: true });
}
// Claude: Claude Code offers its resets only on its own interactive screen (/limit-reset), so the app asks Claude's
// account service itself, as Claude Code does, with the account's own sign-in (Tasmeer chose this, Dec 8, 2026). The
// sign-in is read from the account's login file for the one request and goes nowhere else: not to the window, a log,
// a file, or any address but Anthropic's (a stand-in for tests must be on this computer). It is never renewed or written
// here: an expired one is renewed by Claude Code itself (the hub runs the account's usage check first).
const CLAUDE_API = () => { const b = process.env.TM_CLAUDE_API_BASE; return b && /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(b) ? b : 'https://api.anthropic.com'; };
let claudeVersion = '2.1.331'; // the installed Claude Code's, once a run reports it (its init message)
let claudeSeen = ''; // the same, empty until a run really said it (Dec 22, 2026)
const ORG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function claudeSignIn(root, acct) {
  const cred = readJson(path.join(acct.main ? MAIN.claude : accountDir(root, acct), '.credentials.json'));
  const o = cred && cred.claudeAiOauth; const cj = readJson(claudeJsonFor(root, acct)) || {};
  const org = cj.oauthAccount && cj.oauthAccount.organizationUuid;
  return { token: (o && typeof o.accessToken === 'string' && o.accessToken) || '', expiresAt: Number(o && o.expiresAt) || 0, org: ORG_ID.test(String(org || '')) ? org : '' };
}
function claudeApi(method, pathq, token, body) {
  return new Promise((resolve) => {
    const u = new URL(CLAUDE_API() + pathq); const lib = u.protocol === 'http:' ? require('http') : require('https');
    const data = body ? JSON.stringify(body) : null;
    const req = lib.request(u, { method, timeout: 25000, headers: { Authorization: 'Bearer ' + token, 'anthropic-beta': 'oauth-2025-04-20', 'User-Agent': `claude-cli/${claudeVersion} (external, cli)`, Accept: 'application/json', ...(data ? { 'Content-Type': 'application/json' } : {}) } }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('data', (d) => { if (b.length < 2e6) b += d; });
      res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not json */ } resolve({ status: res.statusCode, json }); });
    });
    req.on('timeout', () => req.destroy(new Error('no answer in 25 s')));
    req.on('error', (e) => resolve({ status: 0, json: null, error: String(e.message || e).slice(0, 120) }));
    if (data) req.write(data); req.end();
  });
}
const STALE = { error: "This account's sign-in needs renewing: open a chat on it (or wait for its next usage check), then try again.", stale: true };
async function claudeResets(root, acct) {
  if (acct.byok || acct.engine !== 'claude') return { engine: 'claude', items: [], note: '' };
  const s = claudeSignIn(root, acct);
  if (!s.token) return { engine: 'claude', items: [], note: '', error: 'This account is not signed in.' };
  if (s.expiresAt && s.expiresAt < Date.now() + 60000) return { engine: 'claude', items: [], note: '', ...STALE };
  const r = await claudeApi('GET', '/api/oauth/usage?cedar_ember=1&skip_spend=1', s.token);
  if (r.status === 401) return { engine: 'claude', items: [], note: '', ...STALE };
  if (r.status !== 200 || !r.json) return { engine: 'claude', items: [], note: '', error: 'Claude did not answer' + (r.error ? ': ' + r.error : ' (' + r.status + ')') + '.' };
  return resets.fromClaude(r.json);
}
async function claudeUseReset(root, acct, item) {
  const s = claudeSignIn(root, acct);
  if (!s.token || !s.org) return { result: 'auth_error' };
  if (s.expiresAt && s.expiresAt < Date.now() + 60000) return { result: 'auth_error', ...STALE };
  const body = item.program === 'juniper_tide' ? { program: 'juniper_tide' } : resets.GRANT_ID.test(String(item.id)) ? { program: 'cedar_ember', grant_id: item.id, request_id: resets.newRequestId() } : null;
  if (!body) return { result: 'error' };
  const r = await claudeApi('POST', `/api/organizations/${s.org}/reset_rate_limits`, s.token, body);
  if (r.status === 429) return { result: 'rate_limited' };
  if (r.status === 401 || r.status === 403) return { result: 'auth_error' };
  if (r.status !== 200 || !r.json || typeof r.json.result !== 'string') return { result: 'error' };
  return r.json;
}
function codexUsage(file) {
  try {
    const st = fs.statSync(file); const len = Math.min(st.size, 600 * 1024);
    const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, st.size - len); fs.closeSync(fd);
    const t = b.toString('utf8'); const i = t.lastIndexOf('"rate_limits":{'); if (i < 0) return null;
    let depth = 0; let j = i + 14;
    for (; j < t.length; j++) { if (t[j] === '{') depth++; else if (t[j] === '}') { depth--; if (depth === 0) break; } }
    const r = JSON.parse(t.slice(i + 14, j + 1)); const windows = [];
    for (const k of ['primary', 'secondary']) {
      const w = r[k]; if (!w) continue;
      const mins = w.window_minutes || 0;
      windows.push({ label: windowLabel(mins, k), used: Math.round(w.used_percent || 0), resetsAt: (w.resets_at || 0) * 1000, status: '' });
    }
    return { at: st.mtimeMs, windows, status: r.rate_limit_reached_type || '', extra: r.plan_type ? 'plan: ' + r.plan_type : '' };
  } catch { return null; }
}

// Dec 21, 2026, round 2 (SYNC with the CLIs): take a Claude chat back in place. Runs the local command /context (no model call, no cost)
// with --resume-session-at <entry>: Claude Code writes its lines as children of that entry, in the same chat file, so
// `claude --resume` goes on from there (src/rewind.js has the measurements). Resolves { ok } | { error }.
function rewindClaude(root, acct, { cwd, sessionId, at, timeoutMs = 60000 }) {
  return new Promise((resolve) => {
    if (acct.engine !== 'claude') { resolve({ error: 'Only Claude chats can be taken back in place.' }); return; }
    if (!SAFE_ID.test(String(sessionId || '')) || !SAFE_ID.test(String(at || ''))) { resolve({ error: 'That chat or point is not valid.' }); return; }
    prepare(root, acct);
    const exe = process.env.TM_CLAUDE_EXE || 'claude';
    const args = ['-p', '--output-format', 'json', '--resume', sessionId, '--resume-session-at', at];
    const child = spawn(exe, args, { cwd: cwd && fs.existsSync(cwd) ? cwd : HOME, env: envFor(root, acct), shell: true, windowsHide: true, ...GROUP });
    let out = ''; let err = ''; let settled = false;
    const end = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { try { killTree(child.pid); } catch { /* gone */ } end({ error: 'Claude Code did not answer in time.' }); }, timeoutMs);
    child.stdin.on('error', () => {});
    child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => end({ error: 'Could not start Claude Code: ' + e.message }));
    child.on('close', (code) => {
      if (code === 0) end({ ok: true });
      else { let m = ''; try { m = String(JSON.parse(out.trim().split('\n').pop()).result || ''); } catch { /* not JSON */ } end({ error: (m || err || 'it stopped with code ' + code).trim().slice(0, 300) }); }
    });
    child.stdin.end('/context tm-rewind\n');
  });
}
module.exports = { offeredSpeed, probeClaudeModels, installedVersion, rewindClaude, codexArgs, codexMcpArgs, codexItemEvent, claudeBrowserArgs, mcpConfigFile, envFor, parseUsageText, probeUsage, codexUsage, codexLimits, codexLimitsFrom, probeCommands, commandList, accountEmail, accountModels, prepare, run, openSignIn, isSignedIn, accountDir, looksLikeLimit, MAIN, codexDefaultModel, isModelRefusal,
  codexResets, codexUseReset, claudeResets, claudeUseReset };
