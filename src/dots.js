// Dot: OpenAI's own agent in ChatGPT, one chat per Dot (Dec 11, 2026; Tasmeer: "i already have dot on my plan, can we
// access then from here? if yes then please make sure end to end").
// It talks to ChatGPT the way Codex's own Dot view does (openai/codex, codex-rs/tui/src/dot/transport.rs): with the
// Codex account's own ChatGPT sign-in (its auth.json), read fresh for every call and never written, shown, logged or
// kept. A Dot is one room of messages: yours, and the Dot's, which it sends as its answer or by itself (a check-in).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CHATGPT = 'https://chatgpt.com/backend-api';
const PAGE = 20; // messages per page, as Codex asks for them
const ROOM = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i; // a room id (a UUID, with or without dashes)
// a Dot id as ChatGPT makes it: a UUID, a tilde, 32 hex (Dec 11, 2026); it may go in a URL path, so no slash or dot
const DOT_ID = /^[A-Za-z0-9_~-]{1,160}$/;
let VERSION = '1'; try { VERSION = require('../package.json').version || '1'; } catch { /* a copy without it */ }

// Where ChatGPT is. A stand-in for tests only ever on this PC: the sign-in must never be sent anywhere else.
function base() {
  const b = String(process.env.TM_DOTS_API_BASE || '');
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^?#]*)?$/.test(b) ? b.replace(/\/+$/, '') : CHATGPT;
}

// The ChatGPT sign-in Codex keeps for the account: null for an API-key login or none (no Dots there).
function authOf(home) {
  try {
    const t = JSON.parse(fs.readFileSync(path.join(home, 'auth.json'), 'utf8')).tokens;
    if (!t || typeof t.access_token !== 'string' || !t.access_token) return null;
    return { token: t.access_token, account: typeof t.account_id === 'string' ? t.account_id : '' };
  } catch { return null; }
}

class DotError extends Error { constructor(code, message, status) { super(message); this.code = code; this.status = status || 0; } }
const WORDS = {
  signin: "The ChatGPT sign-in of this Codex account has run out. Codex renews it when it is next used: send one message in a Codex chat on that account, then try again.",
  unavailable: 'This Dot is unavailable.', // Codex's own words for 403, 404 and 410
  busy: 'ChatGPT says too many requests right now. Try again in a minute.',
};

const TIMEOUT_MS = () => { const n = Number(process.env.TM_DOTS_TIMEOUT_MS); return Number.isFinite(n) && n > 0 ? n : 15000; }; // tests set it lower
async function call(home, method, p, body, timeoutMs = TIMEOUT_MS()) {
  for (let attempt = 0; ; attempt += 1) {
    const auth = authOf(home);
    if (!auth) throw new DotError('signin', WORDS.signin);
    const headers = { Authorization: 'Bearer ' + auth.token, 'User-Agent': 'TasmeerMulti/' + VERSION, Accept: 'application/json' };
    if (auth.account) headers['ChatGPT-Account-Id'] = auth.account;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try { res = await fetch(base() + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }); }
    catch (e) { throw new DotError('network', 'Could not reach ChatGPT: ' + (e && e.name === 'TimeoutError' ? 'it did not answer in time.' : String((e && e.cause && e.cause.code) || (e && e.message) || e))); }
    const text = await res.text().catch(() => '');
    // Codex renews the sign-in on its own (the app's usage check runs it every minute): read it again, once
    if (res.status === 401 && attempt === 0) continue;
    if (res.status === 401) throw new DotError('signin', WORDS.signin, 401);
    if (res.status === 403 || res.status === 404 || res.status === 410) throw new DotError('unavailable', WORDS.unavailable, res.status);
    if (res.status === 429) throw new DotError('busy', WORDS.busy, 429);
    if (!res.ok) throw new DotError('http', `ChatGPT answered ${res.status}.`, res.status);
    if (!text) return null;
    try { return JSON.parse(text); } catch { throw new DotError('http', 'ChatGPT sent an answer that could not be read.'); }
  }
}

const clean = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const timeOf = (s) => Date.parse(s || '') || 0;
const itemsOfPage = (r) => (r && Array.isArray(r.items) ? r.items.filter((m) => m && typeof m.id === 'string') : []);
// The cursor for the page before this one, as Codex reads it (its prev_cursor, or a full page's first message).
const olderOf = (r, items) => (r && typeof r.prev_cursor === 'string' && r.prev_cursor) || (items.length === PAGE ? items[0].id : null);

