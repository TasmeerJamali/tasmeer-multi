// Which files a chat may attach to a page (Dec 2, 2026): whole paths to real files, each at most 100 MB, never a
// secrets file. Checked in the app before anything is sent to the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkUploadFiles } = require('../src/browsers/uploads.js');

const file = (size = 10) => ({ isDirectory: () => false, isFile: () => true, size });
const folder = () => ({ isDirectory: () => true, isFile: () => false, size: 0 });
const statOf = (map) => (f) => { if (!(f in map)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; } return map[f]; };

test('whole paths to real files pass', () => {
  assert.deepEqual(checkUploadFiles(['C:\\Users\\you\\a.pdf', 'C:\\Users\\you\\b.png'], statOf({ 'C:\\Users\\you\\a.pdf': file(), 'C:\\Users\\you\\b.png': file(5) })), { files: ['C:\\Users\\you\\a.pdf', 'C:\\Users\\you\\b.png'] });
});

test('a relative path is refused', () => {
  assert.deepEqual(checkUploadFiles(['docs\\a.pdf'], statOf({})), { error: 'Give whole paths, like C:\\Users\\you\\file.pdf: "docs\\a.pdf" is not one.' });
});

test('a missing file is refused', () => {
  assert.deepEqual(checkUploadFiles(['C:\\x\\gone.pdf'], statOf({})), { error: 'There is no file at C:\\x\\gone.pdf.' });
});

test('a folder is refused', () => {
  assert.deepEqual(checkUploadFiles(['C:\\x\\docs'], statOf({ 'C:\\x\\docs': folder() })), { error: 'C:\\x\\docs is a folder, not a file.' });
});

test('a file over 100 MB is refused', () => {
  assert.deepEqual(checkUploadFiles(['C:\\x\\big.zip'], statOf({ 'C:\\x\\big.zip': file(100 * 1024 * 1024 + 1) })), { error: 'big.zip is over 100 MB.' });
  assert.deepEqual(checkUploadFiles(['C:\\x\\ok.zip'], statOf({ 'C:\\x\\ok.zip': file(100 * 1024 * 1024) })), { files: ['C:\\x\\ok.zip'] });
});

test('secrets files are refused', () => {
  for (const name of ['.env', 'server.pem', 'a.key', 'b.p12', 'c.pfx', 'vault.kdbx', 'id_rsa', 'id_rsa.pub', 'id_ed25519', 'credentials.json', 'credentials-prod.json', 'auth.json', 'SERVER.PEM']) {
    const f = 'C:\\x\\' + name;
    assert.deepEqual(checkUploadFiles([f], statOf({ [f]: file() })), { error: `${name} looks like a secrets file; Tasmeer Multi does not upload those.` }, name);
  }
  const ok = 'C:\\x\\keys.txt';
  assert.deepEqual(checkUploadFiles([ok], statOf({ [ok]: file() })), { files: [ok] });
});

test('no files is refused', () => {
  assert.deepEqual(checkUploadFiles([], statOf({})), { error: 'Say which files to upload ("files").' });
});
