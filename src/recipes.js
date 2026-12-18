// Recipes (Dec 18, 2026; idea from OpenClaw's saved setups): a name, a folder, an account, a model, an effort, a mode, a first
// message, and optionally a schedule that starts it by itself. Kept in recipes.json in the app's data folder. This file is the
// store and the checking; the hub joins it to the window (src/memhub.js).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX = 60; const MODES = ['ask', 'edit', 'full'];
const oneLine = (t, n) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// What a recipe may hold. { recipe } or { error } in plain words. The first message may be empty (the recipe then only sets the new-chat box).
function clean(input) {
  const i = input || {};
  const name = oneLine(i.name, 60); if (!name) return { error: 'Give the recipe a name.' };
  const folder = oneLine(i.folder, 500); if (!folder) return { error: 'Pick a folder for the recipe.' };
  const mode = MODES.includes(i.mode) ? i.mode : 'edit';
  const effort = String(i.effort || '').replace(/[^a-z]/g, '').slice(0, 12);
  const model = String(i.model || '').replace(/[^A-Za-z0-9._:\/\[\]-]/g, '').slice(0, 80);
  const text = String(i.text == null ? '' : i.text).replace(/\r\n?/g, '\n').trim().slice(0, 20000);
  return { recipe: { name, folder, accountId: oneLine(i.accountId, 120), model, effort, mode, text } };
}
function createRecipes({ dir, now = () => Date.now() }) {
  const f = () => path.join(dir(), 'recipes.json');
  let items = []; let loaded = false;
  const save = () => { fs.mkdirSync(dir(), { recursive: true }); const t = f() + '.tmp-' + process.pid; fs.writeFileSync(t, JSON.stringify({ v: 1, items })); fs.renameSync(t, f()); };
  const load = () => { if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(f(), 'utf8')); items = Array.isArray(j.items) ? j.items.filter((x) => x && typeof x.id === 'string' && x.name && x.folder) : []; } catch { items = []; } };
  return {
    list() { load(); return items.map((x) => ({ ...x })); },
    get(id) { load(); const x = items.find((r) => r.id === String(id)); return x ? { ...x } : null; },
    add(input, extra = {}) {
      load(); if (items.length >= MAX) return { error: `There are already ${MAX} recipes. Delete one first.` };
      const c = clean(input); if (c.error) return c;
      const r = { id: crypto.randomBytes(6).toString('hex'), ...c.recipe, scheduleId: extra.scheduleId || '', createdAt: now() };
      items.push(r); save(); return { recipe: { ...r } };
    },
    update(id, input, extra = {}) {
      load(); const r = items.find((x) => x.id === String(id)); if (!r) return { error: 'That recipe is gone.' };
      const c = clean({ ...r, ...(input || {}) }); if (c.error) return c;
      Object.assign(r, c.recipe); if ('scheduleId' in extra) r.scheduleId = extra.scheduleId || '';
      save(); return { recipe: { ...r } };
    },
    remove(id) { load(); const n = items.length; const r = items.find((x) => x.id === String(id)); items = items.filter((x) => x.id !== String(id)); if (items.length !== n) save(); return r || null; },
  };
}
module.exports = { createRecipes, clean, MAX, MODES };
