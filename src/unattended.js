// Unattended-run safety (Dec 18, 2026). A run that a schedule started, or another chat, or "Continue at reset" may go on
// while nobody is at the screen. For such runs:
//   1. a permission question nobody answers for N minutes is answered Deny (the hub does it; the number lives here);
//   2. a "never allow" list is handed to Claude Code as --disallowedTools. Claude Code checks deny rules before anything
//      else, so they hold in Bypass mode too (docs: "Rules are evaluated in order: deny, then ask, then allow").
//      Pattern syntax (Claude Code 2.1.331 docs, "Bash(git push *)"): the command text is matched, a space before * means a
//      word boundary. It catches the usual spellings, not every way to write a command (a script that pushes, say);
//   3. Codex: a Full access run is started in its workspace-write sandbox instead of with "bypass approvals and sandbox"
//      (codex exec --help: -s workspace-write), so it cannot write outside its folder or reach the network.
const DEFAULT_ASK_MINUTES = 10;
const MAX_RULES = 60;

const DEFAULT_NEVER = [
  // git push to main or master, in the usual spellings
  'Bash(git push * main)', 'Bash(git push * master)', 'Bash(git push main)', 'Bash(git push master)',
  'Bash(git push * HEAD:main)', 'Bash(git push * HEAD:master)', 'Bash(git push * *:main)', 'Bash(git push * *:master)',
  'Bash(git -C * push * main)', 'Bash(git -C * push * master)',
  // force pushes
  'Bash(git push --force*)', 'Bash(git push -f*)', 'Bash(git push * --force*)', 'Bash(git push * -f)', 'Bash(git push * -f *)', 'Bash(git push * +*)',
  'Bash(git -C * push --force*)', 'Bash(git -C * push -f*)',
  // rm -rf on a drive root or the home folder
  'Bash(rm -rf /)', 'Bash(rm -rf /*)', 'Bash(rm -rf ~)', 'Bash(rm -rf ~/)', 'Bash(rm -rf $HOME)', 'Bash(rm -rf /c)', 'Bash(rm -rf /c/)',
  'Bash(rm -rf C:\\)', 'Bash(rm -rf C:/)', 'Bash(rm -fr /)', 'Bash(rm -fr ~)', 'Bash(rm -fr $HOME)', 'Bash(rm -rf --no-preserve-root *)',
  'Bash(Remove-Item -Recurse -Force C:\\)', 'Bash(Remove-Item -Recurse -Force ~)', 'Bash(Remove-Item -Recurse -Force $HOME)', 'Bash(rd /s /q C:\\)',
  // formatting or wiping a disk
  'Bash(format *)', 'Bash(mkfs*)', 'Bash(diskpart*)', 'Bash(dd * of=/dev/*)', 'Bash(Format-Volume*)', 'Bash(Clear-Disk*)', 'Bash(wipefs*)',
  // piping a download into a shell
  'Bash(curl * | sh)', 'Bash(curl * | bash)', 'Bash(curl * | sudo *)', 'Bash(wget * | sh)', 'Bash(wget * | bash)', 'Bash(wget * | sudo *)',
  'Bash(iwr * | iex)', 'Bash(irm * | iex)', 'Bash(Invoke-WebRequest * | Invoke-Expression)', 'Bash(Invoke-RestMethod * | Invoke-Expression)',
];

// One rule as typed -> a clean rule, or '' when it cannot be used. Commas split the list on the command line and quotes and
// percent signs would break the shell line, so they are refused.
const BAD = /[,"%\u0000-\u001f]/;
function cleanRule(r) { const t = String(r == null ? '' : r).trim(); return t && t.length <= 200 && !BAD.test(t) ? t : ''; }
function cleanList(list) {
  const out = []; for (const r of Array.isArray(list) ? list : []) { const c = cleanRule(r); if (c && !out.includes(c)) out.push(c); if (out.length >= MAX_RULES + DEFAULT_NEVER.length) break; }
  return out;
}
// The list a run gets: the person's own when they edited it, else the defaults.
const neverList = (prefs) => (prefs && Array.isArray(prefs.neverAllow) ? cleanList(prefs.neverAllow) : DEFAULT_NEVER.slice());
// What a rule is for, in plain words (shown beside each one in Settings).
function describeRule(r) {
  const x = String(r);
  if (/git .*push/.test(x) && /(force|-f|\+)/.test(x)) return 'Force push';
  if (/git .*push/.test(x)) return 'Push to main or master';
  if (/rm -|Remove-Item|rd \/s/.test(x)) return 'Delete a drive root or the home folder';
  if (/format|mkfs|diskpart|dd |Clear-Disk|Format-Volume|wipefs/i.test(x)) return 'Format or wipe a disk';
  if (/curl|wget|iwr|irm|Invoke-/i.test(x)) return 'Pipe a download into a shell';
  return 'Your own rule';
}
// The Claude Code arguments for the list. One comma-separated token, in double quotes: the run goes through cmd.exe.
function disallowedArgs(list) {
  const l = cleanList(list); return l.length ? ['--disallowedTools', `"${l.join(',')}"`] : [];
}
// The minutes a question may wait, from the setting (1 to 1440), or the default.
function askMinutes(prefs) { const n = Math.round(Number(prefs && prefs.askTimeoutMin)); return n >= 1 && n <= 1440 ? n : DEFAULT_ASK_MINUTES; }
// Words for the note in the chat.
const autoDenyNote = (what, min) => `Nobody answered "${String(what || 'a question').slice(0, 80)}" for ${min} minute${min === 1 ? '' : 's'}, so it was denied automatically (this run was started without you)`;

module.exports = { DEFAULT_ASK_MINUTES, MAX_RULES, DEFAULT_NEVER, cleanRule, cleanList, neverList, describeRule, disallowedArgs, askMinutes, autoDenyNote };
