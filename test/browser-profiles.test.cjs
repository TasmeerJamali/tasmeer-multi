// Which browser profiles are on this PC: the Browsers panel lists every Chrome, Edge and Brave profile,
// found the way the browsers themselves keep them, in each one's `Local State` file (Nov 30, 2026).
// The names here are made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { findProfiles, labelOf } = require('../src/browsers/profiles.js');

const USER_DATA = { chrome: 'Google\\Chrome\\User Data', edge: 'Microsoft\\Edge\\User Data', brave: 'BraveSoftware\\Brave-Browser\\User Data' };

// A fake PC: one temp folder standing in for %LOCALAPPDATA%, one for Program Files, one for Program Files (x86).
// browsers = { chrome: { localState: <object or raw string>, folders: ['Default', ...] }, ... }
function pc(browsers, exes = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-browsers-'));
  const localAppData = path.join(root, 'Local'); const programFiles = path.join(root, 'PF'); const programFilesX86 = path.join(root, 'PF86');
  for (const [key, b] of Object.entries(browsers)) {
    const ud = path.join(localAppData, USER_DATA[key]);
    fs.mkdirSync(ud, { recursive: true });
    if (b.localState !== undefined) fs.writeFileSync(path.join(ud, 'Local State'), typeof b.localState === 'string' ? b.localState : JSON.stringify(b.localState));
    for (const f of b.folders || []) fs.mkdirSync(path.join(ud, f), { recursive: true });
  }
  for (const e of exes) { const f = path.join(root, e); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ''); }
  return { root, localAppData, programFiles, programFilesX86 };
}
const state = (names, order) => ({ profile: { info_cache: Object.fromEntries(Object.entries(names).map(([f, name]) => [f, { name }])), ...(order ? { profiles_order: order } : {}) } });

test('lists each profile of each installed browser with its own name', () => {
  const p = pc({
    chrome: { localState: state({ Default: 'Personal', 'Profile 1': 'work.example.com' }), folders: ['Default', 'Profile 1'] },
    edge: { localState: state({ Default: 'Profile 1' }), folders: ['Default'] },
  }, ['PF\\Google\\Chrome\\Application\\chrome.exe', 'PF86\\Microsoft\\Edge\\Application\\msedge.exe']);
  const list = findProfiles(p);
  assert.deepEqual(list.map((x) => x.id), ['chrome:Default', 'chrome:Profile 1', 'edge:Default']);
  assert.equal(labelOf(list[1]), "Chrome 'work.example.com'");
  assert.equal(list[2].extensionsUrl, 'edge://extensions/');
  assert.deepEqual({ ...list[1] }, {
    id: 'chrome:Profile 1', browserKey: 'chrome', browser: 'Chrome', folder: 'Profile 1', name: 'work.example.com',
    userDataDir: path.join(p.localAppData, USER_DATA.chrome), exe: path.join(p.programFiles, 'Google\\Chrome\\Application\\chrome.exe'), extensionsUrl: 'chrome://extensions/',
  });
  assert.equal(list[2].exe, path.join(p.programFilesX86, 'Microsoft\\Edge\\Application\\msedge.exe'));
  assert.equal(labelOf(list[2]), "Edge 'Profile 1'");
});

test('follows profiles_order when Local State has it', () => {
  const p = pc({ chrome: { localState: state({ Default: 'Personal', 'Profile 1': 'work.example.com' }, ['Profile 1', 'Default']), folders: ['Default', 'Profile 1'] } });
  assert.deepEqual(findProfiles(p).map((x) => x.folder), ['Profile 1', 'Default']);
});

test('skips a browser whose Local State is missing or not JSON', () => {
  const p = pc({
    chrome: { folders: ['Default'] }, // no Local State at all
    brave: { localState: '{oops', folders: ['Default'] },
    edge: { localState: state({ Default: 'Profile 1' }), folders: ['Default'] },
  });
  assert.deepEqual(findProfiles(p).map((x) => x.id), ['edge:Default']);
});

test('skips a profile whose folder is gone', () => {
  const p = pc({ chrome: { localState: state({ Default: 'Personal', 'Profile 2': 'Side project' }), folders: ['Default'] } });
  assert.deepEqual(findProfiles(p).map((x) => x.id), ['chrome:Default']);
});

test('exe is null when no candidate exists', () => {
  const p = pc({ brave: { localState: state({ Default: 'Personal' }), folders: ['Default'] } });
  const [b] = findProfiles(p);
  assert.equal(b.id, 'brave:Default');
  assert.equal(b.exe, null);
  assert.equal(b.extensionsUrl, 'brave://extensions/');
});
