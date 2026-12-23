// Projects (Dec 24, 2026; the idea is the Claude app's own Projects, as Boris Cherny described using them on Dec 23): one LEAD chat
// that turns what you ask into TASKS, and gives each task to a WORKER, which is a full chat of its own, on this PC or in Claude's cloud.
// This file is what is remembered and the rules, as plain functions; it starts nothing. The hub's side is src/projhub.js, the cloud's
// src/cloud.js, the window's src/ui/projects.js. Kept in projects.json in the app's data folder.
//   project: { id, name, goal, folder, leadKey, where: 'pc'|'cloud', pc, cloud, memory: [{ id, text }], tasks, createdAt, archivedAt }
//   task:    { id, title, brief, state, where, key, keys, cloudId, cloudUrl, accountId, model, effort, own, copy, steps: [{ text, done }],
//              note (app: the app's own words, like "You stopped it."), question, outputs: [{ kind: 'pr'|'link'|'file', label, url|file }], after: [task ids], createdAt, startedAt, stateAt }
//   states:  queued (waits for a place), working, waiting (on you: a question, or it stopped), review (something to look at), done
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STATES = ['queued', 'working', 'waiting', 'review', 'done'];
const MAX_PROJECTS = 60; const MAX_TASKS = 300;
const NEED_MB = 1500; // what one more worker on this PC takes, with its tool servers and a test run: under this it waits (this PC blue-screened when it ran out)

const oneLine = (t, n) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
const block = (t, n) => String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n).trim();
const within = (v, low, high, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : or; };
const isFolder = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
const placeOf = (w) => (w === 'cloud' ? 'cloud' : 'pc');

// ---------- what a worker says about its task ----------
const WORDS = { review: /^(ready for )?review$|^(ready|in review)$/, done: /^(done|finished|completed?|resolved)$/, waiting: /^(waiting( on you)?|blocked|needs you|question|stuck)$/, working: /^(working|in progress|running)$/ };
function stateOf(t) { const s = oneLine(t, 40).toLowerCase().replace(/[_-]+/g, ' '); return Object.keys(WORDS).find((k) => WORDS[k].test(s)) || ''; }
const PR = /^https:\/\/github\.com\/[^/\s]+\/([^/\s]+)\/pull\/(\d+)/;
const ABSOLUTE = /^([A-Za-z]:[\\/]|\/(?![\\/]))/; // not \\server\share: opening one sends your Windows login to that server
function cleanOutput(o) { // a pull request, another page, or a file on this PC; nothing else can be opened from the panel
  const url = typeof o === 'string' ? o : o && o.url; const label = o && typeof o === 'object' ? oneLine(o.label || o.title, 80) : '';
  if (typeof url === 'string' && /^https?:\/\/\S+$/.test(url.trim())) {
    const u = url.trim().slice(0, 500); const pr = PR.exec(u); if (pr) return { kind: 'pr', label: label || `${pr[1]} #${pr[2]}`, url: u };
    return { kind: 'link', label: label || u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60), url: u };
  }
  const file = o && typeof o === 'object' ? o.file || o.path : typeof o === 'string' ? o : '';
  if (typeof file === 'string' && ABSOLUTE.test(file.trim())) return { kind: 'file', label: label || file.trim().split(/[\\/]/).pop(), file: file.trim().slice(0, 500) };
  return null;
}
function cleanSteps(list, upTo) { // upTo: how many of them, from the top, are done (the way workers say it: the small models in the first real test never marked single steps)
  if (!Array.isArray(list)) return null; const n = Number.isFinite(upTo) ? upTo : -1;
  return list.slice(0, 60).map((s, i) => {
    const text = oneLine(Array.isArray(s) ? s[0] : s && typeof s === 'object' ? s.text || s.title || s.step : s, 200);
    const done = Array.isArray(s) ? s[1] : s && typeof s === 'object' ? (s.done !== undefined ? s.done : /^(done|completed?)$/i.test(s.status || '')) : i < n;
    return text ? { text, done: !!done } : null;
  }).filter(Boolean).slice(0, 40);
}
// { state, note, steps, outputs, question }: '' or null where it said nothing about it (then what was known stays)
function cleanReport(r) {
  const x = r && typeof r === 'object' ? r : {}; const upTo = x.done_steps === undefined || x.done_steps === null || x.done_steps === '' ? NaN : Math.max(0, Math.round(Number(x.done_steps)));
  return { state: stateOf(x.state), note: block(x.note, 2000), steps: cleanSteps(x.steps, upTo), ...(Number.isFinite(upTo) && !Array.isArray(x.steps) ? { upTo } : {}), outputs: Array.isArray(x.outputs) ? x.outputs.map(cleanOutput).filter(Boolean).slice(0, 20) : null, question: block(x.question, 800) };
}
// Workers without our tools (in the cloud, GPT, Gemini) write their report into the answer: TASK REPORT {json}. They are told to write it
// first, because the cloud's log cuts a long answer after about 2,000 characters. -> { report or null, text: the answer without it }
function readReport(answer) {
  const text = String(answer || ''); const at = /\**TASK REPORT\**\s*:?\**\s*(```(?:json)?\s*)?(?=\{)/i.exec(text); if (!at) return { report: null, text };
  const from = at.index + at[0].length; let depth = 0; let inWord = false; let end = -1;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (inWord) { if (c === '\\') i += 1; else if (c === '"') inWord = false; continue; }
    if (c === '"') inWord = true; else if (c === '{') depth += 1; else if (c === '}') { depth -= 1; if (!depth) { end = i + 1; break; } }
  }
  if (end < 0) return { report: null, text };
  let raw; try { raw = JSON.parse(text.slice(from, end)); } catch { return { report: null, text }; }
  return { report: cleanReport(raw), text: (text.slice(0, at.index) + text.slice(end).replace(at[1] ? /^\s*```/ : /^(?!)/, '')).trim() };
}

