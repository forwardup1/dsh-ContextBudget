import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanEnvironment } from '../scripts/research-env.mjs';
test('research process receives only OS variables and its dedicated key', () => {
  const result = cleanEnvironment({ Path:'test', DS_API_KEY:'old', DEEPSEEK_API_KEY:'old', OPENAI_API_KEY:'old', DSH_HOME:'old', NODE_OPTIONS:'old', CONTEXTBUDGET_API_KEY:'new' });
  assert.deepEqual(result, { Path:'test', CONTEXTBUDGET_API_KEY:'new' });
});
