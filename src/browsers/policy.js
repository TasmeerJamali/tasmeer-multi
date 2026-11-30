// What a run may use of the plugged-in browsers (Nov 30, 2026).
// GPT (Codex) chats: true when a real Codex run called the browser tools through the app's MCP server
// (tools/codex-browser-check.cjs, checked during the build); false would ship browsers for Claude chats only.
const CODEX_BROWSER_TOOLS = true;

module.exports = { CODEX_BROWSER_TOOLS };
