// The user's own GitHub CLI (Dec 18, 2026): open a pull request, find the one a branch has, read its checks and comments.
// Only `gh` does the talking to GitHub, with the user's own sign-in: this app holds no GitHub login and never merges.
// TM_GH_EXE (a test hook) points at another program, or at a .js/.cjs script that is run with Node (a stand-in `gh`).
//
//   prCreate(cwd, { title, body, base })   { url, number, existed? } | { error, missing?, signedOut? }
//   prFind(cwd)                            { pr: {number,url,state,title,branch} } | { none: true } | { error }
//   snapshot(cwd, number)                  { state, number, url, title, checks, comments } | { error }
const { run } = require('./changes');

const exeOf = () => process.env.TM_GH_EXE || 'gh';
// Runs gh (stdin = input). { code, out, err, missing }.
function gh(args, { cwd, input, ms = 90000 } = {}) {
  const exe = exeOf();
  if (/\.(c|m)?js$/i.test(exe)) return run(process.execPath, [exe, ...args], { cwd, input, ms, env: { ELECTRON_RUN_AS_NODE: '1', GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } });
  return run(exe, args, { cwd, input, ms, env: { GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } });
}
const MISSING = 'The GitHub CLI (gh) is not installed on this computer, so this cannot talk to GitHub. Install it from cli.github.com, then run "gh auth login" in a terminal once.';
const SIGNED_OUT = 'The GitHub CLI (gh) is not signed in. Run "gh auth login" in a terminal once, then try again.';
const isSignedOut = (e) => /gh auth login|not logged in|authentication required|HTTP 401|Bad credentials|GH_TOKEN/i.test(String(e || ''));
// gh's own words, in ours
function plain(r) {
  if (r.missing) return { error: MISSING, missing: true };
  const e = String(r.err || r.out || '');
  if (isSignedOut(e)) return { error: SIGNED_OUT, signedOut: true };
  if (/Could not resolve host|error connecting|dial tcp|timeout|timed out/i.test(e)) return { error: 'The GitHub CLI could not reach GitHub (no connection?). Check the internet and try again.' };
  if (/Could not resolve to a Repository|not a git repository|no git remotes|none of the git remotes/i.test(e)) return { error: 'gh could not find a GitHub repository for this folder (is there a GitHub remote called "origin"?).' };
  if (/must first push|has not been pushed|unknown revision|head branch .* is the same as base/i.test(e)) return { error: 'Push the branch first, then open the pull request. (If it is the main branch itself, switch to a branch of its own.)' };
  return { error: 'gh said: ' + e.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3).join(' ').slice(0, 300) };
}
const numOf = (url) => { const m = String(url || '').match(/\/pull\/(\d+)/); return m ? Number(m[1]) : 0; };
const json = (s) => { try { return JSON.parse(String(s || '').trim()); } catch { return null; } };

