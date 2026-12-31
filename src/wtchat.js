// A worktree for each chat, the hub's side (Dec 18, 2026): what is remembered, the steps before a first message, the
// words shown, and the menu. The git work itself is in src/worktrees.js. State lives in prefs.json:
//   prefs.worktreeOn   { <project folder>: true|false }   the "Own worktree" switch, remembered per project
//   prefs.worktrees    { <worktree folder>: { path, repo, slug, branch, base, port, at, note, removed? } }  (base: the commit the branch started from, for the Changes panel's "This branch" view)
//   prefs.limited      { <chat key>: { at } }              chats a usage limit stopped (the "Needs you" section)
const fs = require('fs');
const path = require('path');
const W = require('./worktrees');

const norm = (p) => { const r = path.resolve(String(p || '')); return process.platform === 'win32' ? r.toLowerCase() : r; };

// `get()` gives the hub's prefs object; `save()` writes it.
function createWtChats({ get, save }) {
  const table = () => { const p = get(); if (!p.worktrees) p.worktrees = {}; return p.worktrees; };
  const recordFor = (cwd) => (cwd ? table()[norm(cwd)] || null : null);

  // The "Own worktree" switch of the new-chat box: shown when the folder is in a git repository.
  function draftState(cwd) {
    const top = cwd ? W.gitTop(cwd) : null;
    if (!top) return { repo: false, on: false };
    const main = W.mainOf(top);
    return { repo: true, on: !!(get().worktreeOn || {})[norm(main)], project: path.basename(main) };
  }
  // A copy can be made of this folder: a git project with a commit on some branch (Dec 31, 2026, for jams). Read from its files, no git is started.
  function canCopy(cwd) {
    const top = cwd ? W.gitTop(cwd) : null; if (!top) return false; const git = path.join(W.mainOf(top), '.git'); const any = (dir) => { let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; } return es.some((e) => (e.isDirectory() ? any(path.join(dir, e.name)) : true)); };
    try { if (!fs.statSync(git).isDirectory()) return true; } catch { return true; } // kept elsewhere: git will say
    if (any(path.join(git, 'refs', 'heads')) || fs.existsSync(path.join(git, 'reftable'))) return true; try { return / refs\/heads\//.test(fs.readFileSync(path.join(git, 'packed-refs'), 'utf8')); } catch { return false; }
  }
  const branchOf = (text, id) => 'tm/' + W.slugFor(text, id); // the branch that prepare() makes for the same words and id
  function setDraft(cwd, on) {
    const top = cwd ? W.gitTop(cwd) : null; if (!top) return false;
    const p = get(); if (!p.worktreeOn) p.worktreeOn = {};
    p.worktreeOn[norm(W.mainOf(top))] = !!on; save(); return true;
  }
  const wantsOwn = (cwd) => draftState(cwd).on;

  // A project's setup script is code from the project: a repository you downloaded could carry a harmful one. It runs
  // only once you said yes to that exact script (remembered by its contents, per project), so a changed script asks
  // again (Dec 18, 2026, orchestrator review). `confirm({ project, script, preview })` -> true to run it.
  const digest = (file) => { try { return require('crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch { return ''; } };
  async function allowedSetup(made, confirm) {
    const s = W.findSetup([made.path, made.repo]); if (!s) return true;
    const p = get(); const sum = digest(s.file); const proj = norm(made.repo);
    if (sum && (p.setupTrusted || {})[proj] === sum) return true;
    let preview = ''; try { preview = fs.readFileSync(s.file, 'utf8').split(/\r?\n/).slice(0, 12).join('\n').slice(0, 1200); } catch { /* unreadable: shown empty */ }
    let yes = false; try { yes = !!(confirm && await confirm({ project: path.basename(made.repo), script: s.name, file: s.file, preview })); } catch { yes = false; }
    if (!yes) return false;
    if (!p.setupTrusted) p.setupTrusted = {}; p.setupTrusted[proj] = sum; save();
    return true;
  }

  // Before a first message: the worktree, its ports, the setup script. { path, ... } or { error, output? }. Never throws.
  async function prepare(cwd, text, { onStep = () => {}, id, confirm } = {}) {
    let made;
    try { made = await W.create(cwd, text, { id }); } catch (e) { return { error: 'The worktree could not be made: ' + (e && e.message || e) }; }
    if (made.error) return { error: made.error };
    if (!(await allowedSetup(made, confirm))) { // not run: take the new, untouched worktree and its branch away again
      const x = await W.remove(made.path, { repo: made.repo, slug: made.slug });
      if (x.ok) await W.git(['branch', '-D', made.branch], { cwd: made.repo });
      return { error: "The project's setup script was not run, so the message was not sent. Send it again and choose \"Run the setup script\", or turn \"Own worktree\" off." };
    }
    const used = Object.values(table()).filter((r) => !r.removed).map((r) => r.port);
    const port = await W.allocPorts(used);
    onStep('setup');
    const env = port ? { TM_PORT_BASE: String(port) } : {};
    const s = await W.runSetup(made.path, { repo: made.repo, env });
    if (s.ran && !s.ok) {
      // the setup stopped the send: take the new, untouched worktree and its branch away again
      const x = await W.remove(made.path, { repo: made.repo, slug: made.slug });
      if (x.ok) await W.git(['branch', '-D', made.branch], { cwd: made.repo });
      return { error: 'The setup script failed, so the message was not sent. ' + (s.reason || ''), output: s.output };
    }
    const rec = { path: made.path, repo: made.repo, slug: made.slug, branch: made.branch, port, base: made.base || '', at: Date.now(), note: made.note || '', setup: s.ran ? s.script : '' };
    table()[norm(made.path)] = rec; save();
    return { ...rec, setupOutput: s.output };
  }
  const envFor = (cwd) => { const r = recordFor(cwd); return r && r.port && !r.removed ? { TM_PORT_BASE: String(r.port) } : null; };

  // What the chat list and the chat's notice need to know about a chat's cwd: null for an ordinary chat.
  function info(cwd) {
    const r = recordFor(cwd); if (!r) return null;
    const gone = !fs.existsSync(r.path);
    return { branch: r.branch, slug: r.slug, path: r.path, gone, ref: r.removed ? r.removed.ref : '', note: gone ? '' : r.note || '',
      back: gone ? W.bringBack(r) : '' };
  }
  // The plain words for a chat whose folder is gone
  function goneNote(i) {
    return `This chat's worktree folder was removed. Its branch ${i.branch} is kept, and so are your last changes${i.ref ? ' (saved at ' + i.ref + ')' : ''}. To bring the folder back, run: ${i.back}`;
  }

  // Remove a chat's worktree (the menu's "Remove worktree..."). The hub asks first; this does it and records it.
  async function removeFor(cwd) {
    const r = recordFor(cwd); if (!r) return { error: 'This chat has no worktree of its own.' };
    if (!fs.existsSync(r.path)) return { error: 'The worktree folder is already gone.' };
    const x = await W.remove(r.path, { repo: r.repo, slug: r.slug });
    if (x.error) return x;
    r.removed = { at: Date.now(), ref: x.ref, sha: x.sha, dirty: x.dirty }; save();
    return x;
  }

  // Menu items for a chat (none for an ordinary chat). `caps.files`: the folder is on this screen's own machine.
  function menuItems(s, { files, onShow, onRemove }) {
    const i = info(s.cwd); if (!i) return [];
    return [{ type: 'separator' },
      ...(files ? [{ label: 'Show worktree folder', icon: 'folder', enabled: !i.gone, click: onShow }] : []),
      { label: 'Remove worktree...', icon: 'trash', enabled: !i.gone, click: onRemove }];
  }
  return { canCopy, branchOf, recordFor, draftState, setDraft, wantsOwn, prepare, envFor, info, goneNote, removeFor, menuItems };
}

module.exports = { createWtChats, norm };
