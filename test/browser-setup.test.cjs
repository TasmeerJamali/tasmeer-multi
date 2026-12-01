// Plugging a browser profile in (Nov 30, 2026): each profile gets its own copy of the extension, with a key
// only that profile holds (pairing.json), so the app knows which browser is talking and nothing else can.
// The extension's id is fixed by the public key in its manifest, the way Chrome computes it, so the app can
// check where a connection comes from.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const setup = require('../src/browsers/setup.js');
const { labelOf } = require('../src/browsers/profiles.js');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'extension', 'manifest.json'), 'utf8'));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const profile = (id, name) => { const [browserKey, folder] = id.split(':'); return { id, browserKey, browser: { chrome: 'Chrome', edge: 'Edge', brave: 'Brave' }[browserKey], folder, name, exe: 'C:\\b\\' + browserKey + '.exe', extensionsUrl: browserKey + '://extensions/' }; };
function srcExt() { // a stand-in for src/extension: a few files, one in a sub-folder
  const d = tmp('tm-ext-src-');
  fs.writeFileSync(path.join(d, 'manifest.json'), '{"name":"x"}');
  fs.writeFileSync(path.join(d, 'background.js'), '// v1');
  fs.mkdirSync(path.join(d, 'icons'));
  fs.writeFileSync(path.join(d, 'icons', '16.png'), 'png');
  return d;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

test('the extension id comes from the manifest key, 32 letters a to p, always the same', () => {
  const id = setup.extensionId(manifest.key);
  assert.match(id, /^[a-p]{32}$/);
  assert.equal(setup.extensionId(manifest.key), id);
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  assert.notEqual(setup.extensionId(other), id);
  // Chrome's rule: sha256 of the key's bytes, the first 32 hex digits, each digit 0-f written as a letter a-p
  const hex = crypto.createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32);
  assert.equal(id, [...hex].map((d) => 'abcdefghijklmnop'[parseInt(d, 16)]).join(''));
});

test('a profile gets its own copy with its own key and the app ports', () => {
  const userData = tmp('tm-ud-'); const src = srcExt(); const store = { profiles: {} };
  const ps = [profile('chrome:Default', 'Personal'), profile('chrome:Profile 1', 'work.example.com')];
  const dirs = ps.map((p) => {
    const key = setup.ensureKey(store, p.id);
    assert.equal(setup.ensureKey(store, p.id), key, 'the same key every time');
    const destDir = setup.copyDirFor(userData, p);
    setup.writeCopy({ srcDir: src, destDir, pairing: { key, label: labelOf(p) } });
    return destDir;
  });
  assert.notEqual(dirs[0], dirs[1]);
  const pair = dirs.map((d) => readJson(path.join(d, 'pairing.json')));
  assert.match(pair[0].key, /^[0-9a-f]{64}$/);
  assert.notEqual(pair[0].key, pair[1].key);
  assert.deepEqual(pair[0], { key: store.profiles['chrome:Default'].key, kid: setup.kidOf(store.profiles['chrome:Default'].key), ports: [47835, 47836, 47837, 47838, 47839], label: "Chrome 'Personal'", idleMs: 30000, cmdMs: 25000 });
  assert.match(pair[0].kid, /^[0-9a-f]{16}$/, 'the link names the key by an id; the key itself never travels');
  assert.equal(fs.readFileSync(path.join(dirs[1], 'background.js'), 'utf8'), '// v1');
  assert.equal(fs.readFileSync(path.join(dirs[1], 'icons', '16.png'), 'utf8'), 'png');
  assert.deepEqual(store.profiles['chrome:Profile 1'], { key: pair[1].key, allowed: true, seenAt: null, version: null, pausedAt: null });
  assert.deepEqual(setup.PORTS, [47835, 47836, 47837, 47838, 47839]);
  assert.equal(setup.IDLE_MS, 30000);
  // tests pass their own ports and idle time
  const t = tmp('tm-copy-');
  setup.writeCopy({ srcDir: src, destDir: t, pairing: { key: 'k', label: 'L', ports: [47911], idleMs: 1500, cmdMs: 3000 } });
  assert.deepEqual(readJson(path.join(t, 'pairing.json')), { key: 'k', kid: setup.kidOf('k'), ports: [47911], label: 'L', idleMs: 1500, cmdMs: 3000 });
});

test('copy folder names have no spaces', () => {
  const ud = tmp('tm-ud-');
  assert.ok(setup.copyDirFor(ud, profile('chrome:Profile 1', 'x')).endsWith(path.join('browser-extension', 'chrome-Profile-1')));
  assert.ok(setup.copyDirFor(ud, profile('edge:Default', 'x')).endsWith(path.join('browser-extension', 'edge-Default')));
  assert.ok(!/\s/.test(path.basename(setup.copyDirFor(ud, profile('brave:Guest  Profile 2', 'x')))));
});

test('refreshCopies rewrites changed files and keeps each key', () => {
  const userData = tmp('tm-ud-'); const src = srcExt(); const store = { profiles: {} };
  const p1 = profile('chrome:Default', 'Personal'); const p2 = profile('edge:Default', 'Profile 1');
  const key = setup.ensureKey(store, p1.id);
  const dir = setup.copyDirFor(userData, p1);
  setup.writeCopy({ srcDir: src, destDir: dir, pairing: { key, label: labelOf(p1) } });
  fs.writeFileSync(path.join(src, 'background.js'), '// v2'); // the app was updated
  setup.refreshCopies({ srcDir: src, userData, profiles: [{ ...p1, name: 'Personal 2' }, p2], store });
  assert.equal(fs.readFileSync(path.join(dir, 'background.js'), 'utf8'), '// v2');
  const pair = readJson(path.join(dir, 'pairing.json'));
  assert.equal(pair.key, key);
  assert.equal(pair.label, "Chrome 'Personal 2'");
  assert.ok(!fs.existsSync(setup.copyDirFor(userData, p2)), 'a profile never plugged in gets no copy');
});

test('the store survives a restart and a broken file', () => {
  const d = tmp('tm-store-'); const f = path.join(d, 'browsers.json');
  assert.deepEqual(setup.loadStore(f), { profiles: {} });
  const store = { profiles: { 'chrome:Default': { key: 'a'.repeat(64), allowed: false, seenAt: 5, version: '1.0.0', pausedAt: null } } };
  setup.saveStore(f, store);
  assert.deepEqual(setup.loadStore(f), store);
  assert.deepEqual(fs.readdirSync(d), ['browsers.json'], 'no .tmp left behind');
  fs.writeFileSync(f, '{broken');
  assert.deepEqual(setup.loadStore(f), { profiles: {} });
});

test('openPageArgs opens that profile on its extensions page', () => {
  assert.deepEqual(setup.openPageArgs(profile('chrome:Profile 1', 'x')), { exe: 'C:\\b\\chrome.exe', args: ['--profile-directory=Profile 1', 'chrome://extensions/'] });
  assert.deepEqual(setup.openPageArgs(profile('edge:Default', 'x')).args, ['--profile-directory=Default', 'edge://extensions/']);
  assert.equal(setup.openPageArgs({ ...profile('brave:Default', 'x'), exe: null }), null);
});