async function prCreate(cwd, { title, body, base } = {}) {
  title = String(title || '').trim();
  if (!title) return { error: 'Write a title for the pull request first.' };
  const args = ['pr', 'create', '--title', title, '--body-file', '-']; if (base) args.push('--base', String(base));
  const r = await gh(args, { cwd, input: String(body || ''), ms: 120000 });
  const text = (r.out + '\n' + r.err);
  const url = (text.match(/https?:\/\/\S+\/pull\/\d+/) || [])[0] || '';
  if (r.code === 0 && url) return { url, number: numOf(url) };
  if (/already exists/i.test(text) && url) return { url, number: numOf(url), existed: true };
  if (r.code === 0) return { error: 'gh finished, but did not say where the pull request is. Look for it on GitHub.' };
  return plain(r);
}
// The pull request the folder's current branch has, if any (`gh pr view` with no number looks it up by branch).
async function prFind(cwd) {
  const r = await gh(['pr', 'view', '--json', 'number,url,state,title,headRefName,isDraft'], { cwd, ms: 60000 });
  if (r.code === 0) { const j = json(r.out); if (j && j.number) return { pr: { number: j.number, url: j.url, state: j.state, title: j.title, branch: j.headRefName, draft: !!j.isDraft } }; }
  if (/no pull requests? found/i.test(r.err + r.out)) return { none: true };
  return plain(r);
}
// One pull request by its address: { state: 'OPEN' | 'MERGED' | 'CLOSED', draft, checks: 'pass' | 'fail' | 'pending' | '' } or null (Dec 24, 2026: a project's tasks)
async function prAt(url, cwd) {
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(String(url))) return null;
  const r = await gh(['pr', 'view', url, '--json', 'state,isDraft,statusCheckRollup'], { cwd, ms: 30000 }); const j = r.code === 0 ? json(r.out) : null; if (!j) return null;
  const all = (Array.isArray(j.statusCheckRollup) ? j.statusCheckRollup : []).map((c) => String(c.conclusion || c.state || c.status || '').toUpperCase());
  const checks = !all.length ? '' : all.some((s) => /FAIL|ERROR|TIMED_OUT|CANCELLED|ACTION_REQUIRED/.test(s)) ? 'fail' : all.every((s) => /SUCCESS|NEUTRAL|SKIPPED/.test(s)) ? 'pass' : 'pending';
  return { state: j.state || 'OPEN', draft: !!j.isDraft, checks };
}
// Everything the watch needs in one reading: state, checks (name, bucket, when it ended, link) and comments (issue comments,
// reviews with words, inline review comments), each with a stable id.
async function snapshot(cwd, number) {
  const n = String(Number(number) || 0); if (n === '0') return { error: 'No pull request number.' };
  const [v, c, rc] = await Promise.all([
    gh(['pr', 'view', n, '--json', 'number,url,state,title,headRefName,mergedAt,closedAt,comments,reviews'], { cwd, ms: 60000 }),
    gh(['pr', 'checks', n, '--json', 'name,bucket,state,workflow,link,completedAt'], { cwd, ms: 60000 }), // exits 1 or 8 while checks fail or wait: the JSON still comes
    gh(['api', `repos/{owner}/{repo}/pulls/${n}/comments?per_page=100`], { cwd, ms: 60000 }),
  ]);
  const view = v.code === 0 ? json(v.out) : null;
  if (!view) return plain(v);
  let checks = json(c.out); if (!Array.isArray(checks)) {
    if (/no checks reported/i.test(c.err + c.out)) checks = [];
    else if (c.missing || isSignedOut(c.err)) return plain(c);
    else checks = [];
  }
  const inline = rc.code === 0 && Array.isArray(json(rc.out)) ? json(rc.out) : [];
  const who = (a) => (a && (a.login || a.name)) || 'someone';
  const comments = [
    ...(view.comments || []).map((x) => ({ id: 'c' + (x.id || x.url || x.createdAt), who: who(x.author), body: String(x.body || ''), url: x.url || '', at: x.createdAt || '' })),
    ...(view.reviews || []).filter((x) => String(x.body || '').trim()).map((x) => ({ id: 'r' + (x.id || x.submittedAt), who: who(x.author), body: String(x.body || ''), url: x.url || '', at: x.submittedAt || '', review: x.state || '' })),
    ...inline.map((x) => ({ id: 'i' + x.id, who: who(x.user), body: String(x.body || ''), url: x.html_url || '', at: x.created_at || '', file: x.path || '', line: x.line || x.original_line || 0 })),
  ];
  const state = view.state || (view.mergedAt ? 'MERGED' : view.closedAt ? 'CLOSED' : 'OPEN');
  return { number: view.number, url: view.url, state: String(state).toUpperCase(), title: view.title || '', branch: view.headRefName || '',
    checks: checks.map((x) => ({ name: String(x.name || ''), bucket: String(x.bucket || '').toLowerCase(), state: String(x.state || ''), workflow: String(x.workflow || ''), link: x.link || '', at: x.completedAt || '' })), comments };
}
module.exports = { gh, prCreate, prFind, prAt, snapshot, plain, numOf, MISSING, SIGNED_OUT };
