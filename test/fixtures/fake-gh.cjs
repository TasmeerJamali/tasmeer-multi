// A stand-in for GitHub's `gh` (Dec 18, 2026), for tests: TM_GH_EXE points at this file, TM_FAKE_GH_STATE at a JSON file that
// is both its memory and the test's remote control. The test edits the file between wake-ups; each call is logged in `calls`.
//   { signedOut, down, nextNumber, prs: { "12": { number, branch, title, url, state, isDraft, checks: [{ name, bucket, workflow,
//     link, completedAt }], comments: [{ id, author, body }], reviews: [{ id, author, body, state }], inline: [{ id, user, body, path, line }] } } }
// Supported: pr create (--title, --body-file -, --base), pr view [N] --json, pr checks N --json, api .../pulls/N/comments.
const fs = require('fs');
const { execFileSync } = require('child_process');
const file = process.env.TM_FAKE_GH_STATE;
const st = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { prs: {} };
st.prs = st.prs || {};
const args = process.argv.slice(2);
// the state file is only written when a PR is created: three gh calls can run at once, so each call is logged as one line of its own file
const save = () => { if (file) { const tmp = file + '.' + process.pid; fs.writeFileSync(tmp, JSON.stringify(st, null, 2)); fs.renameSync(tmp, file); } };
const log = (code) => { if (file) fs.appendFileSync(file + '.calls', JSON.stringify({ args, code }) + '\n'); };
const fail = (msg, code = 1) => { log(code); fs.writeSync(2, msg + '\n'); process.exit(code); }; // writeSync: process.exit must not cut a piped write short
const ok = (text) => { log(0); fs.writeSync(1, text + '\n'); process.exit(0); };
const branch = () => { try { return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(); } catch { return ''; } };
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

if (args[0] === '--version') ok('gh version 2.99.0 (stand-in)');
if (st.signedOut) fail('To get started with GitHub CLI, please run:  gh auth login\nAlternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.', 4);
if (st.down) fail('error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com');

if (args[0] === 'pr' && args[1] === 'create') {
  const b = branch(); const existing = Object.values(st.prs).find((p) => p.branch === b && p.state === 'OPEN');
  let body = ''; try { body = fs.readFileSync(0, 'utf8'); } catch { /* none */ }
  if (existing) fail(`a pull request for branch "${b}" into branch "main" already exists:\n${existing.url}`);
  if (!st.pushed) { /* the stand-in does not check pushes */ }
  const n = st.nextNumber || 12; st.nextNumber = n + 1;
  st.prs[n] = { number: n, branch: b, title: flag('--title'), body, base: flag('--base') || 'main', url: `https://github.com/example/repo/pull/${n}`, state: 'OPEN', isDraft: false, checks: [], comments: [], reviews: [], inline: [] };
  save();
  ok(`\nWarning: 1 uncommitted change\n\nCreating pull request for ${b} into main in example/repo\n\n${st.prs[n].url}`);
}
if (args[0] === 'pr' && args[1] === 'view') {
  const num = args[2] && !args[2].startsWith('-') ? args[2] : null;
  const p = num ? st.prs[num] : Object.values(st.prs).find((x) => x.branch === branch());
  if (!p) fail(num ? `GraphQL: Could not resolve to a PullRequest with the number of ${num}.` : `no pull requests found for branch "${branch()}"`);
  ok(JSON.stringify({ number: p.number, url: p.url, state: p.state, title: p.title, headRefName: p.branch, isDraft: !!p.isDraft, mergedAt: p.state === 'MERGED' ? '2026-12-18T10:00:00Z' : null, closedAt: p.state === 'CLOSED' ? '2026-12-18T10:00:00Z' : null,
    comments: (p.comments || []).map((c) => ({ id: c.id, author: { login: c.author }, body: c.body, url: p.url + '#issuecomment-' + c.id, createdAt: '2026-12-18T09:00:00Z' })),
    reviews: (p.reviews || []).map((c) => ({ id: c.id, author: { login: c.author }, body: c.body, state: c.state || 'COMMENTED', submittedAt: '2026-12-18T09:00:00Z' })) }));
}
if (args[0] === 'pr' && args[1] === 'checks') {
  const p = st.prs[args[2]]; if (!p) fail('no pull request found');
  if (!(p.checks || []).length) fail("no checks reported on the 'x' branch");
  const code = p.checks.some((c) => c.bucket === 'fail') ? 1 : p.checks.some((c) => c.bucket === 'pending') ? 8 : 0; // gh exits non-zero while checks fail or wait
  log(code);
  fs.writeSync(1, JSON.stringify(p.checks.map((c) => ({ name: c.name, bucket: c.bucket, state: c.state || c.bucket.toUpperCase(), workflow: c.workflow || '', link: c.link || '', completedAt: c.completedAt || '' }))) + '\n'); process.exit(code);
}
if (args[0] === 'api') {
  const m = String(args[1]).match(/pulls\/(\d+)\/comments/); const p = m && st.prs[m[1]];
  if (!p) fail('HTTP 404: Not Found');
  ok(JSON.stringify((p.inline || []).map((c) => ({ id: c.id, user: { login: c.user }, body: c.body, path: c.path, line: c.line, html_url: p.url + '#discussion_r' + c.id, created_at: '2026-12-18T09:00:00Z' }))));
}
fail('stand-in gh: not supported: ' + args.join(' '), 2);