// A page of the room as chat items: yours and the Dot's (as Codex shows them: role "user", from you or the Dot, not
// deleted). A file the Dot sent is named; it opens in ChatGPT.
function itemsOf(messages, who) {
  const out = [];
  for (const m of messages || []) {
    if (!m || m.deleted_at || m.role !== 'user') continue;
    const mine = m.account_user_id === who.viewer;
    if (!mine && m.account_user_id !== who.member) continue;
    const c = m.content && typeof m.content === 'object' ? m.content : {};
    let text = typeof c.text === 'string' ? c.text : '';
    const files = Array.isArray(c.attachments) ? c.attachments.filter(Boolean).length : 0;
    if (files) text = (text ? text + '\n\n' : '') + `(${files} attachment${files === 1 ? '' : 's'}: open it in ChatGPT to see ${files === 1 ? 'it' : 'them'})`;
    if (!text.trim()) continue;
    // each of the Dot's messages stands on its own (a check-in may come hours after the last one): `own`
    out.push(mine ? { role: 'user', text, ts: new Date(timeOf(m.created_at)).toISOString(), id: m.id } : { role: 'assistant', text, ts: new Date(timeOf(m.created_at)).toISOString(), id: m.id, own: true });
  }
  return out;
}

function client(home) {
  const get = (p) => call(home, 'GET', p);
  const post = (p, body) => call(home, 'POST', p, body);
  const roomPath = (room) => { if (!ROOM.test(String(room || ''))) throw new DotError('unavailable', WORDS.unavailable); return '/messaging/rooms/' + room; };
  const page = (room, q) => get(roomPath(room) + '/messages?' + new URLSearchParams({ limit: String(PAGE), ...q }));
  return {
    // Every Dot of this account, the primary first (none being deleted).
    async list() {
      const out = []; const seen = new Set(); let cursor = null;
      for (let i = 0; i < 4; i += 1) {
        const r = await get('/tbo?' + new URLSearchParams({ limit: '25', include_room_preview: 'false', ...(cursor ? { cursor } : {}) }));
        for (const e of itemsOfPage(r)) {
          if (seen.has(e.id) || e.status === 'deleting' || !DOT_ID.test(e.id)) continue;
          seen.add(e.id);
          out.push({ id: e.id, name: clean(e.display_name) || 'Dot', primary: !!e.is_primary, scope: e.scope === 'shared' ? 'shared' : 'personal', paused: !!(e.is_paused || e.is_admin_paused),
            roomId: typeof e.messaging_room_id === 'string' && ROOM.test(e.messaging_room_id) ? e.messaging_room_id : '', created: timeOf(e.created_at) });
        }
        cursor = r && typeof r.cursor === 'string' && r.cursor ? r.cursor : null;
        if (!cursor) break;
      }
      return out.sort((a, b) => Number(b.primary) - Number(a.primary));
    },
    // Each Dot's room: its newest message (who wrote it, a preview) and when you last read the room. ChatGPT gives
    // at most 32 rooms a call (a larger limit is refused with 422, Dec 11, 2026) and the rest by cursor; chats with
    // people come in the same list, so up to 5 pages are read.
    async rooms() {
      const out = new Map(); const all = []; let cursor = null;
      for (let i = 0; i < 5; i += 1) {
        const r = await get('/messaging/rooms?' + new URLSearchParams({ limit: '32', ...(cursor ? { cursor } : {}) }));
        all.push(...itemsOfPage(r));
        cursor = r && typeof r.cursor === 'string' && r.cursor ? r.cursor : null;
        if (!cursor) break;
      }
      for (const x of all) {
        if (typeof x.aeon_id !== 'string' || !x.aeon_id) continue;
        const dotUser = ((Array.isArray(x.members) ? x.members : []).find((m) => m && m.aeon_id === x.aeon_id) || {}).account_user_id;
        const latest = (Array.isArray(x.latest_messages) ? x.latest_messages : []).filter((m) => m && !m.deleted_at).sort((a, b) => timeOf(a.created_at) - timeOf(b.created_at)).pop() || null;
        const at = Math.max(timeOf(x.message_preview && x.message_preview.latest_item_timestamp), latest ? timeOf(latest.created_at) : 0);
        const preview = latest ? String((latest.content && latest.content.text) || latest.preview || '').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
        out.set(x.aeon_id, { roomId: x.id, latestAt: at, latestId: latest ? latest.id : '', fromDot: !!(latest && dotUser && latest.account_user_id === dotUser), preview, readAt: timeOf(x.last_read_at) });
      }
      return out;
    },
    // A Dot's room: who is you and who is the Dot, and its newest page as chat items. A shared Dot's own room with
    // you is asked for first, as Codex does.
    async open(dot) {
      let room = dot.roomId;
      if (!room) {
        if (!DOT_ID.test(String(dot.id || ''))) throw new DotError('unavailable', WORDS.unavailable);
        const r = await post('/messaging/dots/' + encodeURIComponent(dot.id) + '/dm');
        room = r && r.id;
      }
      const p = roomPath(room);
      const [info, first] = await Promise.all([get(p), page(room, {})]);
      if (!info || info.id !== room || info.aeon_id !== dot.id) throw new DotError('unavailable', WORDS.unavailable);
      const members = Array.isArray(info.members) ? info.members : [];
      const viewer = (members.find((m) => m && !m.aeon_id) || {}).account_user_id;
      const member = (members.find((m) => m && m.aeon_id === dot.id) || {}).account_user_id;
      if (!viewer || !member) throw new DotError('unavailable', WORDS.unavailable);
      const who = { viewer, member }; const msgs = itemsOfPage(first);
      const last = msgs[msgs.length - 1];
      return { room, who, items: itemsOf(msgs, who), more: olderOf(first, msgs), lastId: last ? last.id : '', lastAt: last ? timeOf(last.created_at) : 0, readAt: timeOf(info.last_read_at) };
    },
    async older(room, cursor, who) {
      const r = await page(room, { before: String(cursor) }); const msgs = itemsOfPage(r);
      return { items: itemsOf(msgs, who), more: olderOf(r, msgs) };
    },
    // Everything after a message, oldest first (page after page).
    async after(room, id) {
      const out = []; let from = String(id || '');
      for (let i = 0; i < 25; i += 1) {
        const msgs = itemsOfPage(await page(room, { after: from }));
        out.push(...msgs);
        if (msgs.length < PAGE) break;
        from = msgs[msgs.length - 1].id;
      }
      return out;
    },
    // A message to the Dot. One new id is both its request id and its idempotency id (a repeat never sends twice);
    // the answer must be that message, or it is looked for in the newest page (as Codex does).
    async send(room, text) {
      const id = crypto.randomUUID();
      const p = roomPath(room) + '/messages';
      let error = null;
      try {
        const m = await post(p, { content: { text: String(text), attachments: [] }, request_id: id, idempotency_token: id });
        if (m && m.request_id === id) return m;
        error = new DotError('http', 'ChatGPT did not confirm the message.');
      } catch (e) { error = e; }
      try { const found = itemsOfPage(await page(room, {})).find((m) => m.request_id === id); if (found) return found; } catch { /* the first error says it */ }
      throw error;
    },
    // The room read up to this moment, in ChatGPT too (as Codex marks it when you look at it).
    async markRead(room, at) { await post(roomPath(room) + '/read', { last_read_at: new Date(at).toISOString() }); },
  };
}

