// Keep the PC awake while chats work (Dec 18, 2026; idea from T3 Code). The hub tells its host (host.keepAwake(true|false));
// the desktop host holds Electron's powerSaveBlocker('prevent-app-suspension') while told true; the phone server's
// host has no such method, so the call is ignored there. This holds only the "told once per change" logic.
function createAwake(getHost) {
  let held = false;
  const tell = (on) => {
    const h = getHost();
    if (!h || typeof h.keepAwake !== 'function') return; // the server's host: nothing to hold
    try { h.keepAwake(on); held = on; } catch { /* a host that fails is tried again at the next check */ }
  };
  return {
    // busy: a run or helper agent is working; enabled: the setting
    sync(busy, enabled) { const want = !!(busy && enabled); if (want !== held) tell(want); },
    release() { if (held) tell(false); },
    held: () => held,
  };
}
module.exports = { createAwake };
