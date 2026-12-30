// Talk to type, the app's side (Dec 30, 2026; src/dictation/index.js): one process that listens, started when someone talks, ended after a rest.
// The process is made up here, except in the last tests, which start the real worker file with a made-up engine.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createTalk } = require('../src/dictation');
const { createWorker } = require('../src/dictation/worker'); const { pack, unpack } = require('../src/dictation/sound');

const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const tick = () => new Promise((r) => setImmediate(r));
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-talk-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
// A made-up process: what it was told, and what it answers.
function proc() { const c = new EventEmitter(); c.pid = 4242; c.connected = true; c.told = []; c.send = (m) => { c.told.push(m); }; c.kill = () => { c.killed = true; c.connected = false; c.emit('exit', null, 'SIGTERM'); }; c.say = (m) => c.emit('message', m); return c; }
function rig(t, o = {}) { // raw: the files are there, but it was never tried on this PC
  const dir = path.join(tmp(t), 'talk'); if (o.there !== false) { fs.mkdirSync(dir, { recursive: true }); if (!o.raw) fs.writeFileSync(path.join(dir, 'tried.json'), '{"cpu":false}'); } const sent = []; const procs = []; let there = o.there !== false; let gone = null; const kit = { bytes: 356e6, have: () => there, path: (...p) => path.join(dir, ...p), dir, getting: () => false, stop() { if (gone) gone(Object.assign(new Error('Stopped.'), { stopped: true })); }, remove() { there = false; }, get(step) { return o.get ? o.get(step, () => { there = true; }, (no) => { gone = no; }) : Promise.resolve(); } };
  const talk = createTalk({ dir, kit, send: (d) => sent.push(d), names: o.names || (async () => ['Mireille', 'Skylark']), spawn: () => { const c = proc(); procs.push(c); return c; }, idleMs: o.idleMs || 60, node: async () => false, ...o.opts }); t.after(() => talk.end());
  return { talk, sent, procs, dir, kit, last: () => procs.at(-1) };
}

