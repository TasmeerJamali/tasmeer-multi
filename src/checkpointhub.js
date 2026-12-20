// Checkpoints and rewind, the hub's side (Dec 18, 2026; ideas from T3 Code, Conductor, opcode and OpenCode). The hub
// (src/hub/index.js) creates this once with what it can offer; the git work is src/checkpoints.js.
// State: <data folder>/checkpoints.json (records and the rewind that can still be redone), and the setting prefs.checkpoints:
//   'each' (default) before each message | 'risky' also when a command that deletes, resets, rebases or force-pushes starts |
//   'manual' only "Checkpoint now" | 'off'
// The window's calls (each also in src/preload.js, src/net/multi.js and server/rpc.js):
//   checkpoints(key)                  { mode, items: [{ n, at, text, canChat }], count, redo, files: why-not | null }
//   checkpoint-info(key, n)           what each rewind choice would do, or why not: { files, chat, at, text }
//   rewind(key, n, 'files'|'chat'|'both')   { ok, ... } | { error }
//   rewind-redo(key)                  undo the last files rewind
//   checkpoint-now(key)               save one now
//   checkpoint-mode(mode)             the setting
// Event to the window: checkpoints { key, ...the same state as checkpoints(key) }.
// Saving a checkpoint never blocks or fails a send: it runs beside the message, and any problem is one quiet line in errors.log.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const CP = require('./checkpoints');
const W = require('./worktrees');
const sidechat = require('./sidechat');

