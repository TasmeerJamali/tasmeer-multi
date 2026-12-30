// Talk to type, the process that listens (Dec 30, 2026). A child of the app (this PC's Node, else Electron's), started on the first word and ended
// after a rest, so the engine and its memory are only there while someone talks. If it falls over, the app does not.
//   in:  { t: 'load', kit }   { t: 'start', id, names, memory }   { t: 'pcm', id, pcm: sound.js, 16 kHz mono }   { t: 'stop' | 'cancel' | 'split', id }   { t: 'warm' }
//   out: { t: 'ready', device, gpu, ms }   { t: 'text', id, texts, heard: ms }   { t: 'split', id, n }   { t: 'quiet', id }   { t: 'done', id, texts }   { t: 'warm', ok, gpu, ms }   { t: 'error', id?, message }
// Sound goes in, words come out; neither is ever written to disk or sent anywhere.
const fs = require('fs'); const path = require('path'); const { pathToFileURL } = require('url');
const W = require('./words'); const { createTake, FRAME } = require('./take'); const { unpack } = require('./sound');

// On the processor a look takes longer: shorter blocks, fewer looks.
const SLOW = { everyMs: 900, goodMs: 7000, longMs: 11000, maxMs: 16000 };

// The real engine: transcribe.cpp on the graphics card when there is one it can use, else on the processor. kit: { lib, model, vad, english, voice, cpu }
function loadEngine(kit) {
  // Electron carries an old Vulkan loader of its own beside its program, and with that one the engine crashes on the graphics card (0xC0000005, found
  // Dec 30, 2026 in the real window). Windows gives out the copy that was loaded first, so its own comes first.
  const own = () => { if (process.platform !== 'win32' || kit.cpu) return; try { require(path.join(kit.lib, 'koffi')).load(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'vulkan-1.dll')); } catch { /* no Vulkan on this PC: the engine takes the processor */ } };
  const T = import(pathToFileURL(path.join(kit.lib, 'transcribe-cpp', 'dist', 'index.js')).href).then((t) => { own(); return t; }); // after it is read in (it sets up its bridge then), before it looks for a card
  const { performance } = require('perf_hooks');
  const words = new Set(); try { for (const w of fs.readFileSync(kit.english, 'utf8').split('\n')) words.add(w.trim().toLowerCase()); } catch { /* no list: every word may be a name */ }
  const ear = T.then(async (t) => { const m = await t.TranscribeModel.load(kit.vad, { backend: 'cpu' }); return m.createVadSession({ nThreads: 1 }); });
  const pen = T.then(async (t) => {
    const t0 = performance.now(); let m; try { m = await t.TranscribeModel.load(kit.model, { backend: kit.cpu ? 'cpu' : 'auto' }); } catch (e) { if (kit.cpu) throw e; m = await t.TranscribeModel.load(kit.model, { backend: 'cpu' }); } // too little room on the card: the processor can do it too
    const d = m.device || {}; return { s: m.createSession(), device: String(d.description || d.name || m.backend || ''), gpu: d.deviceType !== 'cpu', ms: Math.round(performance.now() - t0) };
  });
  return {
    known: words.size > 1000 ? (w) => words.has(w.toLowerCase()) : () => true, // without the list no word is touched
    hush: async () => { (await ear).streamReset(); }, voice: async (pcm) => (await (await ear).streamFeed(pcm)).probs,
    write: async (pcm) => { const p = await pen; const t0 = performance.now(); const r = await p.s.run(pcm, { language: 'en', transcriptStyle: 'verbatim' }); // its own 'clean' style loses twice as many words (134 against 73 in 142 sentences, measured Dec 30, 2026); src/dictation/words.js takes the "um" out
      return { text: r.text, ms: performance.now() - t0 }; },
    sample: () => { const b = fs.readFileSync(kit.voice); const o = new Float32Array((b.length - 44) >> 1); for (let i = 0; i < o.length; i += 1) o[i] = b.readInt16LE(44 + i * 2) / 32768; return o; },
    ready: pen.then(({ device, gpu, ms }) => ({ device, gpu, ms })),
  };
}

