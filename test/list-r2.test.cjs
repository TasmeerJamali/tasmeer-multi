// Round 2, the LIST (Dec 21, 2026): the "Folder names" switch, the official engine logos, and the filter button that shows the filter's logo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const SRC = path.join(__dirname, '..', 'src');
const C = require(path.join(SRC, 'ui', 'side-core.js'));
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');

test('filterView: All is the plain filter icon; each other filter says what it shows', () => {
  assert.deepEqual(C.filterView('all'), { on: false, engine: null, glyph: null, label: 'All chats', tip: 'Filter the chats' });
  assert.deepEqual(C.filterView(undefined), C.filterView('all'));
  const claude = C.filterView('claude'); assert.equal(claude.on, true); assert.equal(claude.engine, 'claude'); assert.equal(claude.glyph, null);
  assert.match(claude.tip, /Claude/); assert.match(claude.tip, /Filter the chats/);
  assert.equal(C.filterView('codex').engine, 'codex'); assert.match(C.filterView('codex').tip, /Codex/);
  assert.equal(C.filterView('antigravity').engine, 'antigravity'); assert.match(C.filterView('antigravity').tip, /Gemini/);
  const star = C.filterView('star'); assert.equal(star.engine, null); assert.equal(star.glyph, 'starFill'); assert.match(star.tip, /Starred/);
  const arch = C.filterView('archived'); assert.equal(arch.glyph, 'archive'); assert.match(arch.tip, /Archived/);
  assert.equal(C.filterView('nonsense').on, false, 'an unknown filter is treated as All');
});

test('brand.css: the three official marks, with source, version, licence and the trademark note', () => {
  const css = read('ui', 'brand.css');
  const head = css.slice(0, css.indexOf('*/'));
  for (const w of ['Simple Icons', 'CC0-1.0', '16.41.0', '15.22.0', 'D97757', '8E75B2', 'trademarks of Anthropic', 'OpenAI', 'Google']) assert.ok(head.includes(w), 'the header says ' + w);
  for (const eng of ['claude', 'codex', 'antigravity', 'mixed', 'dot']) assert.ok(new RegExp('\\.emark\\.' + eng + '\\b').test(css), 'a rule for .emark.' + eng);
  // the three shapes are the real Simple Icons paths (their first move commands)
  const decoded = (css.match(/data:image\/svg\+xml,[^"]+/g) || []).map(decodeURIComponent).join(' ');
  assert.ok(decoded.includes('m4.7144 15.9555 4.7174-2.6471'), 'Claude path');
  assert.ok(decoded.includes('M22.2819 9.8211a5.9847'), 'OpenAI path');
  assert.ok(decoded.includes('M11.04 19.32Q12 21.51 12 24'), 'Gemini path');
  assert.ok(!/gradient/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'no invented gradient');
});

test('brand.css is linked after clean-composer.css and cached for the phone', () => {
  const html = read('app.html'); assert.ok(html.indexOf('ui/brand.css') > html.indexOf('ui/clean-composer.css'), 'linked after clean-composer.css');
  assert.ok(read('net', 'sw.js').includes("'/ui/brand.css'"), 'in the service worker FILES');
});

test('no coloured box is drawn for an engine any more (the old selectors are overridden, not the markup)', () => {
  const css = read('ui', 'brand.css');
  assert.match(css, /\.emark\s*\{[^}]*border-radius: 0/); assert.match(css, /\.emark\s*\{[^}]*border: 0/);
});

function inChild(body) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-list2-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true }); fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const script = `
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false }, keepAwake() {} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const orgs = () => rec.filter(([c]) => c === 'org').map(([, d]) => d);
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"` };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a child still closing */ }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('Folder names: on by default, a settings item switches it, the choice is remembered in the org snapshot', () => {
  const got = inChild(`
    const first = orgs().pop();
    await hub.handlers['settings-menu'](); const m1 = rec.filter(([c]) => c === '(menu)').pop()[1];
    const item = m1.find((i) => i.label === 'Folder names');
    const before = item && item.checked; const compactAfter = m1.findIndex((i) => i.label === 'Compact list'); const at = m1.indexOf(item);
    item.click(); await wait(200);
    const off = orgs().pop();
    await hub.handlers['settings-menu'](); const m2 = rec.filter(([c]) => c === '(menu)').pop()[1];
    const checkedAfter = m2.find((i) => i.label === 'Folder names').checked;
    m2.find((i) => i.label === 'Folder names').click(); await wait(200);
    return { first: first.folderNames, before, at, compactAfter, off: off.folderNames, checkedAfter, back: orgs().pop().folderNames };`);
  assert.equal(got.first, true, 'default: names shown'); assert.equal(got.before, true);
  assert.ok(got.at >= 0 && got.compactAfter >= 0 && Math.abs(got.at - got.compactAfter) === 1, 'the item sits next to Compact list');
  assert.equal(got.off, false); assert.equal(got.checkedAfter, false); assert.equal(got.back, true);
});
