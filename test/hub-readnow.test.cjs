// Claude reads what you send while it works, in the hub (Dec 3, 2026; Tasmeer: "new mesg and a force msg claude ona
// curent task it should and must read that"). Each case runs a real hub in a child Node whose home is a copy of
// test/fixtures/home, with the fake Claude (scripted from Claude Code 2.1.331, tested that day). TM_FAKE_IN_FILE: every
// line the hub wrote to Claude Code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

function inChild(body, { env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubread-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); // a signed-in main account off Windows (made up)
  const argvFile = path.join(tmp, 'argv.jsonl'); const inFile = path.join(tmp, 'in.jsonl');
  const script = `
    const fs = require('fs');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, d]), menu: () => {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 10000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const K = ${JSON.stringify(CHAT)};
    const lives = () => ev('live').filter((d) => d.key === K).map((d) => d.live);
    const live = () => lives().pop();
    const stepping = () => { const l = live(); return !!(l && !l.done && l.running && l.running.length); };
    const ends = () => lives().filter((l, i, a) => i > 0 && a[i - 1] && !a[i - 1].done && (!l || l.done)).length; // runs that ended so far
    const PROJ = ${JSON.stringify(path.join(home, '.claude', 'projects'))};
    const texts = () => { const out = []; for (const d of fs.readdirSync(PROJ)) { let names = []; try { names = fs.readdirSync(PROJ + '/' + d); } catch { continue; } for (const n of names) if (n.endsWith('.jsonl')) for (const l of fs.readFileSync(PROJ + '/' + d + '/' + n, 'utf8').split('\\n')) { try { const o = JSON.parse(l); if (o.type === 'assistant') for (const c of o.message.content || []) if (c.type === 'text') out.push(c.text); } catch {} } } return out.join(' | '); }; // what Claude wrote, from its chat files
    const queue = () => { const q = ev('queue').filter((d) => d.key === K).pop(); return q ? q.items.map((i) => i.text) : []; };
    const PREFS_FILE = ${JSON.stringify(path.join(data, 'prefs.json'))};
    const inbox = () => { try { return fs.readFileSync(${JSON.stringify(inFile)}, 'utf8').split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const starts = () => { try { return fs.readFileSync(${JSON.stringify(argvFile)}, 'utf8').trim().split('\\n').length; } catch { return 0; } };
    const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_FAKE_IN_FILE: inFile,
    TM_BG_GRACE_MS: '300', TM_FAKE_STEP_MS: '3000', TM_FAKE_NOW_GRACE_MS: '100', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (out && out.threw) throw new Error(out.threw);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ }
  return out;
}

test('a message typed while Claude works goes into the reply at once: no queue, read after the step it is on', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    const r = await hub.handlers.send(null, K, 'also this');
    const said = (live().said || []).map((m) => ({ text: m.text, taken: m.taken, now: !!m.now, id: !!m.id }));
    const queued = queue();
    await until(() => ends() >= 1, 15000, 'the reply');
    return { r, said, queued, texts: texts(), starts: starts() };`);
  assert.equal(got.r, 'sent-in');
  assert.deepEqual(got.said, [{ text: 'also this', taken: false, now: false, id: true }]);
  assert.deepEqual(got.queued, []);
  assert.match(got.texts, /STEP DONE, also this/, 'Claude read it at the end of the step, in the same reply');
  assert.equal(got.starts, 1, 'one process');
});

