// A made-up CLI sign-in for tests (Dec 3, 2026): prints the output a real CLI printed (FAKE_LOGIN_FIXTURE), plus a
// made-up token line that must never reach the phone. With FAKE_LOGIN_PASTE=1 it reads one line: GOOD#STATE signs
// in (writes FAKE_LOGIN_FILE, exits 0), anything else is refused (exits 1). Without it, it is a device-code login
// that signs in after FAKE_LOGIN_WAIT ms (default 300). FAKE_LOGIN_HANG=1: never finishes.
const fs = require('fs');
process.stdout.write(fs.readFileSync(process.env.FAKE_LOGIN_FIXTURE, 'utf8'));
process.stderr.write('\ndebug: sk-ant-oat01-made-up-token-0000000000\n');
const done = () => { fs.mkdirSync(require('path').dirname(process.env.FAKE_LOGIN_FILE), { recursive: true }); fs.writeFileSync(process.env.FAKE_LOGIN_FILE, '{}'); process.stdout.write('\nLogin successful.\n'); process.exit(0); };
if (process.env.FAKE_LOGIN_HANG === '1') setInterval(() => {}, 1000);
else if (process.env.FAKE_LOGIN_PASTE === '1') {
  let buf = '';
  process.stdin.on('data', (d) => {
    buf += d; const m = buf.match(/^([^\r\n]*)[\r\n]/); if (!m) return;
    if (m[1].trim() === 'GOOD#STATE') done();
    process.stdout.write("Couldn't log in: That code wasn't accepted. It may be incomplete, expired, already used, or from an earlier sign-in attempt.\n");
    process.exit(1);
  });
} else setTimeout(done, Number(process.env.FAKE_LOGIN_WAIT) || 300);
