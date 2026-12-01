// browser_batch (Dec 2, 2026): a list of browser steps in one call, so a chat does not spend a model turn per
// action. Each step goes through the same runTool path as a single call (checks, pointer, tab memory, read: true,
// upload file checks); the batch stops at the first failure. Which tools a step may be comes from the schema.
const { BROWSER_TOOLS } = require('./schema.js');

const MAX_STEPS = 25;
const BUDGET_MS = 120000;
const NEVER = new Set(['browser_list', 'browser_batch']);
const STEP_TOOLS = new Set(BROWSER_TOOLS.map((t) => t.name).filter((n) => !NEVER.has(n)));
const WHOLE = new Set(['browser_read', 'browser_find', 'browser_screenshot']); // a last step of these is shown whole
// the browser_ prefix is optional: "click" and "browser_click" are the same step
const nameOf = (t) => (typeof t === 'string' ? (t.startsWith('browser_') ? t : 'browser_' + t) : '');
const firstLine = (s) => String(s || '').split('\n')[0];

// run: the single-call function (runTool), passed in so this file does not need tools.js
async function runBatch(c, args, run) {
  const steps = args && args.steps;
  if (!Array.isArray(steps) || !steps.length) return { error: 'Give the steps to run ("steps": a list of { tool, args }).' };
  if (steps.some((s) => s && NEVER.has(nameOf(s.tool)))) return { error: 'browser_batch cannot run browser_list or another browser_batch.' };
  if (steps.length > MAX_STEPS) return { error: `A batch takes at most ${MAX_STEPS} steps.` };
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (!s || !STEP_TOOLS.has(nameOf(s.tool))) return { error: `Step ${i + 1}: "${s && s.tool}" is not a browser tool.` };
  }
  const now = c.now || Date.now;
  const start = now();
  const n = steps.length;
  const lines = []; const images = [];
  let last = null;
  for (let i = 0; i < n; i++) {
    const s = steps[i];
    const stepArgs = { ...(args.browser !== undefined ? { browser: args.browser } : {}), ...(s.args && typeof s.args === 'object' ? s.args : {}) };
    last = await run(c, nameOf(s.tool), stepArgs);
    if (last.error) {
      const rest = n - (i + 1);
      const skipped = rest === 0 ? '' : rest === 1 ? ` Step ${n} was not run.` : ` Steps ${i + 2}-${n} were not run.`;
      return { error: [...lines, `Step ${i + 1} (${nameOf(s.tool)}) failed: ${String(last.error).replace(/\.$/, '')}.${skipped}`].join('\n'), ...(images.length ? { images } : {}) };
    }
    lines.push(`${i + 1}. ${firstLine(last.text)}`);
    if (last.image) images.push(last.image);
    if (Array.isArray(last.images)) images.push(...last.images);
    // the time the user took to answer a site ask (c.pausedMs) does not count
    if (i < n - 1 && now() - start - (c.pausedMs || 0) > BUDGET_MS) return { error: [...lines, `The batch ran out of time after step ${i + 1} (120 s in all).`].join('\n'), ...(images.length ? { images } : {}) };
  }
  const whole = WHOLE.has(nameOf(steps[n - 1].tool)) && String(last.text).includes('\n') ? '\n\n' + last.text : '';
  return { text: lines.join('\n') + whole, ...(images.length ? { images } : {}) };
}

module.exports = { runBatch, MAX_STEPS, BUDGET_MS };
