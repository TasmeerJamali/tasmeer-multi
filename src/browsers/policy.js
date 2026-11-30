// What a run may use of the plugged-in browsers (Nov 30, 2026).
// GPT (Codex) chats: true because a real Codex run called the browser tools through the app's MCP server
// (tools/codex-browser-check.cjs, Nov 30, 2026, once the server's tools were pre-approved); false would ship
// browsers for Claude chats only.
const CODEX_BROWSER_TOOLS = true;

// inUse: one of the user's own browsers is plugged in (connected at least once) and switched on.
// chatOn: this chat's globe switch. chromePref: the old global Claude in Chrome switch.
// Once our browsers are in use, Claude runs drop the official Claude in Chrome (--no-chrome): it pairs by
// Claude account and on Nov 25, 2026 drove a browser on another PC, so a chat must never fall back to it.
function runBrowserSetup({ engine, inUse, chatOn, chromePref }) {
  if (engine === 'claude') return inUse ? { chrome: false, tools: !!chatOn } : { chrome: !!chromePref, tools: false };
  if (engine === 'codex') return { chrome: false, tools: !!(inUse && chatOn && CODEX_BROWSER_TOOLS) };
  return { chrome: false, tools: false };
}

module.exports = { CODEX_BROWSER_TOOLS, runBrowserSetup };
