// A stand-in for `npm install -g --prefix <folder> ... <package>@<version>` (Dec 22, 2026, src/cliup.js): it writes a made-up
// Claude Code or Codex into that folder the way npm lays a global install out. Used through TM_NPM_EXE; nothing is downloaded.
// TM_FAKE_NPM: ok (default), fail (npm ends with an error), wrong-version (the program says another one), broken (it does not
// start), breaks-in-place (it starts in the folder npm wrote, not once it is moved into place), other-launcher (the start file
// beside it is not the one you have). TM_FAKE_NPM_LOG: one line per call.
const fs = require('fs'); const path = require('path');
const argv = process.argv.slice(2); const mode = process.env.TM_FAKE_NPM || 'ok';
if (process.env.TM_FAKE_NPM_LOG) fs.appendFileSync(process.env.TM_FAKE_NPM_LOG, JSON.stringify(argv) + '\n');
const prefix = argv[argv.indexOf('--prefix') + 1]; const what = argv[argv.length - 1]; const at = what.lastIndexOf('@'); const pkg = what.slice(0, at); const version = what.slice(at + 1);
if (argv[0] !== 'install' || !argv.includes('-g') || !prefix || !version) { console.error('unexpected: ' + argv.join(' ')); process.exit(3); }
if (mode === 'fail') { console.error('npm error code ETARGET\nnpm error notarget No matching version found for ' + what); process.exit(1); }
write(prefix, pkg, mode === 'wrong-version' ? '0.0.1' : version, { pkgVersion: version, mode, note: 'new' });

// The files of one install. Also used by the tests to make the live one.
function write(base, name, version_, { pkgVersion = version_, mode: m = 'ok', note = '' } = {}) {
  const win = process.platform === 'win32'; const cmd = /codex/.test(name) ? 'codex' : 'claude';
  const dir = path.join(base, ...(win ? [] : ['lib']), 'node_modules', ...name.split('/')); fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, version: pkgVersion, bin: { [cmd]: 'bin/' + cmd + '.js' } }));
  if (note) fs.writeFileSync(path.join(dir, 'note.txt'), note);
  fs.writeFileSync(path.join(dir, 'bin', cmd + '.js'), `#!/usr/bin/env node
${m === 'broken' ? 'process.exit(9);' : ''}
${m === 'breaks-in-place' ? "if (!__dirname.includes('.tasmeer-multi')) process.exit(9);" : ''}
const a = process.argv.slice(2);
if (a.includes('--version')) console.log(${JSON.stringify(cmd === 'codex' ? 'codex-cli ' + version_ : version_ + ' (Claude Code)')});
else if (a.includes('--help')) console.log('--print --input-format --output-format --verbose --resume --model --effort --permission-mode --permission-prompt-tool --mcp-config --replay-user-messages --json --skip-git-repo-check --config --dangerously-bypass-approvals-and-sandbox');
`, { mode: 0o755 });
  if (win) {
    fs.writeFileSync(path.join(base, cmd + '.cmd'), `@node "%~dp0\\node_modules\\${name.split('/').join('\\')}\\bin\\${cmd}.js" %*\r\n${m === 'other-launcher' ? '@rem new\r\n' : ''}`);
    fs.writeFileSync(path.join(base, cmd), '#!/bin/sh\n'); fs.writeFileSync(path.join(base, cmd + '.ps1'), '# start\n');
  } else { fs.mkdirSync(path.join(base, 'bin'), { recursive: true }); const l = path.join(base, 'bin', cmd); fs.rmSync(l, { force: true }); fs.symlinkSync(path.join('..', 'lib', 'node_modules', ...name.split('/'), 'bin', cmd + '.js'), l); }
  return dir;
}
module.exports = { write };
