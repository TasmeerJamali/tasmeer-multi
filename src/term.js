// A terminal that works with pipes, not a PTY (Dec 19, 2026; ideas from Paradev and T3 Code). No PTY library is in the app, so each command
// is run by the user's shell with its output, input and errors on pipes. That is enough for ordinary commands, builds, tests and dev
// servers. It is NOT enough for programs that draw on the whole screen or read single keys (vim, top, less, an ssh password prompt):
// they see no terminal and do not work. Colours still work (FORCE_COLOR is set), progress lines that rewrite themselves with \r work.
//
// Each command is a fresh shell in the terminal's folder. A `cd` is remembered: the shell tells us where it ended (a marker in the
// output, removed before anything is shown). Variables set with `$env:X = ...` or `export X=...` are not kept for the next command.
//
// A terminal's lines are kept in memory only, for as long as the app runs. Nothing a command typed or printed goes to any file or log.
// This module is only ever started by the window's own calls (src/termhub.js): never by a chat's tool, a schedule or a script.
const { spawn } = require('child_process');
const { StringDecoder } = require('string_decoder');
const fs = require('fs');
const path = require('path');
const { killTree, killTreeSync, GROUP } = require('./kill-tree');
const core = require('./ui/term-core');

const MAX_COMMAND = 20000; // a command longer than this is refused (it rides in an environment variable)
const SOH = '\u0001';

// ---------- the shell ----------
// kind: 'powershell' | 'cmd' on Windows, 'bash' | 'sh' elsewhere. pref is the user's choice ('powershell', 'cmd'); anything else = the default.
function pickShell(pref, platform = process.platform, exists = fs.existsSync) {
  if (platform === 'win32') return pref === 'cmd' ? 'cmd' : 'powershell';
  return exists('/bin/bash') || exists('/usr/bin/bash') ? 'bash' : 'sh';
}
const shellsFor = (platform = process.platform) => (platform === 'win32' ? ['powershell', 'cmd'] : ['bash']);
const shellName = (kind) => ({ powershell: 'PowerShell', cmd: 'Command Prompt', bash: 'bash', sh: 'sh' }[kind] || kind);

// What to start for one command. The command itself rides in the TM_TERM_CMD environment variable and is read (and removed from the
// environment) by the wrapper, so no quoting of the user's text is ever needed and the shell's argument list never shows it.
// `token` names this terminal's marker. cmd has no such wrapper: the command is the argument, and `cd` is followed by us (see afterCd).
function invocation(kind, command, token) {
  if (kind === 'cmd') {
    const one = String(command).replace(/\r?\n/g, ' & ');
    return { exe: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', `"chcp 65001>nul & ${one}"`], verbatim: true, env: {} };
  }
  if (kind === 'powershell') {
    const script = "$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; "
      + '$__c=$env:TM_TERM_CMD; Remove-Item Env:TM_TERM_CMD; $__e=$Error.Count; $global:LASTEXITCODE=$null; Invoke-Expression $__c; $__rc=$LASTEXITCODE; $__bad=($Error.Count -gt $__e); '
      + `[Console]::Out.Write([string][char]1+'TM${token}:'+(Get-Location).Path+[string][char]1); `
      + 'if($__rc){exit $__rc}elseif($__bad){exit 1}else{exit 0}'; // the last program's own code; else 1 when a command wrote an error; else 0
    return { exe: 'powershell.exe', args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], verbatim: false, env: { TM_TERM_CMD: String(command) } };
  }
  const script = `__c=$TM_TERM_CMD; unset TM_TERM_CMD; eval "$__c"; __rc=$?; printf '\\001TM${token}:%s\\001' "$PWD"; exit $__rc`;
  return { exe: kind === 'bash' ? 'bash' : 'sh', args: ['-c', script], verbatim: false, env: { TM_TERM_CMD: String(command) } };
}

// The environment of a terminal: the app's own, with colours asked for (the tools see a pipe and would turn them off) and the
// chat's TM_PORT_BASE when it has a worktree. NO_COLOR is removed: it would switch colours off in the tools that honour it.
function termEnv(base, extra) {
  const env = { ...base };
  delete env.NO_COLOR; delete env.ELECTRON_RUN_AS_NODE; delete env.TM_TERM_CMD;
  env.FORCE_COLOR = '1'; env.CLICOLOR_FORCE = '1'; env.PYTHONUNBUFFERED = '1';
  if (extra) Object.assign(env, extra);
  return env;
}

