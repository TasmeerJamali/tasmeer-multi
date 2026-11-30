// The browser profiles on this PC, for the Browsers panel (Nov 30, 2026). Chrome, Edge and Brave keep a
// list of their profiles in their own `Local State` file: `profile.info_cache` maps each profile's folder
// ("Default", "Profile 1") to what the person named it, and `profile.profiles_order` is the order the
// browser shows them in. A browser that is not installed, or whose file is unreadable, is simply left out.
const fs = require('fs');
const path = require('path');

const BROWSERS = [
  { key: 'chrome', name: 'Chrome', userData: 'Google\\Chrome\\User Data', exe: [['programFiles', 'Google\\Chrome\\Application\\chrome.exe'], ['programFilesX86', 'Google\\Chrome\\Application\\chrome.exe'], ['localAppData', 'Google\\Chrome\\Application\\chrome.exe']], extensionsUrl: 'chrome://extensions/' },
  { key: 'edge', name: 'Edge', userData: 'Microsoft\\Edge\\User Data', exe: [['programFilesX86', 'Microsoft\\Edge\\Application\\msedge.exe'], ['programFiles', 'Microsoft\\Edge\\Application\\msedge.exe']], extensionsUrl: 'edge://extensions/' },
  { key: 'brave', name: 'Brave', userData: 'BraveSoftware\\Brave-Browser\\User Data', exe: [['programFiles', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'], ['localAppData', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe']], extensionsUrl: 'brave://extensions/' },
];

// How a browser profile is named to people and to chats: Chrome 'work.example.com'.
const labelOf = (p) => `${p.browser} '${p.name}'`;

function findProfiles({ localAppData, programFiles, programFilesX86, exists = fs.existsSync, readFile = fs.readFileSync } = {}) {
  const roots = { localAppData, programFiles, programFilesX86 };
  const out = [];
  if (!localAppData) return out;
  for (const b of BROWSERS) {
    const userDataDir = path.join(localAppData, b.userData);
    let st;
    try { st = JSON.parse(readFile(path.join(userDataDir, 'Local State'), 'utf8')); } catch { continue; } // not installed, or unreadable
    const cache = (st && st.profile && st.profile.info_cache) || {};
    if (typeof cache !== 'object') continue;
    const listed = Array.isArray(st.profile.profiles_order) ? st.profile.profiles_order.filter((f) => cache[f]) : [];
    const order = [...listed, ...Object.keys(cache).filter((f) => !listed.includes(f))];
    const exeCand = b.exe.map(([r, rel]) => (roots[r] ? path.join(roots[r], rel) : null)).filter(Boolean);
    const exe = exeCand.find((f) => exists(f)) || null;
    for (const folder of order) {
      if (!exists(path.join(userDataDir, folder))) continue; // a profile deleted since the browser wrote its list
      const name = String((cache[folder] && cache[folder].name) || folder);
      out.push({ id: `${b.key}:${folder}`, browserKey: b.key, browser: b.name, folder, name, userDataDir, exe, extensionsUrl: b.extensionsUrl });
    }
  }
  return out;
}

module.exports = { findProfiles, labelOf, BROWSERS };
