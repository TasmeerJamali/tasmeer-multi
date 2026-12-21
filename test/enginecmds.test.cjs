// Codex's and Gemini's own lists for the message box's "/" menu (Dec 21, 2026, round 2): read-only, from files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../src/enginecmds.js');

function home() {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'ecmds-'));
  const w = (rel, text) => { const f = path.join(h, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  return { h, w, done: () => fs.rmSync(h, { recursive: true, force: true }) };
}

test('Codex skills come from ~/.codex/skills and ~/.agents/skills, with their descriptions', () => {
  const { h, w, done } = home();
  w('.codex/skills/my-voice/SKILL.md', '---\nname: my-voice\ndescription: Write like me.\n---\nBody');
  w('.codex/skills/.system/hidden/SKILL.md', '---\nname: hidden\ndescription: x\n---\n');
  w('.codex/skills/no-file/readme.txt', 'x');
  w('.agents/skills/folded/SKILL.md', '---\nname: folded\ndescription: >-\n  A long one\n  on two lines.\n---\n');
  const l = E.codex(h);
  assert.deepEqual(l.filter((c) => c.kind === 'skill').map((c) => [c.name, c.desc, c.engine]).sort(), [['folded', 'A long one on two lines.', 'codex'], ['my-voice', 'Write like me.', 'codex']]);
  done();
});

test('Codex custom prompts: top-level .md files only, front matter read, body kept without it', () => {
  const { h, w, done } = home();
  w('.codex/prompts/draftpr.md', '---\ndescription: Draft a PR\nargument-hint: FILE=<path>\n---\nDraft a PR for $FILE. Notes: $ARGUMENTS');
  w('.codex/prompts/plain.md', 'Just do it');
  w('.codex/prompts/sub/deep.md', 'no');
  w('.codex/prompts/notes.txt', 'no');
  const p = E.codex(h).filter((c) => c.kind === 'prompt');
  assert.deepEqual(p.map((c) => c.name).sort(), ['draftpr', 'plain']);
  const d = p.find((c) => c.name === 'draftpr');
  assert.equal(d.desc, 'Draft a PR'); assert.equal(d.hint, 'FILE=<path>'); assert.equal(d.body, 'Draft a PR for $FILE. Notes: $ARGUMENTS');
  assert.equal(p.find((c) => c.name === 'plain').body, 'Just do it');
  done();
});

test('Gemini (Antigravity) skills: the global folder and the installed plugins', () => {
  const { h, w, done } = home();
  w('.gemini/config/skills/clear-answers/SKILL.md', '---\nname: clear-answers\ndescription: Plain answers.\n---\n');
  w('.gemini/config/plugins/gdrive/skills/gdrive/SKILL.md', '---\nname: gdrive\ndescription: Drive.\n---\n');
  w('.gemini/antigravity/builtin/skills/run-workflow/SKILL.md', '---\nname: run-workflow\ndescription: internal\n---\n'); // built in, not yours
  const l = E.gemini(h);
  assert.deepEqual(l.map((c) => c.name).sort(), ['clear-answers', 'gdrive']);
  assert.ok(l.every((c) => c.engine === 'antigravity' && c.kind === 'skill'));
  done();
});

test('nothing installed: empty lists, no throw; odd names are left out', () => {
  const { h, w, done } = home();
  assert.deepEqual(E.all(h), []);
  w('.codex/skills/bad name/SKILL.md', '---\nname: bad name\ndescription: x\n---\n');
  assert.deepEqual(E.codex(h), []);
  done();
});

test('the body is capped and a changed folder gives a different signature', () => {
  const { h, w, done } = home();
  w('.codex/prompts/big.md', 'x'.repeat(50000));
  assert.ok(E.codex(h)[0].body.length <= 20000);
  const a = E.signature(E.all(h)); w('.codex/prompts/two.md', 'y'); assert.notEqual(E.signature(E.all(h)), a);
  done();
});
