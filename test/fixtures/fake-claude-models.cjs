// A stand-in for Claude Code answering the `initialize` request of its stream-json mode with the models a login can use
// (shaped like the real answer of 2.1.354, Dec 22, 2026; the account in it is made up). Used through TM_MODELS_EXE.
// TM_FAKE_MODELS=none: ends without an answer, as a CLI that does not know the request would. TM_FAKE_MODELS=short-first: the
// first answer is the short list built into Claude Code, as when its sign-in just ran out (the file TM_FAKE_MODELS_ASKED counts).
let buf = '';
process.stdin.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(line); } catch { continue; }
    if (m.type !== 'control_request' || !m.request || m.request.subtype !== 'initialize') { process.stderr.write('unexpected: ' + line + '\n'); process.exit(3); }
    if (process.env.TM_FAKE_MODELS === 'none') process.exit(1);
    const models = [
      { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Opus 5.6 \u00b7 For complex work and everyday tasks', supportsEffort: true },
      { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', description: 'For complex work and everyday tasks', supportsEffort: true },
      { value: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'For complex work and everyday tasks', supportsEffort: true },
      { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet 5.6', description: 'Most efficient for simpler tasks', supportsEffort: true },
      { value: 'claude-sonnet-4-6', resolvedModel: 'claude-sonnet-4-6', displayName: 'Sonnet 4.6', description: 'Most efficient for simpler tasks', overflow: true, supportsEffort: true },
    ];
    const asked = process.env.TM_FAKE_MODELS_ASKED; if (asked) require('fs').appendFileSync(asked, 'x');
    if (process.env.TM_FAKE_MODELS === 'short-first' && require('fs').readFileSync(asked, 'utf8').length === 1) {
      models.splice(0, models.length, { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Use the default model (currently Opus 5.6) \u00b7 $4/$20 per Mtok' },
        { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus', description: 'Opus 5.6 \u00b7 For complex work and everyday tasks \u00b7 $4/$20 per Mtok' }, { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet', description: 'Sonnet 5.6 \u00b7 Most efficient for simpler tasks \u00b7 $2/$10 per Mtok' });
    }
    process.stdout.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { commands: [], models, account: { email: 'someone@example.com' }, claude_code_version: '2.1.354' } } }) + '\n');
  }
});
process.stdin.on('end', () => process.exit(0));
