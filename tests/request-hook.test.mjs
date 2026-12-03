import test from 'node:test';
import assert from 'node:assert/strict';
import { requestHook } from '../src/request-hook.mjs';
test('frozen request is projected without mutation or recursive dispatch', () => {
  const original = Object.freeze({ sessionId: 's', messages: Object.freeze([Object.freeze({ role: 'tool', text: 'original' })]) });
  let dispatched = 0, observed;
  const hook = requestHook({ projectMessages: () => [{ role: 'tool', text: 'excerpt' }], observe: value => { observed = value; } }, () => ({}));
  const runtime = { stream(options) { return hook.call(runtime, options, () => { dispatched++; return options; }); } };
  const result = runtime.stream(original);
  assert.equal(result.messages[0].text, 'excerpt');
  assert.equal(original.messages[0].text, 'original');
  assert.equal(dispatched, 1); assert.equal(observed, result);
});
test('unmodified frozen request uses the original continuation', () => {
  const original = Object.freeze({ sessionId: 's', messages: Object.freeze([]) });
  const hook = requestHook({ projectMessages: (_id, messages) => messages, observe: () => {} }, () => undefined);
  assert.equal(hook.call({ stream: () => { throw Error('unexpected reentry'); } }, original, () => 'continued'), 'continued');
});
