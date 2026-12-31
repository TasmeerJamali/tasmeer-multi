// What the made-up CLIs answer in a jam (Dec 31, 2026): TM_FAKE_JAM names a JSON file { "Claude 1": [["words in the message", "reply"], ...] }.
// The first pair whose words are in the message answers it ("" fits every message), so the order in which chats are woken does not matter.
// "SAY <text>" at the start of a reply's line is said in the middle of the turn, through the chat's own folder (GPT, Gemini).
const fs = require('fs'); const path = require('path'); let nth = 0;
function reply(prompt) {
  const file = process.env.TM_FAKE_JAM; if (!file || !/^\[Tasmeer Multi jam "/.test(String(prompt).trim())) return null;
  const who = (/You are "([^"]+)", one of/.exec(prompt) || /\(You are (.+?)\. Your last message/.exec(prompt) || [])[1]; if (!who) return null;
  const hit = (JSON.parse(fs.readFileSync(file, 'utf8'))[who] || []).find(([words]) => prompt.includes(words)); if (!hit) return null;
  fs.appendFileSync(file + '.log', JSON.stringify({ who, prompt }) + '\n'); const lines = hit[1].split('\n'); const dir = (/new file \(any name, ending in \.md\) in the folder "([^"]+)"/.exec(prompt) || [])[1] || '';
  return { text: lines.filter((l) => !l.startsWith('SAY ')).join('\n'), say: dir ? lines.filter((l) => l.startsWith('SAY ')).map((l) => ({ file: path.join(dir, `${process.pid}-${nth += 1}.md`), text: l.slice(4) })) : [] };
}
module.exports = { reply };
