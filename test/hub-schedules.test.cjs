// Scheduled messages, unattended-run safety and "Continue at reset", through a real hub (Dec 18, 2026). Each case runs the hub
// in a child Node with a made-up home, the fake Claude (test/fixtures/fake-claude.cjs) and a clock the case moves
// (TM_SCHEDULE_CLOCK_FILE holds milliseconds; the timer ticks every 100 ms). The fake writes how it was started to
// TM_FAKE_ARGV_FILE and every line the app wrote to it to TM_FAKE_IN_FILE.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHAT = 'claude:' + MAIN;
const T0 = Date.parse('2026-12-18T12:00:00Z'); const H = 3600e3;

function inChild(body, { env: extra = {}, prefs = null, files = {}, setup = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubsched-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  fs.writeFileSync(path.join(tmp, 'clock'), String(T0));
  const work = path.join(tmp, 'work'); fs.mkdirSync(work);
  if (prefs) fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify(prefs));
  for (const [n, v] of Object.entries(files)) fs.writeFileSync(path.join(data, n), typeof v === 'string' ? v : JSON.stringify(v));
  if (setup) setup({ home, data, work });
  const argvFile = path.join(tmp, 'argv.jsonl'); const inFile = path.join(tmp, 'in.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify: (n) => rec.push(['(notify)', { title: n.title, body: n.body }]), attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(30); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const HOME = ${JSON.stringify(home)}; const WORK = ${JSON.stringify(work)}; const CLOCK = ${JSON.stringify(path.join(tmp, 'clock'))};
    const T0 = ${T0}; const H = 3600e3; const CHAT = ${JSON.stringify(CHAT)};
    const setClock = (ms) => fs.writeFileSync(CLOCK, String(ms));
    const lines = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const argvs = () => lines(${JSON.stringify(argvFile)}).filter((x) => Array.isArray(x.argv));
    const told = () => lines(${JSON.stringify(inFile)}).filter((m) => m.type === 'user').map((m) => (typeof m.message.content === 'string' ? m.message.content : JSON.stringify(m.message.content)));
    const post = (port, body) => new Promise((res, rej) => { const req = http.request({ host: '127.0.0.1', port: Number(port), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }); req.on('error', rej); req.end(JSON.stringify(body)); });
    const toolEnvOf = (a) => JSON.parse(fs.readFileSync(a.argv[a.argv.indexOf('--mcp-config') + 1].replace(/"/g, ''), 'utf8')).mcpServers.tasmeer_multi.env;
    const prefsNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const list = async () => (await hub.handlers.schedules()).items;
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_FAKE_IN_FILE: inFile, TM_BG_GRACE_MS: '300',
    TM_SCHEDULE_CLOCK_FILE: path.join(tmp, 'clock'), TM_SCHEDULE_TICK_MS: '100', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a child still closing */ }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}
// extra: JavaScript source for what to change, run inside the child (it knows WORK and CHAT)
const SAVE = (extra = '{}') => `await hub.handlers['schedule-save'](null, null, { name: 'Morning check', text: 'say hello', when: { kind: 'every', hours: 1 }, target: { kind: 'chat', key: CHAT }, ...${extra} })`;

test('a due scheduled message goes through the normal send path: marked "Scheduled: <name>", unattended (the never-allow list), the finish notifies, and it does not run twice', () => {
  const got = inChild(`
    const r = ${SAVE()}; if (r.error) throw new Error(r.error);
    await wait(400); const early = told().length;
    setClock(T0 + H + 5000);
    await until(() => told().some((t) => /Scheduled: Morning check/.test(t)), 15000, 'the scheduled message');
    await until(() => ev('(notify)').length || rec.some(([c]) => c === '(notify)'), 15000, 'the finish notice');
    await wait(500); setClock(T0 + H + 5 * 60000); await wait(800);
    const a = argvs().filter((x) => x.argv.includes('--resume'));
    return { early, texts: told(), starts: a.length, argv: a[0].argv, items: await list(), notified: rec.filter(([c]) => c === '(notify)').map(([, d]) => d), saved: JSON.parse(fs.readFileSync(path.join(DATA, 'schedules.json'), 'utf8')).items[0] };`);
  assert.equal(got.early, 0, 'nothing before it is due');
  assert.equal(got.texts.length, 1, 'once');
  assert.match(got.texts[0], /^\[Tasmeer Multi: Scheduled: Morning check\]\n\nsay hello$/);
  assert.equal(got.starts, 1); assert.ok(got.argv.includes('--disallowedTools'), 'a schedule runs without you: the never-allow list goes with it');
  assert.equal(got.argv[got.argv.indexOf('--permission-mode') + 1], 'bypassPermissions', 'the chat is on Full access: the list still holds');
  assert.equal(got.items[0].lastRun > 0, true); assert.equal(got.items[0].next, T0 + 2 * H, 'the next run is an hour after the first one was due');
  assert.equal(got.saved.lastOccurrence, T0 + H);
  assert.ok(got.notified.some((n) => /finished/.test(n.body)), JSON.stringify(got.notified));
});

test('a busy chat queues the scheduled message as usual, and it goes when the chat is free', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'first [STEP]'); await until(() => told().length === 1, 10000, 'the first run');
    ${SAVE()}; setClock(T0 + H + 1000);
    const q = await until(() => ev('queue').map((x) => x.items).flat().find((i) => i.by === 'schedule'), 10000, 'the queued row');
    await until(() => told().some((t) => /Scheduled: Morning check/.test(t)), 15000, 'it going out after the step');
    return { q, texts: told() };`, { env: { TM_FAKE_STEP_MS: '1500' } });
  assert.match(got.q.note, /Scheduled: Morning check/); assert.match(got.q.text, /say hello/);
  assert.equal(got.texts.filter((t) => /Scheduled: Morning check/.test(t)).length, 1);
});

test('a schedule can start a new chat in a chosen folder on a chosen account', () => {
  const got = inChild(`
    ${SAVE("{ target: { kind: 'new', folder: WORK, accountId: 'main-claude' }, name: 'Nightly' }")};
    setClock(T0 + H + 1000);
    await until(() => told().some((t) => /Scheduled: Nightly/.test(t)), 6000, 'the new chat').catch((e) => { throw new Error(e.message + ' ' + JSON.stringify(rec.filter(([c]) => c === 'schedules').pop()) + JSON.stringify(told())); });
    const a = argvs().pop();
    return { cwdOk: path.resolve(a.cwd).toLowerCase() === path.resolve(WORK).toLowerCase(), resumed: a.argv.includes('--resume'), disallowed: a.argv.includes('--disallowedTools') };`);
  assert.equal(got.cwdOk, true); assert.equal(got.resumed, false, 'a new chat'); assert.equal(got.disallowed, true);
});

test('missed while the app was off: a run due 3 hours ago goes once on start; one due 20 hours ago is skipped with a note; neither runs again', () => {
  const base = { text: '', target: { kind: 'chat', key: CHAT }, on: true, createdAt: T0 - 50 * H, lastOccurrence: 0, lastRun: 0, lastNote: '', done: false };
  const recent = { ...base, id: 'a1', name: 'Recent', text: 'ping Recent', when: { kind: 'every', hours: 24, from: T0 - 27 * H }, next: T0 - 3 * H }; // its run was due 3 hours ago
  const old = { ...base, id: 'b2', name: 'Old', text: 'ping Old', when: { kind: 'once', at: T0 - 20 * H }, next: T0 - 20 * H }; // due 20 hours ago
  const got = inChild(`
    await until(() => told().some((t) => /ping Recent/.test(t)), 15000, 'the catch-up run'); await wait(600);
    return { texts: told(), items: await list() };`, { files: { 'schedules.json': { v: 1, items: [recent, old] } } });
  assert.equal(got.texts.length, 1); assert.match(got.texts[0], /ping Recent/);
  const oldRow = got.items.find((i) => i.id === 'b2'); const recentRow = got.items.find((i) => i.id === 'a1');
  assert.match(oldRow.lastNote, /Skipped/); assert.equal(oldRow.lastRun, 0);
  assert.match(recentRow.lastNote, /Sent late/); assert.ok(recentRow.next > T0);
});

test('the same hub, started again, does not send an occurrence it already sent', () => {
  const s = { id: 'c3', name: 'Once only', text: 'ping once', when: { kind: 'every', hours: 1, from: T0 - 5.5 * H }, target: { kind: 'chat', key: CHAT }, on: true, createdAt: T0 - 5 * H, next: T0 - 0.5 * H, lastOccurrence: T0 - 0.5 * H, lastRun: T0 - 0.5 * H + 3000, lastNote: '', done: false };
  const got = inChild(`await wait(1500); return { texts: told(), items: await list() };`, { files: { 'schedules.json': { v: 1, items: [s] } } });
  assert.deepEqual(got.texts, [], 'it already went'); assert.equal(got.items[0].next > T0, true, 'and the next one is set');
});

test('schedule_message: create, list and delete through the bridge; refused inside a scheduled run, with a plain reason', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'work [STEP]');
    await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 15000, 'the run with its tools');
    const env1 = toolEnvOf(argvs().find((x) => x.argv.includes('--mcp-config')));
    const call = (env, args) => post(env.TM_BRIDGE_PORT, { token: env.TM_BRIDGE_TOKEN, tool: 'schedule_message', args });
    const made = await call(env1, { action: 'create', name: 'From a chat', message: 'remind me', when: 'daily', time: '09:30' });
    const bad = await call(env1, { action: 'create', name: 'x', message: 'y', when: 'once', date_time: 'tomorrow' });
    const listed1 = await call(env1, { action: 'list' });
    const id = (/id ([0-9a-f]{12})/.exec(listed1.text) || [])[1];
    // a schedule starts a run that stays busy: it asks for a schedule
    ${SAVE("{ name: 'Boss', text: 'long job [STEP]', target: { kind: 'new', folder: WORK, accountId: 'main-claude' } }")};
    setClock(T0 + H + 1000);
    await until(() => told().some((t) => /Scheduled: Boss/.test(t)), 15000, 'the scheduled run');
    const a2 = argvs().filter((x) => x.argv.includes('--mcp-config')).pop(); const env2 = toolEnvOf(a2);
    const refused = await call(env2, { action: 'create', name: 'child', message: 'again', when: 'daily', time: '10:00' });
    const listedInside = await call(env2, { action: 'list' });
    const gone = await call(env1, { action: 'delete', id });
    const after = await call(env1, { action: 'list' });
    return { made, bad, listed1, id, refused, listedInside, gone, after, saved: (await list()).map((s) => s.name) };`, { env: { TM_FAKE_STEP_MS: '8000' } });
  assert.match(got.made.text, /Scheduled "From a chat"[\s\S]*Every day at 9:30 AM|Scheduled "From a chat"/); assert.ok(got.id, 'it has an id');
  assert.match(got.bad.error, /date_time/);
  assert.match(got.listed1.text, /From a chat/);
  assert.match(got.refused.error, /^Refused: this run was started by the schedule "Boss"/); assert.match(got.refused.error, /multiply/);
  assert.match(got.listedInside.text, /From a chat/, 'a scheduled run may still look');
  assert.match(got.gone.text, /Deleted/); assert.ok(!/From a chat/.test(got.after.text));
  assert.ok(!got.saved.includes('child'));
});

