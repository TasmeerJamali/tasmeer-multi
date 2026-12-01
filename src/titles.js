// Chat names given in this app (Nov 30, 2026). A rename is written into the chat's own file, the way Claude
// Code and Codex do it themselves, so the name shows everywhere. But for chats the Claude desktop app also
// lists, the chat list shows the Claude app's name (that is where renames made in the Claude app live), and
// that hid every rename made here: Tasmeer renamed one chat three times and it kept its Claude-app name.
// So a rename of such a chat is also kept here, with the name the Claude app had at that moment. It shows
// until the Claude app's name changes, which means the chat was renamed there since; then that name wins.

// What to keep in this app's own record of a chat after a rename. synced: the name was written into the
// chat's file; appTitle: the Claude app's name for the chat right now (undefined when it does not list it).
function renameMeta({ title, synced, appTitle }) {
  const t = String(title || '').trim();
  if (!t) return { title: null, appTitle: null };
  if (synced && appTitle !== undefined) return { title: t, appTitle: String(appTitle) };
  return { title: synced ? null : t, appTitle: null };
}

// The chats whose name given here has been overtaken by a rename in the Claude app.
function staleRenames(sessions, meta) {
  const out = [];
  for (const s of sessions || []) {
    const m = meta && meta[s.key];
    if (!m || !m.title || m.appTitle === undefined || m.appTitle === null) continue;
    if (s.appTitle !== undefined && s.appTitle !== m.appTitle) out.push(s.key);
  }
  return out;
}

module.exports = { renameMeta, staleRenames };