// ---------- the rules ----------
// Where a task stands when its worker stopped. end: { reported, stopped, limit, error, changed }
function afterRun(task, end) {
  if (end.stopped) return { state: 'waiting', note: 'You stopped it.' };
  if (['review', 'done', 'waiting'].includes(end.reported)) return { state: end.reported };
  if (end.limit) return { state: 'waiting', note: 'Its account reached the usage limit.' };
  if (end.error) return { state: 'waiting', note: 'It stopped with an error: ' + oneLine(end.error, 400) };
  const toSee = (task.outputs || []).some((o) => o.kind === 'pr') || end.changed > 0;
  return { state: toSee ? 'review' : 'done' };
}
// A worker that says it is finished and never said how far it was: its plan is done (else the panel reads "0 of 5" beside a finished task).
const settled = (steps, state) => ((state === 'review' || state === 'done') && steps.length && !steps.some((s) => s.done) ? steps.map((s) => ({ ...s, done: true })) : steps);
// Which queued tasks may start now, oldest first, and why the others wait. One that waits for you holds no place.
// busyPc: how many work on this PC in all projects together. Words to one that rests, and moves, go before tasks that never began (first).
function next(p, { freeMb = Infinity, busyPc } = {}) {
  const busy = { pc: 0, cloud: 0 }; const byId = new Map(p.tasks.map((t) => [t.id, t])); const start = []; const why = {};
  for (const t of p.tasks) if (t.state === 'working') busy[placeOf(t.where)] += 1;
  let free = freeMb; if (busyPc !== undefined) busy.pc = busyPc;
  for (const t of [...p.tasks.filter((x) => x.first), ...p.tasks.filter((x) => !x.first)]) {
    if (t.state !== 'queued') continue; const place = placeOf(t.where); const max = place === 'cloud' ? p.cloud : p.pc;
    const first = t.first ? null : (t.after || []).map((id) => byId.get(id)).find((x) => x && x.state !== 'done');
    if (first) { why[t.id] = `Starts after "${first.title}".`; continue; }
    if (busy[place] >= max) { why[t.id] = `Waits for a free place: ${max} ${max === 1 ? 'works' : 'work'} ${place === 'cloud' ? 'in the cloud' : 'on this PC'} at a time.`; continue; }
    if (place === 'pc' && free < NEED_MB) { why[t.id] = `Waits for memory: ${(freeMb / 1000).toFixed(1)} GB is free on this PC, a worker needs about ${(NEED_MB / 1000).toFixed(1)} GB.`; continue; }
    if (place === 'pc') free -= NEED_MB; busy[place] += 1; start.push(t);
  }
  return { start, why };
}
function counts(p) { const c = { waiting: 0, working: 0, queued: 0, review: 0, done: 0, open: 0 }; for (const t of p.tasks) { c[t.state] += 1; if (t.state !== 'done') c.open += 1; } return c; }
function words(c) { // a line under the lead chat in the list
  const parts = [c.waiting && `${c.waiting} ${c.waiting === 1 ? 'waits' : 'wait'} for you`, c.working && `${c.working} working`, c.review && `${c.review} to review`, c.queued && `${c.queued} queued`].filter(Boolean);
  return parts.length ? parts.slice(0, 2).join(', ') : c.done ? 'All done' : 'No tasks yet';
}

