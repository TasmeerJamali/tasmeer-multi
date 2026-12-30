// Talk to type, the app's side (Dec 30, 2026). Tasmeer: "double click it and it listens until I'm done", in place of Windows' own voice typing.
// Everything happens on this PC: the window records (src/ui/talk.js), one child process listens and writes (worker.js), this file starts it when
// someone talks, hands it the sound, gives its words to the window and ends it after a rest, so it costs nothing while nobody talks.
//   status get stopGetting remove    the engine and its model: here, coming, or not (kit.js)
//   start pcm stop cancel            one take; stop brings the last words
//   learn taught forget              words the person corrected, and the names from their chats (words.js), in <data>/talk-words.json
const fs = require('fs'); const path = require('path'); const { fork, execFile } = require('child_process');
const W = require('./words'); const { createKit, supported } = require('./kit'); const { pack } = require('./sound');
const DAY = 24 * 3600e3;

// Under this PC's own Node the engine costs 15% of one processor thread while someone talks, inside Electron 41% (a system thread spins there beside it;
// measured Dec 30, 2026). So that one is used when it is there and new enough, as the chat search does; else Electron as Node.
const NODE = process.env.TM_NODE || (process.versions.electron ? 'node' : process.execPath);
const nodeHere = () => new Promise((r) => { execFile(NODE, ['-p', 'process.versions.node'], { windowsHide: true, timeout: 5000 }, (e, out) => r(!e && Number(String(out).split('.')[0]) >= 22)); });
const child = (own) => { const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }; if (own) delete env.ELECTRON_RUN_AS_NODE; return fork(path.join(__dirname, 'worker.js'), [], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env, execPath: own ? NODE : process.execPath }); };

