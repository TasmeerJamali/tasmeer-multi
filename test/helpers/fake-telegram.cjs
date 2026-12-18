// A stand-in for Telegram's bot API on 127.0.0.1 (Dec 18, 2026): getMe, getUpdates (with offset and a short wait) and
// sendMessage, for one made-up bot token. Tests point the app at it with TM_TELEGRAM_API.
const http = require('node:http');

const TOKEN = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmnopq';

function startFakeTelegram({ token = TOKEN, username = 'tm_test_bot' } = {}) {
  const st = { updates: [], nextId: 100, sent: [], calls: [], fail: {}, waiters: [], blocked: false, webhook: false };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const srv = http.createServer((req, res) => {
    const chunks = []; req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url);
      let body = {}; try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { /* none */ }
      if (!m) { json(res, 404, { ok: false, description: 'Not Found' }); return; }
      st.calls.push({ method: m[2], token: m[1], body });
      if (m[1] !== token) { json(res, 401, { ok: false, error_code: 401, description: 'Unauthorized' }); return; }
      const failed = st.fail[m[2]]; if (failed) { json(res, failed.status, { ok: false, description: failed.description || 'failed', ...(failed.parameters ? { parameters: failed.parameters } : {}) }); return; }
      if (m[2] === 'getMe') { json(res, 200, { ok: true, result: { id: 123456789, is_bot: true, first_name: 'Test bot', username } }); return; }
      if (m[2] === 'sendMessage') {
        if (st.blocked) { json(res, 403, { ok: false, description: 'Forbidden: bot was blocked by the user' }); return; }
        st.sent.push(body); json(res, 200, { ok: true, result: { message_id: st.sent.length } }); return;
      }
      if (m[2] === 'getUpdates') {
        if (st.webhook) { json(res, 409, { ok: false, description: 'Conflict: can\'t use getUpdates method while webhook is active' }); return; }
        const off = Number(body.offset) || 0; st.updates = st.updates.filter((u) => u.update_id >= off);
        const answer = () => json(res, 200, { ok: true, result: st.updates.filter((u) => u.update_id >= off) });
        if (st.updates.length || !body.timeout) { answer(); return; }
        const w = { answer, timer: setTimeout(() => { st.waiters.splice(st.waiters.indexOf(w), 1); answer(); }, Math.min(1500, body.timeout * 1000)) };
        st.waiters.push(w); return;
      }
      json(res, 404, { ok: false, description: 'unknown method' });
    });
  });
  const api = {
    token, st, sent: () => st.sent.map((s) => s.text),
    // a message the person sent to the bot
    say(text, { chat = { id: 4242, type: 'private', first_name: 'Test', last_name: 'Person' } } = {}) {
      st.updates.push({ update_id: st.nextId++, message: { message_id: st.nextId, chat, from: { id: chat.id }, text, date: 1 } });
      for (const w of st.waiters.splice(0)) { clearTimeout(w.timer); w.answer(); }
    },
    start: () => new Promise((resolve) => srv.listen(0, '127.0.0.1', () => { api.url = `http://127.0.0.1:${srv.address().port}`; resolve(api); })),
    close: () => new Promise((r) => { for (const w of st.waiters.splice(0)) clearTimeout(w.timer); srv.closeAllConnections(); srv.close(() => r()); }),
  };
  return api;
}

module.exports = { startFakeTelegram, TOKEN };