test('talking: the process starts once, gets the sound in order, and its words come back', async (t) => {
  const r = rig(t); await r.talk.ready; const a = await r.talk.start(); assert.ok(a.id); assert.equal(r.procs.length, 1); const c = r.last(); assert.deepEqual(c.told.map((m) => m.t), ['load', 'start']); assert.deepEqual(c.told[1].names, ['Mireille', 'Skylark']);
  assert.match(c.told[0].kit.model, /model\.gguf$/); r.talk.pcm(a.id, new Float32Array([0.5, -0.25])); r.talk.pcm(a.id, new Float32Array([3])); assert.deepEqual(c.told.slice(2).map((m) => [...unpack(m.pcm)].map((x) => Math.round(x * 100) / 100)), [[0.5, -0.25], [1]]);
  c.say({ t: 'text', id: a.id, texts: ['Hello'] }); assert.deepEqual(r.sent.at(-1), { t: 'text', id: a.id, texts: ['Hello'] }); const p = r.talk.stop(a.id); assert.equal(c.told.at(-1).t, 'stop'); c.say({ t: 'done', id: a.id, texts: ['Hello there.'] }); assert.deepEqual(await p, { texts: ['Hello there.'] });
  const b = await r.talk.start(); assert.equal(r.procs.length, 1, 'still warm: the same process'); assert.notEqual(b.id, a.id); r.talk.cancel(b.id); assert.equal(c.told.at(-1).t, 'cancel');
});
test('after a rest the process ends and gives its memory back; the next word starts a new one', async (t) => {
  const r = rig(t, { idleMs: 40 }); const a = await r.talk.start(); await wait(80); assert.ok(!r.last().killed, 'never while someone talks'); const p = r.talk.stop(a.id); r.last().say({ t: 'done', id: a.id, texts: [] }); await p; await wait(90); assert.equal(r.last().killed, true); await r.talk.start(); assert.equal(r.procs.length, 2);
});
test('sound travels as text that every Node reads the same way', () => {
  const f = Float32Array.from({ length: 960 }, (_x, i) => Math.sin(i / 9) * 0.8); const t = pack(f); assert.equal(typeof t, 'string'); assert.ok(t.length < 2700); const b = unpack(t); assert.equal(b.length, 960); assert.ok(b.every((x, i) => Math.abs(x - f[i]) < 1 / 32000)); assert.deepEqual([...unpack(pack(new Float32Array([2, -2, 0])))].map(Math.round), [1, -1, 0]); assert.equal(unpack(JSON.parse(JSON.stringify(pack(new Float32Array(0))))).length, 0);
});
test('the PC\'s own Node runs the engine when it is new enough: it costs less than half there; else Electron does', async (t) => {
  for (const [node, want] of [[async () => true, true], [async () => false, false]]) {
    const how = []; const r = rig(t, { there: false, get: (_s, ok) => { ok(); return Promise.resolve(); }, opts: { node, spawn: (n) => { how.push(n); const c = proc(); r.procs.push(c); return c; } } }); fs.mkdirSync(r.dir, { recursive: true }); const p = r.talk.get(); await until(() => r.procs.length === 1 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: true, gpu: true, ms: 100 }); await p; assert.deepEqual(how, [want]);
    r.talk.end(); const again = createTalk({ dir: r.dir, kit: r.kit, send: () => {}, node: async () => !want, spawn: (n) => { how.push(n); return proc(); } }); await again.start(); assert.deepEqual(how, [want, want], 'as it was tried'); again.end();
  }
});
test('while someone talks the app says nothing itself', async (t) => {
  const voice = require('../src/voice'); const r = rig(t); voice.hush(() => r.talk.on()); t.after(() => voice.hush(null)); assert.equal(r.talk.on(), false); const a = await r.talk.start(); assert.equal(r.talk.on(), true); assert.equal(voice.speak('A finished reply.'), false); assert.equal(voice.isSpeaking(), false); r.talk.cancel(a.id); assert.equal(r.talk.on(), false);
});
test('a split is asked and answered', async (t) => { const r = rig(t); const a = await r.talk.start(); const p = r.talk.split(a.id); assert.deepEqual(r.last().told.at(-1), { t: 'split', id: a.id }); r.last().say({ t: 'split', id: a.id, n: 2 }); assert.equal(await p, 2); assert.equal(await r.talk.split(99), 0); });
test('the names of the open chat go first, the ones of all chats follow, none twice', async (t) => {
  const r = rig(t); await r.talk.ready; const a = await r.talk.start('We looked at Parvento here. So Parvento it is, says Mireille, and I ask Mireille.'); assert.deepEqual(r.last().told.at(-1).names, ['Mireille', 'Parvento', 'Skylark']); assert.deepEqual(a.names, ['Mireille', 'Parvento', 'Skylark']); await r.talk.start(); assert.deepEqual(r.last().told.at(-1).names, ['Mireille', 'Skylark']); await r.talk.start({ odd: 1 }); assert.deepEqual(r.last().told.at(-1).names, ['Mireille', 'Skylark']);
});
test('a second start ends the first: one voice at a time', async (t) => {
  const r = rig(t); const a = await r.talk.start(); const b = await r.talk.start(); assert.deepEqual(r.last().told.map((m) => m.t), ['load', 'start', 'cancel', 'start']); assert.equal(r.last().told[2].id, a.id); r.talk.pcm(a.id, new Float32Array(1)); assert.equal(r.last().told.length, 4, 'sound of an ended one goes nowhere'); r.talk.cancel(b.id);
});
test('the process falls over: said, what was heard stays, and the next one runs on the processor if the card was the reason twice', async (t) => {
  const r = rig(t); const a = await r.talk.start(); r.last().say({ t: 'ready', device: 'RTX', gpu: true, ms: 900 }); r.last().say({ t: 'text', id: a.id, texts: ['Half a'] }); const p = r.talk.stop(a.id); r.last().emit('exit', 3221225477, null); const x = await p; assert.deepEqual(x.texts, ['Half a']); assert.match(x.error, /stopped/);
  const b = await r.talk.start(); assert.equal(r.last().told[0].kit.cpu, false); r.last().say({ t: 'ready', device: 'RTX', gpu: true, ms: 900 }); r.last().emit('exit', 1, null); assert.deepEqual(r.sent.at(-1).t, 'broke'); assert.equal(r.sent.at(-1).id, b.id); await r.talk.start(); assert.equal(r.last().told[0].kit.cpu, true);
});
test('an answer that never comes does not keep the person waiting for ever', async (t) => { const r = rig(t, { opts: { lateMs: 40 } }); const a = await r.talk.start(); r.last().say({ t: 'text', id: a.id, texts: ['What I had'] }); const x = await r.talk.stop(a.id); assert.deepEqual(x.texts, ['What I had']); assert.match(x.error, /too long/); });

