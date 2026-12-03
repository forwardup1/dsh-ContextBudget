import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const runtime = process.env.CONTEXTBUDGET_TEST_RUNTIME;
const { Session } = await import(runtime ? pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-session/lib/index.js')).href : '../../deepseek-harness/packages/core/session/lib/index.js');
const { createToolResultMessage, createUserMessage } = await import(runtime ? pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-llm/lib/index.js')).href : '../../deepseek-harness/packages/llm/llm/lib/index.js');
import { createBridge } from '../src/harness-bridge.mjs';
import { plan, commitPlan, undoPlan } from '../src/core.mjs';
import { apply } from '../src/plugin.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function fixture() {
  const s = Session.create('cb-integration');
  s.append('user/message', createUserMessage({ content: [{ type: 'text', text: 'Keep the public API stable.' }], source: { kind: 'user' } }), { surfaceOp: 'append' });
  const raw = 'FAILED test_newline: field must be quoted\n' + 'PASSED test_export\n'.repeat(200);
  s.append('tool/result', { turn: 1, step: 1, message: createToolResultMessage({ content: [{ type: 'text', text: raw }], callId: 'test-call', isError: false }) }, { surfaceOp: 'append' });
  const ctx = { sessions: { get: id => id === s.id ? s : undefined, list: () => [s] }, agents: { turnBoundaryOf: () => ({ openTurnStartSeq: null }) } };
  return { s, raw, ctx, bridge: createBridge(ctx) };
}
test('real Harness Session changes derived messages while preserving sources and restores exactly', () => {
  const { s, raw, bridge } = fixture();
  let state = bridge.read(s.id), id = state.blocks.find(b => !b.protected).id;
  assert.equal(state.blocks[0].protected, true);
  const originalSeq = state.blocks.find(b => b.id === id).surfaceSeq;
  const next = commitPlan(state, plan(state, { type: 'compress', id, summary: 'CSV embedded-newline test fails. Keep field quoted.' }));
  state = bridge.apply(state, next);
  assert.match(bridge.projectMessages(s.id, s.deriveMessages(), state).at(-1).content[0].text, /ContextBudget/);
  assert.equal(s.eventAt(originalSeq).data.message.content[0].text, raw);
  assert.equal(s.deriveMessages().at(-1).source.callId, 'test-call');
  state = bridge.read(s.id, state);
  assert.equal(state.blocks.find(b => b.id === id).raw, raw);
  const restored = bridge.apply(state, undoPlan(state));
  assert.equal(s.deriveMessages().at(-1).content[0].text, raw);
  assert.equal(restored.sessionSeq, s.seq);
  const replay = Session.create('cb-replay', s.snapshotEvents());
  assert.equal(replay.deriveMessages().at(-1).content[0].text, raw);
});
test('live adapter refuses active turns and stale previews', () => {
  const { s, bridge, ctx } = fixture();
  const before = bridge.read(s.id), id = before.blocks[1].id;
  const next = commitPlan(before, plan(before, { type: 'archive', id }));
  ctx.agents.turnBoundaryOf = () => ({ openTurnStartSeq: 1 });
  assert.throws(() => bridge.apply(before, next), /正在运行/);
  ctx.agents.turnBoundaryOf = () => ({ openTurnStartSeq: null });
  s.append('user/message', createUserMessage({ content: [{ type: 'text', text: 'new input' }], source: { kind: 'user' } }), { surfaceOp: 'append' });
  assert.throws(() => bridge.apply(before, next), /已变化/);
});
test('plugin starts, exposes live session and delegates model stream hook', async () => {
  const { ctx, s } = fixture();
  const disposers = [], listeners = new Map();
  ctx.effect = f => disposers.push(f()); ctx.on = (name, f) => listeners.set(name, f);
  await apply(ctx, { port: 14319, dataDir: mkdtempSync(join(tmpdir(), 'cb-plugin-')) });
  try {
    const sessions = await (await fetch('http://127.0.0.1:14319/api/sessions')).json();
    assert.ok(sessions.sessions.some(x => x.id === s.id));
    let delegated = false;
    listeners.get('llm/stream')({ sessionId: s.id, messages: s.deriveMessages() }, () => { delegated = true; });
    assert.equal(delegated, true);
    const state = await (await fetch('http://127.0.0.1:14319/api/state?id=' + s.id)).json();
    assert.equal(state.requests[0].kind, 'observed');
  } finally { for (const dispose of disposers) dispose(); }
});
