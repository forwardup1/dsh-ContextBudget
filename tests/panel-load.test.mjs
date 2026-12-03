import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPanelState } from '../src/panel-load.mjs';
test('sidebar waits for session restoration without retrying mutations', async () => {
  let calls = 0;
  const state = await loadPanelState(async path => {
    assert.equal(path, 'state');
    if (++calls < 3) throw new Error('请先在 Harness 中打开此会话');
    return { id: 'restored' };
  }, { wait: async () => {} });
  assert.equal(state.id, 'restored'); assert.equal(calls, 3);
});
test('cancelled sidebar stops retrying and unrelated errors are surfaced', async () => {
  let active = true, calls = 0;
  assert.equal(await loadPanelState(async () => { calls++; throw new Error('请先在 Harness 中打开此会话'); }, { active: () => active, wait: async () => { active = false; } }), null);
  assert.equal(calls, 1);
  await assert.rejects(loadPanelState(async () => { throw new Error('disconnected'); }), /disconnected/);
});
