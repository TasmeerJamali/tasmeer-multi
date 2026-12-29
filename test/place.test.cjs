// The switch between this PC and Claude's cloud, its words (Dec 29, 2026; src/ui/place.js). How it looks and works: src/demo/place.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../src/ui/place');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('memory in words a person reads', () => {
  assert.deepEqual([P.gb(1434), P.gb(16384), P.gb(1024), P.gb(99), P.gb(0), P.gb(undefined)], ['1.4', '16', '1', '0.1', '0', '0']);
  assert.equal(P.freeText(1434, 16384), '1.4 of 16 GB'); assert.equal(P.lowText({ freeMb: 700, totalMb: 16166 }), "Only 0.7 of 16 GB of this PC's memory is free.");
});
test('a project: its branch and what is not saved in git, or why it cannot go', () => {
  assert.equal(P.projectWords({ branch: 'main', changed: 3 }), 'main, 3 changed files'); assert.equal(P.projectWords({ branch: 'main', changed: 1 }), 'main, 1 changed file'); assert.equal(P.projectWords({ branch: '', changed: 0 }), 'no unsaved changes'); assert.equal(P.projectWords({ branch: 'main', changed: 45804, many: 45387 }), 'main, 417 changed files'); assert.equal(P.projectWords({ branch: 'main', changed: 3, tooBig: true, mb: 327 }), 'too big to go along: 327 MB');
  assert.equal(P.staysWords(null), 'Your browsers and logins, files with keys (.env, token.txt), files git ignores, your own skills, and other folders.'); assert.match(P.staysWords({ name: 'shop', big: 212, bigMb: 236 }), /, and other folders\. Of shop also 212 large pictures, videos and the like \(236 MB\): the cloud takes only so much\.$/); assert.match(P.staysWords({ name: 'shop', big: 1, bigMb: 9 }), /Of shop also 1 large picture, video or the like \(9 MB\)/); assert.equal(P.staysWords({ name: 'shop', big: 0 }), P.staysWords(null)); assert.match(P.staysWords({ name: 'shop', many: 45375 }), /, and other folders\. Git does not know 45,375 files of shop yet: only those this chat worked on go along\.$/);
});
test('what a chat lately used that stays here, said before it goes', () => {
  const i = { uses: ['GitHub with your login', 'PowerShell'], projects: [{ top: 'C:\\a', name: 'neo', share: 1 }, { top: 'C:\\b', name: 'shop', share: 0.4 }, { top: 'C:\\c', name: 'old', share: 0.1 }] };
  assert.equal(P.lackText(i, 'C:\\a'), 'This chat lately used GitHub with your login, PowerShell and the project shop. It will not have them there: if its next step needs one, keep it on this PC.'); assert.equal(P.lackText({ uses: [], projects: i.projects.slice(0, 2) }, 'C:\\b'), 'This chat lately used the project neo. It will not have it there: if its next step needs it, keep it on this PC.');
  assert.equal(P.lackText({ uses: [], projects: [i.projects[0], i.projects[2]] }, 'C:\\a'), ''); assert.equal(P.lackText({ projects: [] }, ''), ''); assert.equal(P.lackText(null, ''), '');
});
test('since when: the time today, else the day too', () => {
  const at = new Date(2026, 11, 28, 14, 31).getTime(); assert.equal(P.sinceText(at, at + 3600e3), 'since 2:31 PM'); assert.equal(P.sinceText(at, at + 26 * 3600e3), 'since Dec 28, 2:31 PM'); assert.equal(P.sinceText(0), '');
});
test('a session on claude.ai is started in two places only, and both ask first for the login that only the user uses', () => {
  const all = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'demo' && e.name !== 'node_modules') walk(f); } else if (/\.c?js$/.test(e.name)) all.push(f); } }; for (const d of ['src', 'server']) walk(path.join(__dirname, '..', d)); const has = (re) => all.filter((f) => re.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(path.join(__dirname, '..'), f).replace(/\\/g, '/')).sort();
  assert.deepEqual(has(/\bcloud(Cli)?\.start\(/), ['src/cloudhub.js', 'src/projhub.js']); assert.deepEqual(has(/['"]--cloud['"=]/), ['src/cloud.js']); assert.deepEqual(has(/['"]--(remote-control|remote|rc)['"]/), []);
  const hub = read('src', 'cloudhub.js'); const deliver = hub.slice(hub.indexOf('async function deliver('), hub.indexOf('async function begin(')); assert.ok(deliver.indexOf('if (!ownLogin()) return') > 0 && deliver.indexOf('if (!ownLogin()) return') < deliver.indexOf('return begin(')); assert.equal(hub.split('begin(entry').length, 3, 'only deliver() begins one'); const proj = read('src', 'projhub.js'); const launch = proj.slice(proj.indexOf('async function launchCloud(')); assert.ok(launch.indexOf('d.cloudLogin(); if (!acct) return') > 0 && launch.indexOf('d.cloudLogin(); if (!acct) return') < launch.indexOf('d.cloud.start('));
});
test('every call of the switch reaches the hub, on the desktop and on the phone', () => {
  const pre = read('src', 'preload.js'); const net = read('src', 'net', 'multi.js'); const rpc = read('server', 'rpc.js'); const hub = read('src', 'cloudhub.js');
  for (const [name, channel] of [['placeInfo', 'place-info'], ['placeCloud', 'place-cloud'], ['placePc', 'place-pc'], ['placeAsk', 'place-ask'], ['placeLogin', 'place-login'], ['memoryNow', 'memory-now']]) { assert.ok(pre.includes(`${name}:`) && pre.includes(`'${channel}'`), 'desktop ' + name); assert.ok(net.includes(`${name}: '${channel}'`), 'phone ' + name); assert.ok(rpc.includes(`'${channel}'`), 'allowed ' + channel); assert.ok(hub.includes(`d.handle('${channel}'`), 'hub ' + channel); }
  for (const [name, channel] of [['onPlaceShow', 'place-show'], ['onMemory', 'memory']]) { assert.ok(pre.includes(`${name}: on('${channel}')`)); assert.ok(net.includes(`${name}: '${channel}'`)); }
});
