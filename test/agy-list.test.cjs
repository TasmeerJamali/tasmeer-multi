// The Antigravity chats in the list (src/agy.js list()): asked every 3 s, read again only when Antigravity wrote something
// (Dec 22, 2026). A child Node with a made-up home; the chats have names of their own, so no chat database is opened.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('the same list until something is written, and every change shows', { skip: process.platform !== 'win32' && 'Antigravity is read on Windows only' }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-agyl-')); const D = path.join(home, '.gemini', 'antigravity'); for (const d of ['conversations', 'annotations', 'brain']) fs.mkdirSync(path.join(D, d), { recursive: true });
  const script = `const fs = require('fs'); const path = require('path'); const D = ${JSON.stringify(D)}; const agy = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'agy.js'))}); const wait = () => new Promise((r) => setTimeout(r, 200));
    const chat = (id, t) => { fs.writeFileSync(path.join(D, 'conversations', id + '.db'), 'x'); fs.writeFileSync(path.join(D, 'annotations', id + '.pbtxt'), 'title:"' + t + '"'); }; const names = (l) => l.map((x) => x.title).sort().join(',');
    (async () => { const out = {}; chat('a', 'One'); const l1 = await agy.list(); out.first = names(l1); await wait(); const l2 = await agy.list(); out.kept = (await agy.list()) === l2;
      fs.writeFileSync(path.join(D, 'conversation_summaries.db-shm'), 'read by someone'); fs.writeFileSync(path.join(D, 'brain', 'x.txt'), 'not a chat'); await wait(); out.notOurs = (await agy.list()) === l2;
      fs.writeFileSync(path.join(D, 'annotations', 'a.pbtxt'), 'title:"Uno"'); await wait(); out.renamed = names(await agy.list()); chat('b', 'Two'); await wait(); out.added = names(await agy.list()); fs.rmSync(path.join(D, 'conversations', 'a.db')); await wait(); out.gone = names(await agy.list()); agy.unfollow(); return out; })().then((o) => { process.stdout.write(JSON.stringify(o)); process.exit(0); }, (e) => { process.stdout.write(JSON.stringify({ threw: String(e.stack) })); process.exit(0); });`;
  try { const got = JSON.parse(execFileSync(process.execPath, ['-e', script], { env: { ...process.env, HOME: home, USERPROFILE: home, TM_NODE: process.execPath }, encoding: 'utf8', windowsHide: true, timeout: 30000 })); assert.deepEqual(got, { first: 'One', kept: true, notOurs: true, renamed: 'Uno', added: 'Two,Uno', gone: 'Two' }); }
  finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