test('an Ask only chat may not schedule', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, CHAT, { mode: 'ask' });
    await hub.handlers.send(null, CHAT, 'work [STEP]');
    await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 15000, 'the run');
    const env = toolEnvOf(argvs().find((x) => x.argv.includes('--mcp-config')));
    return await post(env.TM_BRIDGE_PORT, { token: env.TM_BRIDGE_TOKEN, tool: 'schedule_message', args: { action: 'create', name: 'n', message: 'm', when: 'daily', time: '09:00' } });`, { env: { TM_FAKE_STEP_MS: '6000' } });
  assert.match(got.error, /Ask only/);
});

test('unattended: a permission left unanswered is denied after the set time, with a note in the chat; a question you are there for is not', () => {
  const got = inChild(`
    await hub.handlers.open(null, CHAT); // the chat is open: the note shows at once
    ${SAVE("{ name: 'Needs OK', text: 'do it [PERM]' }")};
    setClock(T0 + H + 1000);
    await until(() => told().some((t) => /Scheduled: Needs OK/.test(t)), 15000, 'the scheduled run');
    const asked = await until(() => { const l = ev('live').filter((x) => x.key === CHAT && x.live && x.live.ask).pop(); return l; }, 10000, 'the question');
    await until(() => ev('append').some((a) => a.items.some((i) => /denied automatically/.test(i.text))), 15000, 'the auto-deny note');
    await until(() => argvs().length >= 1 && told().length >= 1, 5000, 'x');
    const note = ev('append').map((a) => a.items).flat().find((i) => /denied automatically/.test(i.text));
    await wait(500);
    return { asked: asked.live.ask.tool, note, prefsNotes: prefsNow().chatNotes && prefsNow().chatNotes[CHAT] };`, { env: { TM_ASK_TIMEOUT_MS: '900' } });
  assert.equal(got.asked, 'Bash'); assert.equal(got.note.role, 'note');
  assert.match(got.note.text, /Nobody answered "Bash"/); assert.match(got.note.text, /denied automatically/);
  assert.equal(got.prefsNotes.length, 1, 'kept, so the chat shows it again when opened');
});

test('unattended: the denial reaches Claude Code with the reason; an attended run is never auto-denied', () => {
  const got = inChild(`
    ${SAVE("{ name: 'Needs OK', text: 'do it [PERM]' }")};
    setClock(T0 + H + 1000);
    await until(() => ev('live').some((x) => x.live && x.live.done === undefined && x.live.ask) , 15000, 'the question');
    // the reply of the fake says what the app answered
    await until(() => told().length >= 1, 5000, 'told');
    const denied = await until(() => { const f = require('fs'); const files = []; const walk = (d) => { for (const e of f.readdirSync(d, { withFileTypes: true })) { const p = require('path').join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.jsonl')) files.push(p); } }; walk(HOME + '/.claude/projects'); for (const p of files) { const m = /PERM deny: [^"]*/.exec(f.readFileSync(p, 'utf8')); if (m) return m[0]; } return null; }, 15000, 'the answer in the chat file');
    return { denied };`, { env: { TM_ASK_TIMEOUT_MS: '700' } });
  assert.match(got.denied, /^PERM deny: Nobody answered/);
  const att = inChild(`
    await hub.handlers.send(null, CHAT, 'do it [PERM]');
    await until(() => ev('live').some((x) => x.key === CHAT && x.live && x.live.ask), 15000, 'the question');
    await wait(2200);
    const still = ev('live').filter((x) => x.key === CHAT).pop();
    return { stillAsking: !!(still && still.live && still.live.ask) };`, { env: { TM_ASK_TIMEOUT_MS: '700' } });
  assert.equal(att.stillAsking, true, 'you started it: it waits for you');
});

test('the settings of unattended runs: the list, the minutes, the default for continue; a bad rule is refused in plain words', () => {
  const got = inChild(`
    const v0 = await hub.handlers.unattended();
    const bad = await hub.handlers['unattended-set'](null, { neverAllow: ['Bash(a,b)'] });
    const set = await hub.handlers['unattended-set'](null, { askTimeoutMin: 3, continueAtReset: true, neverAllow: ['Bash(git push *)'] });
    const worse = await hub.handlers['unattended-set'](null, { askTimeoutMin: 0 });
    const reset = await hub.handlers['unattended-set'](null, { neverAllow: null });
    return { v0, bad, set, worse, reset, saved: prefsNow() };`);
  assert.equal(got.v0.askTimeoutMin, 10); assert.equal(got.v0.continueAtReset, false); assert.ok(got.v0.neverAllow.length >= 20);
  assert.match(got.v0.neverAllow.find((r) => /git push \* main/.test(r.rule)).why, /main or master/);
  assert.match(got.bad.error, /cannot be used/);
  assert.equal(got.set.askTimeoutMin, 3); assert.equal(got.set.continueAtReset, true); assert.deepEqual(got.set.neverAllow.map((r) => r.rule), ['Bash(git push *)']);
  assert.match(got.worse.error, /1 to 1440/);
  assert.equal(got.reset.custom, false); assert.deepEqual(got.reset.neverAllow.map((r) => r.rule), got.v0.neverAllow.map((r) => r.rule));
});

test('the chat menu has "Schedule a message...", and the settings menu has Schedules and Unattended runs', () => {
  const got = inChild(`
    await hub.handlers['chat-menu'](null, CHAT); const chat = rec.filter(([c]) => c === '(menu)').pop()[1];
    chat.find((i) => i.label === 'Schedule a message...').click?.();
    await hub.handlers['settings-menu'](); const set = rec.filter(([c]) => c === '(menu)').pop()[1];
    return { chat: chat.map((i) => i.label).filter(Boolean), asks: ev('ask'), set: set.map((i) => i.label).filter(Boolean) };`);
  assert.ok(got.chat.includes('Schedule a message...'));
  assert.ok(got.set.includes('Schedules...') && got.set.includes('Unattended runs...'));
});

// ---------- continue at the limit reset ----------
const ACC = { accounts: [{ id: 'main-claude', engine: 'claude', name: 'Claude', main: true }, { id: 'main-codex', engine: 'codex', name: 'Codex', main: true }], usage: { 'main-claude': { at: T0, windows: [{ label: '5-hour', used: 100, resetsAt: T0 + 2 * H, resetsText: '' }, { label: 'Weekly', used: 40, resetsAt: T0 + 90 * H, resetsText: '' }], status: '', extra: '' } } };
const LIMITED = { TM_FAKE_LIMIT_FOR: 'main' };

test('continue at reset: offered on a chat a limit stopped with no other account; opted in; at the reset it sends "continue" after steps ran, and never twice', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'long work [LIMITSTEP]');
    await until(() => (listed(CHAT) || {}).limited, 15000, 'the limit stop');
    const before = listed(CHAT);
    const off = await hub.handlers['continue-at-reset'](null, CHAT, true);
    await wait(300);
    const armed = listed(CHAT).cont;
    setClock(T0 + 2 * H - 60000); await wait(600); const early = told().length;
    process.env.TM_FAKE_LIMIT_FOR = '';  // the account has its limit back
    setClock(T0 + 2 * H + 90000);
    await until(() => told().length === 2, 15000, 'the continue');
    await wait(600); setClock(T0 + 3 * H); await wait(600);
    return { before, off, armed, early, texts: told(), limited: listed(CHAT).limited, prefs: prefsNow().limited };`, { prefs: ACC, env: LIMITED });
  assert.equal(got.before.limited, true); assert.equal(got.before.cont.canOffer, true); assert.equal(got.before.cont.on, false, 'opt-in: off until you say so');
  assert.equal(got.armed.on, true); assert.equal(got.armed.at, T0 + 2 * H + 60000, 'the row says when: a minute after the 5-hour reset');
  assert.equal(got.early, 1, 'not before the reset');
  assert.equal(got.texts.length, 2); assert.match(got.texts[1], /^\[Tasmeer Multi: Scheduled: Continue at limit reset\]\n\ncontinue$/);
  assert.equal(got.limited, false, 'the stop is over');
});

test('continue at reset: when none of the message ran, the message that was stopped goes again', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'big task [LIMIT]');
    await until(() => (listed(CHAT) || {}).limited, 15000, 'the limit stop');
    await hub.handlers['continue-at-reset'](null, CHAT, true);
    setClock(T0 + 2 * H + 90000);
    await until(() => told().length === 2, 15000, 'the second try');
    return { texts: told() };`, { prefs: ACC, env: LIMITED });
  assert.ok(got.texts[1].startsWith('[Tasmeer Multi: Scheduled: Continue at limit reset]') && got.texts[1].endsWith('big task [LIMIT]'), 'the stopped message itself: ' + got.texts[1]);
});

test('continue at reset: a chat that hit the limit again after 3 automatic tries is left to you; the stopped record keeps what is needed', () => {
  const { createSchedHub } = require('../src/schedhub.js');
  const prefs = { continueAtReset: true, limited: {} }; const handlers = {};
  const h = createSchedHub({ prefs: () => prefs, save() {}, send() {}, handle: (n, f) => { handlers[n] = f; }, every() {}, root: () => os.tmpdir(), log() {}, getAcct: () => null, chatPrefs: () => ({}), sessions: () => [], runs: new Map(), renamed: new Map(),
    queueOf: () => [], enqueue() {}, busyElsewhere: () => false, startRun() {}, newId: () => 'x', titleFor: (k) => k, accounts: () => [], isSideKey: () => false, recentFolders: () => [], usDate: String, resolveChat() {}, findAccount() {}, answer() {}, viewKey: () => null, lastTalk: () => 0, pushSessions() {} });
  const entry = (n, extra = {}) => ({ live: { user: 'do the thing', steps: 0, subSteps: 0, text: '', said: [] }, reply: '', acct: { id: 'a1' }, contN: n, contAgain: n > 0, ...extra });
  const first = h.limitedRecord(entry(0), { noRoom: true });
  assert.equal(first.cont, true, 'the global default is on'); assert.equal(first.prompt, 'do the thing'); assert.equal(first.ran, false);
  assert.equal(h.limitedRecord(entry(2), { noRoom: true }).cont, true);
  assert.equal(h.limitedRecord(entry(3), { noRoom: true }).cont, false, 'the fourth stop is left to you');
  assert.equal(h.limitedRecord(entry(0), { noRoom: false }).cont, false, 'another account has room: nothing to wait for');
  prefs.continueAtReset = false;
  assert.equal(h.limitedRecord(entry(0), { noRoom: true }).cont, false, 'off by default');
  assert.equal(h.limitedRecord(entry(0, { live: { user: 'x', steps: 2, subSteps: 0, text: '', said: [] } }), { noRoom: true }).ran, true, 'steps ran: "continue" is sent, not the old message');
});

test('continue at reset: never sends when you wrote to the chat since, and cancelling stops it', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'a [LIMITSTEP]'); await until(() => (listed(CHAT) || {}).limited, 15000, 'stop 1');
    await hub.handlers['continue-at-reset'](null, CHAT, true);
    process.env.TM_FAKE_LIMIT_FOR = '';
    await hub.handlers.send(null, CHAT, 'I am back'); await until(() => told().length === 2, 15000, 'my message');
    const cleared = !(prefsNow().limited || {})[CHAT];
    setClock(T0 + 3 * H); await wait(800);
    const afterWrite = told().length;
    process.env.TM_FAKE_LIMIT_FOR = 'main';
    await hub.handlers.send(null, CHAT, 'b [LIMITSTEP]'); await until(() => (listed(CHAT) || {}).limited, 15000, 'stop 2');
    await hub.handlers['continue-at-reset'](null, CHAT, true); await hub.handlers['continue-at-reset'](null, CHAT, false);
    process.env.TM_FAKE_LIMIT_FOR = ''; const n = told().length; setClock(T0 + 200 * H); await wait(900);
    return { cleared, afterWrite, cancelled: told().length === n, cont: listed(CHAT).cont };`, { prefs: ACC, env: LIMITED });
  assert.equal(got.cleared, true); assert.equal(got.afterWrite, 2, 'nothing went by itself'); assert.equal(got.cancelled, true); assert.equal(got.cont.on, false);
});

