// usage: node unpack-child.cjs <packed file> <where to>     unpacks a chat Codex has packed (zstd; src/packed.js). Exit code 3: this Node cannot.
const fs = require('fs'); const zlib = require('zlib'); const { pipeline } = require('stream');
const [from, to] = process.argv.slice(2); if (!zlib.createZstdDecompress) process.exit(3);
const part = `${to}.part-${process.pid}`;
pipeline(fs.createReadStream(from), zlib.createZstdDecompress(), fs.createWriteStream(part), (e) => {
  if (e) { try { fs.rmSync(part, { force: true }); } catch { /* the next tidy */ } process.stderr.write(String(e.message || e)); process.exit(1); }
  fs.renameSync(part, to);
});
