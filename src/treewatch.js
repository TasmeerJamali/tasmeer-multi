// Is anything new in a folder tree? Asked of the operating system instead of looking at every file again and again (Dec 22, 2026: the
// app walked all chat folders every 3 s and counted the open chat's git changes every 6 s, whether or not anything had happened).
// Windows and macOS tell about a whole tree with one open folder. Linux needs a watch for each folder, so there watchTree gives null
// and the callers look themselves, as before. The folder can still be deleted or renamed while it is watched.
const fs = require('fs');
const CAN = process.platform === 'win32' || process.platform === 'darwin';

// onChange(relative path, 'rename' | 'change') for each change ('rename': something came, went or got another name); onChange(null) when something was missed (too much at once) or the watch ended: look yourself.
function watchTree(dir, onChange) {
  if (!CAN) return null;
  let w = null; let closed = false;
  const close = () => { if (closed) return; closed = true; try { w.close(); } catch { /* gone already */ } };
  try { w = fs.watch(dir, { recursive: true, persistent: false }, (type, name) => { if (!closed) onChange(name == null ? null : String(name), type); }); } catch { return null; }
  w.on('error', () => { if (closed) return; close(); onChange(null); });
  return { close, live: () => !closed };
}
module.exports = { watchTree, CAN };