const MODE_LABEL = { each: 'Before each message', risky: 'Also before risky commands', manual: 'Only when I press "Checkpoint now"', off: 'Off' };
const OUTSIDE = 'Only the files in this folder are put back. What commands did outside it (databases, installs, pushes, other folders) is not undone.';
const same = (a, b) => (process.platform === 'win32' ? String(a).toLowerCase() === String(b).toLowerCase() : a === b);
const timeOf = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function createCheckpointHub(d) {
  let inst = null;
  const cp = () => inst || (inst = CP.create({ file: path.join(d.root(), 'checkpoints.json') }));
  const mode = () => (CP.MODES.includes(d.prefs().checkpoints) ? d.prefs().checkpoints : CP.DEFAULT_MODE);
  const quiet = (what) => { try { fs.appendFileSync(path.join(d.root(), 'errors.log'), new Date().toISOString() + ' checkpoint: ' + String(what).slice(0, 300) + '\n'); } catch { /* nowhere to write */ } };
  const sessionOf = (key) => d.sessions().find((s) => s.key === key) || null;
  const lastRisky = new Map(); // key -> when a risky-step checkpoint was last saved (not more than one every 20 s)

  const stateOf = (key) => {
    const s = sessionOf(key); const rd = cp().redoOf(key);
    return {
      mode: mode(), count: cp().count(key),
      items: cp().list(key).filter((r) => r.kind === 'message').map((r) => ({ n: r.n, at: r.at, text: r.text, canChat: !chatWhy(key, r) })),
      redo: rd ? { at: rd.at, toAt: rd.toAt, text: rd.text || '' } : null,
      canFiles: !!(s && s.cwd),
    };
  };
  const push = (key) => { if (key && key !== 'new' && !String(key).startsWith('new:')) d.send('checkpoints', { key, ...stateOf(key) }); };

  // ---------- saving ----------
  // The hook at the start of a run (startRun): the copy is made beside the start, never in front of it.
  // claudeFile: the chat's Claude history file (the place in it just before this message is kept); turnAt: a shared chat's turn start.
  function beforeSend({ key, entry, cwd, prompt, claudeFile, turnAt }) {
    try {
      if (mode() === 'off' || mode() === 'manual') { cp().clearRedo(key); cp().markSkipped(key); push(key); return; } // a rewind still becomes final with the next message
      const tag = crypto.randomBytes(5).toString('hex'); entry.cpTag = tag;
      let pos = null; if (claudeFile) { try { pos = sidechat.claudeForkPoint(claudeFile, { running: false }) || null; } catch { /* no position: files only */ } }
      const started = key;
      cp().take(key, cwd, { text: prompt, pos, turnAt: turnAt || 0, kind: 'message', tag }).then((r) => {
        if (r.error) quiet(r.error);
        else if (r.record) { if (entry.key !== started && !/^new/.test(entry.key)) cp().adopt(tag, entry.key); push(entry.key); } // the chat got its real name while it was saved
      }).catch((e) => quiet((e && e.message) || e));
    } catch (e) { quiet((e && e.message) || e); }
  }
  // A step of a run: a risky command saves a copy first (mode 'risky').
  function onStep(entry, step) {
    try {
      if (mode() !== 'risky' || !entry || !CP.isRisky(step.name, step.detail)) return;
      const t = Date.now(); if (t - (lastRisky.get(entry.key) || 0) < 20000) return; lastRisky.set(entry.key, t);
      cp().take(entry.key, entry.cwd, { text: step.name + ' ' + step.detail, kind: 'step', tag: entry.cpTag || '', dedupe: true }).then((r) => { if (r.error) quiet(r.error); else if (r.record) push(entry.key); }).catch(() => {});
    } catch (e) { quiet((e && e.message) || e); }
  }
  const adopt = (tag, key) => { try { if (cp().adopt(tag, key)) push(key); } catch (e) { quiet((e && e.message) || e); } };

  // ---------- can it be done here? ----------
  const topOf = (cwd) => { const t = cwd ? W.gitTop(cwd) : null; return t ? path.resolve(t) : null; };
  async function filesWhy(key) {
    const s = sessionOf(key); const cwd = s && s.cwd;
    if (!cwd) return 'This chat has no folder on this computer.';
    const mine = d.runs().get(key); if (mine && !mine.done) return 'This chat is working right now. Stop it, or wait for it to finish, then rewind the files.';
    const top = topOf(cwd);
    for (const [k, run] of d.runs()) {
      if (k === key || !run || run.done || !run.cwd) continue;
      const t = topOf(run.cwd);
      if (top && t && same(t, top)) { const o = sessionOf(k); return `Another chat${o ? ` ("${o.title}")` : ''} is working in this same folder right now, so putting files back could undo its work. Wait for it, or stop it. A chat in its own worktree has its own folder and is not in the way.`; }
    }
    const r = await CP.repoOf(cwd); if (r.error) return r.error;
    return null;
  }
  // The chat itself can be forked from before a message in a Claude chat (its place is in the record), and in a chat Claude and GPT share
  // when GPT did not answer it from that message on (a GPT copy cannot stop in the middle).
  function chatWhy(key, rec) {
    const s = sessionOf(key);
    if (!s) return 'That chat is not in the list any more.';
    const FIRST = 'There is nothing in the chat before this message (it was the first one), so there is no earlier point to fork from.';
    if (s.engine === 'claude') return rec.pos ? null : FIRST;
    if (s.engine === 'mixed') {
      const m = d.mixedChat ? d.mixedChat(key) : null; if (!m || !rec.turnAt) return 'This chat cannot be forked from that point.';
      if (!rec.pos && !(m.turns || []).some((t) => t.at < rec.turnAt && !t.pending)) return FIRST;
      if (m.sessions && m.sessions.codex && (m.turns || []).some((t) => t.engine === 'codex' && t.at >= rec.turnAt && !t.pending)) return 'GPT answered this chat from that message on, and a GPT conversation cannot be cut in the middle, so the chat itself cannot be rewound. The files can.';
      return null;
    }
    return 'Rewinding the chat itself works in Claude chats and in chats Claude and GPT share. In this chat you can rewind the files.';
  }
  const recOf = (key, n) => cp().list(key).find((r) => r.n === Number(n) && r.kind === 'message') || null;
  async function info(key, n) {
    const rec = recOf(key, n); if (!rec) return { error: 'There is no saved copy for that message.' };
    return { at: rec.at, text: rec.text, files: { why: await filesWhy(key) }, chat: { why: chatWhy(key, rec) }, outside: OUTSIDE };
  }

  // ---------- rewind ----------
  async function rewind(key, n, what) {
    what = ['files', 'chat', 'both'].includes(what) ? what : 'files';
    const rec = recOf(key, n); if (!rec) return { error: 'There is no saved copy for that message.' };
    const doFiles = what !== 'chat'; const doChat = what !== 'files';
    const fw = doFiles ? await filesWhy(key) : null; if (fw) return { error: fw };
    const cw = doChat ? chatWhy(key, rec) : null; if (cw) return { error: cw };
    const out = { ok: true, what };
    if (doChat) { // the fork first: it changes nothing in the folder, and the original chat stays
      const f = await d.forkChat(key, { upTo: rec.pos || null, turnAt: rec.turnAt || 0 });
      if (f.error) return { error: f.error };
      out.forkKey = f.key;
    }
    if (doFiles) {
      const s = sessionOf(key); const res = await cp().restore(key, rec.n, s.cwd);
      if (res.error) { push(key); return { error: res.error + (out.forkKey ? ' (The chat was forked anyway: it is open now.)' : ''), forkKey: out.forkKey }; }
      out.changed = res.changed; out.verified = res.verified; out.at = rec.at;
      if (out.forkKey) cp().shareRedo(key, out.forkKey);
    }
    push(key); if (out.forkKey) push(out.forkKey);
    d.log(`rewind: chat ${key}, message ${rec.n} (${what})${out.changed ? `, ${out.changed.written} files written, ${out.changed.removed} removed${out.verified ? '' : ', NOT exactly as saved'}` : ''}${out.forkKey ? `, forked as ${out.forkKey}` : ''}`);
    return out;
  }
  async function redo(key) {
    const s = sessionOf(key); if (!s || !s.cwd) return { error: 'This chat has no folder on this computer.' };
    const why = await filesWhy(key); if (why) return { error: why };
    const r = await cp().redo(key, s.cwd); push(key); return r;
  }
  async function now(key) {
    const s = sessionOf(key); if (!s || !s.cwd) return { error: 'This chat has no folder on this computer.' };
    const r = await cp().take(key, s.cwd, { text: 'saved by hand', kind: 'manual' });
    if (r.error) { quiet(r.error); return { error: r.error }; }
    if (r.skipped) return { error: 'This folder is not a git repository, so nothing could be saved.' };
    push(key); return { ok: true, n: r.record.n, at: r.record.at };
  }

  // ---------- the exact "Last reply" ----------
  // The newest message checkpoint, when it was taken for your last message (a chat with the setting off has none for it).
  async function exactLast(key, cwd, lastUserTs) {
    const rec = cp().latest(key, 'message'); if (!rec) return null;
    if (cp().skippedAfter(key, rec.at)) return null; // a later message went out with no copy
    if (lastUserTs && rec.at < lastUserTs - 120000) return null;
    const r = await CP.repoOf(cwd); if (r.error || !same(r.top, rec.top)) return null;
    if ((await W.git(['cat-file', '-e', rec.sha + '^{commit}'], { cwd: r.top, ms: 20000 })).code !== 0) return null;
    const cur = await CP.snapshotTree(r.top); if (cur.error) return null;
    return { from: rec.sha, to: cur.tree, at: rec.at, note: `Exact: compared with the copy saved at ${timeOf(rec.at)}, just before your last message. Everything in this folder that changed since then is here, whoever changed it.` };
  }

  // ---------- menus ----------
  function settingsItems() {
    return [{ label: 'Checkpoints', icon: 'flag', submenu: CP.MODES.map((m) => ({ label: MODE_LABEL[m], type: 'radio', checked: mode() === m, click: () => setMode(m) })) }];
  }
  function setMode(m) { if (!CP.MODES.includes(m)) return { error: 'Pick one of: ' + CP.MODES.join(', ') }; d.prefs().checkpoints = m; d.save(); const k = d.viewKey && d.viewKey(); if (k) push(k); return { ok: true, mode: m }; }
  function menuItems(key) {
    const n = cp().count(key);
    return [{ type: 'separator' }, { label: 'Checkpoint now', icon: 'flag', click: () => { now(key).then((r) => { if (r.error) d.host().message({ type: 'info', message: 'Not saved', detail: r.error }); }, () => {}); } },
      { label: `Delete checkpoints (${n})...`, icon: 'trash', enabled: n > 0, click: () => { deleteAll(key).catch(() => {}); } }];
  }
  async function deleteAll(key) {
    const n = cp().count(key); if (!n) return { removed: 0 };
    const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await d.host().message({ type: 'warning', buttons: ['Cancel', 'Delete checkpoints'], defaultId: 0, cancelId: 0, noLink: true,
      message: `Delete the ${n} saved ${n === 1 ? 'copy' : 'copies'} of this chat's folder?`, detail: 'You will not be able to rewind this chat\'s files to an earlier message any more. The chat and the files in the folder stay as they are.' });
    if (r.response !== 1) return { removed: 0 };
    const x = await cp().remove(key); push(key); return x;
  }

  // ---------- keeping it bounded ----------
  let pruning = false;
  async function prune() {
    if (pruning) return; pruning = true;
    try {
      const live = new Set(d.sessions().map((s) => s.key));
      const r = await cp().prune({ isLive: live.size ? (k) => live.has(k) || /^new/.test(k) : null });
      if (r.removed || r.errors) quiet(`pruned ${r.removed} old copies, ${r.kept} kept${r.errors ? `, ${r.errors} could not be deleted` : ''}`);
    } catch (e) { quiet((e && e.message) || e); } finally { pruning = false; }
  }
  d.every(prune, Number(process.env.TM_CP_PRUNE_MS) > 0 ? Number(process.env.TM_CP_PRUNE_MS) : 3600 * 1000);
  d.atStart(() => setTimeout(prune, Number(process.env.TM_CP_FIRST_PRUNE_MS) >= 0 && process.env.TM_CP_FIRST_PRUNE_MS ? Number(process.env.TM_CP_FIRST_PRUNE_MS) : 30000).unref());

  d.handle('checkpoints', (_e, key) => stateOf(String(key || '')));
  d.handle('checkpoint-info', (_e, key, n) => info(String(key || ''), n));
  d.handle('rewind', (_e, key, n, what) => rewind(String(key || ''), n, String(what || '')));
  d.handle('rewind-redo', (_e, key) => redo(String(key || '')));
  d.handle('checkpoint-now', (_e, key) => now(String(key || '')));
  d.handle('checkpoint-mode', (_e, m) => setMode(String(m || '')));
  return { beforeSend, onStep, adopt, exactLast, settingsItems, menuItems, deleteAll, prune, stateOf, remove: (key) => cp().remove(key), cp };
}
module.exports = { createCheckpointHub, MODE_LABEL, OUTSIDE };
