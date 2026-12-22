// Is anything new in a folder tree? Asked of the operating system instead of looking at every file again and again (Dec 22, 2026: the
// app walked all chat folders every 3 s and counted the open chat's git changes every 6 s, whether or not anything had happened).
// Windows and macOS tell about a whole tree with one open folder. Linux needs a watch for each folder, so there watchTree gives null
// and the callers look themselves, as before. A watched folder can still be deleted or renamed; a folder above it cannot be renamed
// meanwhile (Windows: something inside is open, as with an editor's project folder).
const fs = require('fs');
const path = require('path');
const CAN = process.platform === 'win32' || process.platform === 'darwin';

// onChange(relative path, 'rename' | 'change') for each change ('rename': something came, went or got another name); onChange(null) when something was missed (too much at once) or the watch ended: look yourself.
function watchTree(dir, onChange) {
  if (!CAN) return null;
  let w = null; let closed = false; const idOf = () => { try { return fs.statSync(dir, { bigint: true }).ino; } catch { return null; } }; const id = idOf();
  const close = () => { if (closed) return; closed = true; try { w.close(); } catch { /* gone already */ } };
  const over = () => { if (closed) return; close(); onChange(null); };
  try {
    w = fs.watch(dir, { recursive: true, persistent: false }, (type, name) => {
      if (closed) return;
      if (name != null && path.isAbsolute(String(name))) { over(); return; } // the folder itself was deleted: Windows then tells its full path without end (37,000 times in 0.3 s)
      onChange(name == null ? null : String(name), type);
    });
  } catch { return null; }
  w.on('error', over);
  // live(): still the folder at this path? One that was renamed away, or deleted and made again, is another one.
  return { close, live: () => { if (!closed && idOf() !== id) close(); return !closed; } };
}
module.exports = { watchTree, CAN };
