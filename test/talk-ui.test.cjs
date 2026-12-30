// Talk to type, the window's side (Dec 30, 2026; src/ui/talk.js): where the spoken words stand while the person may also type, how loud a voice
// is drawn, and what is said when something is missing. How it looks and works: src/demo/talk.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/ui/talk'); const W = require('../src/dictation/words');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const spot = (value, at) => T.spot(value, at === undefined ? value.length : at, W);

test('the words appear at the cursor and are rewritten as the ear gets surer; what is around them stays', () => {
  const s = spot('Fix the header. Then ship it.', 15); assert.equal(s.put(['make it']), 'Fix the header. make it Then ship it.'); assert.equal(s.put(['Make it blue.']), 'Fix the header. Make it blue. Then ship it.'); assert.equal(s.caret(), 'Fix the header. Make it blue.'.length);
  assert.equal(s.words(), 'Make it blue.'); const e = spot(''); assert.equal(e.put(['Hello', 'There.']), 'Hello there.'); assert.equal(e.put(['', 'There.']), 'There.');
});
test('typed before or after the words while talking: both stay right', () => {
  const s = spot('Fix the hedaer.'); s.put(['Make it blue.']); assert.equal(s.typed('Fix the header. Make it blue.', 14), false); assert.equal(s.put(['Make it blue and big.']), 'Fix the header. Make it blue and big.');
  const a = spot('One.  Two.', 5); a.put(['Middle.']); assert.equal(a.value(), 'One. Middle. Two.'); assert.equal(a.typed('One. Middle. Two, three.', 23), false); assert.equal(a.put(['Middle part.']), 'One. Middle part. Two, three.');
});
test('typed in front before the first words are there: nothing said is dropped', () => {
  const s = spot('Fix the hedaer. '); assert.equal(s.typed('Fix the header. ', 14), false, 'only the place moves'); assert.equal(s.put(['Make it blue.']), 'Fix the header. Make it blue.'); const m = spot('One. Two.', 4); assert.equal(m.typed('Won one. Two.', 5), false); assert.equal(m.put(['Middle.']), 'Won one. Middle. Two.'); const n = spot('One.'); assert.equal(n.typed('One. And', 8), false); assert.equal(n.put(['Then two.']), 'One. And then two.');
});
test('typed into the words while still talking: what was said but not shown yet comes behind them', () => {
  const s = spot(''); s.put(['Ask Demetry to check']); assert.equal(s.typed('Ask Dmitri to check', 10), true); s.from(1); assert.equal(s.put(['Ask Demetry to check it today.']), 'Ask Dmitri to check it today.'); assert.equal(s.put(['Ask Demetry to check it today.', 'Then call Ben.']), 'Ask Dmitri to check it today. Then call Ben.'); assert.deepEqual(s.said(), ['Ask Demetry to check', 'it today. Then call Ben.']);
  assert.equal(s.typed('Ask Dmitri to check it now. Then call Ben.', 26), true); s.from(2); assert.equal(s.put(['Ask Demetry to check it today.', 'Then call Ben again.', 'Bye.']), 'Ask Dmitri to check it now. Then call Ben. again. Bye.', 'a second time, and still no word is lost'); const r = spot(''); r.put(['I am gonna']); r.typed('I am going', 10); r.from(1); assert.equal(r.put(['I am going to show you.']), 'I am going to show you.', 'said differently in the last look: no word twice');
});
test('typed into the words: they are the person\'s now, and the next ones go behind them', () => {
  const s = spot('Hi.'); s.put(['Ask Demetry to check it.']); assert.equal(s.typed('Hi. Ask Dmitri to check it.', 13), true); assert.equal(s.put(['Ask Demetry to check it.', 'Then call Ben.']), 'Hi. Ask Dmitri to check it.', 'until it is known which words are new, nothing moves');
  s.from(1); assert.equal(s.put(['Ask Demetry to check it.', 'Then call Ben.']), 'Hi. Ask Dmitri to check it. Then call Ben.'); assert.deepEqual(s.said(), ['Ask Demetry to check it.', 'Then call Ben.']);
});
test('typed right behind the words: the next ones come after what was typed', () => {
  const s = spot(''); s.put(['Hello']); assert.equal(s.typed('Hello, Ben', 11), true); s.from(1); assert.equal(s.put(['Hello', 'How are you?']), 'Hello, Ben how are you?'); assert.equal(s.caret(), 23);
  const n = spot(''); n.put(['One.']); assert.equal(n.typed('One.\n', 5), true); n.from(1); assert.equal(n.put(['One.', 'Two.']), 'One.\nTwo.');
});
test('a marked word is said again: it stays until there are words, then they take its place', () => {
  const s = T.spot('Ask Mirelle about it.', 4, W, () => ['Mireille'], 'Mirelle'); assert.equal(s.value(), 'Ask Mirelle about it.'); assert.equal(s.put([]), 'Ask Mirelle about it.'); assert.equal(s.put(['']), 'Ask Mirelle about it.'); assert.equal(s.put(['Mireille.']), 'Ask Mireille about it.'); assert.equal(s.caret(), 12); assert.deepEqual(s.said(), ['Mireille.']);
  s.from(1e6); assert.equal(s.put([]), 'Ask Mirelle about it.', 'thrown away: the old word is back'); const p = T.spot('Make it red and big.', 8, W, () => [], 'red and big'); assert.equal(p.put(['Small.']), 'Make it small.');
});
test('what the double-click marked: a word inside the text is to be said again, the last one is only where the hand was', () => {
  const t = 'Ask Mirelle about it'; assert.deepEqual(T.aim(t, 4, 11, true), { at: 4, old: 'Mirelle' }); assert.deepEqual(T.aim(t, 18, 20, true), { at: 20, old: '' }); assert.deepEqual(T.aim(t + '. ', 18, 20, true), { at: 20, old: '' }, 'only a full stop behind it'); assert.deepEqual(T.aim(t, 18, 20, false), { at: 18, old: 'it' }, 'marked by hand, then the microphone button: it is meant'); assert.deepEqual(T.aim(t, 20, 20, true), { at: 20, old: '' }); assert.deepEqual(T.aim('', 0, 0, true), { at: 0, old: '' }); assert.deepEqual(T.aim('one two three', 4, 8, true), { at: 4, old: 'two' }, 'Windows marks the space behind a word too; it stays');
});
test('everything deleted while talking: the next words start on a clean box', () => { const s = spot(''); s.put(['Wrong start.']); assert.equal(s.typed('', 0), true); s.from(1); assert.equal(s.put(['Wrong start.', 'Better.']), 'Better.'); });

