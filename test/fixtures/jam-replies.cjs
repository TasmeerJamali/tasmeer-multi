// What the made-up CLIs answer in a jam (Dec 31, 2026): TM_FAKE_JAM names a JSON file { "Claude 1": ["first reply", "second"...], ... }.
// A reply is picked by the name the message gives the chat ("You are "Claude 1"" or "(You are Claude 1."), each one once, then the last
// again. "SAY <text>" at the start of a reply's line is said in the middle of the turn, through the chat's own folder (GPT, Gemini).
const fs = require('fs'); const path = require('path');
function reply(prompt) {
  const file = process.env.TM_FAKE_JAM; if (!file || !/^\[Tasmeer Multi jam "/.test(String(prompt).trim())) return null;
  const who = (/You are "([^"]+)", one of/.exec(prompt) || /\(You are (.+?)\. Your last message/.exec(prompt) || [])[1]; if (!who) return null;
  const all = JSON.parse(fs.readFileSync(file, 'utf8')); const list = all[who]; if (!list || !list.length) return null;
  const seen = file + '.' + who.replace(/\W+/g, '-'); let n = 0; try { n = Number(fs.readFileSync(seen, 'utf8')) || 0; } catch { /* its first */ } fs.writeFileSync(seen, String(n + 1));
  fs.appendFileSync(file + '.log', JSON.stringify({ who, prompt }) + '\n'); const lines = list[Math.min(n, list.length - 1)].split('\n'); const dir = (/new file \(any name, ending in \.md\) in the folder (.+?) [:.]/.exec(prompt) || [])[1] || '';
  const said = lines.filter((l) => l.startsWith('SAY ')); return { text: lines.filter((l) => !l.startsWith('SAY ')).join('\n'), say: dir ? said.map((l, i) => ({ file: path.join(dir, `${n}-${i}.md`), text: l.slice(4) })) : [] };
}
module.exports = { reply };