// ---------- the store ----------
function createProjects({ dir, now = Date.now, newId = () => crypto.randomBytes(5).toString('hex') }) {
  const file = () => path.join(dir(), 'projects.json'); let items = null; let timer = null;
  function load() {
    if (items) return items; items = []; let raw; try { raw = fs.readFileSync(file(), 'utf8'); } catch { return items; } // none yet
    try { const j = JSON.parse(raw); items = (Array.isArray(j.projects) ? j.projects : []).filter((p) => p && p.id && p.name && Array.isArray(p.tasks)); for (const p of items) p.tasks = p.tasks.filter((t) => t && t.id && STATES.includes(t.state)); }
    catch { try { fs.renameSync(file(), file() + '.bad-' + Date.now()); } catch { /* it stays where it is */ } }
    return items;
  }
  function saveNow() { clearTimeout(timer); timer = null; if (!items) return; fs.mkdirSync(dir(), { recursive: true }); const t = file() + '.tmp-' + process.pid; fs.writeFileSync(t, JSON.stringify({ v: 1, projects: items })); fs.renameSync(t, file()); }
  function save() { if (timer) return; timer = setTimeout(() => { try { saveNow(); } catch { /* the next change saves */ } }, 300); if (timer.unref) timer.unref(); }
  const get = (id) => load().find((p) => p.id === id) || null;
  const byLead = (key) => (key ? load().find((p) => p.leadKey === key && !p.archivedAt) || null : null);
  function byWorker(key) { if (key) for (const project of load()) for (const task of project.tasks) if (task.key === key || (task.keys || []).includes(key)) return { project, task }; return null; }

  function create(input) {
    const i = input || {}; const name = oneLine(i.name, 80); if (!name) return { error: 'Give the project a name.' };
    const folder = String(i.folder || '').trim(); if (!isFolder(folder)) return { error: 'Pick a folder that exists for the project.' };
    if (load().length >= MAX_PROJECTS) return { error: `There are already ${MAX_PROJECTS} projects. Remove one first.` };
    const project = { id: newId(), name, goal: block(i.goal, 2000), folder, leadKey: '', where: placeOf(i.where), pc: within(i.pc, 1, 3, 2), cloud: within(i.cloud, 1, 8, 4), memory: [], tasks: [], createdAt: now(), archivedAt: 0 };
    items.push(project); save(); return { project };
  }
  function update(id, patch) {
    const p = get(id); if (!p) return { error: 'That project is gone.' }; const x = patch || {};
    if ('name' in x) { const name = oneLine(x.name, 80); if (!name) return { error: 'Give the project a name.' }; p.name = name; }
    if ('goal' in x) p.goal = block(x.goal, 2000); if ('where' in x) p.where = placeOf(x.where); if ('pc' in x) p.pc = within(x.pc, 1, 3, p.pc); if ('cloud' in x) p.cloud = within(x.cloud, 1, 8, p.cloud);
    if ('cloudOk' in x) p.cloudOk = !!x.cloudOk; if ('archived' in x) p.archivedAt = x.archived ? now() : 0; save(); return { project: p };
  }
  function setLead(id, key) {
    const p = get(id); if (!p) return { error: 'That project is gone.' }; const other = byLead(key); const w = byWorker(key);
    if (other && other.id !== id) return { error: `That chat already leads the project "${other.name}".` }; if (w) return { error: `That chat is a worker of the project "${w.project.name}".` };
    p.leadKey = key; save(); return { project: p };
  }
  function remove(id) { const i = load().findIndex((p) => p.id === id); if (i < 0) return false; items.splice(i, 1); save(); return true; } // its chats and copies stay

  function addTask(id, input) {
    const p = get(id); if (!p) return { error: 'That project is gone.' }; const i = input || {};
    const title = oneLine(i.title, 120); if (!title) return { error: 'Give the task a short title.' }; const brief = block(i.brief, 16000); if (!brief) return { error: 'Write the brief: what the worker should do, on its own.' };
    if (p.tasks.length >= MAX_TASKS) return { error: `This project already has ${MAX_TASKS} tasks. Remove some that are done first.` };
    const known = new Set(p.tasks.map((t) => t.id)); const t0 = now();
    const task = { id: newId(), title, brief, state: 'queued', where: placeOf(i.where || p.where), key: '', keys: [], cloudId: '', cloudUrl: '', accountId: String(i.accountId || ''), model: oneLine(i.model, 80), effort: oneLine(i.effort, 12), own: i.own !== false, copy: null,
      steps: cleanSteps(i.steps) || [], note: '', question: '', outputs: [], after: (Array.isArray(i.after) ? i.after : []).filter((x) => known.has(x)), createdAt: t0, startedAt: 0, stateAt: t0 };
    p.tasks.push(task); save(); return { task };
  }
  const task = (id, tid) => { const p = get(id); return (p && p.tasks.find((t) => t.id === tid)) || null; };
  function patchTask(id, tid, patch) {
    const t = task(id, tid); if (!t) return null; const was = t.state; Object.assign(t, patch);
    if (patch.key && !t.keys.includes(patch.key)) t.keys.push(patch.key);
    if (t.state !== was) { t.stateAt = now(); if (t.state === 'working') { t.startedAt = t.startedAt || t.stateAt; t.question = patch.question || ''; } }
    save(); return t;
  }
  // What a worker reported: only what it said anything about changes.
  function report(id, tid, r) {
    const p = {}; if (r.note) { p.note = r.note; p.app = false; } if (r.steps) p.steps = r.steps; if (r.question) p.question = r.question; const now = task(id, tid);
    if (now && r.upTo !== undefined) p.steps = now.steps.map((s, i) => ({ ...s, done: i < r.upTo }));
    if (r.outputs) { const t = task(id, tid); const have = new Map(((t && t.outputs) || []).map((o) => [o.url || o.file, o])); for (const o of r.outputs) have.set(o.url || o.file, { ...have.get(o.url || o.file), ...o }); p.outputs = [...have.values()].slice(-30); }
    if (r.state) p.state = r.state; return patchTask(id, tid, p);
  }
  function removeTask(id, tid) { const p = get(id); const i = p ? p.tasks.findIndex((t) => t.id === tid) : -1; if (i < 0) return false; p.tasks.splice(i, 1); save(); return true; }
  function remember(id, line) {
    const p = get(id); if (!p) return { error: 'That project is gone.' }; const text = oneLine(line, 400); if (!text) return { error: 'The line is empty.' };
    if (p.memory.some((m) => m.text === text)) return { project: p, known: true }; if (p.memory.length >= 60) return { error: 'This project already remembers 60 lines. Remove one first.' };
    p.memory.push({ id: newId(), text }); save(); return { project: p };
  }
  function forget(id, mid) { const p = get(id); if (!p) return false; const n = p.memory.length; p.memory = p.memory.filter((m) => m.id !== mid); if (p.memory.length !== n) save(); return p.memory.length !== n; }
  return { list: () => load().slice(), get, byLead, byWorker, create, update, setLead, remove, addTask, task, patchTask, report, removeTask, remember, forget, save, saveNow };
}
module.exports = { createProjects, cleanReport, readReport, afterRun, settled, next, counts, words, STATES, NEED_MB };
