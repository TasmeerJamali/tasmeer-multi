// Talk to type, the words (Dec 30, 2026; src/dictation/words.js): names as this person writes them, what a correction teaches, and how spoken
// words stand at the cursor. No sound and no model in here.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/dictation/words');

// What the spelling checker of the window would say: an ordinary word is right, a name it has never seen is not.
const ORDINARY = new Set('ask whether the parcel in has road access tell and june that workflow is fixed merge pull request main restart check why showing old stage for this lead logs call dropped after ten minutes needs before with said cold email survey live want underwriting deal records of home port partners neil near work tree notes we need to talk about it hey open up chrome browser how much land is there please follow up systems game plan multi me about parcel an vessel'.split(' '));
const known = (w) => ORDINARY.has(w.toLowerCase());
const LIST = ['Mireille', 'Joon', 'Tasmeer Multi', 'Supabase', 'Skylark', 'UX AI', 'Tilvig', 'Lucia', 'Baranski', 'Vercel', 'HomePort', 'worktree', 'Kai', 'Codex'];
const fix = (t, o = {}) => W.repair(t, LIST, { known, ...o }).text;

test('a name that was heard almost right is written the way this person writes it', () => {
  assert.equal(fix('Ask Mirelle whether the parcel in Tilvic has road access.'), 'Ask Mireille whether the parcel in Tilvig has road access.');
  assert.equal(fix('Merge the pull request in main and restart Tasmere Multi.'), 'Merge the pull request in main and restart Tasmeer Multi.');
  assert.equal(fix('Check the superbase logs.'), 'Check the Supabase logs.');
  assert.equal(fix('Lussia needs the records for the Baranovsky deal.'), 'Lucia needs the records for the Baranski deal.');
  assert.equal(fix("Tell Mirele's lead."), "Tell Mireille's lead.");
});
test('capitals and the space inside a name are part of how it is written', () => {
  assert.equal(fix('Check why UXAI is showing the old stage.'), 'Check why UX AI is showing the old stage.');
  assert.equal(fix('the skylark call and the home port records'), 'the Skylark call and the HomePort records');
  assert.equal(fix('open it in the work tree'), 'open it in the worktree');
});
test('a name of several words agrees word by word: the small word beside it is not swallowed', () => {
  assert.equal(fix('UXAI is slow, the Skylarc is not.'), 'UX AI is slow, the Skylark is not.'); assert.equal(fix('open Tasmere Multi is what I said'), 'open Tasmeer Multi is what I said'); assert.equal(fix('ask Mirelle in Tilvic a question'), 'ask Mireille in Tilvig a question');
});
test('an ordinary word is never turned into a name, however near it sounds', () => {
  assert.ok(W.near('vessel', 'vercel') > 0.6 && W.sounds('vessel') === W.sounds('Vercel')); assert.equal(fix('The vessel is on the road.'), 'The vessel is on the road.');
  assert.equal(fix('June said that the workflow is fixed.'), 'June said that the workflow is fixed.');
  assert.equal(fix('Hey Kay, open up the Chrome browser.'), 'Hey Kay, open up the Chrome browser.');
  const r = W.repair('Tell Mirko and Kodak.', LIST, { known }); assert.equal(r.text, 'Tell Mirko and Kodak.'); assert.deepEqual(r.changes, []); // other names stay who they are
});
test('a name made of ordinary words is left to the ear: land is mostly just land', () => {
  const l = ['Land', 'Follow Up', 'Systems', 'Game Plan', 'PR', 'Land Orbit', ...LIST]; const f = (t) => W.repair(t, l, { known }).text;
  assert.equal(f('How much land is there? Please follow up with the systems, that is the game plan.'), 'How much land is there? Please follow up with the systems, that is the game plan.');
  assert.equal(f('tell me about land orbit and the pr'), 'tell me about Land Orbit and the PR'); assert.equal(f('Ask Jona.'), 'Ask Jona.', 'a short name must agree better than half');
});
test('two real mistakes from 4,838 words of strangers: a swallowed r is weak proof, and a word made from a name is not the name', () => {
  const f = (t) => W.repair(t, ['Gemini', 'Norland', 'Supabase', 'Vercel'], { known }).text; assert.equal(f('A German and a Norlander ask.'), 'A German and a Norlander ask.'); assert.equal(f('open superbase on versal in Norlant'), 'open Supabase on Vercel in Norland');
});
test('what was changed is told, so it can be shown and taken back', () => {
  assert.deepEqual(W.repair('Ask Mirelle about superbase.', LIST, { known }).changes, [{ from: 'Mirelle', to: 'Mireille' }, { from: 'superbase', to: 'Supabase' }]);
  assert.deepEqual(W.repair('', LIST, { known }), { text: '', changes: [] }); assert.deepEqual(W.repair('Ask Mireille.', [], { known }), { text: 'Ask Mireille.', changes: [] });
});