test('Send now goes in with priority "now": the step is cut short and Claude reads it at once', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    const t0 = Date.now();
    const r = await hub.handlers['send-now'](null, K, 'read this now');
    const said = (live().said || []).map((m) => ({ text: m.text, now: !!m.now }));
    await until(() => ends() >= 1, 15000, 'the reply');
    return { r, said, ms: Date.now() - t0, texts: texts(), prio: (inbox().filter((m) => m.type === 'user')[1] || {}).priority || null };`);
  assert.equal(got.r, 'sent-now');
  assert.deepEqual(got.said, [{ text: 'read this now', now: true }]);
  assert.equal(got.prio, 'now');
  assert.ok(got.ms < 2500, 'the 3 s step was cut short: ' + got.ms);
  assert.match(got.texts, /ANSWER read this now/);
});

test('Read it now: a message waiting behind the step is read at once', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    const t0 = Date.now();
    await hub.handlers.send(null, K, 'just answer the buyer one');
    const ok = await hub.handlers['read-now'](null, K);
    const reading = !!live().reading;
    await until(() => ends() >= 1, 15000, 'the reply');
    return { ok, reading, ms: Date.now() - t0, texts: texts(), again: await hub.handlers['read-now'](null, K) };`);
  assert.equal(got.ok, true);
  assert.equal(got.reading, true, 'the window can say the step is being stopped');
  assert.ok(got.ms < 2500, 'the 3 s step was cut short: ' + got.ms);
  assert.match(got.texts, /ANSWER just answer the buyer one/);
  assert.equal(got.again, false, 'nothing runs any more');
});

test('Take back: the words come back and Claude never gets them', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    await hub.handlers.send(null, K, 'oops, not this');
    const id = live().said[0].id;
    const back = await hub.handlers['take-back'](null, K, id);
    const said = (live().said || []).map((m) => m.text);
    await until(() => ends() >= 1, 15000, 'the reply');
    return { back, said, texts: texts() };`);
  assert.equal(got.back, 'oops, not this');
  assert.deepEqual(got.said, []);
  assert.doesNotMatch(got.texts, /oops/);
  assert.match(got.texts, /STEP DONE/);
});

test('Stop with a message waiting: it is not lost, it goes back to the queue and is sent next', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    await hub.handlers.send(null, K, 'next please');
    await hub.handlers.stop(null, K);
    await until(() => queue().includes('next please'), 5000, 'back in the queue');
    await until(() => /ANSWER next please/.test(texts()), 15000, 'sent next');
    const cancel = inbox().some((m) => m.type === 'control_request' && m.request.subtype === 'interrupt' && m.request.cancel_queued === true);
    return { cancel, starts: starts(), left: queue() };`);
  assert.equal(got.cancel, true, 'Claude Code was told to drop its copy');
  assert.equal(got.starts, 2, 'a new run answered it');
  assert.deepEqual(got.left, []);
});

test('An error while a message waits: Claude Code takes it next, in the same run, and it is answered once', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP][FAIL] a step that fails');
    await until(stepping, 8000, 'the step');
    await hub.handlers.send(null, K, 'then do this');
    await until(() => /ANSWER then do this/.test(texts()), 15000, 'answered');
    await until(() => ends() >= 1, 8000, 'the reply');
    await wait(500);
    return { starts: starts(), answers: (texts().match(/ANSWER then do this/g) || []).length, queued: queue() };`, { env: { TM_FAKE_STEP_MS: '600' } });
  assert.equal(got.starts, 1, 'the same run answered it');
  assert.equal(got.answers, 1, 'once');
  assert.deepEqual(got.queued, []);
});

test('A message Claude Code never takes: the reply ends after a quiet spell and the message goes next, answered once', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP][HALT] a step');
    await until(stepping, 8000, 'the step');
    await hub.handlers.send(null, K, 'still here');
    await until(() => /ANSWER still here/.test(texts()), 15000, 'sent next');
    return { starts: starts(), answers: (texts().match(/ANSWER still here/g) || []).length };`, { env: { TM_FAKE_STEP_MS: '600', TM_TURN_GAP_MS: '500' } });
  assert.equal(got.answers, 1);
});

