// Which site a page belongs to, and whether a chat may use it yet (Dec 2, 2026). A site is the host without "www.".
// Local pages (localhost, 127.0.0.1, [::1]), files and the browser's own pages never ask: siteOf says null for them.
// The extension has the same rule in background.js (hostSite; frames.js has its own siteOf); keep the two alike.
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function siteOf(url) {
  let s = String(url || '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s; // the browser adds https:// to "example.com/x"
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null; // file:, chrome:, edge:, about:, extensions
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || LOCAL.has(host) || host.endsWith('.localhost')) return null;
  return host;
}

// Asking is on unless the browser's row says off; the browser's saved sites and this chat's own list let it through.
function mayUse(row, run, site) {
  if (!site) return true;
  if (row && row.askSites === false) return true;
  if (row && Array.isArray(row.sites) && row.sites.includes(site)) return true;
  const mine = run && run.sites && row && run.sites[row.id];
  return !!(mine && mine.includes(site));
}

// "Allow for this chat": lives in the chat's browser memory (until the app restarts).
function rememberForChat(run, rowId, site) {
  if (!run.sites) run.sites = {};
  if (!run.sites[rowId]) run.sites[rowId] = [];
  if (!run.sites[rowId].includes(site)) run.sites[rowId].push(site);
}

// Taking a site off a browser's list also takes it from what any chat remembered for that browser.
function forgetForChat(run, rowId, site) {
  const l = run && run.sites && run.sites[rowId];
  if (Array.isArray(l)) run.sites[rowId] = l.filter((x) => x !== site);
}

module.exports = { siteOf, mayUse, rememberForChat, forgetForChat };
