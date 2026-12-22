// The folder watch (Dec 22, 2026; src/treewatch.js): what it tells, and that it ends when its folder does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { watchTree, CAN } = require('../src/treewatch.js');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const skip = !CAN && 'only Windows and macOS watch a whole tree';
async function world(f) { const top = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-tree-')); const dir = path.join(top, 'proj'); fs.mkdirSync(path.join(dir, 'sub'), { recursive: true }); const told = []; const w = watchTree(dir, (name, type) => { told.push([name, type]); }); await wait(150); told.length = 0; try { await f({ top, dir, told, w }); } finally { w.close(); fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } }

test('it tells what was written, made and removed, however deep', { skip }, () => world(async ({ dir, told }) => {
  fs.writeFileSync(path.join(dir, 'sub', 'a.txt'), 'x'); await wait(150); assert.ok(told.some(([n, t]) => n === path.join('sub', 'a.txt') && t === 'rename')); told.length = 0;
  fs.appendFileSync(path.join(dir, 'sub', 'a.txt'), 'y'); await wait(150); assert.ok(told.some(([n, t]) => n === path.join('sub', 'a.txt') && t === 'change')); told.length = 0; fs.rmSync(path.join(dir, 'sub', 'a.txt')); await wait(150); assert.ok(told.some(([n, t]) => n === path.join('sub', 'a.txt') && t === 'rename'));
}));

test('its folder deleted: it says so once and ends, no storm', { skip }, () => world(async ({ dir, told, w }) => {
  fs.rmSync(dir, { recursive: true, force: true }); await wait(400); assert.ok(told.length < 20, told.length + ' calls'); assert.equal(told.filter(([n]) => n === null).length, 1); assert.equal(w.live(), false); const n = told.length; fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'b.txt'), 'x'); await wait(150); assert.equal(told.length, n, 'over is over');
}));

test('its folder renamed away and another made in its place: not live any more', { skip }, () => world(async ({ top, dir, w }) => { assert.equal(w.live(), true); fs.renameSync(dir, path.join(top, 'other')); fs.mkdirSync(dir); assert.equal(w.live(), false); }));

test('where a tree cannot be watched there is no watch, and the callers look themselves', { skip: CAN && 'this system can' }, () => { assert.equal(watchTree(os.tmpdir(), () => {}), null); });
