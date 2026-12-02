// The real CLIs' sign-ins still work the way the server drives them (Dec 3, 2026): each pinned CLI's own login,
// over plain pipes as the server runs it, must show its link (Claude: and ask for a pasted code; Codex and GitHub:
// a device code). Nobody signs in: each login is stopped once its link shows. Runs only with TM_LIVE_SIGNIN=1 (CI
// does, on a Linux runner, whenever server/pins.json or server/signin.js changes); never against this PC's own
// sign-ins: each login gets an empty home folder of its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSignIns, LOGIN_COMMANDS } = require('../server/signin.js');

const LIVE = process.env.TM_LIVE_SIGNIN === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const kind of ['claude', 'codex', 'gh']) {
  test(`${kind}: its own sign-in shows ${kind === 'claude' ? 'a link and asks for a pasted code' : 'a link and a device code'}`, { skip: !LIVE && 'set TM_LIVE_SIGNIN=1 (runs the real CLIs; CI only)', timeout: 90000 }, async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-live-signin-'));
    const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CODEX_HOME: path.join(home, '.codex'), GH_CONFIG_DIR: path.join(home, '.config', 'gh'), XDG_CONFIG_HOME: path.join(home, '.config') };
    delete env.GH_TOKEN; delete env.GITHUB_TOKEN; delete env.DISPLAY;
    for (const d of [env.CLAUDE_CONFIG_DIR, env.CODEX_HOME, env.GH_CONFIG_DIR]) fs.mkdirSync(d, { recursive: true });
    const emitted = [];
    const s = createSignIns({ emit: (u) => emitted.push(u), command: (k) => ({ cmd: LOGIN_COMMANDS[k][0], args: LOGIN_COMMANDS[k][1], env }), timeoutMs: 80000 });
    const flow = s.start({ kind, account: null });
    const want = (u) => u.step === 'link' && u.url && (kind === 'claude' ? u.paste : u.code);
    for (let i = 0; i < 600 && !emitted.some(want) && !emitted.some((u) => u.step === 'error'); i += 1) await sleep(100);
    s.cancel(flow);
    const got = emitted.find(want);
    assert.ok(got, `${kind} showed no usable link: ${JSON.stringify(emitted)}`);
    if (kind !== 'claude') assert.match(got.code, /^[A-Z0-9]{4}-[A-Z0-9]{4,5}$/);
  });
}