test('a correction made before sending teaches: once for a name, twice for an ordinary word', () => {
  let m = W.learn({}, 'June said the survey is live.', 'Joon said the survey is live.');
  assert.deepEqual(W.wordsOf(m), ['Joon']); assert.equal(W.apply('June said it.', m, { known }).text, 'June said it.', 'an ordinary word: one time can be chance');
  m = W.learn(m, 'Tell june about it', 'Tell Joon about it'); assert.equal(W.apply('June said it, not Juneau.', m, { known }).text, 'Joon said it, not Juneau.');
  m = W.learn({}, 'Ask Demetry to check', 'Ask Dmitri to check'); assert.equal(W.apply('Demetry and Theo', m, { known }).text, 'Dmitri and Theo', 'a word that is no word: once is enough');
  m = W.learn({}, 'Hey Kay, open it', 'Hey Kai, open it'); assert.equal(W.apply('Ask Kay.', m, { known }).text, 'Ask Kai.', 'a short name is only ever taught'); m = W.learn(m, 'Ask Kai.', 'Ask Kay.'); assert.equal(W.apply('Ask Kay.', m, { known }).text, 'Ask Kay.', 'put back by hand: forgotten');
});
test('what was rewritten, added or cut is no correction of what was heard', () => {
  assert.deepEqual(W.learn({}, 'fix the header', 'fix the footer and the sidebar'), {});
  assert.deepEqual(W.learn({}, 'we need to talk about it', 'we need to talk'), {}); assert.deepEqual(W.learn({}, 'open it', 'open it in Chrome now please'), {});
  assert.deepEqual(W.learn({}, '', 'typed by hand'), {}); assert.deepEqual(W.learn({}, 'same words', 'same words'), {});
  assert.deepEqual(W.learn({}, 'the cat sat', 'the dog sat'), {}, 'they do not sound alike: another word was meant, not misheard');
});
test('a taught word can be forgotten, and the newest ones are kept when there are too many', () => {
  let m = W.learn({}, 'Ask Demetry', 'Ask Dmitri'); m = W.forget(m, 'Dmitri'); assert.deepEqual(W.wordsOf(m), []); assert.equal(W.apply('Demetry', m, { known }).text, 'Demetry');
  let b = {}; for (let i = 0; i < 450; i += 1) b = W.learn(b, 'say zorb' + 'abcdefghij'[i % 10] + i, 'say Zorp' + 'abcdefghij'[i % 10] + i, { now: i }); assert.ok(Object.keys(b).length <= 400); assert.ok(b['zorbj449'] && !b['zorba0']);
});

test('the names of a person come from their own chats: capitals inside a sentence, more often than not', () => {
  const chats = [
    { mine: 'ask mireille about the parcel, also open skylark', reply: 'I asked Mireille about it. The Skylark thread has the answer. This is what Mireille wrote. Next, the Notes say so.' },
    { mine: 'did mireille answer on the skylark', reply: 'Yes: Mireille answered in Skylark at noon. The notes are saved and the notes are short. See UX AI for the rest, where UX AI shows it.' },
    { mine: 'ux ai is slow, tell mireille, and what do the notes say', reply: 'I told Mireille that UX AI is slow. Supabase was named by nobody else. It is in the Notes, but notes are only notes.' },
  ];
  const l = W.harvest(chats); assert.deepEqual(l.slice(0, 3), ['Mireille', 'Skylark', 'UX AI'], JSON.stringify(l));
  assert.ok(!l.includes('Notes') && !l.includes('Next') && !l.includes('Yes') && !l.includes('The') && !l.includes('I'), 'a sentence start or a word mostly written small is no name: ' + l.join(', '));
  assert.ok(!l.includes('Supabase'), 'said once in one chat: not a word of this person yet');
});
test('what the open chat is about: its own names count at once, said twice is enough', () => {
  const t = 'We looked at the Parvento model and at Quillon. Then Parvento won, and the notes on Quillon were kept. A single Zephra was named.'; assert.deepEqual(W.harvest([{ mine: t, reply: t }], { least: 1 }).sort(), ['Parvento', 'Quillon']); assert.deepEqual(W.harvest([{ mine: t, reply: t }]), [], 'over all chats one chat is not enough');
  assert.equal(W.repair('ask what parvendo costs', ['Parvento'], { known }).text, 'ask what Parvento costs');
});
test('no keys, addresses, numbers or code become words', () => {
  const t = 'The key sk-ant-abc123def456ghi789 and Token AKIAIOSFODNN7EXAMPLE went to Bob@Example.com at https://Example.org/Path with X9F3K2 and camelCase and SHOUTINGTHINGS here.';
  assert.deepEqual(W.harvest([{ mine: t.toLowerCase(), reply: t }, { mine: t.toLowerCase(), reply: t }, { mine: t.toLowerCase(), reply: t }]).filter((w) => /sk-|AKIA|@|Example|X9F|\d/.test(w)), []);
});

