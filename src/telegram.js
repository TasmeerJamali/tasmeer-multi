// Telegram notifications, notify only (Dec 18, 2026). The person makes a bot with BotFather and pastes its token here.
// - The token is checked with getMe, then kept in telegram.json in the data folder (owner only), like an API-key
//   account's key: it is never shown again, never sent to the window or the phone, and left out of exports.
// - Linking: the app shows a code and says "Send /start <code> to your bot". It reads getUpdates until that exact
//   message arrives from a private chat; that chat (and only that one) is the one that gets messages. Nothing else the
//   bot is sent is ever read, kept or answered; after linking it stops reading.
// - Where Telegram is: api.telegram.org. TM_TELEGRAM_API replaces it only for a stand-in on this PC (like
//   TM_DOTS_API_BASE in src/dots.js), because the token is part of every address and must never go anywhere else.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TELEGRAM = 'https://api.telegram.org';
const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_MS = 10 * 60e3;

function base() {
  const b = String(process.env.TM_TELEGRAM_API || '');
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^?#]*)?$/.test(b) ? b.replace(/\/+$/, '') : TELEGRAM;
}
const envNum = (name, dflt) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : dflt; }; // test runs only

function writePrivate(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch { /* Windows */ }
  fs.renameSync(tmp, file);
}
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

class TgError extends Error { constructor(code, message, extra) { super(message); this.code = code; Object.assign(this, extra || {}); } }