// Review, Dec 3: quitting runs Stop on every reply, which puts its unread messages back in the queue, but the queue
// was saved 250 ms later, after the app had gone. A message waiting in a reply was lost on quit.
test('quitting while a message waits in a reply keeps it in the queue for the next start', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    await hub.handlers.send(null, K, 'keep me');
    hub.shutdown();
    const saved = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'));
    return { queued: ((saved.queue || {})[K] || []).map((i) => i.prompt) };`);
  assert.deepEqual(got.queued, ['keep me']);
});

test('a message typed after the settings changed mid-reply still waits for the reply to end (it runs with the new ones)', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[STEP] a long step');
    await until(stepping, 8000, 'the step');
    await hub.handlers['set-prefs'](null, K, { model: 'opus' });
    const r = await hub.handlers.send(null, K, 'with the new model');
    return { r, queued: queue(), said: (live().said || []).length };`);
  assert.equal(got.r, 'queued');
  assert.deepEqual(got.queued, ['with the new model']);
  assert.equal(got.said, 0);
});

test('after a reply, with a helper still working: a model and effort change is made in the live process, and the message goes at once', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[BG] start a helper');
    await until(() => ends() >= 1, 8000, 'the reply');
    await hub.handlers['set-prefs'](null, K, { model: 'sonnet', effort: 'low' });
    const t0 = Date.now();
    const r = await hub.handlers.send(null, K, 'two');
    await until(() => /ANSWER two/.test(texts()), 8000, 'the answer');
    const ms = Date.now() - t0;
    const asks = inbox().filter((m) => m.type === 'control_request').map((m) => m.request);
    return { r, ms, starts: starts(), asks, queued: queue(), notes: ev('queue').filter((d) => d.key === K).flatMap((d) => d.items.map((i) => i.note)) };`, { env: { TM_FAKE_HELPER_MS: '6000' } });
  assert.equal(got.r, 'queued', 'it waits only for Claude Code to take the change');
  assert.ok(got.ms < 3000, 'answered while the helper still works: ' + got.ms);
  assert.match(String(got.notes[0]), /Changing the model and the effort/);
  assert.equal(got.starts, 1, 'the same process: its helper keeps working');
  assert.deepEqual(got.asks, [{ subtype: 'set_model', model: 'sonnet' }, { subtype: 'apply_flag_settings', settings: { effortLevel: 'low' } }]);
  assert.deepEqual(got.queued, []);
});

// Review, Dec 3: a change Claude Code refuses was taken as made, and the message ran on the old model.
test('after a reply, with a helper still working: a model Claude Code refuses to switch to waits for the helper, as before', () => {
  const got = inChild(`
    await hub.handlers.send(null, K, '[BG] start a helper');
    await until(() => ends() >= 1, 8000, 'the reply');
    await hub.handlers['set-prefs'](null, K, { model: 'refuse-me' });
    const r = await hub.handlers.send(null, K, 'three');
    await until(() => inbox().some((m) => m.type === 'control_request' && m.request.subtype === 'set_model'), 5000, 'the change asked');
    await wait(800);
    const q = ev('queue').filter((d) => d.key === K).pop();
    return { r, waiting: queue(), note: q && q.items[0] && q.items[0].note, answered: /ANSWER three/.test(texts()), starts: starts() };`, { env: { TM_FAKE_HELPER_MS: '6000' } });
  assert.equal(got.r, 'queued');
  assert.deepEqual(got.waiting, ['three']);
  assert.match(String(got.note), /Waits for the helpers to finish \(you changed the model\)/);
  assert.equal(got.answered, false, 'not answered by the old model');
  assert.equal(got.starts, 1);
});

test('after a reply, with a helper still working: a switch to full access still waits for the helper', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, K, { mode: 'edit' });
    await hub.handlers.send(null, K, '[BG] start a helper');
    await until(() => ends() >= 1, 8000, 'the reply');
    await hub.handlers['set-prefs'](null, K, { mode: 'full' });
    const r = await hub.handlers.send(null, K, 'three');
    const q = ev('queue').filter((d) => d.key === K).pop();
    return { r, note: q && q.items[0] && q.items[0].note, starts: starts() };`, { env: { TM_FAKE_HELPER_MS: '6000' } });
  assert.equal(got.r, 'queued');
  assert.match(String(got.note), /mode/);
  assert.equal(got.starts, 1);
});
