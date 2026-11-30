import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { DeepSeekHarness } from '../../deepseek-harness/packages/sdk/client/lib/index.js';
import { root, cli as sourceCli, cleanEnvironment } from './research-env.mjs';
const cli = process.env.CONTEXTBUDGET_TEST_RUNTIME ? join(process.env.CONTEXTBUDGET_TEST_RUNTIME, 'node_modules/@deepseek-ai/dsh/lib/bin.js') : sourceCli;
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, '')).version;
const dir = join(root, '.state/package-check'); mkdirSync(dir, { recursive: true });
const home = join(dir, 'home-' + Date.now());
const env = { ...cleanEnvironment(), DSH_HOME: home }; delete env.CONTEXTBUDGET_API_KEY;
const run = args => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: dir, env, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || r.error?.message || 'CLI failed');
  return r.stdout;
};
run(['sdk', '--dump-default-config']);
run(['plugin', '--profile', 'sdk', 'add', join(root,`.state/dsh-context-budget-${version}.tgz`), '--ignore-scripts']);
const patch = join(dir, 'port.yml');
writeFileSync(patch, JSON.stringify([{id:'context-budget',config:{port:4351}}]));
const harness = new DeepSeekHarness({dshBin:cli,profile:'sdk',dshHome:home,patches:[patch],env,processCwd:dir,cwd:dir,initializeTimeoutMs:60000});
try {
  await harness.start();
  const session=harness.session(); await session.setWorkingDirectory(dir);
  const info=await (await fetch('http://127.0.0.1:4351/api/sessions')).json();
  assert.ok(info.connected && info.sessions.some(s=>s.id===session.id));
  const report={passed:true,at:new Date().toISOString(),method:'dsh plugin add local tarball + actual SDK boot + live session',modelRequests:0};
  writeFileSync(join(dir,'verification.json'),JSON.stringify(report,null,2)); console.log(JSON.stringify(report));
} finally {await harness.close();}
