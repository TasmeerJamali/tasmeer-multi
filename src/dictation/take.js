// Talk to type, one take (Dec 30, 2026): from a voice, frame by frame, to blocks of words. It decides when the model looks and at how much:
//   - about twice a second while there is new speech (a slow computer waits longer), never two looks at once, none while it is silent;
//   - a pause to think is shortened to one second, so a sentence said in two halves stays one sentence ("listens until I'm done");
//   - a block ends where the model itself put a full stop, once it is long enough, so each look has the whole sentence around a word.
// The model and the voice detector are handed in (src/dictation/worker.js); the tests hand in made-up ones. No clock but now().
const FRAME = 512; // samples in one frame of the voice detector: 32 ms at 16 kHz
const MS = 32;
const frames = (ms) => Math.round(ms / MS);
const ENDS = /[.?!\u2026]["'\u201d)\]]*\s*$/;
// everyMs: between two looks; good: a block may end here at a full stop; long: ...at any short pause; max: it must end
const USUAL = { everyMs: 500, goodMs: 12000, longMs: 20000, maxMs: 28000, quietMs: 90000 };
const LEAD = frames(380); // of the sound before a voice goes along: a detector notices a voice a little late
const GAP = frames(1000); // the longest silence that is kept inside a block
const LEAST = frames(130); // less voice than this is a click or a cough

function createTake({ decode, onText = () => {}, onQuiet = () => {}, onError = () => {}, now = Date.now, opts = {} }) {
  const o = { ...USUAL, ...opts }; const fresh = () => ({ frames: [], loud: [], voiced: 0, last: 0, seen: 0, text: '', closed: false });
  let block = fresh(); const blocks = []; let lead = []; let loud = false; let quiet = 0; let told = false; let since = 0; let total = 0; let every = frames(o.everyMs); let busy = false; let going = false; let upto = 0; let dead = false; let ended = null;

  const written = () => blocks.map((b) => b.text).filter(Boolean); const texts = () => { const l = [...blocks.map((b) => b.text), block.text]; while (l.length && !l[l.length - 1]) l.pop(); return l; }; // one text a block, in its place, also an empty one between two others
  const unseen = (b) => b.voiced >= LEAST && b.last > b.seen;

  function frame(pcm, p) {
    if (dead || ended) return;
    loud = p >= (loud ? 0.35 : 0.5); since += 1; total += 1;
    if (loud) { quiet = 0; told = false; } else { quiet += 1; if (!told && quiet >= frames(o.quietMs)) { told = true; onQuiet(quiet * MS); } }
    if (loud || (block.voiced && quiet <= GAP)) { if (lead.length) { for (const f of lead) add(f, false); lead = []; } add(pcm, loud); } else { lead.push(pcm); if (lead.length > LEAD) lead.shift(); }
    if (block.frames.length >= frames(o.maxMs)) cut(); else if (over()) close(block.frames.length);
    pump();
  }
  function add(pcm, voice) { block.frames.push(pcm); block.loud.push(voice); if (voice) { block.voiced += 1; block.last = block.frames.length; } }

  // May the block end here? At a full stop the model wrote itself (and it has seen all that was said), or, once it is long, at any short pause.
  function over() { const n = block.frames.length; if (loud || n < frames(o.goodMs) || !block.voiced) return false; if (n >= frames(o.longMs) && quiet >= frames(400)) return true; return quiet >= frames(700) && !unseen(block) && !busy && ENDS.test(block.text); }
  function close(at) {
    const rest = fresh(); if (at < block.frames.length) { const f = block.frames.slice(at); const l = block.loud.slice(at); f.forEach((x, i) => { rest.frames.push(x); rest.loud.push(l[i]); if (l[i]) { rest.voiced += 1; rest.last = i + 1; } }); block.frames.length = at; block.loud.length = at; block.last = block.loud.lastIndexOf(true) + 1; block.voiced = block.loud.filter(Boolean).length; block.seen = Math.min(block.seen, at); if (rest.voiced) block.seen = 0; }
    block.closed = true; blocks.push(block); block = rest; if (!rest.voiced) { rest.frames = []; rest.loud = []; }
  }
  // It must end now, though nobody paused: in the middle of the longest quiet run of its last two thirds, else right here.
  function cut() {
    let best = null; let run = 0; for (let i = Math.floor(block.frames.length / 3); i <= block.frames.length; i += 1) { if (i < block.frames.length && !block.loud[i]) { run += 1; continue; } if (run && (!best || run >= best.run)) best = { run, at: i - Math.floor(run / 2) }; run = 0; }
    close(best ? best.at : block.frames.length);
  }

  function pump() {
    if (busy || dead) return; const old = blocks.find((b) => unseen(b)); // what is over goes first
    if (old) { look(old); return; }
    const calm = Math.max(0, block.frames.length - frames(6000)) / 40; // a long sentence is looked at a little less often: each look costs more, and fewer of its words are new
    if (unseen(block) && (ended || since >= every + calm || quiet === frames(250))) { look(block); return; }
    if (going && quiet >= frames(250) && !ended) tell(upto); // all was seen while the voice still went on: now it rests, and the full stop may stand
    if (ended) { const t = texts(); ended.forEach((f) => f(t)); ended = []; }
  }
  const tell = (heard) => { going = loud; upto = heard; onText(texts(), { done: false, heard, talking: loud }); };
  async function look(b, again) {
    busy = true; since = 0; const heard = total * MS; const n = b.frames.length; const upTo = b.last; const pcm = new Float32Array(n * FRAME); b.frames.forEach((f, i) => pcm.set(f, i * FRAME)); const t0 = now(); const i = blocks.indexOf(b);
    const before = (i < 0 ? written() : blocks.slice(0, i).map((x) => x.text).filter(Boolean)).join(' ').slice(-300);
    let text; let ms = 0; let bad = null; try { const r = await decode(pcm, { before }); text = String((r && r.text !== undefined ? r.text : r) || '').trim(); ms = (r && r.ms) || now() - t0; } catch (e) { bad = e; ms = now() - t0; } // ms: what the look itself took, without waiting for the model to load
    if (dead) return; if (bad && !again) { look(b, true); return; }
    busy = false; every = Math.max(frames(o.everyMs), Math.round((ms * 1.5) / MS));
    if (bad) { onError(bad); if (b.closed || ended) b.seen = Math.max(b.seen, b.last); else b.seen = upTo; } // what it wrote before stays; the next words get their own chance
    else { if (b.closed && b.last < upTo) b.seen = 0; else { b.text = text; b.seen = upTo; } if (b.closed && !unseen(b)) { b.frames = []; b.loud = []; } tell(heard); } // cut while the model looked: it saw more than is left in this block, so it looks again
    pump();
  }

  return {
    frame,
    // The person is done: the rest is looked at, then every block of words comes back.
    stop() { if (dead) return Promise.resolve([]); const p = new Promise((r) => { (ended = ended || []).push(r); }); pump(); return p; },
    // The person changed the words that stand there: they are done. How many blocks that is; the next words come after them.
    split() { if (!dead && !ended && block.voiced) { close(block.frames.length); pump(); } return blocks.length; },
    cancel() { dead = true; block = fresh(); blocks.length = 0; lead = []; if (ended) ended.forEach((f) => f([])); },
    texts,
  };
}
module.exports = { createTake, FRAME };