// The marker the wrapper writes at the very end ("\x01TM<token>:<folder>\x01") is cut out of the output; the folder is kept.
// A chunk may end inside a marker: that part waits for the next one.
function markerFilter(token) {
  const open = `${SOH}TM${token}:`; let carry = ''; let cwd = null;
  return {
    push(chunk) {
      let s = carry + chunk; carry = ''; let out = '';
      for (;;) {
        const a = s.indexOf(open);
        if (a < 0) break;
        const b = s.indexOf(SOH, a + open.length);
        if (b < 0) { out += s.slice(0, a); carry = s.slice(a); s = ''; break; }
        out += s.slice(0, a); cwd = s.slice(a + open.length, b); s = s.slice(b + 1);
      }
      if (s) { // a partial start of the marker at the end of the chunk waits
        let keep = 0; const max = Math.min(open.length - 1, s.length);
        for (let n = max; n > 0; n -= 1) if (open.startsWith(s.slice(s.length - n))) { keep = n; break; }
        out += s.slice(0, s.length - keep); carry = s.slice(s.length - keep);
      }
      return out;
    },
    end() { const rest = carry; carry = ''; return rest; },
    get cwd() { return cwd; },
  };
}

// cmd keeps no marker: follow `cd` ourselves. Handles "cd dir", "cd /d dir", "dir" (a drive letter alone) and chains with & or &&.
function afterCd(cwd, command, exists = fs.existsSync, isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } }) {
  let at = cwd;
  for (const seg of String(command).split(/&&|&|\r?\n/).map((x) => x.trim())) {
    let m = /^(?:cd|chdir)(?:\s+\/d)?\s+(.+)$/i.exec(seg);
    if (!m) { m = /^([a-z]:)$/i.exec(seg); if (m) { const next = m[1].toUpperCase() + '\\'; if (exists(next)) at = next; } continue; }
    let target = m[1].trim().replace(/^"(.*)"$/, '$1');
    if (target === '~') target = require('os').homedir();
    const next = path.resolve(at, target);
    if (exists(next) && isDir(next)) at = next;
  }
  return at;
}