// One message to a Dot, and its answer. The message goes at once; the Dot's messages after it are the answer. A Dot
// answers when it decides to, in one message or several, or not at all: this ends after it has been quiet for
// `quietMs` since its last message, or stops waiting after `waitMs` with nothing (its answer still shows when it comes).
// Events: { kind: 'sent', id, at }, { kind: 'text', text, id } for each Dot message, { kind: 'done', error?, noReply? }.
function run({ client: c, room, who, prompt, pollMs = 2500, quietMs = 8000, waitMs = 5 * 60 * 1000 }, on) {
  let ended = false; let timer = null;
  const end = (ev) => { if (ended) return; ended = true; clearTimeout(timer); on({ kind: 'done', ...ev }); };
  (async () => {
    let sent;
    try { sent = await c.send(room, prompt); } catch (e) { end({ error: e.message, code: e.code }); return; }
    if (ended) return;
    on({ kind: 'sent', id: sent.id, at: timeOf(sent.created_at) });
    const t0 = Date.now(); let last = sent.id; let heard = 0; let fails = 0;
    const tick = async () => {
      if (ended) return;
      try {
        const msgs = await c.after(room, last); fails = 0;
        if (ended) return;
        if (msgs.length) last = msgs[msgs.length - 1].id;
        for (const it of itemsOf(msgs, who)) if (it.role === 'assistant') { heard = Date.now(); on({ kind: 'text', text: it.text, id: it.id }); }
      } catch (e) { fails += 1; if (fails >= 5 || e.code === 'unavailable' || e.code === 'signin') { end({ error: e.message, code: e.code }); return; } }
      if (heard && Date.now() - heard >= quietMs) return end({});
      if (!heard && Date.now() - t0 >= waitMs) return end({ noReply: true });
      timer = setTimeout(tick, pollMs);
    };
    timer = setTimeout(tick, pollMs);
  })();
  return { stop() { end({ error: 'Stopped.' }); }, alive: () => !ended };
}

module.exports = { base, authOf, client, itemsOf, run, DotError, ROOM, DOT_ID, PAGE, WORDS };
