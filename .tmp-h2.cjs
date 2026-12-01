const fs = require('fs'); const p = 'src/history.js'; let s = fs.readFileSync(p, 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing ' + a.slice(0, 50)); s = s.replace(a, () => b); };
(()=>{const L=s.split("
");const i=L.findIndex(l=>l.includes("// a helper agent Claude started"));L.splice(i,5,...NEW.split("
"));s=L.join("
");})();
rep(`function normalize(engine, e) {`, `// What came back for an Agent or SendMessage call: Claude Code saves it as a tool result with toolUseResult
// { status: 'async_launched' | 'completed', agentId, ... } (is_error when the call did not start). Kept as a
// role 'model' item, which the message list skips, so src/agents.js can pair it with its call by id.
function agentResults(content, tur, ts) {
  if (!Array.isArray(content)) return [];
  const blocks = content.filter((x) => x && x.type === 'tool_result' && x.tool_use_id); const o = tur && typeof tur === 'object' && !Array.isArray(tur) ? tur : null; const out = [];
  for (const x of blocks) {
    const error = !!x.is_error; const text = resultText(x);
    const agentId = (blocks.length === 1 && o && typeof o.agentId === 'string' ? o.agentId : '') || (/(?:^|\n)agentId:\s*([\w-]{4,64})/.exec(text) || [])[1] || '';
    const status = blocks.length === 1 && o && typeof o.status === 'string' ? o.status : '';
    if (error || agentId || status) out.push({ role: 'model', agentResult: { toolUseId: String(x.tool_use_id), status, agentId, error }, ts });
  }
  return out;
}
function normalize(engine, e) {`);
rep(`      const ans = answeredItem(c, ts); if (ans) { out.push(ans); return out; }`, `      const ans = answeredItem(c, ts); if (ans) { out.push(ans); return out; }
      const ar = agentResults(c, e.toolUseResult, ts); if (ar.length) { out.push(...ar); return out; }`);
if (crlf) s = s.replace(/\n/g, '\r\n'); fs.writeFileSync(p, s);
