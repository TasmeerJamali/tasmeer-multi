// Talk to type, one take (Dec 30, 2026; src/dictation/take.js): from the sound of a voice, frame by frame, to blocks of words. The model is made
// up here: every frame of voice carries its own number, and "transcribing" gives back the numbers it was handed, so nothing can get lost or
// be written twice without a test seeing it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTake, FRAME } = require('../src/dictation/take');

const S = (n) => Math.round((n * 16000) / FRAME); // seconds in frames
// A made-up speaker and model. say(seconds), hush(seconds); each voiced frame is numbered. slow: the model answers only when told (free()).
function rig(o = {}) {
  const calls = []; const shown = []; const quiet = []; const errors = []; let n = 0; const held = []; let working = 0; let most = 0;
  const numbers = (pcm) => { const l = []; for (let i = 0; i < pcm.length; i += FRAME) if (pcm[i] > 0) l.push(pcm[i]); return l; };
  const decode = (pcm, info) => {
    const l = numbers(pcm); calls.push({ l, seconds: pcm.length / 16000, info }); working += 1; most = Math.max(most, working);
    const give = () => { working -= 1; if (o.fail && o.fail(calls.length)) throw new Error('the model fell over'); return l.join(' ') + (o.dot && !o.dot(l) ? '' : '.'); };
    return o.slow ? new Promise((ok, no) => held.push(() => { try { ok(give()); } catch (e) { no(e); } })) : Promise.resolve().then(give);
  };
  const take = createTake({ decode, onText: (texts, info) => shown.push({ texts, info }), onQuiet: (ms) => quiet.push(ms), onError: (e) => errors.push(e.message), opts: o.opts });
  const tick = () => new Promise((r) => setImmediate(r));
  const frame = async (loud) => { const f = new Float32Array(FRAME); if (loud) f.fill(++n); take.frame(f, loud ? 0.95 : 0.02); if (!o.slow) { await tick(); } };
  const say = async (s) => { for (let i = 0; i < S(s); i += 1) await frame(true); }; const hush = async (s) => { for (let i = 0; i < S(s); i += 1) await frame(false); };
  const free = async () => { const g = held.shift(); if (g) g(); await tick(); await tick(); return !!g; };
  return { take, calls, shown, quiet, errors, say, hush, free, tick, held, voiced: () => n, most: () => most };
}
const all = (texts) => texts.join(' ').split(/\s+/).map((x) => Number(x.replace('.', ''))).filter(Boolean);
const upTo = (n) => Array.from({ length: n }, (_x, i) => i + 1);

