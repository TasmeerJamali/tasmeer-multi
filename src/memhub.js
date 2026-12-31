// The hub's side of memory and learning (Dec 18, 2026, package I): shared notes for every chat, "Learn from this chat", export and
// import of a chat, and recipes. The logic is in src/notes.js, src/skills.js, src/bundle.js and src/recipes.js; this file joins
// it to the hub: the window's calls, the chat tool `remember`, the helper run, the chat menu's actions and the small hooks at
// the end. The hub gives it what it needs in `d`.
//
// State: notes.md (the notes), recipes.json (the recipes), prefs.learnAuto (the quiet offer after a long chat, default off) and
// prefs.learnOffered[key] (a chat is offered once). Waiting notes and written skills (for Undo) live in memory only.
const fs = require('fs');
const crypto = require('crypto');
const N = require('./notes');
const K = require('./skills');
const B = require('./bundle');
const R = require('./recipes');
const { redact } = require('./search');

const AUTO_STEPS = 15;   // a chat this long gets the quiet offer (when the setting is on)
const MAX_WAITING = 10;  // notes Claude proposed that you have not answered yet
const LEARN_MS = 240000;
const safeName = (t) => String(t || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').slice(0, 80).trim() || 'chat';

function createMemHub(d) {
  const claudeDir = () => d.claudeDir();
  const recipes = R.createRecipes({ dir: () => d.root() });
  const waiting = new Map();   // note id -> { id, text, key, title, at }
  const written = new Map();   // skill undo id -> what save() wrote
  let learning = false;

  // ---------- 1. shared notes ----------
  const notesView = () => ({ text: N.read(d.root()), max: N.NOTES_MAX });
  const waitingList = () => [...waiting.values()].map((w) => ({ id: w.id, text: w.text, title: w.title, at: w.at }));
  const pushWaiting = () => d.send('remember', { items: waitingList() });
  d.handle('notes', () => notesView());
  d.handle('notes-set', (_e, text) => { const r = N.write(d.root(), text); return r.error ? { error: r.error } : { ok: true, ...notesView() }; });
  d.handle('remember-list', () => ({ items: waitingList() }));
  d.handle('remember-answer', (_e, id, keep) => {
    const w = waiting.get(String(id)); if (!w) return { error: 'That note is already answered.' };
    if (!keep) { waiting.delete(w.id); pushWaiting(); return { ok: true, kept: false }; }
    const a = N.addLine(N.read(d.root()), w.text);
    if (a.error) { if (a.same) { waiting.delete(w.id); pushWaiting(); } return { error: a.error, ...(a.same ? { ok: true, kept: false } : {}) }; }
    const r = N.write(d.root(), a.text); if (r.error) return { error: r.error };
    waiting.delete(w.id); pushWaiting(); d.log('note kept: ' + w.text.slice(0, 80));
    return { ok: true, kept: true, ...notesView() };
  });
  // The chat tool `remember`: a proposal that waits for Keep. A run nobody watches (a schedule, another chat, a continue at a reset) may not.
  function rememberText(entry, args) {
    if (entry.unattended || entry.schedule) return { error: 'Refused: this run was started without the user (by a schedule, another chat or automatically), so it may not add notes. Tell the user what you wanted to remember instead.' };
    const text = String(args.text || '').replace(/\s*\n\s*/g, ' ').trim();
    if (!text) return { error: 'Say what to remember in "text".' };
    const a = N.addLine(N.read(d.root()), text); if (a.error) return { error: a.error + (a.full ? ' Tell the user the notes are full.' : '') };
    const cleaned = a.text.split('\n').pop().slice(2); // the line as it would be saved
    if ([...waiting.values()].some((w) => w.text.toLowerCase() === cleaned.toLowerCase())) return { text: 'That note is already waiting for the user to keep or discard it.' };
    if (waiting.size >= MAX_WAITING) return { error: 'The user already has ' + MAX_WAITING + ' notes waiting. Do not propose more now.' };
    const w = { id: crypto.randomBytes(5).toString('hex'), text: cleaned, key: entry.key, title: d.titleFor(entry.key), at: Date.now() };
    waiting.set(w.id, w); pushWaiting();
    return { text: 'Proposed to the user: "' + cleaned + '". It is added to their notes only if they press Keep, so do not rely on it being saved.' };
  }

  // ---------- 2. learn from a chat ----------
  const learnView = () => ({ auto: d.prefs().learnAuto === true });
  d.handle('learn-settings', () => learnView());
  d.handle('learn-auto', (_e, on) => { d.prefs().learnAuto = !!on; d.save(); return learnView(); });
  d.handle('learn-run', async (_e, key) => {
    if (learning) return { error: 'A skill is being made already. Wait for it to finish.' };
    const s = d.sessions().find((x) => x.key === String(key)); if (!s) return { error: 'That chat is not in the list any more.' };
    learning = true;
    try {
      let text = '';
      try { text = await d.readChatText({ chat: s.key, last: 40 }); } catch (e) { return { error: 'Could not read the chat: ' + ((e && e.message) || e) }; }
      if (/\(no messages\)\s*$/.test(text)) return { error: 'This chat has no messages to learn from yet.' };
      const r = await d.oneOff(s.key, K.PROMPT(redact(text)), { ms: LEARN_MS });
      if (r.error) return { error: r.error };
      const p = K.parseProposal(r.text); if (p.error) return { error: p.error };
      return { skill: p.skill, preview: K.preview(claudeDir(), p.skill), chat: d.titleFor(s.key) };
    } finally { learning = false; }
  });
  d.handle('learn-preview', (_e, skill) => {
    const s = skill || {}; const name = K.cleanName(s.name); if (!name) return { error: 'Give the skill a name (letters, digits and dashes).' };
    return { preview: K.preview(claudeDir(), { name, description: s.description, body: s.body }) };
  });
  d.handle('learn-save', (_e, skill) => {
    const s = skill || {}; const r = K.save(claudeDir(), { name: s.name, description: s.description, body: String(s.body || '').slice(0, K.BODY_MAX) });
    if (r.error) return { error: r.error };
    const id = crypto.randomBytes(5).toString('hex'); written.set(id, r.undo); while (written.size > 20) written.delete(written.keys().next().value);
    d.log('skill written: ' + r.path + (r.replaced ? ' (old one kept as SKILL.md.bak)' : ''));
    return { ok: true, undoId: id, path: r.path, replaced: r.replaced, bak: r.bak };
  });
  d.handle('learn-undo', (_e, id) => {
    const u = written.get(String(id)); if (!u) return { error: 'That is not on offer to undo any more.' };
    const r = K.undo(u); if (r.ok) written.delete(String(id)); return r;
  });
  // The quiet offer: once a long chat goes idle, when the setting is on and nobody else started the run
  function onRunDone(entry, ev) {
    try {
      if (d.prefs().learnAuto !== true || entry.unattended || entry.schedule || (ev && ev.error)) return;
      const key = d.renamed.get(entry.key) || entry.key; const live = entry.live || {};
      const steps = (live.steps || 0) + (live.subSteps || 0);
      if (steps < AUTO_STEPS || !d.sessions().some((x) => x.key === key)) return;
      const p = d.prefs(); if (!p.learnOffered) p.learnOffered = {}; if (p.learnOffered[key]) return;
      p.learnOffered[key] = Date.now(); d.save();
      d.send('learn-offer', { key, title: d.titleFor(key), steps });
    } catch { /* an offer is never worth a failed run */ }
  }

  // ---------- 3. export and import a chat ----------
  const find = (key) => d.sessions().find((x) => x.key === String(key));
  async function exportBundle(key) {
    const s = find(key); if (!s) return { error: 'That chat is not in the list any more.' };
    let file = s.file; try { file = (await d.withFiles(s)).file; } catch (e) { return { error: e.message }; } // (a chat Codex has packed is unpacked first)
    const r = B.exportBundle({ engine: s.engine, file, cwd: s.cwd, title: d.titleFor(s.key), id: s.id });
    if (r.error) return r;
    await d.host.saveText(safeName(d.titleFor(s.key)) + '.chat.json', r.text);
    return { ok: true };
  }
  async function exportSafeMarkdown(key) {
    const s = find(key); if (!s) return { error: 'That chat is not in the list any more.' };
    let items; try { items = await d.itemsAll(s); } catch (e) { return { error: 'Could not export it: ' + ((e && e.message) || e) }; }
    await d.host.saveText(safeName(d.titleFor(s.key)) + ' (secrets hidden).md', B.markdown({ title: d.titleFor(s.key), engine: s.engine, cwd: s.cwd }, items));
    return { ok: true };
  }
  const say = (r) => { if (r && r.error) d.host.message({ type: 'error', message: 'Could not export it.', detail: r.error }); return r; };
  d.handle('chat-export-bundle', async (_e, key) => say(await exportBundle(key)));
  d.handle('chat-export-safe', async (_e, key) => say(await exportSafeMarkdown(key)));
  d.handle('chat-import-bundle', async (_e, text) => {
    const r = B.importBundle(text, { claude: claudeDir(), codex: d.codexDir() });
    if (r.error) return { error: r.error };
    if (r.title) { try { d.history.rename(r.engine, r.id, r.file, r.title); } catch { /* the first message names it */ } }
    d.refreshSessions();
    const known = d.sessions().some((x) => x.key === r.key);
    if (known) d.showChat(r.key);
    d.log('chat imported: ' + r.file);
    return { ok: true, key: r.key, listed: known, folderMissing: !!r.cwd && !fs.existsSync(r.cwd), cwd: r.cwd };
  });

  // ---------- 4. recipes ----------
  const accountName = (id) => { const a = d.getAcct(id); return a ? d.label(a) : ''; };
  const row = (r) => {
    const sc = r.scheduleId ? d.schedCtl().get(r.scheduleId) : null;
    return { ...r, accountText: accountName(r.accountId), folderMissing: !fs.existsSync(r.folder), schedule: sc ? { id: sc.id, text: d.schedCtl().describe(sc), on: !!sc.on } : null, scheduleGone: !!r.scheduleId && !sc };
  };
  const recipeList = () => recipes.list().map(row);
  const options = () => ({
    accounts: d.accounts().filter((a) => a.engine === 'claude' || a.engine === 'codex').map((a) => ({ id: a.id, label: a.label || a.name, engine: a.engine })),
    folders: d.recentFolders().slice(0, 40),
  });
  const view = () => ({ items: recipeList(), options: options() });
  // Settings that fill the form: the chat's own, or the new-chat box's
  d.handle('recipes', () => view());
  d.handle('recipe-defaults', (_e, key) => {
    const s = key && key !== 'new' ? find(key) : null; const p = s ? d.chatPrefs(s.key, s.engine) : d.chatPrefs('new', 'claude');
    return { name: s ? d.titleFor(s.key).slice(0, 60) : '', folder: s ? s.cwd || '' : p.cwd || '', accountId: p.accountId || '', model: p.model || '', effort: p.effort || '', mode: p.mode || 'edit', text: '', ...view() };
  });
  // schedule: null (none), or { when: {kind, ...} } as the Schedules screen makes it; made through the schedules package
  function scheduleFor(r, spec) {
    if (!spec || !spec.when) return { id: '' };
    const m = d.schedCtl().add({ name: r.name, text: r.text || ('Recipe: ' + r.name), when: spec.when, target: { kind: 'new', folder: r.folder, accountId: r.accountId || '' }, by: 'recipe: ' + r.name });
    return m.error ? { error: m.error } : { id: m.schedule.id };
  }
  d.handle('recipe-save', (_e, id, input) => {
    const inp = input || {}; const c = R.clean(inp); if (c.error) return { error: c.error };
    if (inp.schedule && inp.schedule.when && !c.recipe.text) return { error: 'A schedule needs a first message to send. Write one.' };
    let r;
    if (id) {
      const old = recipes.get(id); if (!old) return { error: 'That recipe is gone.' };
      let sid = old.scheduleId;
      if (inp.schedule === null || (inp.schedule && inp.schedule.when)) { // changed: the old schedule is replaced by the new one
        if (inp.schedule && inp.schedule.when) { const sc = scheduleFor(c.recipe, inp.schedule); if (sc.error) return { error: sc.error }; if (old.scheduleId) d.schedCtl().remove(old.scheduleId); sid = sc.id; }
        else if (old.scheduleId) { d.schedCtl().remove(old.scheduleId); sid = ''; }
      }
      r = recipes.update(id, inp, { scheduleId: sid });
    } else {
      const sc = scheduleFor(c.recipe, inp.schedule); if (sc.error) return { error: sc.error };
      r = recipes.add(inp, { scheduleId: sc.id });
      if (r.error && sc.id) d.schedCtl().remove(sc.id);
    }
    return r.error ? { error: r.error } : { ok: true, id: r.recipe.id, ...view() };
  });
  d.handle('recipe-delete', (_e, id) => { const r = recipes.remove(id); return { ok: !!r, scheduleKept: !!(r && r.scheduleId && d.schedCtl().get(r.scheduleId)), ...view() }; });
  // New chat from a recipe: with a first message it starts at once; without one it sets the new-chat box and opens it
  d.handle('recipe-start', async (_e, id) => {
    const r = recipes.get(id); if (!r) return { error: 'That recipe is gone.' };
    if (!fs.existsSync(r.folder)) return { error: 'The folder is gone: ' + r.folder };
    const acct = d.getAcct(r.accountId) || d.getAcct(d.prefs().lastAccount.claude);
    if (!acct) return { error: 'No account to answer it. Pick one in the recipe.' };
    if (!r.text) {
      Object.assign(d.prefs().draft, { cwd: r.folder, accountId: acct.id, mode: r.mode, model: r.model, effort: r.effort, speed: '' }); d.save(); d.openNew();
      return { ok: true, opened: 'new' };
    }
    const st = d.startRun('new:' + d.newId(), r.text, { newChat: { accountId: acct.id, cwd: r.folder, mode: r.mode, model: r.model, effort: r.effort, speed: '', title: r.name }, stay: true });
    if (st.error) return { error: st.error };
    const key = await new Promise((res) => { st.entry.waiters.push(res); setTimeout(() => res(null), 25000); });
    if (key) d.showChat(key);
    return { ok: true, key };
  });

  return { toolText: rememberText, textForRun: () => N.read(d.root()), onRunDone, pushWaiting, exportBundle, exportSafeMarkdown, recipes, waiting, written };
}
module.exports = { createMemHub };
