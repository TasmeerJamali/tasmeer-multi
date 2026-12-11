// A stand-in for ChatGPT's Dot service, for tests (Dec 11, 2026). It answers the calls Codex's own Dot view makes
// (openai/codex codex-rs/tui/src/dot/transport.rs), with the shapes ChatGPT answered on Dec 11, 2026, on 127.0.0.1 only.
// Every request is recorded, so a test can check what was sent and with which sign-in.
const http = require('http');

const ROOM = '0123456789abcdef0123456789abcdef';
const SHARED_ROOM = 'fedcba9876543210fedcba9876543210';
const ME = 'user-me-1'; const DOT_USER = 'user-dot-1'; const SHARED_USER = 'user-dot-2'; const OTHER = 'user-other-9';

function createFakeDots(opts = {}) {
  let n = 0; let clock = Date.parse(opts.start || '2026-12-10T08:00:00Z');
  const at = () => { clock += 60000; return new Date(clock).toISOString(); };
  const msg = (room, from, text, extra = {}) => {
    n += 1;
    const m = { id: 'm' + String(n).padStart(4, '0'), created_at: at(), updated_at: null, role: 'user', account_user_id: from, content: { text, attachments: [] }, message_metadata: { turn_trigger: from === ME ? null : 'chatgpt_messaging' }, reactions: {}, reply_to: null, deleted_at: null, request_id: null, preview: String(text).slice(0, 100), ...extra };
    state.rooms[room].messages.push(m); return m;
  };
  const state = {
    token: opts.token || 'tok-good', account: opts.account || 'acct-1',
    dots: [
      { id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', display_name: 'TAS', is_primary: true, scope: 'personal', status: 'active', is_paused: false, messaging_room_id: ROOM, created_at: '2026-12-01T10:00:00Z' },
      { id: '0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b', display_name: 'Team Dot', is_primary: false, scope: 'shared', status: 'active', is_paused: false, messaging_room_id: null, created_at: '2026-12-02T10:00:00Z' },
      { id: 'dot_gone_3', display_name: 'Old', is_primary: false, scope: 'personal', status: 'deleting', messaging_room_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', created_at: '2026-11-01T10:00:00Z' },
    ],
    rooms: {
      [ROOM]: { id: ROOM, aeon_id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', members: [{ account_user_id: ME, aeon_id: null }, { account_user_id: DOT_USER, aeon_id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b' }], last_read_at: null, messages: [] },
      [SHARED_ROOM]: { id: SHARED_ROOM, aeon_id: '0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b', members: [{ account_user_id: ME, aeon_id: null }, { account_user_id: SHARED_USER, aeon_id: '0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b' }], last_read_at: null, messages: [] },
    },
    otherRooms: [], // rooms that are not a Dot's (chats with people), listed before the Dots' rooms
    requests: [],
    fail: [], // { method, path (RegExp), status, times }: the next matching requests answer with that status
    reply: null, // (text, room) => [{ text, delayMs }]: what the Dot answers to a message sent to it
    sendAnswer: null, // 'other': the send answers with a message that is not the one sent (Codex then looks in the newest page)
    page: 20,
    msg, at,
  };
  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  const lastOf = (r) => r.messages.filter((m) => !m.deleted_at).slice(-1);
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const p = u.pathname.replace(/^\/backend-api/, '');
      let parsed = null; try { parsed = body ? JSON.parse(body) : null; } catch { parsed = 'bad'; }
      state.requests.push({ method: req.method, path: p, query: Object.fromEntries(u.searchParams), headers: req.headers, body: parsed, url: req.url });
      const f = state.fail.find((x) => x.method === req.method && x.path.test(p) && x.times > 0);
      if (f && f.slowMs) { f.times -= 1; setTimeout(() => { if (!res.writableEnded) json(res, 200, { items: [], cursor: null }); }, f.slowMs); return undefined; } // too slow: the caller gives up first
      if (f) { f.times -= 1; return json(res, f.status, { detail: 'stand-in failure' }); }
      if (req.headers.authorization !== 'Bearer ' + state.token || req.headers['chatgpt-account-id'] !== state.account) return json(res, 401, { detail: 'Unauthorized' });
      let m;
      if (req.method === 'GET' && p === '/tbo') return json(res, 200, { items: state.dots, cursor: null });
      if (req.method === 'GET' && p === '/messaging/rooms') {
        // ChatGPT's own rule (Dec 11, 2026): limit at most 32, else 422 with this detail; more rooms come by cursor
        const limit = Number(u.searchParams.get('limit') || 20);
        if (limit > 32) return json(res, 422, { detail: [{ type: 'less_than_equal', loc: ['query', 'limit'], msg: 'Input should be less than or equal to 32', ctx: { le: 32 } }] });
        const dotRooms = Object.values(state.rooms).filter((r) => r.messages.length || r.aeon_id === 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b').map((r) => ({ id: r.id, aeon_id: r.aeon_id, type: 'DM', members: r.members, last_read_at: r.last_read_at, latest_messages: lastOf(r), message_preview: { latest_item_timestamp: lastOf(r)[0] ? lastOf(r)[0].created_at : null, preview: null } }));
        const all = [...state.otherRooms, ...dotRooms]; const start = Number(u.searchParams.get('cursor') || 0);
        return json(res, 200, { items: all.slice(start, start + limit), cursor: start + limit < all.length ? String(start + limit) : null });
      }
      if (req.method === 'POST' && (m = p.match(/^\/messaging\/dots\/([^/]+)\/dm$/))) {
        const r = Object.values(state.rooms).find((x) => x.aeon_id === decodeURIComponent(m[1]));
        return r ? json(res, 200, { id: r.id }) : json(res, 404, { detail: 'no dot' });
      }
      if ((m = p.match(/^\/messaging\/rooms\/([^/]+)(\/.*)?$/))) {
        const r = state.rooms[m[1]]; const rest = m[2] || '';
        if (!r) return json(res, 404, { detail: 'no room' });
        if (req.method === 'GET' && !rest) return json(res, 200, { id: r.id, aeon_id: r.aeon_id, members: r.members, last_read_at: r.last_read_at, read_receipts: [] });
        if (req.method === 'GET' && rest === '/messages') {
          const limit = Math.min(Number(u.searchParams.get('limit')) || 20, 50);
          const all = r.messages; let items; let prev = null;
          if (u.searchParams.get('after')) { const i = all.findIndex((x) => x.id === u.searchParams.get('after')); items = all.slice(i + 1, i + 1 + limit); }
          else {
            const before = u.searchParams.get('before'); const end = before ? all.findIndex((x) => x.id === before) : all.length;
            items = all.slice(Math.max(0, end - limit), end); prev = end - limit > 0 ? items[0].id : null;
          }
          return json(res, 200, { items, prev_cursor: prev, next_cursor: null });
        }
        if (req.method === 'POST' && rest === '/messages') {
          if (!parsed || parsed === 'bad' || !parsed.content || typeof parsed.content.text !== 'string') return json(res, 400, { detail: 'bad body' });
          const sent = msg(r.id, ME, parsed.content.text, { request_id: parsed.request_id });
          for (const x of (state.reply ? state.reply(parsed.content.text, r.id) : [])) setTimeout(() => msg(r.id, r.members.find((y) => y.aeon_id).account_user_id, x.text), x.delayMs || 0);
          return json(res, 200, state.sendAnswer === 'other' ? { ...sent, id: 'other', request_id: 'not-mine' } : sent);
        }
        if (req.method === 'POST' && rest === '/read') { r.last_read_at = parsed && parsed.last_read_at; return json(res, 200, {}); }
      }
      return json(res, 404, { detail: 'unknown ' + req.method + ' ' + p });
    });
  });
  return {
    state, server,
    listen: () => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}/backend-api`))),
    close: () => new Promise((resolve) => { server.closeAllConnections && server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

module.exports = { createFakeDots, ROOM, SHARED_ROOM, ME, DOT_USER, SHARED_USER, OTHER };
