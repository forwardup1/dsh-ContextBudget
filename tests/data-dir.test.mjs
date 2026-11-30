import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { resolvePluginDataDir } from '../src/data-dir.mjs';
test('installed plugin stores state outside its package, honoring DSH_HOME and explicit override', () => {
  assert.equal(resolvePluginDataDir({}, { DSH_HOME: 'isolated-home' }, '/user'), join(resolve('isolated-home'), 'plugins', 'context-budget'));
  assert.equal(resolvePluginDataDir({}, {}, '/user'), join('/user', '.dsh', 'plugins', 'context-budget'));
  assert.equal(resolvePluginDataDir({ dataDir: 'custom-data' }, {}, '/user'), resolve('custom-data'));
});