test('continue at reset: a chat that another account could take is not offered; the global default turns it on for new stops', () => {
  const two = { ...ACC, accounts: [...ACC.accounts, { id: 'c-two', engine: 'claude', name: 'Claude two' }], usage: { ...ACC.usage, 'c-two': { at: T0, windows: [{ label: '5-hour', used: 10, resetsAt: T0 + 4 * H }, { label: 'Weekly', used: 10, resetsAt: T0 + 50 * H }], status: '', extra: '' } } };
  const moved = inChild(`
    await hub.handlers.send(null, CHAT, 'work [LIMIT]'); await wait(2500);
    return { s: listed(CHAT), limited: prefsNow().limited || {} };`, { prefs: two, env: LIMITED, files: { 'c-two-login': '' }, setup: ({ data }) => { fs.mkdirSync(path.join(data, 'accounts', 'claude', 'c-two'), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', 'claude', 'c-two', '.credentials.json'), '{}'); } });
  assert.ok(!moved.limited[CHAT] || !moved.limited[CHAT].noRoom, 'the chat moved to the account with room: nothing to continue later');
  const def = inChild(`
    await hub.handlers['unattended-set'](null, { continueAtReset: true });
    await hub.handlers.send(null, CHAT, 'x [LIMITSTEP]'); await until(() => (listed(CHAT) || {}).limited, 15000, 'stop');
    return listed(CHAT).cont;`, { prefs: ACC, env: LIMITED });
  assert.equal(def.on, true, 'on by default for a chat stopped from now on'); assert.ok(def.at > 0);
});