// ---------- one terminal ----------
// opts: { cwd, env (extra, e.g. TM_PORT_BASE), kind, onChange(term), onExit(term), spawnFn (for tests), now }
function createTerm(opts) {
  const kind = opts.kind || pickShell();
  const buf = core.createBuffer({ maxLines: opts.maxLines });
  const token = require('crypto').randomBytes(5).toString('hex');
  const now = opts.now || Date.now;
  const t = { id: opts.id || '', kind, cwd: opts.cwd, running: false, pid: 0, exit: null, startedAt: 0, last: '', buf };
  let child = null; let stopping = false; let finished = true; let graceTimer = null;
  const changed = () => { if (opts.onChange) opts.onChange(t); };
  const write = (s) => { buf.write(s); changed(); };

  t.run = function run(command) {
    const cmd = String(command == null ? '' : command).replace(/\r\n/g, '\n').replace(/\s+$/, '');
    if (!cmd.trim()) return { error: 'Type a command first.' };
    if (cmd.length > MAX_COMMAND) return { error: `That command is too long (over ${MAX_COMMAND} characters).` };
    if (t.running) return { error: 'A command is still running here. Stop it with Ctrl+C, or open another terminal.' };
    if (!fs.existsSync(t.cwd)) return { error: `The folder ${t.cwd} is gone. Open a new terminal.` };
    const inv = invocation(kind, cmd, token);
    const lines = cmd.split('\n');
    write(`\u001b[1;36m$\u001b[0m \u001b[1m${lines[0]}\u001b[0m\n${lines.slice(1).map((l) => `  \u001b[1m${l}\u001b[0m\n`).join('')}`);
    t.last = cmd; t.exit = null; t.running = true; t.startedAt = now(); stopping = false; finished = false;
    const filter = markerFilter(token); const dec = [new StringDecoder('utf8'), new StringDecoder('utf8')];
    const env = termEnv(process.env, { ...(opts.env || {}), ...inv.env });
    let c;
    try {
      c = (opts.spawnFn || spawn)(inv.exe, inv.args, { cwd: t.cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, windowsVerbatimArguments: inv.verbatim, ...GROUP });
    } catch (e) { done(null, null, `Could not start ${shellName(kind)}: ${(e && e.message) || e}`); return { ok: true }; }
    child = c; t.pid = c.pid || 0;
    c.on('error', (e) => done(null, null, e && e.code === 'ENOENT' ? `${shellName(kind)} was not found on this computer.` : `Could not start ${shellName(kind)}: ${(e && e.message) || e}`));
    c.stdout.on('data', (d) => { const s = filter.push(dec[0].write(d)); if (s) write(s); });
    c.stderr.on('data', (d) => { const s = dec[1].write(d); if (s) write(s); });
    c.stdin.on('error', () => { /* the program did not read its input, or ended */ });
    c.on('exit', (code, signal) => { // a program that kept the pipes open (a background helper) must not hold the terminal: give the output a moment, then finish
      clearTimeout(graceTimer); graceTimer = setTimeout(() => finish(code, signal), 400);
      if (graceTimer.unref) graceTimer.unref();
    });
    c.on('close', (code, signal) => finish(code, signal));
    function finish(code, signal) {
      if (finished) return;
      const rest = filter.end() + dec[0].end(); if (rest) write(rest);
      const tail = dec[1].end(); if (tail) write(tail);
      if (filter.cwd && fs.existsSync(filter.cwd)) t.cwd = filter.cwd;
      else if (kind === 'cmd' && !stopping) t.cwd = afterCd(t.cwd, cmd);
      done(code, signal);
    }
    function done(code, signal, problem) {
      if (finished) return; finished = true; clearTimeout(graceTimer);
      const secs = Math.max(0, (now() - t.startedAt) / 1000); const took = secs < 10 ? secs.toFixed(1) : String(Math.round(secs));
      const was = child; child = null;
      if (was) { try { was.stdout.destroy(); was.stderr.destroy(); was.stdin.destroy(); } catch { /* gone */ } }
      t.exit = { code: code == null ? null : code, signal: signal || null, stopped: stopping, secs, problem: problem || '' };
      t.running = false; t.pid = 0;
      write(problem ? `\u001b[31m${problem}\u001b[0m\n`
        : stopping ? `\u001b[33m[stopped after ${took} s]\u001b[0m\n`
          : code === 0 ? `\u001b[2m[exit 0, ${took} s]\u001b[0m\n` : `\u001b[31m[exit ${code == null ? signal || '?' : code}, ${took} s]\u001b[0m\n`);
      if (opts.onExit) opts.onExit(t);
    }
    changed();
    return { ok: true };
  };
  // A line for the running command's input (a "y/n?" question, a name): echoed in the output, sent with a newline.
  t.input = function input(text) {
    if (!t.running || !child || !child.stdin || child.stdin.destroyed) return { error: 'No command is waiting for input.' };
    const s = String(text == null ? '' : text).slice(0, 4000);
    try { child.stdin.write(s + '\n'); } catch { return { error: 'The command did not take the input.' }; }
    write(`\u001b[2m${s}\u001b[0m\n`); return { ok: true };
  };
  t.endInput = function endInput() { if (child && child.stdin && !child.stdin.destroyed) { try { child.stdin.end(); } catch { /* gone */ } return { ok: true }; } return { error: 'No command is waiting for input.' }; };
  // Ctrl+C: the shell and everything it started (kill-tree.js: taskkill /T on Windows, the process group elsewhere).
  t.stop = function stop() { if (!t.running || !child) return false; stopping = true; killTree(child.pid); return true; };
  t.killNow = function killNow() { if (child && child.pid) { stopping = true; killTreeSync(child.pid); } };
  t.clear = function clear() { buf.clear(); changed(); };
  return t;
}

module.exports = { createTerm, pickShell, shellsFor, shellName, invocation, termEnv, markerFilter, afterCd, MAX_COMMAND };
