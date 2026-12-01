// Which files a chat may attach to a page (Dec 2, 2026): whole paths to real files, each at most 100 MB, never a
// file that holds secrets. Checked in the app, before the browser is asked to attach anything.
const fs = require('fs');
const path = require('path');

const MAX_BYTES = 100 * 1024 * 1024;
const SECRET_NAME = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|kdbx)|id_rsa.*|id_ed25519.*|credentials.*\.json|auth\.json)$/i;
const baseOf = (f) => String(f).split(/[\\/]/).filter(Boolean).pop() || String(f);

const bareOf = (f) => baseOf(f).replace(/[. ]+$/, ''); // Windows drops trailing dots and spaces: "a.pem." opens a.pem

// realFn: where a link really points (a file named ok.txt that is a link to .env is still .env).
function checkUploadFiles(files, statFn = fs.statSync, realFn = fs.realpathSync) {
  if (!Array.isArray(files) || !files.length) return { error: 'Say which files to upload ("files").' };
  for (const f of files) {
    if (typeof f !== 'string' || !(path.win32.isAbsolute(f) || path.posix.isAbsolute(f))) return { error: `Give whole paths, like C:\\Users\\you\\file.pdf: "${f}" is not one.` };
    const base = baseOf(f);
    if (SECRET_NAME.test(bareOf(f))) return { error: `${bareOf(f)} looks like a secrets file; Tasmeer Multi does not upload those.` };
    let st;
    try { st = statFn(f); } catch { return { error: `There is no file at ${f}.` }; }
    if (st.isDirectory()) return { error: `${f} is a folder, not a file.` };
    if (!st.isFile()) return { error: `There is no file at ${f}.` };
    let real = null; try { real = realFn(f); } catch { /* no real path: the name above stands */ }
    if (real && SECRET_NAME.test(bareOf(real))) return { error: `${bareOf(real)} looks like a secrets file; Tasmeer Multi does not upload those.` };
    if (st.size > MAX_BYTES) return { error: `${base} is over 100 MB.` };
  }
  return { files: files.slice() };
}

module.exports = { checkUploadFiles, MAX_BYTES };