test('blocks of speech become one text: a full stop only where a sentence ended', () => {
  assert.equal(W.join(['I want to add a button', 'And it should be blue.']), 'I want to add a button and it should be blue.');
  assert.equal(W.join(['It works.', 'Now the next one.']), 'It works. Now the next one.'); assert.equal(W.join(['Ask', 'Mireille,', 'I think.'], { names: ['Mireille'] }), 'Ask Mireille, I think.');
  assert.equal(W.join(['', '  Hello there. ', '']), 'Hello there.'); assert.equal(W.join([]), '');
});
test('spoken words stand right at the cursor: space, capital and full stop', () => {
  const at = (text, before, after = '') => { const r = W.fit(text, before, after, { names: ['Mireille'] }); return before + r + after; };
  assert.equal(at('Make it blue.', ''), 'Make it blue.'); assert.equal(at('Make it blue.', 'Fix the header.'), 'Fix the header. Make it blue.'); assert.equal(at('Make it blue.', 'Fix the header. '), 'Fix the header. Make it blue.');
  assert.equal(at('And make it blue.', 'Fix the header'), 'Fix the header and make it blue.'); assert.equal(at('Mireille knows.', 'Ask'), 'Ask Mireille knows.'); assert.equal(at("I'm done.", 'so'), "so I'm done.");
  assert.equal(at('Blue.', 'Make it ', ' and bigger.'), 'Make it blue and bigger.', 'in the middle of a sentence no full stop is left behind'); assert.equal(at('Blue', 'Make it ', 'and bigger'), 'Make it blue and bigger');
  assert.equal(at('And blue.', 'Fix the header', '. Then ship.'), 'Fix the header and blue. Then ship.', 'the full stop that is there already is enough'); assert.equal(at('And blue?', 'Fix the header', '? Then ship.'), 'Fix the header and blue? Then ship.'); assert.equal(at('First line.', 'Notes:\n'), 'Notes:\nFirst line.'); assert.equal(at('UX AI is slow.', 'why'), 'why UX AI is slow.'); assert.equal(at('', 'as it was'), 'as it was');
});
test('what a later look wrote beyond what was shown', () => {
  assert.equal(W.beyond('Ask him to check', 'Ask him to check it today.'), 'it today.'); assert.equal(W.beyond('Ask him.', 'Ask him.'), ''); assert.equal(W.beyond('', 'Hello there.'), 'Hello there.'); assert.equal(W.beyond('I am gonna', 'I am going to show you.'), 'to show you.'); assert.equal(W.beyond('so we go', 'So we are going home now.'), 'home now.'); assert.equal(W.beyond('Something else was here', 'Quite another text that is longer now.'), '', 'not the same beginning: nothing is guessed');
});
test('hesitation is not written down', () => {
  assert.equal(W.clean('So, um, I think, uh, we should go.'), 'So, I think we should go.'); assert.equal(W.clean('It is like how, um, dots work. I am also, uh, adding it.'), 'It is like how dots work. I am also adding it.', 'the commas around it were only there for the um'); assert.equal(W.clean('Um, hello.'), 'Hello.'); assert.equal(W.clean('the the button is is red'), 'the button is red'); assert.equal(W.clean('It, it can do that, and I, I think the, the other one too.'), 'It can do that, and I think the other one too.'); assert.equal(W.clean('The first, um. Then the next one.'), 'The first. Then the next one.');
  assert.equal(W.clean('I had had enough, that that is fine, no no no.'), 'I had had enough, that that is fine, no no no.', 'words that may well be said twice stay'); assert.equal(W.clean('The umbrella, the hub, a uh-huh.'), 'The umbrella, the hub, a uh-huh.');
});
