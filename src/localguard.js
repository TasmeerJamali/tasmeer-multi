// Who may call a server that listens on 127.0.0.1 (Dec 18, 2026, from the local-server audit). "Only this PC can reach it" is
// not enough: any web page open in the person's browser can send a request to 127.0.0.1, and a page on a name that was made to
// point at 127.0.0.1 (DNS rebinding) arrives with that name as its Host. Real callers of the app's own local servers are
// programs, not pages: they have no Origin header and ask for 127.0.0.1 or localhost by that name.
const HOST_OK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i;

// req: a Node http request. True only for a caller that is not a web page and asked for this PC by its own name.
function localCallOk(req) {
  const h = req && req.headers ? req.headers : {};
  if (h.origin !== undefined) return false; // a browser sends it on cross-site requests, and on every POST (even "null")
  if (typeof h['sec-fetch-site'] === 'string' && h['sec-fetch-site'] !== 'none') return false; // newer browsers say where the page is from
  return HOST_OK.test(String(h.host || ''));
}

module.exports = { localCallOk };