test('not here yet: talking says so; getting it tells how far it is, prepares the card once, and then it is ready', async (t) => {
  let step; let finish; const r = rig(t, { there: false, get: (s, there) => { step = s; return new Promise((ok) => { finish = () => { there(); ok(); }; }); } }); assert.deepEqual(await r.talk.start(), { need: true }); assert.equal(r.procs.length, 0); assert.equal(r.talk.status().state, 'no'); assert.equal(r.talk.status().mb, 356);
  const p = r.talk.get(); step({ done: 100e6, total: 356e6 }); assert.equal(r.talk.status().state, 'getting'); assert.deepEqual([r.sent.at(-1).t, r.sent.at(-1).state, r.sent.at(-1).done], ['state', 'getting', 100e6]); finish(); await until(() => r.procs.length === 1 && r.last().told.length === 2); assert.equal(r.talk.status().state, 'preparing'); assert.deepEqual(r.last().told.map((m) => m.t), ['load', 'warm']);
  r.last().say({ t: 'ready', device: 'RTX', gpu: true, ms: 800 }); r.last().say({ t: 'warm', ok: true, gpu: true, ms: 210 }); assert.deepEqual(await p, { ok: true }); assert.equal(r.procs.length, 1); assert.equal(r.talk.status().state, 'ready'); assert.equal(r.sent.at(-1).state, 'ready');
});
test('getting it can be stopped, and a failure is said in its own words', async (t) => {
  const r = rig(t, { there: false, get: (_s, _th, no) => new Promise((_ok, bad) => no(bad)) }); const p = r.talk.get(); r.talk.stopGetting(); assert.deepEqual(await p, { stopped: true }); assert.equal(r.talk.status().state, 'no');
  const f = rig(t, { there: false, get: () => Promise.reject(new Error('No connection (ENOTFOUND).')) }); assert.deepEqual(await f.talk.get(), { error: 'No connection (ENOTFOUND).' }); assert.equal(f.talk.status().state, 'no'); assert.equal(f.sent.at(-1).error, 'No connection (ENOTFOUND).');
});
const tried = (r, p) => { const file = path.join(r.dir, 'tried.json'); return p.then((x) => ({ x, tried: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null })); };
const arrive = (t) => { let put; const r = rig(t, { there: false, get: (_s, ok) => { put = ok; fs.mkdirSync(r.dir, { recursive: true }); put(); return Promise.resolve(); } }); return r; };
const until = async (f) => { for (let i = 0; i < 60; i += 1) { if (f()) return; await tick(); } throw new Error('it never came'); };
test('a card that writes wrong words, is slower than the processor or falls over: the processor takes over, also next time', async (t) => {
  for (const [first, second, cpu] of [[{ t: 'warm', ok: false, gpu: true, ms: 100 }, { ok: true, ms: 900 }, true], [{ t: 'warm', ok: true, gpu: true, ms: 6000 }, { ok: true, ms: 900 }, true], [{ t: 'warm', ok: true, gpu: true, ms: 6000 }, { ok: true, ms: 7000 }, false], ['fall', { ok: true, ms: 900 }, true]]) {
    const r = arrive(t); const p = tried(r, r.talk.get()); await until(() => r.procs.length === 1 && r.last().told.length === 2); if (first === 'fall') r.last().emit('exit', 3221225477, null); else r.last().say(first); await until(() => r.procs.length === 2 && r.last().told.length === 2); assert.equal(r.last().told[0].kit.cpu, true); r.last().say({ t: 'warm', gpu: false, ...second });
    const o = await p; assert.deepEqual(o.x, { ok: true }); assert.equal(o.tried.cpu, cpu, JSON.stringify(first)); r.talk.end(); const again = createTalk({ dir: r.dir, kit: r.kit, send: () => {}, spawn: () => { const c = proc(); r.procs.push(c); return c; } }); await again.start(); assert.equal(r.last().told[0].kit.cpu, cpu); again.end();
  }
});
test('this PC\'s Node cannot run it: Electron is tried before giving up', async (t) => {
  const how = []; const r = rig(t, { there: false, get: (_s, ok) => { ok(); return Promise.resolve(); }, opts: { node: async () => true, spawn: (own) => { how.push(own); const c = proc(); r.procs.push(c); return c; } } }); fs.mkdirSync(r.dir, { recursive: true }); const p = tried(r, r.talk.get());
  for (let k = 1; k <= 2; k += 1) { await until(() => r.procs.length === k && r.last().told.length === 2); r.last().say({ t: 'error', message: 'wrong version' }); } await until(() => r.procs.length === 3 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: true, gpu: true, ms: 90 }); const o = await p; assert.deepEqual(o.x, { ok: true }); assert.deepEqual(how, [true, true, false]); assert.deepEqual([o.tried.cpu, o.tried.node], [false, false]);
});
test('the card refuses its work (it does after a sleep): said, and the next take gets a fresh start', async (t) => {
  const r = rig(t); const a = await r.talk.start(); r.last().say({ t: 'ready', device: 'RTX', gpu: true, ms: 9 }); const p = r.talk.stop(a.id); r.last().say({ t: 'error', id: a.id, message: 'device lost' }); r.last().say({ t: 'done', id: a.id, texts: [] }); const x = await p; assert.match(x.error, /could not write that down: device lost/); assert.equal(r.last().killed, true); await r.talk.start(); assert.equal(r.procs.length, 2);
});
test('getting ready in the background never ends a take', async (t) => {
  const r = rig(t, { raw: true }); await until(() => r.procs.length === 1 && r.last().told.length === 2); const a = await r.talk.start(); const first = r.last(); first.say({ t: 'warm', ok: false, gpu: true, ms: 9 }); for (let i = 0; i < 20; i += 1) await tick(); assert.ok(!first.killed, 'someone talks'); first.say({ t: 'text', id: a.id, texts: ['Still here'] }); const p = r.talk.stop(a.id); first.say({ t: 'done', id: a.id, texts: ['Still here.'] }); assert.deepEqual(await p, { texts: ['Still here.'] });
  await wait(500); await until(() => r.procs.length === 2); assert.equal(r.last().told[0].kit.cpu, true);
});
test('neither can: said plainly', async (t) => { const r = arrive(t); const p = r.talk.get(); await until(() => r.procs.length === 1 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: false, gpu: true, ms: 10, text: 'x' }); await until(() => r.procs.length === 2 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: false, gpu: false, ms: 10 }); assert.match((await p).error, /wrong words/); });
test('the files were put there by hand: it prepares itself once, quietly, and talking meanwhile works', async (t) => {
  const r = rig(t, { raw: true }); await until(() => r.procs.length === 1); assert.deepEqual(r.last().told.map((m) => m.t), ['load', 'warm']); assert.equal(r.talk.status().state, 'ready'); const a = await r.talk.start(); r.last().say({ t: 'warm', ok: true, gpu: true, ms: 200 }); r.last().say({ t: 'text', id: a.id, texts: ['Hi'] }); assert.equal(r.sent.at(-1).t, 'text'); await until(() => fs.existsSync(path.join(r.dir, 'tried.json')));
  const again = rig(t); await tick(); await tick(); assert.equal(again.procs.length, 0, 'tried once is enough');
});
test('the engine does not start here: taken as not working, with its reason, not as ready', async (t) => {
  let there; const r = rig(t, { there: false, get: (_s, ok) => { there = ok; there(); return Promise.resolve(); } }); const p = r.talk.get(); await until(() => r.procs.length === 1 && r.last().told.length === 2); r.last().say({ t: 'error', message: 'loading model: bad file' }); await until(() => r.procs.length === 2 && r.last().told.length === 2); r.last().say({ t: 'error', message: 'loading model: bad file' }); const x = await p; assert.match(x.error, /bad file/); assert.equal(r.talk.status().state, 'no'); assert.match(r.talk.status().error, /bad file/, 'said again at the next double-click');
});
test('removed: the process ends first, then the files go; a take that was running is told, so the microphone goes off', async (t) => {
  const r = rig(t); const a = await r.talk.start(); r.last().say({ t: 'text', id: a.id, texts: ['So far'] }); r.talk.remove(); assert.equal(r.last().killed, true); assert.equal(r.talk.status().state, 'no'); const b = r.sent.find((d) => d.t === 'broke'); assert.deepEqual([b.id, b.texts], [a.id, ['So far']]); assert.match(b.message, /removed/); assert.equal((await r.talk.stop(a.id)).texts, null, 'a take nobody knows any more changes nothing in the box');
});
test('an engine that writes nonsense here is not used, also after a restart; trying again checks it anew', async (t) => {
  const r = arrive(t); const p = r.talk.get(); await until(() => r.procs.length === 1 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: false, gpu: true, ms: 9 }); await until(() => r.procs.length === 2 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: false, gpu: false, ms: 9 }); await p; assert.equal(r.talk.status().state, 'no'); assert.match(r.talk.status().error, /wrong words/); assert.deepEqual(await r.talk.start(), { need: true }); r.talk.end();
  const again = createTalk({ dir: r.dir, kit: r.kit, send: () => {}, names: async () => [], node: async () => false, spawn: () => { const c = proc(); r.procs.push(c); return c; } }); assert.deepEqual(await again.start(), { need: true }); const n = r.procs.length; const q = again.get(); await until(() => r.procs.length === n + 1 && r.last().told.length === 2); r.last().say({ t: 'warm', ok: true, gpu: true, ms: 9 }); assert.deepEqual(await q, { ok: true }); assert.equal(again.status().state, 'ready'); assert.ok((await again.start()).id); again.end();
});

