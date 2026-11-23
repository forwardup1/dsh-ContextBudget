import test from 'node:test';
import assert from 'node:assert/strict';
import { demo } from '../src/demo.mjs';
import { plan, project, stats, commitPlan, undoPlan } from '../src/core.mjs';

test('pinned constraints stay verbatim across task changes', () => {
  const s = demo(), next = plan(s, { type: 'switch', task: 'login' }).next;
  assert.equal(project(next).find(b => b.id === 'ctx-005').text, s.blocks.find(b => b.id === 'ctx-005').raw);
  assert.equal(project(next).find(b => b.id === 'ctx-006').mode, 'archived');
  assert.throws(() => plan(s, { type: 'compress', id: 'ctx-005', summary: 'short' }), /固定/);
});
test('compression, restoration and undo preserve exact Unicode originals', () => {
  const s = demo(), id = 'ctx-007', raw = s.blocks.find(b => b.id === id).raw;
  const compressed = commitPlan(s, plan(s, { type: 'compress', id, summary: '换行测试失败：检查 CSV 引号。🧪' }));
  assert.ok(stats(compressed).current < stats(s).current);
  assert.equal(compressed.blocks.find(b => b.id === id).raw, raw);
  const restored = commitPlan(compressed, plan(compressed, { type: 'restore', id }));
  assert.equal(project(restored).find(b => b.id === id).text, raw);
  assert.equal(project(undoPlan(compressed)).find(b => b.id === id).text, raw);
});
test('budget rejection leaves the original untouched', () => {
  const s = demo(), before = JSON.stringify(s);
  assert.throws(() => plan(s, { type: 'budget', budget: 100 }), /预算不足/);
  assert.equal(JSON.stringify(s), before);
  const next = plan(s, { type: 'budget', budget: stats(s).current + 10 }).next;
  assert.throws(() => plan(next, { type: 'restore', id: 'ctx-003' }), /预算不足/);
});
test('protected records cannot be reassigned, pinned or compressed', () => {
  const s = demo(); s.blocks[0].protected = true;
  for (const type of ['assign', 'pin', 'compress', 'archive', 'restore']) assert.throws(() => plan(s, { type, id: 'ctx-001', task: 'login' }), /保护/);
});
test('manual archive is retained after switching away and back', () => {
  let s = demo(); s = commitPlan(s, plan(s, { type: 'archive', id: 'ctx-006' }));
  s = commitPlan(s, plan(s, { type: 'switch', task: 'login' }));
  s = commitPlan(s, plan(s, { type: 'switch', task: 'export' }));
  assert.equal(project(s).find(b => b.id === 'ctx-006').mode, 'archived');
});
