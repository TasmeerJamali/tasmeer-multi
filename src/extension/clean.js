// The secret cleaner (Dec 2, 2026): everything a chat reads from a page's console, requests (and, later, JavaScript
// answers) goes through here first, so a token that a page logs or puts in an address never reaches a chat.
// Loaded by background.js with importScripts, and by the tests with require. Never sent anywhere: it only hides.
const CLEAN_HIDDEN = '[hidden]';
const CLEAN_QUERY_NAME = '(?:[\\w.-]*[_.-])?(?:token|key|secret|password|passwd|auth|code|sig|signature)'; // token, access_token, api-key ...
const CLEAN_QUERY_VALUE = new RegExp(`([?&#])(${CLEAN_QUERY_NAME})=([^&#\\s"'<>]*)`, 'gi');
const CLEAN_USER_INFO = /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@"'?#]+@/gi;
const CLEAN_PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;
const CLEAN_BEARER = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi;
const CLEAN_JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
const CLEAN_KEYS = [
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g, // sk-... style keys
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g, // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, // Slack tokens
  /\bAKIA[0-9A-Z]{16}\b/g, // AWS access key ids
  /\bAIza[A-Za-z0-9_-]{30,}/g, // Google API keys
];
const CLEAN_AFTER_WORD = /\b([\w-]*(?:token|secret|password|passwd|api[_-]?key|apikey|authorization|auth|key))(["']?\s*[:=]\s*["']?)[A-Za-z0-9._~+/=-]{16,}/gi; // a long token after a key-like word
const cleanEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function cleanUrlParts(text) {
  return text.replace(CLEAN_USER_INFO, `$1${CLEAN_HIDDEN}@`).replace(CLEAN_QUERY_VALUE, `$1$2=${CLEAN_HIDDEN}`);
}
function cleanShapes(text) {
  let out = text.replace(CLEAN_PRIVATE_KEY, CLEAN_HIDDEN).replace(CLEAN_BEARER, `$1${CLEAN_HIDDEN}`).replace(CLEAN_JWT, CLEAN_HIDDEN);
  for (const re of CLEAN_KEYS) out = out.replace(re, CLEAN_HIDDEN);
  return out.replace(CLEAN_AFTER_WORD, `$1$2${CLEAN_HIDDEN}`);
}

// Text with anything secret-looking replaced by [hidden], and every given secret value (the page's own password,
// one-time code and card boxes; values shorter than 3 characters are left alone: they would hide ordinary text).
function cleanText(text, secrets = []) {
  let out = String(text == null ? '' : text);
  const values = [...new Set((secrets || []).filter((s) => typeof s === 'string' && s.length >= 3))].sort((a, b) => b.length - a.length);
  for (const v of values) out = out.replace(new RegExp(cleanEscape(v), 'g'), CLEAN_HIDDEN);
  return cleanShapes(cleanUrlParts(out));
}
// An address with the values of token, key, secret, password, auth, code and sig (and names ending in them, like
// access_token) hidden, also in the part after #; a user:password@ part too.
function cleanUrl(url) {
  return cleanShapes(cleanUrlParts(String(url == null ? '' : url)));
}

if (typeof module !== 'undefined') module.exports = { cleanText, cleanUrl };
