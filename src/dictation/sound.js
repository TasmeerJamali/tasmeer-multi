// Sound on its way to the listening process (Dec 30, 2026): 16-bit numbers as text. That process may run under another version of Node than the
// app, and only plain text is read the same way by all of them. 60 ms are 2.5 KB. No file, no net: from one process of this app to the other.
function pack(sound) { const b = Buffer.allocUnsafe(sound.length * 2); for (let i = 0; i < sound.length; i += 1) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sound[i])) * 32767), i * 2); return b.toString('base64'); }
function unpack(text) { const b = Buffer.from(String(text || ''), 'base64'); const o = new Float32Array(b.length >> 1); for (let i = 0; i < o.length; i += 1) o[i] = b.readInt16LE(i * 2) / 32767; return o; }
module.exports = { pack, unpack };
