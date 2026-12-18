// Plugging a browser profile into Tasmeer Multi (Nov 30, 2026). Chrome never lets an app install an extension
// by itself, so the person loads it once per profile ("Load unpacked"). Each profile gets its own copy of the
// extension, under the app's data folder, holding pairing.json: a key that only this profile has, the ports the
// app may listen on, and the profile's name. When the extension connects, its key tells the app which browser
// is talking; a connection without a known key is refused (see hub.js).
// The extension's id is fixed by the public key in its manifest (Chrome derives it from that key), so the app
// can also check that a connection comes from this extension and not from a web page.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { labelOf } = require('./profiles');

const PORTS = [47835, 47836, 47837, 47838, 47839];
const IDLE_MS = 30000; // the debugger lets go of a tab after this long without commands there
const CMD_MS = 25000;  // a command's own time limit in the extension (open: 40 s), under the app's 30 s and 50 s

// A profile's key is never sent anywhere; the link names it by this id (hub.js).
const kidOf = (key) => crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 16);

// Chrome's own rule: sha256 of the key's bytes, the first 32 hex digits, each digit 0-f written as a-p.
function extensionId(manifestKeyB64) {
  const hex = crypto.createHash('sha256').update(Buffer.from(String(manifestKeyB64 || ''), 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((d) => String.fromCharCode(97 + parseInt(d, 16))).join('');
}

// Which profiles were plugged in, their keys, whether chats may use them, and what they last said.
function loadStore(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (s && s.profiles && typeof s.profiles === 'object') return { profiles: s.profiles };
  } catch { /* none yet, or broken: start empty */ }
  return { profiles: {} };
}
function saveStore(file, store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(store, null, 1), { mode: 0o600 }); // it holds each profile's key (Dec 18, 2026 audit: owner only)
  try { fs.chmodSync(file + '.tmp', 0o600); } catch { /* Windows */ }
  fs.renameSync(file + '.tmp', file);
}
function ensureKey(store, id) {
  const cur = store.profiles[id];
  if (cur && /^[0-9a-f]{64}$/.test(String(cur.key || ''))) return cur.key;
  const key = crypto.randomBytes(32).toString('hex');
  store.profiles[id] = { key, allowed: true, seenAt: null, version: null, pausedAt: null };
  return key;
}

// <userData>/browser-extension/chrome-Profile-1: no spaces, so the path pastes cleanly into the folder picker.
const copyDirFor = (userData, p) => path.join(userData, 'browser-extension', `${p.browserKey}-${String(p.folder).replace(/[^A-Za-z0-9]+/g, '-')}`);

function copyTree(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name); const d = path.join(dest, e.name);
    if (e.isDirectory()) copyTree(s, d);
    else if (e.isFile() && e.name !== 'pairing.json') fs.copyFileSync(s, d);
  }
}
function writeCopy({ srcDir, destDir, pairing }) {
  const { key, label, ports = PORTS, idleMs = IDLE_MS, cmdMs = CMD_MS } = pairing;
  copyTree(srcDir, destDir);
  fs.writeFileSync(path.join(destDir, 'pairing.json'), JSON.stringify({ key, kid: kidOf(key), ports, label, idleMs, cmdMs }, null, 1));
  return destDir;
}
// At every start: each plugged-in profile's copy gets the app's current extension files (a browser picks them
// up on its next start, or when Reload is clicked on its extensions page) and a fresh pairing.json.
function refreshCopies({ srcDir, userData, profiles, store }) {
  const done = [];
  for (const p of profiles) {
    const e = store.profiles[p.id];
    if (!e || !e.key) continue;
    try { writeCopy({ srcDir, destDir: copyDirFor(userData, p), pairing: { key: e.key, label: labelOf(p) } }); done.push(p.id); } catch { /* a locked file: the next start tries again */ }
  }
  return done;
}

// Opens that very profile on its extensions page, where the person loads the copy.
function openPageArgs(p) {
  if (!p || !p.exe) return null;
  return { exe: p.exe, args: ['--profile-directory=' + p.folder, p.extensionsUrl] };
}

module.exports = { PORTS, IDLE_MS, CMD_MS, kidOf, extensionId, loadStore, saveStore, ensureKey, copyDirFor, writeCopy, refreshCopies, openPageArgs };