// names(): the person's own names, from the search index of their chats. idleMs: how long the process stays for the next take.
function createTalk({ dir, kit = createKit({ dir }), send = () => {}, names = async () => [], spawn = child, node = nodeHere, idleMs = 180000, lateMs = 40000, restMs = 0, now = Date.now }) {
  const file = `${dir}-words.json`; let book = { memory: {}, names: [], at: 0 }; try { book = { ...book, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* nothing learned yet */ }
  const save = () => { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(book)); fs.renameSync(`${file}.tmp`, file); } catch { /* the drive is full or read-only: it is learned until the app closes */ } };
  const TRIED = path.join(dir, 'tried.json'); let tried = null; try { tried = JSON.parse(fs.readFileSync(TRIED, 'utf8')); } catch { /* never tried on this PC */ } // { cpu, node, ms }: how getting ready went
  let proc = null; let onCpu = false; let alive = false; let cur = null; let seq = 0; let rest = null; let falls = 0; let onCard = false; let warm = null; let getting = null; let state = null; let looking = null;

  // ---------- the names, once a day ----------
  function look() { if (looking || now() - book.at < DAY) return looking || Promise.resolve(); looking = Promise.resolve().then(names).then((l) => { book.at = now(); if (Array.isArray(l) && l.length) book.names = l; save(); }, () => {}).finally(() => { looking = null; }); return looking; }
  const usable = () => kit.have() && !(tried && tried.bad); // the files are here, and it was not found to write nonsense on this PC
  let first = null; const ready = kit.have() ? (restMs ? new Promise((r) => { first = setTimeout(() => look().then(r), restMs); if (first.unref) first.unref(); }) : look()) : Promise.resolve();

  // ---------- the process ----------
  function open(cpu = !!(tried && tried.cpu) || falls >= 2, own = !!(tried && tried.node)) {
    clearTimeout(rest); if (proc) return proc; const p = spawn(own); proc = p; onCpu = cpu; onCard = false; alive = false;
    p.on('message', (m) => { if (p === proc) heard(m); }); p.on('exit', () => { if (p === proc) fell(); }); p.on('error', () => { if (p === proc) fell(); });
    tell({ t: 'load', kit: { lib: kit.path('lib', 'node_modules'), model: kit.path('model.gguf'), vad: kit.path('vad.gguf'), english: kit.path('english.txt'), voice: kit.path('voice.wav'), cpu } }); return p;
  }
  const tell = (m) => { try { proc.send(m); } catch { /* it just ended: 'exit' says the rest */ } };
  function shut() { clearTimeout(rest); const p = proc; proc = null; if (p) { try { p.kill(); } catch { /* gone */ } } }
  function idle() { clearTimeout(rest); rest = setTimeout(() => { if (!cur && !warm) shut(); }, idleMs); if (rest.unref) rest.unref(); }
  function heard(m) {
    if (m.t === 'ready') { alive = true; onCard = !!m.gpu; send({ t: 'ready', device: m.device, gpu: !!m.gpu }); return; }
    if (m.t === 'warm') { if (warm) warm(m); return; } if (m.t === 'error' && !m.id && warm) { warm({ error: m.message }); return; }
    if (m.t === 'error' && !m.id && cur) { broke(`The voice engine does not start: ${m.message}`); shut(); return; }
    if (!cur || m.id !== cur.id) return; if (m.t === 'error') cur.bad = m.message;
    if (m.t === 'text') { cur.texts = m.texts; send({ t: 'text', id: m.id, texts: m.texts, ...(m.heard ? { heard: m.heard } : {}) }); } else if (m.t === 'split') { const f = cur.splits.shift(); if (f) f(m.n); } else if (m.t === 'quiet') send({ t: 'quiet', id: m.id }); else if (m.t === 'done') finish({ texts: m.texts, ...(cur.bad && !m.texts.join('') ? { error: `It could not write that down: ${cur.bad}` } : {}) });
  }
  function fell() { proc = null; if (!alive && tried && tried.node) tried = { ...tried, node: false }; // this PC's Node is gone or was changed: Electron from now on
    clearTimeout(rest); if (onCard) falls += 1; if (warm) warm({ error: 'the engine ended by itself' }); if (cur) broke('The voice engine stopped. What it had written stays; talk again to go on.'); }
  function broke(message) { const c = cur; if (!c) return; if (c.done) { finish({ texts: c.texts, error: message }); return; } cur = null; send({ t: 'broke', id: c.id, texts: c.texts, message }); }
  function finish(r) { const c = cur; cur = null; clearTimeout(c.late); if (c.bad) { if (onCard) falls += 1; shut(); } else idle(); if (c.done) c.done(r); look(); } // a card that refused (it does after the PC slept) goes on refusing: the next take starts fresh

  // ---------- a take ----------
  // about: the last messages of the chat someone talks into. What it names is what they will talk about.
  async function start(about) {
    if (!usable() || getting) return { need: true }; if (cur) cancel(cur.id); open(); const here = typeof about === 'string' ? W.harvest([{ mine: about, reply: about }], { least: 1, max: 60 }) : []; const known = [...new Set([...here, ...book.names])]; seq += 1; cur = { id: seq, texts: [], done: null, late: null, splits: [] };
    tell({ t: 'start', id: cur.id, names: known, memory: book.memory }); look(); return { id: cur.id, names: [...new Set([...W.wordsOf(book.memory), ...known])] };
  }
  function pcm(id, sound) { if (cur && cur.id === id && !cur.done && proc) tell({ t: 'pcm', id, pcm: pack(sound) }); }
  function stop(id) { // texts: null when nobody knows that take any more: what stands in the box stays
    if (!cur || cur.id !== id) return Promise.resolve({ texts: null }); const c = cur; if (c.done) return c.promise;
    c.promise = new Promise((r) => { c.done = r; c.late = setTimeout(() => { if (cur !== c) return; finish({ texts: c.texts, error: 'The last words took too long. What was written before stays.' }); shut(); }, lateMs); }); tell({ t: 'stop', id }); return c.promise;
  }
  const split = (id) => (cur && cur.id === id && !cur.done ? new Promise((r) => { cur.splits.push(r); tell({ t: 'split', id }); }) : Promise.resolve(0)); // the person typed into the words: how many blocks are theirs now
  function cancel(id) { if (!cur || cur.id !== id) return; const c = cur; cur = null; clearTimeout(c.late); tell({ t: 'cancel', id }); if (c.done) c.done({ texts: [] }); idle(); }

  // ---------- getting ready, once on every PC ----------
  // With a real voice (worker.js): the graphics card prepares itself, and it is seen whether the right words come out and how fast. A card that writes
  // nonsense, falls over, or needs longer than the processor is left alone from then on.
  const SLOW = 2500; // ms for eleven seconds of speech: a card slower than this has to beat the processor
  const round = (cpu, own) => { if (proc && onCpu !== cpu) shut(); return new Promise((ok) => { warm = ok; open(cpu, own); tell({ t: 'warm' }); }).finally(() => { warm = null; }); };
  const free = async () => { while (cur) await new Promise((f) => { setTimeout(f, 400); }); shut(); }; // a new process only when nobody talks into the old one
  async function prepare() {
    const here = await Promise.resolve().then(node).catch(() => false); let own = here; let r; let cpu;
    for (;;) {
      const a = await round(false, own); r = a; cpu = false;
      if (a.gpu !== false && !(a.ok && a.ms <= SLOW)) { await free(); const b = await round(true, own); if (b.ok && (!a.ok || b.ms < a.ms)) { r = b; cpu = true; } else if (!a.ok) r = b; }
      if (r.ok || !own) break; await free(); own = false; // this PC's Node cannot run it: Electron's perhaps can
    }
    const error = r.ok ? '' : r.error ? `It does not start on this PC: ${r.error}` : 'It writes wrong words on this PC, so it is not used here.';
    tried = error ? { bad: true, error, at: now() } : { cpu, node: own, ms: r.ms, at: now() }; try { fs.writeFileSync(TRIED, JSON.stringify(tried)); } catch { /* it is tried again after the next start */ } if (error) return { error }; if (onCpu !== cpu && !cur) shut(); return { ok: true };
  }
  let quietly = null; if (kit.have() && !tried) { const f = () => prepare().then(() => { if (!cur) idle(); }, () => {}); if (restMs) { quietly = setTimeout(f, restMs); if (quietly.unref) quietly.unref(); } else f(); } // the files were copied here by hand

  // ---------- here or not ----------
  const status = () => ({ state: state ? state.state : usable() ? 'ready' : 'no', ...(tried && tried.bad && kit.have() ? { error: tried.error } : {}), mb: Math.round(kit.bytes / 1e6), ...(state || {}), taught: Object.keys(book.memory).length });
  const say = (s, extra = {}) => { state = s; send({ t: 'state', ...status(), ...extra }); };
  function get() {
    if (getting) return getting; say({ state: 'getting', done: 0, total: kit.bytes });
    getting = (async () => {
      try { await kit.get((x) => say({ state: 'getting', done: x.done, total: x.total })); } catch (e) { say(null, e.stopped ? {} : { error: e.message }); return e.stopped ? { stopped: true } : { error: e.message }; }
      say({ state: 'preparing' }); const r = await prepare(); idle(); if (!r.ok) shut(); say(null, r.error ? { error: r.error } : {}); look(); return r;
    })().finally(() => { getting = null; }); return getting;
  }

  // An ordinary word is taken only after the second time (words.js, apply). Until then nothing changes, so nothing is said about it.
  function plain() { const s = new Set(); try { for (const w of fs.readFileSync(kit.path('english.txt'), 'utf8').split('\n')) s.add(w.trim().toLowerCase()); } catch { /* not here */ } return (k) => s.size > 1000 && k.split(/\s+/).every((w) => s.has(w)); }
  function learn(said, sent) { const was = book.memory; const next = W.learn(was, said, sent, { now: now() }); const keys = Object.keys(next).filter((k) => !was[k] || was[k].n !== next[k].n || was[k].to !== next[k].to); const once = keys.length ? plain() : null; const fresh = [...new Set(keys.filter((k) => next[k].n >= 2 || !once(k)).map((k) => next[k].to))]; if (keys.length || Object.keys(next).length !== Object.keys(was).length) { book.memory = next; save(); } return fresh; }
  return {
    ready, on: () => !!cur, status, get, stopGetting: () => kit.stop(), start, pcm, split, stop, cancel, learn, taught: () => W.wordsOf(book.memory), forget(word) { book.memory = W.forget(book.memory, word); save(); },
    remove() { if (cur) broke('The voice engine was removed. What it had written stays.'); shut(); kit.remove(); tried = null; say(null); }, end() { clearTimeout(first); clearTimeout(quietly); if (cur) { clearTimeout(cur.late); cur = null; } kit.stop(); shut(); },
  };
}
module.exports = { createTalk, supported };