test('how loud: silence is a dot, a normal voice more than half, shouting no more than full', () => {
  const tone = (a) => Float32Array.from({ length: 960 }, (_x, i) => a * Math.sin(i / 5)); assert.equal(T.level(new Float32Array(960)), 0); assert.ok(T.level(tone(0.002)) < 0.1); const n = T.level(tone(0.12)); assert.ok(n > 0.5 && n < 0.9, String(n)); assert.equal(T.level(tone(1)), 1); assert.ok(T.level(tone(0.03)) < T.level(tone(0.1)));
});
test('time and size in short words', () => { assert.deepEqual([T.clock(0), T.clock(7400), T.clock(65000), T.clock(3725000)], ['0:00', '0:07', '1:05', '1:02:05']); assert.equal(T.progress({ done: 212e6, total: 356e6 }), '212 of 356 MB'); assert.equal(T.progress({ done: 356e6, total: 356e6 }), '356 of 356 MB'); });
test('no microphone, not allowed, taken by another program: each says what to do', () => {
  assert.match(T.micWords({ name: 'NotAllowedError' }).text, /Windows does not let this app use the microphone/); assert.equal(T.micWords({ name: 'NotAllowedError' }).settings, true); assert.match(T.micWords({ name: 'NotFoundError' }).text, /No microphone/); assert.match(T.micWords({ name: 'NotReadableError' }).text, /another program/i); assert.match(T.micWords({ name: 'OverconstrainedError' }).text, /is not plugged in/); assert.match(T.micWords(new Error('odd thing')).text, /odd thing/);
});

test('every call of the window reaches the app, and only the desktop has them', () => {
  const pre = read('src', 'preload.js'); const main = read('src', 'main.js'); const ui = read('src', 'ui', 'talk.js'); const used = [...new Set([...ui.matchAll(/\bM\.(talk[A-Z]\w*|onTalk)\b/g)].map((m) => m[1]))]; assert.ok(used.length >= 9, used.join());
  for (const c of used) { const m = new RegExp(`${c}: (?:on\\('([a-z-]+)'\\)|\\([^)]*\\) => ipcRenderer\\.(invoke|send)\\('([a-z-]+)')`).exec(pre); assert.ok(m, c + ' is not in the preload'); const name = m[1] || m[3]; assert.ok(main.includes(`'${name}'`), name + ' is not answered by the shell'); }
  assert.doesNotMatch(read('src', 'net', 'multi.js'), /talkStart/); assert.match(read('src', 'app.html'), /ui\/talk\.css/); assert.match(read('src', 'app.html'), /dictation\/words\.js[\s\S]*ui\/talk\.js[\s\S]*app\.js/);
});
test('sound never touches a file or the net: the window hands it to the app, the app to its own process', () => {
  for (const f of [['src', 'ui', 'talk.js'], ['src', 'ui', 'talk-ear.js'], ['src', 'dictation', 'index.js'], ['src', 'dictation', 'worker.js'], ['src', 'dictation', 'take.js'], ['src', 'dictation', 'sound.js']]) { const s = read(...f); assert.doesNotMatch(s, /fetch\(|XMLHttpRequest|WebSocket|https?\.request|MediaRecorder/, f.join('/')); if (!/index/.test(f.at(-1))) assert.doesNotMatch(s, /writeFile|appendFile|createWriteStream/, f.join('/')); }
});