function createWorker({ load, send }) {
  let engine = null; let slow = false; const takes = new Map(); let line = Promise.resolve(); // the sound is handled in the order it came
  const fail = (id, e) => send({ t: 'error', ...(id ? { id } : {}), message: String((e && e.message) || e) });
  function start({ id, names = [], memory = {}, opts }) {
    const own = W.wordsOf(memory); const list = [...own, ...names]; const known = engine.known;
    const seen = new Map(); const one = (x) => { let y = seen.get(x); if (y === undefined) { y = W.repair(W.apply(W.clean(x), memory, { known }).text, list, { known }).text; if (seen.size > 300) seen.clear(); seen.set(x, y); } return y; }; const right = (texts) => texts.map(one); // a finished block is put right once, not at every look
    const take = createTake({ decode: engine.write, opts: { ...(slow ? SLOW : {}), ...opts }, onText: (texts, info) => { const l = right(texts); if (info.talking && l.length) l[l.length - 1] = l[l.length - 1].replace(/[.?!\u2026-]+$/, ''); send({ t: 'text', id, texts: l, heard: info.heard }); }, // the model ends every look with a full stop; while the voice goes on it is not one yet
      onQuiet: () => send({ t: 'quiet', id }), onError: (e) => fail(id, e) });
    takes.set(id, { take, right, rest: new Float32Array(0) }); line = line.then(() => engine.hush()).catch((e) => fail(id, e));
  }
  async function hear(id, pcm) { // whole frames only; what is left over waits for the next piece
    const k = takes.get(id); if (!k) return; const all = new Float32Array(k.rest.length + pcm.length); all.set(k.rest); all.set(pcm, k.rest.length); const n = Math.floor(all.length / FRAME); k.rest = all.slice(n * FRAME); if (!n) return;
    const p = await engine.voice(all.subarray(0, n * FRAME)); for (let i = 0; i < n && takes.has(id); i += 1) k.take.frame(all.slice(i * FRAME, (i + 1) * FRAME), p[i] || 0);
  }
  const on = {
    load({ kit }) { if (engine) return; engine = load(kit); engine.ready.then((r) => { slow = !r.gpu; send({ t: 'ready', ...r }); }, (e) => fail(null, e)); },
    start,
    pcm({ id, pcm }) { line = line.then(() => hear(id, unpack(pcm))).catch((e) => fail(id, e)); },
    stop({ id }) { line = line.then(() => { const k = takes.get(id); if (!k) { send({ t: 'done', id, texts: [] }); return; } if (k.rest.length) { const f = new Float32Array(FRAME); f.set(k.rest); k.take.frame(f, 0); } k.take.stop().then((texts) => { if (takes.delete(id)) send({ t: 'done', id, texts: k.right(texts) }); }); }).catch((e) => fail(id, e)); },
    split({ id }) { line = line.then(() => { const k = takes.get(id); send({ t: 'split', id, n: k ? k.take.split() : 0 }); }).catch((e) => fail(id, e)); },
    cancel({ id }) { const k = takes.get(id); if (k) { takes.delete(id); k.take.cancel(); } },
    // Once on every PC, with a real voice: the first looks make the graphics card prepare itself (28 s on an RTX 5060, measured), after that it remembers.
    // Two seconds, the longest block, and eleven seconds once more for the time. ok: did the right words come out? Some cards calculate nonsense.
    async warm() {
      try {
        const s = engine.sample(); const long = new Float32Array(16000 * 28); for (let i = 0; i < long.length; i += s.length) long.set(s.subarray(0, Math.min(s.length, long.length - i)), i);
        await engine.write(s.slice(0, 32000)); await engine.write(long); const r = await engine.write(s); const { gpu } = await engine.ready;
        send({ t: 'warm', ok: /ask not what your country can do for you/.test(r.text.toLowerCase().replace(/[^a-z ]/g, '')), gpu: !!gpu, ms: Math.round(r.ms) });
      } catch (e) { fail(null, e); }
    },
  };
  return (m) => { const f = m && on[m.t]; if (!f) return; if (!engine && m.t !== 'load') { fail(m.id, 'not loaded'); return; } try { f(m); } catch (e) { fail(m.id, e); } };
}
module.exports = { createWorker, loadEngine, SLOW };

if (require.main === module && process.send) {
  const handle = createWorker({ load: loadEngine, send: (m) => { try { process.send(m); } catch { /* the app is gone */ } } });
  process.on('message', handle); process.on('disconnect', () => process.exit(0)); process.on('uncaughtException', (e) => { try { process.send({ t: 'error', message: String((e && e.message) || e) }); } catch { /* gone */ } process.exit(1); });
}