function createTelegram({ dataDir, log = () => {}, onChange = () => {}, now = Date.now }) {
  const file = path.join(dataDir, 'telegram.json');
  let saved = readJson(file, null); // { token, bot: { id, username }, chat: { id, name }, linkedAt }
  if (!saved || typeof saved.token !== 'string' || !TOKEN_RE.test(saved.token)) saved = null;
  let code = null; let codeExpires = 0; let polling = false; let pollTimer = null; let offset = 0; let error = ''; let gen = 0;

  // whatever the person or the network could make an error say, with the token taken out of it
  const clean = (s) => { let t = String(s || ''); if (saved) t = t.split(saved.token).join('...'); return t.replace(/bot\d{5,15}:[A-Za-z0-9_-]{20,}/g, 'bot...').slice(0, 200); };

  async function api(token, method, params = {}, timeoutMs = 15000) {
    let res;
    try {
      res = await fetch(`${base()}/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    } catch (e) { throw new TgError('network', 'Could not reach Telegram: ' + (e && e.name === 'TimeoutError' ? 'it did not answer in time.' : 'no connection.')); }
    let j = null; try { j = await res.json(); } catch { /* not JSON */ }
    if (j && j.ok) return j.result;
    const status = res.status; const desc = String((j && j.description) || '');
    if (status === 401) throw new TgError('token', 'Telegram does not know this token. Copy it again from BotFather.');
    if (status === 429) throw new TgError('rate', 'Telegram asks to slow down.', { retryAfter: Number(j && j.parameters && j.parameters.retry_after) || 5 });
    if (status === 403) throw new TgError('blocked', 'The bot cannot message you. Open the chat with the bot in Telegram and press Start, or unblock it.');
    if (status === 409) throw new TgError('conflict', 'This bot has a webhook set or is read by another program. Remove that, then try again.');
    if (status === 400 && /chat not found/i.test(desc)) throw new TgError('blocked', 'The bot cannot find your chat. Link it again.');
    throw new TgError('http', 'Telegram answered ' + status + '.');
  }

  function status() {
    if (!saved) return { state: 'off', error };
    const bot = saved.bot && saved.bot.username ? '@' + saved.bot.username : 'your bot';
    if (saved.chat) return { state: 'linked', bot, chat: saved.chat.name || 'your chat', linkedAt: saved.linkedAt || 0, error };
    if (code && now() < codeExpires) return { state: 'waiting', bot, code, command: '/start ' + code, expiresAt: codeExpires, error };
    return { state: code ? 'expired' : 'token', bot, error };
  }
  const changed = () => { try { onChange(status()); } catch { /* the listener's own problem */ } };

  // the token: checked with getMe first; nothing is kept when it fails
  async function setToken(token) {
    const t = String(token || '').trim();
    if (!TOKEN_RE.test(t)) { error = ''; return { error: 'That does not look like a bot token. It looks like 123456789:ABC... and BotFather sends it when you make the bot.' }; }
    let me;
    try { me = await api(t, 'getMe'); } catch (e) { return { error: e.code === 'token' || e.code === 'network' ? e.message : 'Telegram would not accept this token: ' + e.message }; }
    stopPolling();
    saved = { token: t, bot: { id: me.id, username: String(me.username || '').slice(0, 64) } };
    writePrivate(file, saved); error = '';
    return startLink();
  }

  function startLink() {
    if (!saved) return { error: 'Paste the bot token first.' };
    if (saved.chat) { delete saved.chat; delete saved.linkedAt; writePrivate(file, saved); }
    let raw = ''; for (const b of crypto.randomBytes(8)) raw += CODE_CHARS[b % CODE_CHARS.length];
    code = raw; codeExpires = now() + CODE_MS; error = ''; offset = 0;
    startPolling(); changed();
    return status();
  }

  // Which update is "the" message: a private chat, the text exactly "/start <code>" (the bot's @name may follow /start)
  function matches(u) {
    if (!code || now() >= codeExpires) return false; // a code that ran out links nothing, even from a read already under way
    const m = u && u.message; if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') return false;
    const t = m.text.trim().split(/\s+/);
    return t.length === 2 && /^\/start(@\w+)?$/.test(t[0]) && t[1] === code;
  }
  function startPolling() {
    if (polling) return;
    polling = true; const mine = ++gen;
    const loop = async () => {
      if (mine !== gen || !saved || saved.chat) { polling = false; return; }
      if (!code || now() >= codeExpires) { polling = false; changed(); return; }
      let ups = [];
      try { ups = await api(saved.token, 'getUpdates', { offset, timeout: envNum('TM_TELEGRAM_POLL_S', 20), allowed_updates: ['message'] }, (envNum('TM_TELEGRAM_POLL_S', 20) + 10) * 1000); }
      catch (e) {
        if (mine !== gen) return;
        error = clean(e.message); changed();
        if (e.code === 'token' || e.code === 'conflict') { polling = false; return; } // waiting would not help
        pollTimer = setTimeout(loop, envNum('TM_TELEGRAM_RETRY_MS', 3000)); return;
      }
      if (mine !== gen) return;
      if (error) { error = ''; changed(); }
      for (const u of ups) offset = Math.max(offset, Number(u.update_id) + 1);
      const hit = ups.find(matches);
      if (hit) {
        const c = hit.message.chat; const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || 'your chat';
        saved.chat = { id: c.id, name: String(name).slice(0, 60) }; saved.linkedAt = now(); writePrivate(file, saved);
        code = null; polling = false; gen += 1; error = '';
        // the update is marked as read so Telegram does not keep it, then the person gets told it worked
        api(saved.token, 'getUpdates', { offset, timeout: 0 }, 5000).catch(() => {});
        send('Linked. I will message you here when a chat finishes while you are away, needs your answer, or hits a usage limit.').catch(() => {});
        changed(); return;
      }
      pollTimer = setTimeout(loop, 0);
    };
    loop();
  }
  function stopPolling() { gen += 1; polling = false; clearTimeout(pollTimer); code = null; }

  function unlink() { // forget the chat, keep the bot: "Link again" makes a new code
    if (!saved) return status();
    stopPolling(); delete saved.chat; delete saved.linkedAt; writePrivate(file, saved); error = ''; changed(); return status();
  }
  function forget() { stopPolling(); saved = null; try { fs.unlinkSync(file); } catch { /* none */ } error = ''; changed(); return status(); }

  // one message to the linked chat. Plain text (no parse mode), so a chat title can never break or format it.
  async function send(text) {
    if (!saved || !saved.chat) return { error: 'Telegram is not linked.' };
    try { await api(saved.token, 'sendMessage', { chat_id: saved.chat.id, text: String(text).slice(0, 3500), disable_web_page_preview: true }); return { ok: true }; }
    catch (e) {
      if (e.code === 'token' || e.code === 'blocked') { error = clean(e.message); changed(); }
      return { error: clean(e.message), code: e.code, retryAfter: e.retryAfter };
    }
  }

  // read again from the file after a restart: a link in progress does not survive it (the code was only in memory)
  return { status, setToken, startLink, unlink, forget, send, linked: () => !!(saved && saved.chat), has: () => !!saved, stop: stopPolling, file };
}

module.exports = { createTelegram, TOKEN_RE };