test('a correction is kept on this PC and used from the next word on; it can be forgotten', async (t) => {
  const r = rig(t); assert.deepEqual(r.talk.learn('Ask Demetry to check', 'Ask Dmitri to check'), ['Dmitri']); assert.deepEqual(r.talk.learn('Fine.', 'Fine.'), []); fs.writeFileSync(path.join(r.dir, 'english.txt'), Array.from({ length: 1500 }, (_x, i) => 'word' + i).join('\n') + '\njune\nask\ntell'); assert.deepEqual(r.talk.learn('Tell June.', 'Tell Joon.'), [], 'an ordinary word: nothing changes yet, so nothing is said'); assert.deepEqual(r.talk.learn('Ask June.', 'Ask Joon.'), ['Joon'], 'the second time it does'); r.talk.forget('Joon'); await r.talk.start(); assert.equal(r.last().told.find((m) => m.t === 'start').memory.demetry.to, 'Dmitri'); assert.deepEqual(r.talk.taught(), ['Dmitri']);
  const again = createTalk({ dir: r.dir, kit: r.kit, send: () => {}, names: async () => [], spawn: () => proc() }); assert.deepEqual(again.taught(), ['Dmitri'], 'also after a restart'); again.forget('Dmitri'); assert.deepEqual(again.taught(), []); again.end();
});
test('the names are looked up once a day, never while someone waits, and an empty answer keeps the old ones', async (t) => {
  let n = 0; let give = ['Mireille']; const r = rig(t, { names: async () => { n += 1; return give; } }); await r.talk.ready; await r.talk.start(); assert.equal(n, 1); r.talk.cancel(1); await r.talk.start(); assert.equal(n, 1);
  give = []; const later = createTalk({ dir: r.dir, kit: r.kit, send: () => {}, names: async () => { n += 1; return give; }, spawn: () => { const c = proc(); r.procs.push(c); return c; }, now: () => Date.now() + 26 * 3600e3 }); await later.ready; await later.start(); assert.equal(n, 2); assert.deepEqual(r.last().told.find((m) => m.t === 'start').names, ['Mireille']); later.end();
});