test('words show while the person still talks, about twice a second, and the last word is in', async () => {
  const r = rig(); await r.say(3); assert.ok(r.calls.length >= 4 && r.calls.length <= 7, 'shown while talking: ' + r.calls.length); assert.equal(r.shown.at(-1).info.done, false);
  const texts = await r.take.stop(); assert.deepEqual(all(texts), upTo(r.voiced())); assert.equal(texts.length, 1);
});
test('the first sound is not cut: a little of what came before the voice goes along', async () => {
  const r = rig(); await r.hush(5); await r.say(1); await r.take.stop(); const s = r.calls.at(-1).seconds; assert.ok(s > 1.2 && s < 1.6, 'five seconds of silence are not sent, a third of one is: ' + s);
});
test('a pause to think does not end the sentence, and nothing is worked out while it is silent', async () => {
  const r = rig(); await r.say(2); await r.hush(1); const before = r.calls.length; await r.hush(20); assert.equal(r.calls.length, before, 'silence costs nothing');
  await r.say(2); const texts = await r.take.stop(); assert.equal(texts.length, 1, 'one sentence, one block'); assert.deepEqual(all(texts), upTo(r.voiced()));
  assert.ok(r.calls.at(-1).seconds < 6.2, 'the 21 silent seconds became about one: ' + r.calls.at(-1).seconds);
});
test('a long talk is cut where the model itself ended a sentence', async () => {
  const r = rig(); for (let i = 0; i < 12; i += 1) { await r.say(4); await r.hush(0.9); } const texts = await r.take.stop();
  assert.deepEqual(all(texts), upTo(r.voiced()), 'every word once, in order'); assert.ok(texts.length >= 3 && texts.length <= 5, 'blocks: ' + texts.length); assert.ok(Math.max(...r.calls.map((c) => c.seconds)) <= 29);
  const m = rig({ dot: () => false }); for (let i = 0; i < 4; i += 1) { await m.say(4); await m.hush(0.9); } assert.equal((await m.take.stop()).length, 1, 'no full stop yet: the block waits up to twenty seconds for one');
});
test('someone who never pauses is still cut before it gets too long, at the quietest place', async () => {
  const r = rig({ dot: () => false }); await r.say(20); await r.hush(0.2); await r.say(50); const texts = await r.take.stop(); assert.deepEqual(all(texts), upTo(r.voiced()));
  assert.ok(Math.max(...r.calls.map((c) => c.seconds)) <= 29, 'never more than 28 seconds at once'); assert.equal(all([texts[0]]).at(-1), S(20), 'the first cut is in the short breath after 20 seconds');
});
test('cut while the model still looks at all of it: no word comes twice, none is lost', async () => {
  const r = rig({ slow: true, dot: () => false }); await r.say(20); await r.hush(0.3); await r.say(6); while (r.held.length) await r.free(); while (!r.held.length) await r.say(0.032); assert.ok(r.calls.at(-1).seconds > 26 && r.calls.at(-1).seconds < 28, 'a look at nearly all of it is on its way'); await r.say(3); const p = r.take.stop(); for (let i = 0; i < 12; i += 1) await r.free(); const t = await p; assert.ok(t.length >= 2); assert.deepEqual(all(t), upTo(r.voiced()));
});
test('a slow model never gets a queue: one piece of work at a time, and stopping still brings every word', async () => {
  const r = rig({ slow: true }); await r.say(6); assert.equal(r.held.length, 1); assert.equal(r.calls.length, 1); await r.free(); await r.say(0.1); assert.equal(r.calls.length, 2, 'after one answer, the next look takes all that was said meanwhile');
  const p = r.take.stop(); for (let i = 0; i < 6; i += 1) await r.free(); assert.deepEqual(all(await p), upTo(r.voiced())); assert.equal(r.most(), 1);
});
test('a model that is slower waits longer between two looks', async () => {
  let clock = 0; const calls = []; const take = createTake({ now: () => clock, decode: async (pcm) => { calls.push(pcm.length); clock += 3000; return 'x'; }, onText: () => {} });
  for (let i = 0; i < S(12); i += 1) { const f = new Float32Array(FRAME); f.fill(1); take.frame(f, 0.9); clock += 32; await new Promise((r) => setImmediate(r)); } assert.ok(calls.length <= 4, 'not twice a second when each look takes three: ' + calls.length); await take.stop();
});
test('the longer the sentence, the calmer: a long block is looked at less often, a short one stays quick', async () => {
  const r = rig({ dot: () => false }); await r.say(5); const early = r.calls.length; await r.say(13); const mid = r.calls.length; await r.say(5); const late = r.calls.length - mid; assert.ok(early >= 8, 'the first five seconds: ' + early); assert.ok(late >= 4 && late <= 6, 'five seconds late in a long block: ' + late); assert.deepEqual(all(await r.take.stop()), upTo(r.voiced()));
});
test('nothing said, a cough: nothing written', async () => {
  const r = rig(); await r.hush(3); assert.deepEqual(await r.take.stop(), []); assert.equal(r.calls.length, 0);
  const c = rig(); await c.hush(1); await c.say(0.07); await c.hush(2); assert.deepEqual(await c.take.stop(), []); assert.equal(c.calls.length, 0, 'a click of 70 ms is no word');
});
test('thrown away: no more work, nothing comes back', async () => {
  const r = rig({ slow: true }); await r.say(2); const n = r.shown.length; r.take.cancel(); await r.free(); await r.say(1); assert.equal(r.shown.length, n); assert.deepEqual(await r.take.stop(), []); assert.equal(r.calls.length, 1);
});
test('a stumble of the model is tried again; if it goes on, what was heard before stays and it is said', async () => {
  const once = rig({ fail: (n) => n === 3 }); await once.say(3); assert.deepEqual(all(await once.take.stop()), upTo(once.voiced())); assert.deepEqual(once.errors, []);
  const r = rig({ fail: (n) => n > 3 }); await r.say(4); const texts = await r.take.stop(); assert.ok(all(texts).length > 10 && all(texts).length < r.voiced(), 'the words from before it fell over'); assert.ok(r.errors.length >= 1);
});
test('a long silence is told once, and again after the next words', async () => {
  const r = rig({ opts: { quietMs: 10000 } }); await r.say(1); await r.hush(9); assert.equal(r.quiet.length, 0); await r.hush(3); assert.equal(r.quiet.length, 1); await r.hush(20); assert.equal(r.quiet.length, 1); await r.say(1); await r.hush(11); assert.equal(r.quiet.length, 2);
  const n = rig({ opts: { quietMs: 10000 } }); await n.hush(11); assert.equal(n.quiet.length, 1, 'also when nothing was said at all'); await r.take.stop(); await n.take.stop();
});
test('the person types into the spoken words: what is there is theirs, and the next words are counted from there', async () => {
  const r = rig(); assert.equal(r.take.split(), 0, 'nothing said yet'); await r.say(2); await r.hush(0.5); const n = r.voiced(); assert.equal(r.take.split(), 1); await r.say(2); const texts = await r.take.stop(); assert.equal(texts.length, 2); assert.deepEqual(all([texts[0]]), upTo(n)); assert.equal(all([texts[1]])[0], n + 1);
  const s = rig({ slow: true }); await s.say(1); assert.equal(s.take.split(), 1, 'also when the model has not answered yet: its place is kept'); await s.say(1); await s.free(); const p = s.take.stop(); for (let i = 0; i < 5; i += 1) await s.free(); const t = await p; assert.equal(t.length, 2); assert.equal(all([t[1]])[0], S(1) + 1);
});
test('it says how far it has listened, so the voice trace can turn to ink', async () => {
  const r = rig(); await r.hush(2); await r.say(2); const h = r.shown.map((x) => x.info.heard); assert.ok(h[0] >= 2100 && h[0] <= 2800, 'the silence before counts: ' + h[0]); assert.deepEqual([...h].sort((a, b) => a - b), h); await r.hush(1); assert.ok(r.shown.at(-1).info.heard >= 4000, 'after a short breath all that was said is written'); await r.take.stop();
});
test('after a breath it is always told that nobody talks any more, however long the words were', async () => {
  for (let n = 5; n <= 60; n += 1) { const r = rig(); await r.say((n * FRAME) / 16000); assert.equal(r.voiced(), n); await r.hush(0.4); assert.equal(r.shown.at(-1).info.talking, false, n + ' frames'); assert.deepEqual(all(r.shown.at(-1).texts), upTo(n)); const k = r.shown.length; await r.hush(3); assert.equal(r.shown.length, k, 'told once'); await r.take.stop(); }
});
test('each look is told what was written before it, so names stay the same', async () => {
  const r = rig(); for (let i = 0; i < 5; i += 1) { await r.say(5); await r.hush(0.9); } await r.take.stop(); assert.equal(r.calls[0].info.before, ''); assert.match(r.calls.at(-1).info.before, /\d+\.$/); assert.ok(r.calls.at(-1).info.before.length <= 300);
});
