// The extension's popup: whether this browser is linked to Tasmeer Multi, and one button to disconnect it (it
// stays disconnected, even after a restart, until Connect is clicked here).
const status = document.getElementById('status');
const toggle = document.getElementById('toggle');
async function show() {
  const s = await chrome.runtime.sendMessage({ type: 'status' }).catch(() => null);
  if (!s) { status.textContent = 'Tasmeer Multi'; return; }
  status.textContent = s.paused ? 'Disconnected by you' : s.connected ? `Connected to Tasmeer Multi as ${s.label}` : 'Waiting for the Tasmeer Multi app';
  toggle.hidden = false;
  toggle.textContent = s.paused ? 'Connect' : 'Disconnect';
  toggle.onclick = async () => {
    toggle.disabled = true;
    await chrome.runtime.sendMessage({ type: s.paused ? 'resume' : 'pause' }).catch(() => null);
    toggle.disabled = false;
    show();
  };
}
show();