// the worker's own rules, with a made-up engine: each frame of sound carries a number, and the "model" writes the word that stands for it
function engine(o = {}) { return { sample: () => new Float32Array(16000 * 11).fill(0.2), known: (w) => ['ask', 'about', 'the', 'land'].includes(w.toLowerCase()), hush: async () => {}, voice: async (pcm) => { const p = []; for (let i = 0; i < pcm.length; i += 512) p.push(pcm[i] ? 0.9 : 0.01); return p; }, write: async (pcm) => { if (o.write) return o.write(pcm); return { text: 'Um, ask Mirelle about the the land.', ms: 5 }; }, ready: o.ready || Promise.resolve({ device: 'made up', gpu: true, ms: 1 }) }; }
const loud = (n) => new Float32Array(n).fill(0.3);
test('the worker: whole frames whatever the size of the pieces, names and corrections put right, and a last answer', async () => {
  const out = []; const frames = []; const w = createWorker({ load: () => { const e = engine(); const v = e.voice; e.voice = (p) => { frames.push(p.length); return v(p); }; return e; }, send: (m) => out.push(m) }); w({ t: 'load', kit: {} }); w({ t: 'start', id: 7, names: ['Mireille'], memory: {} });
  for (let i = 0; i < 20; i += 1) w({ t: 'pcm', id: 7, pcm: pack(loud(1600)) }); w({ t: 'stop', id: 7 }); for (let i = 0; i < 80; i += 1) await tick(); assert.ok(frames.every((n) => n % 512 === 0)); assert.equal(frames.reduce((a, b) => a + b, 0), Math.floor(32000 / 512) * 512);
  assert.deepEqual(out.at(-1), { t: 'done', id: 7, texts: ['Ask Mireille about the land.'] }); assert.equal(out.filter((m) => m.t === 'done').length, 1); assert.equal(out[0].t, 'ready');
});
test('the worker: getting ready is a real voice, short, long and once more for the time, and its words are checked', async () => {
  const out = []; const sizes = []; const w = createWorker({ load: () => engine({ write: async (pcm) => { sizes.push(Math.round(pcm.length / 16000)); return { text: 'And so, my fellow Americans, ask not what your country can do for you.', ms: 210 }; } }), send: (m) => out.push(m) }); w({ t: 'load', kit: {} }); w({ t: 'warm' }); for (let i = 0; i < 40; i += 1) await tick();
  assert.deepEqual(sizes, [2, 28, 11]); const m = out.at(-1); assert.deepEqual([m.t, m.ok, m.gpu, m.ms], ['warm', true, true, 210]);
  const bad = []; const v = createWorker({ load: () => engine({ write: async () => ({ text: '!!!!!!', ms: 5 }) }), send: (x) => bad.push(x) }); v({ t: 'load', kit: {} }); v({ t: 'warm' }); for (let i = 0; i < 40; i += 1) await tick(); assert.equal(bad.at(-1).ok, false);
});
test('the worker: a long talk does not look up the same names again and again', async () => {
  let asked = 0; const out = []; let k = 0; const w = createWorker({ load: () => { const e = engine({ write: async () => { k += 1; return { text: `Ask Mirelle about block ${'abcdefghijklmnop'[Math.floor(k / 3)]}.`, ms: 5 }; } }); const f = e.known; e.known = (x) => { asked += 1; return f(x); }; return e; }, send: (m) => out.push(m) }); w({ t: 'load', kit: {} }); w({ t: 'start', id: 1, names: ['Mireille'] });
  for (let i = 0; i < 30; i += 1) { w({ t: 'pcm', id: 1, pcm: pack(loud(16384)) }); w({ t: 'split', id: 1 }); for (let j = 0; j < 8; j += 1) await tick(); } const first = asked; for (let i = 0; i < 5; i += 1) { w({ t: 'split', id: 1 }); } for (let j = 0; j < 20; j += 1) await tick(); assert.ok(out.filter((m) => m.t === 'text').length > 20); assert.ok(first < 1500, 'looked up: ' + first); assert.match(out.filter((m) => m.t === 'text').at(-1).texts[0], /^Ask Mireille about/);
});
test('the worker: no full stop while the voice goes on; it comes with the breath, and stays at the end', async () => {
  const out = []; const w = createWorker({ load: () => engine({ write: async () => ({ text: 'I think I will be adding the.', ms: 5 }) }), send: (m) => out.push(m) }); w({ t: 'load', kit: {} }); w({ t: 'start', id: 4 }); for (let i = 0; i < 6; i += 1) { w({ t: 'pcm', id: 4, pcm: pack(loud(5120)) }); for (let j = 0; j < 6; j += 1) await tick(); }
  const last = () => out.filter((m) => m.t === 'text').at(-1).texts[0]; assert.equal(last(), 'I think I will be adding the'); w({ t: 'pcm', id: 4, pcm: pack(new Float32Array(8000)) }); for (let j = 0; j < 20; j += 1) await tick(); assert.equal(last(), 'I think I will be adding the.'); w({ t: 'stop', id: 4 }); for (let j = 0; j < 20; j += 1) await tick(); assert.deepEqual(out.at(-1).texts, ['I think I will be adding the.']);
});
test('the worker: a split tells how many blocks are done, and the texts keep their places', async () => {
  const out = []; let k = 0; const w = createWorker({ load: () => engine({ write: async () => { k += 1; return { text: k === 1 ? '' : 'Second.', ms: 5 }; } }), send: (m) => out.push(m) }); w({ t: 'load', kit: {} }); w({ t: 'start', id: 3 }); w({ t: 'pcm', id: 3, pcm: pack(loud(5120)) }); w({ t: 'pcm', id: 3, pcm: pack(new Float32Array(16000)) }); w({ t: 'split', id: 3 }); for (let i = 0; i < 40; i += 1) await tick();
  assert.deepEqual(out.filter((m) => m.t === 'split'), [{ t: 'split', id: 3, n: 1 }]); w({ t: 'pcm', id: 3, pcm: pack(loud(10240)) }); w({ t: 'stop', id: 3 }); for (let i = 0; i < 60; i += 1) await tick(); assert.deepEqual(out.at(-1).texts, ['', 'Second.'], 'an empty block keeps its place');
});
test('the worker: words said while the model still loads are not lost, and a cancelled take says nothing more', async () => {
  let go; const out = []; const ready = new Promise((r) => { go = r; }); const w = createWorker({ load: () => engine({ ready: ready.then(() => ({ device: 'x', gpu: true, ms: 9 })), write: async (pcm) => { await ready; return { text: `${pcm.length / 512} frames.`, ms: 5 }; } }), send: (m) => out.push(m) });
  w({ t: 'load', kit: {} }); w({ t: 'start', id: 1 }); for (let i = 0; i < 10; i += 1) w({ t: 'pcm', id: 1, pcm: pack(loud(5120)) }); w({ t: 'stop', id: 1 }); for (let i = 0; i < 30; i += 1) await tick(); assert.equal(out.length, 0); go(); for (let i = 0; i < 60; i += 1) await tick(); assert.deepEqual(out.at(-1).texts, ['100 frames.']);
  const n = out.length; w({ t: 'start', id: 2 }); w({ t: 'pcm', id: 2, pcm: pack(loud(20480)) }); w({ t: 'cancel', id: 2 }); for (let i = 0; i < 40; i += 1) await tick(); assert.equal(out.length, n); w({ t: 'nonsense' }); w(null); w({ t: 'stop', id: 99 }); for (let i = 0; i < 10; i += 1) await tick(); assert.deepEqual(out.at(-1), { t: 'done', id: 99, texts: [] });
});
