// window.multi for a page the server serves (the phone app): every call and event over one WebSocket.
// It does nothing in the desktop app (the preload already gave window.multi), in the demo gallery (?demo=)
// or in a page opened from a file. The connection itself arrives with the server (phase 1, step D).
(function () {
  if (window.multi || location.protocol === 'file:' || new URLSearchParams(location.search).has('demo')) return;
})();
