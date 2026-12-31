// Talk to type, in the message box (Dec 30, 2026). Tasmeer: "I double click and it listens ... until I'm done". Double-click the box or press the
// microphone: the bar under the text becomes a trace of the voice, the words appear at the cursor and are put right while the person goes on.
// Enter sends, Escape or the tick keeps the words, the cross throws them away. The engine is src/dictation (one process of this PC, no internet).
// The trace is drawn from the sound itself: grey while it is only heard, in ink as soon as it is written down.
// Pure parts (test/talk-ui.test.cjs): spot, level, clock, progress, micWords.
(function (root) {
  // ---------- where the spoken words stand ----------
  // before | the words | after. The person may type meanwhile: around the words they stay apart; into them (or right behind them) what stands
  // there is the person's from then on, and only what is said after that is added (also what was said already but not shown yet). W: src/dictation/words.js.
  // old: a word that was marked, to be said again: it stands there until there are words, and is back when they are thrown away.
  function spot(value, at, W, names = () => [], old = '') {
    let before = value.slice(0, at); let after = value.slice(at + old.length); let words = old; let hold = false; let heard = ''; let cut = null; let next = null; const done = [];
    // cut: { shown, to, prev }: up to block `to` the words are the person's, who saw `shown` of them. What the last look at those blocks wrote beyond that is still to come.
    const since = (texts, c, to) => W.join([c ? W.beyond(c.shown, since(texts, c.prev, c.to)) : '', ...texts.slice(c ? c.to : 0, to)], { names: names() });
    const all = () => before + words + after;
    return {
      value: all, caret: () => before.length + words.length, words: () => (heard ? words.trim() : ''), raw: () => words, waits: () => !!old && !heard, first: () => ({ value: before + old + after, from: before.length, to: before.length + old.length }), said: () => [...done, heard].filter(Boolean),
      put(texts) { if (hold) return all(); heard = since(texts, cut); words = heard ? W.fit(heard, before, after, { names: names() }) : old; return all(); },
      typed(now) { // true: the words that stand there are done; ask how many blocks that were, then say from(n)
        const was = all(); if (now === was) return false; let p = 0; const m = Math.min(was.length, now.length); while (p < m && was[p] === now[p]) p += 1; let s = 0; while (s < m - p && was[was.length - 1 - s] === now[now.length - 1 - s]) s += 1;
        const b = before.length; const e = b + words.length; const more = now.length - was.length;
        if ((words || p < b) && was.length - s <= b) { before = now.slice(0, b + more); return false; } if (p > e || (!words && p >= b)) { if (words) after = now.slice(e); else { before = now.slice(0, now.length - s); after = now.slice(now.length - s); } return false; }
        if (heard) done.push(heard); next = { shown: heard, prev: cut }; heard = ''; old = ''; before = now.slice(0, Math.max(0, e + more)); after = now.slice(Math.max(0, e + more)); words = ''; hold = true; return true;
      },
      from(n) { cut = { shown: '', prev: null, ...next, to: n }; next = null; hold = false; },
    };
  }
  // Where the words go: a marked word is said again, so they take its place. But the last word of the text, marked by the double-click itself, only
  // shows where the hand was: the words go behind it (Windows' voice typing used to eat it).
  function aim(value, a, b, twice) { let e = b; while (e > a && /\s/.test(value[e - 1])) e -= 1; return a < e && !(twice && !/[\p{L}\p{N}]/u.test(value.slice(e))) ? { at: a, old: value.slice(a, e) } : { at: b, old: '' }; }
  // How tall a moment of sound is drawn, 0 to 1: a quiet room is a dot, a normal voice more than half, by ear (decibels), not by voltage.
  function level(pcm) { let s = 0; for (let i = 0; i < pcm.length; i += 1) s += pcm[i] * pcm[i]; const db = 10 * Math.log10(s / Math.max(1, pcm.length) + 1e-12); return Math.max(0, Math.min(1, (db + 52) / 40)); }
  const clock = (ms) => { const s = Math.floor(ms / 1000); const p = (n) => String(n).padStart(2, '0'); return s < 3600 ? `${Math.floor(s / 60)}:${p(s % 60)}` : `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  const progress = (x) => `${Math.floor(x.done / 1e6)} of ${Math.round(x.total / 1e6)} MB`;
  function micWords(e) {
    const n = (e && e.name) || ''; if (n === 'NotAllowedError' || n === 'SecurityError') return { text: 'Windows does not let this app use the microphone.', settings: true };
    if (n === 'NotFoundError') return { text: 'No microphone was found. Plug one in and double-click again.' }; if (n === 'NotReadableError' || n === 'AbortError') return { text: 'The microphone is taken by another program. Close that one, or pick another microphone.', pick: true };
    if (n === 'OverconstrainedError') return { text: 'The microphone you picked is not plugged in. The usual one is used from now on: double-click again.', usual: true }; return { text: `The microphone did not start: ${(e && e.message) || e}` };
  }
  const api = { spot, aim, level, clock, progress, micWords }; if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; } root.TMTalk = api;

  const M = root.multi; const $ = (s) => document.querySelector(s); const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* storage off */ } return v || ''; };
  const STEP = 60; // ms of sound in one bar of the trace, and in one piece handed to the engine (src/ui/talk-ear.js)

  // ---------- the microphone ----------
  async function openMic(onSound) {
    const id = keep('tm-talk-mic'); const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true, ...(id ? { deviceId: { exact: id } } : {}) } });
    const ctx = new AudioContext({ sampleRate: 16000, sinkId: { type: 'none' } }); // it only listens: without this the loudspeaker is opened too, which takes a quarter of a second and wakes a headset
    const shut = () => { stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
    try { await ctx.audioWorklet.addModule('ui/talk-ear.js'); const ear = new AudioWorkletNode(ctx, 'talk-ear', { numberOfInputs: 1, numberOfOutputs: 0 }); ear.port.onmessage = (e) => onSound(e.data); ctx.createMediaStreamSource(stream).connect(ear); } catch (e) { shut(); throw e; }
    const track = stream.getAudioTracks()[0]; return { label: track.label.replace(/^Default - /, ''), gone: (f) => { track.onended = f; }, close: shut };
  }

  // o: input, key(), grow(), save(), toDraft(key, text), about(): the last messages of the open chat
  api.mount = function mount(o) {
    const { input } = o; const box = $('#composer'); const bar = $('#talkbar'); const wave = bar.querySelector('canvas'); const time = bar.querySelector('.tk-time'); const W = root.TMWords;
    let kit = { state: M.talkStatus ? 'ready' : 'never', mb: 0 }; let run = null; let raf = 0; const spoken = {}; // spoken: what was heard for the message in each chat's box, for learning from corrections

    // ---------- the line above the text: getting it, or what is wrong ----------
    let noteFor = '';
    function note(kind, text, buttons = [], pct) {
      const n = $('#voice-hint'); noteFor = kind || ''; n.hidden = !kind; n.className = `notice voice tk-note ${kind || ''}${buttons.length > 1 ? ' wide' : ''}`; n.textContent = ''; if (!kind) return;
      n.append(root.iconEl(kind === 'bad' ? 'alert' : 'mic', 15)); const t = el('div', 'tk-text'); for (const x of [].concat(text)) t.append(typeof x === 'string' ? el('span', null, x) : x); if (pct !== undefined) { const p = el('i', 'tk-pct'); p.style.setProperty('--p', String(Math.max(0, Math.min(1, pct)))); t.append(p); } n.append(t);
      if (buttons.length) { const b = el('div', 'tk-acts'); for (const [label, f, cls] of buttons) { const x = el('button', cls || 'ghost-btn', label); x.type = 'button'; x.onclick = f; b.append(x); } n.append(b); }
    }
    const clear = (...kinds) => { if (kinds.includes(noteFor)) note(''); }; let hide = 0; const soon = (kind, ms) => { clearTimeout(hide); hide = setTimeout(() => clear(kind), ms); };
    const windows = () => { // Windows' own voice typing, as before Dec 30, 2026: for a PC without the engine, or someone who prefers it
      if (!M.voiceType) return; input.focus(); M.voiceType(); note('win', 'Listening with Windows voice typing. Talk and it types here. Click anywhere or press Esc to stop, then Enter to send.'); input.classList.add('listening'); clearTimeout(hide); hide = setTimeout(endWindows, 60000);
    };
    function endWindows() { clear('win'); if (!run) input.classList.remove('listening'); }
    function offer(error) {
      if (kit.state === 'getting') { note('get', [el('b', null, 'Getting it'), `${progress(kit)}. You can go on typing.`], [['Stop', () => M.talkGetStop()]], kit.done / kit.total); return; }
      if (kit.state === 'preparing') { note('get', [el('b', null, 'Almost ready'), 'The graphics card gets used to it. This can take half a minute, only this once.'], [], 1); return; }
      const acts = [[error ? 'Try again' : 'Get it', get, 'primary']]; if (M.voiceType) acts.push(['Use Windows voice typing', () => { keep('tm-talk-windows', '1'); windows(); }]); acts.push(['Not now', () => note('')]);
      note(error ? 'bad' : 'get', error ? error : [el('b', null, 'Talk instead of typing'), `The words are written down on this PC: nothing you say leaves it, and it costs nothing. It comes once, ${kit.mb} MB.`], acts);
    }
    async function get() { kit = { ...kit, state: 'getting', done: 0, total: kit.mb * 1e6 }; offer(); const r = await M.talkGet(); kit = await M.talkStatus(); if (r.ok) { note('ok', 'Ready. Double-click the box and talk.'); soon('ok', 9000); } else if (r.stopped) offer(); else offer(r.error); }

    // ---------- the trace ----------
    function draw() {
      raf = 0; const r = run; if (!r || bar.hidden) return; const now = performance.now(); if (now - (r.drawn || 0) < 28) { raf = requestAnimationFrame(draw); return; } r.drawn = now; // 30 times a second is smooth for a trace; more only costs
      const dpr = devicePixelRatio || 1; const w = wave.clientWidth; const h = wave.clientHeight; if (wave.width !== Math.round(w * dpr) || wave.height !== Math.round(h * dpr)) { wave.width = Math.round(w * dpr); wave.height = Math.round(h * dpr); }
      const g = wave.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (!r.css || now - r.css.at > 1000) { const c = getComputedStyle(box); r.css = { at: now, ink: c.getPropertyValue('--fg').trim(), grey: c.getPropertyValue('--fg-3').trim(), still: matchMedia('(prefers-reduced-motion: reduce)').matches }; } const { ink, grey, still } = r.css;
      const slide = still || !r.last ? 0 : Math.min(1, (now - r.last) / STEP) * 4; const n = Math.ceil(w / 4) + 1; let moving = false;
      for (let i = 0; i < n; i += 1) {
        const b = r.bars[r.bars.length - 1 - i]; const x = w - 3 - i * 4 - slide + 4; if (x < -3) break; const grow = b && !still ? Math.min(1, (now - b.at) / 110) : 1; if (b && grow < 1) moving = true;
        const v = b ? b.v ** 2.4 * (1 - (1 - grow) ** 3) : 0; // squared and more: the microphone evens the loudness out, and without contrast a voice looks like a barcode
        const tall = Math.max(2, v * h); const fade = Math.min(1, x / 28); g.globalAlpha = Math.max(0, fade) * (b ? 1 : 0.45); g.fillStyle = b && b.end <= r.inked && b.v > 0.12 ? ink : grey; g.beginPath(); g.roundRect(x, (h - tall) / 2, 2, tall, 1); g.fill();
      }
      g.globalAlpha = 1; time.textContent = clock(r.ms); if (r.state === 'on' || moving) raf = requestAnimationFrame(draw);
    }
    const paint = () => { if (!raf) raf = requestAnimationFrame(draw); };

    // ---------- a take ----------
    function show(state) { const on = !!state; bar.hidden = !on; box.classList.toggle('talking', on); input.classList.toggle('listening', on); bar.dataset.state = state || ''; say(); if (on) paint(); }
    function say() { const r = run; const s = !r ? '' : r.state === 'opening' ? 'One moment' : r.state === 'ending' ? 'Writing the last words' : r.spot.words() || r.spot.said().length ? '' : 'Listening'; const n = bar.querySelector('.tk-say'); if (n.textContent !== s) n.textContent = s; }
    async function start(twice) {
      if (run) { finish(); return; } if (!M.talkStart || kit.state === 'never' || keep('tm-talk-windows')) { windows(); return; } if (kit.state !== 'ready') { offer(kit.error); return; }
      clear('bad', 'ok', 'learn', 'get', 'quiet'); if (M.stopSpeaking) M.stopSpeaking(); input.focus(); const to = aim(input.value, input.selectionStart, input.selectionEnd, twice); const r = { id: 0, key: o.key(), state: 'opening', names: [], bars: [], ms: 0, inked: 0, last: 0, wait: [], peak: 0, mic: null, over: null, late: null, want: '' }; r.spot = spot(input.value, to.at, W, () => r.names, to.old); run = r; input.setSelectionRange(to.at, to.at + to.old.length); show('opening');
      const sound = (pcm) => { // every piece from the first on, also while the engine still starts
        if (run !== r || r.over) return; r.first(); r.ms += STEP; r.last = performance.now(); const v = level(pcm); r.peak = Math.max(r.peak, v); r.bars.push({ v, at: r.last, end: r.ms }); if (r.bars.length > 600) r.bars.splice(0, 200); if (r.id) M.talkPcm(r.id, pcm); else r.wait.push(pcm);
        if (r.state === 'opening') { r.state = 'on'; show('on'); } if (r.ms === 4980 && r.peak < 0.02) note('quiet', `No sound comes from ${r.mic ? r.mic.label || 'the microphone' : 'the microphone'}.`, [['Another microphone', menu]]); else if (r.peak >= 0.1 && noteFor === 'quiet') note('');
      };
      // The microphone first, the engine right behind it: starting both at once made the first word late (0.5 s, measured in the real window). No sound is lost: it waits.
      const heard = new Promise((ok) => { r.first = ok; setTimeout(ok, 700); }); const opened = (root.__talkMic || openMic)(sound).then((m) => { if (run !== r || r.want) { m.close(); r.first(); return null; } r.mic = m; wave.title = m.label ? `${m.label}. Right-click the microphone button for another one.` : ''; m.gone(() => { if (run === r) { note('bad', 'The microphone was unplugged. What you said before is in the box.'); finish(); } }); return m; }, (e) => { r.first(); throw e; }); // ended before it began: off at once, not when the engine has answered
      const [mic, go] = await Promise.allSettled([opened, heard.then(() => (run === r ? M.talkStart(o.about ? o.about() : '') : null))]); // what the open chat is about: its names are the ones that will be said
      if (run !== r) { if (go.value && go.value.id) M.talkCancel(go.value.id); return; } if (mic.status === 'rejected') { if (go.value && go.value.id) M.talkCancel(go.value.id); drop(); const m = micWords(mic.reason); if (m.usual) keep('tm-talk-mic', ''); note('bad', m.text, m.settings ? [['Open Windows settings', () => M.talkMicSettings()]] : m.pick ? [['Another microphone', menu]] : []); return; }
      if (go.status === 'rejected' || !go.value || !go.value.id) { drop(); if (go.value && go.value.need) { kit = await M.talkStatus(); offer(kit.error); } else note('bad', `It does not start: ${(go.reason && go.reason.message) || 'no answer'}`); return; }
      r.id = go.value.id; r.names = go.value.names || []; for (const p of r.wait) M.talkPcm(r.id, p); r.wait = []; if (r.want) { r.want = ''; finish(); }
    }
    function drop() { const r = run; run = null; if (r && r.mic) r.mic.close(); show(''); if (r && r.over) r.over.ok(false); if (r && r.late) r.late.ok(false); return r; }
    function changed(r) { if (r.spot.typed(input.value)) { if (!r.id) r.spot.from(0); else M.talkSplit(r.id).then((n) => { if (run === r) r.spot.from(n); }); } } // the box is not as we left it: the person typed, or something else in the app changed it
    function write(r, texts) { if (o.key() === r.key && input.value !== r.spot.value()) changed(r); // the words into the box; the cursor stays with them, unless the person put it somewhere else
      const was = r.spot.value(); const at = r.spot.caret(); const mark = r.spot.waits() ? at - r.spot.raw().length : at; const v = r.spot.put(texts); if (o.key() !== r.key) { if (v !== was) o.toDraft(r.key, v); return; } if (v === was && input.value === v) return;
      const own = (input.selectionStart === at || input.selectionStart === mark) && input.selectionEnd === at; const [a, b] = [input.selectionStart, input.selectionEnd]; const end = input.scrollTop + input.clientHeight >= input.scrollHeight - 30; const move = (x) => (x >= at ? x + v.length - was.length : x);
      input.value = v; if (own) input.setSelectionRange(r.spot.caret(), r.spot.caret()); else input.setSelectionRange(move(a), move(b)); o.grow(); if (own && end) input.scrollTop = input.scrollHeight; o.save();
    }
    // Done: the microphone goes off at once, the last words follow. Resolves true when all of them are in the box.
    function finish() {
      const r = run; if (!r) return Promise.resolve(true); if (r.over || (r.late && !r.id)) return (r.over || r.late).p; let ok; const p = new Promise((x) => { ok = x; }); r.state = 'ending'; if (r.mic) { r.mic.close(); r.mic = null; } show('ending');
      if (!r.id) { r.want = 'finish'; r.late = { p, ok }; return p; } r.over = { p, ok }; M.talkStop(r.id).then((x) => end(r, x), (e) => end(r, { texts: null, error: String((e && e.message) || e) })); return p;
    }
    function end(r, x) {
      if (run !== r) return; if (x.texts) write(r, x.texts); const said = r.spot.said(); if (said.length) spoken[r.key] = [...(spoken[r.key] || []), ...said]; run = null; show(''); clear('quiet');
      if (o.key() === r.key && document.activeElement === input) undoable(r); if (x.error) note('bad', x.error); r.over.ok(!x.error); if (r.late) r.late.ok(!x.error);
    }
    function undoable(r) { // one Ctrl+Z takes back all that was said: the same text is put in once more, as one step the box remembers
      const v = r.spot.value(); const c = r.spot.caret(); const f = r.spot.first(); if (!r.spot.words() || input.value !== v) return; const [a, b] = [input.selectionStart, input.selectionEnd]; quiet = true;
      try { input.value = f.value; input.setSelectionRange(f.from, f.to); if (!document.execCommand('insertText', false, r.spot.raw()) || input.value !== v) { input.value = v; input.setSelectionRange(c, c); } if (a !== c || b !== c) input.setSelectionRange(a, b); } finally { quiet = false; } o.grow(); // what the person marked meanwhile stays marked
    }
    let quiet = false;
    function cancel() { // thrown away: the box is as it was, with what was typed meanwhile
      const r = run; if (!r) return; if (r.id) M.talkCancel(r.id); r.spot.from(1e6); write(r, []); drop(); clear('quiet'); input.focus(); // the engine's first answer not here yet: start() ends that take when it comes
    }
    let mics = null; const look = async () => { try { mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map((d) => ({ id: d.deviceId === 'default' ? '' : d.deviceId, label: d.deviceId === 'default' ? `Usual: ${d.label.replace(/^Default - /, '')}` : d.label })).filter((d) => d.label); } catch { mics = mics || []; } }; // Windows takes a quarter of a second for the list, so it is asked for when the pointer comes near
    const menu = async () => { if (!mics) await look(); M.talkMenu({ mics, mic: keep('tm-talk-mic'), windows: !!keep('tm-talk-windows') }); };

    // ---------- from the app ----------
    if (M.onTalk) M.onTalk((d) => {
      if (d.t === 'state') { kit = d; if (noteFor === 'get' && (d.state === 'getting' || d.state === 'preparing')) offer(); return; } if (d.t === 'mic') { keep('tm-talk-mic', d.id); clear('quiet', 'bad'); if (run) finish().then(() => start(false)); return; } /* picked while nobody talks: only picked */ if (d.t === 'windows') { keep('tm-talk-windows', d.on ? '1' : ''); return; }
      const r = run; if (!r || d.id !== r.id) return; if (d.t === 'text') { if (r.state === 'on' || r.state === 'ending') { r.inked = Math.max(r.inked, d.heard || 0); write(r, d.texts); say(); paint(); } } else if (d.t === 'quiet') finish(); else if (d.t === 'broke') { write(r, d.texts); const said = r.spot.said(); if (said.length) spoken[r.key] = [...(spoken[r.key] || []), ...said]; drop(); note('bad', d.message); }
    });
    if (M.talkStatus) M.talkStatus().then((s) => { kit = s; }, () => { kit = { state: 'never', mb: 0 }; });

    // ---------- the box, the buttons ----------
    input.addEventListener('dblclick', (e) => { e.preventDefault(); start(true); }); $('#mic').addEventListener('click', () => start(false)); if (M.talkMenu) $('#mic').addEventListener('pointerenter', look); $('#mic').addEventListener('contextmenu', (e) => { if (M.talkMenu && kit.state !== 'never') { e.preventDefault(); menu(); } });
    bar.querySelector('.tk-x').addEventListener('click', cancel); bar.querySelector('.tk-ok').addEventListener('click', () => { finish(); input.focus(); });
    input.addEventListener('input', () => { const r = run; if (!r || quiet || r.key !== o.key()) return; changed(r); });
    document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (run) { e.preventDefault(); e.stopPropagation(); finish(); } else endWindows(); }, true); input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) endWindows(); }, 400));
    return {
      on: () => !!run, start, finish, cancel,
      moved(key) { if (run && run.key === 'new') run.key = key; if (spoken.new) { spoken[key] = spoken.new; delete spoken.new; } }, // the new chat got its own name while someone talked on
      leave() { if (run) { finish(); show(''); } }, // another chat is opened: the last words go to the chat they were said in
      // A message went out: what stands in it in place of a word that was heard teaches the ear.
      async sent(key, text) { const l = spoken[key]; delete spoken[key]; if (!l || !M.talkLearn) return; const got = new Set(); for (const s of l) for (const w of (await M.talkLearn(s, text).catch(() => [])) || []) got.add(w); if (!got.size) return; const w = [...got]; note('learn', `From now on it writes ${w.map((x) => `"${x}"`).join(', ')}.`, [['Undo', () => { w.forEach((x) => M.talkForget(x)); note(''); }]]); soon('learn', 8000); },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
