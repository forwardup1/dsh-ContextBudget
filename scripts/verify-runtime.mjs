import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DeepSeekHarness } from '../../deepseek-harness/packages/sdk/client/lib/index.js';
import { prepare, cli } from './research-env.mjs';
const setup = prepare({ smoke: true, port: 4349 });
const harness = new DeepSeekHarness({ dshBin: cli, profile: 'sdk', patches: [setup.patch], dshHome: setup.home, cwd: setup.cwd, processCwd: setup.cwd, env: setup.env, initializeTimeoutMs: 60000, requestTimeoutMs: 60000 });
try {
  await harness.start();
  const session = harness.session();
  await session.setWorkingDirectory(setup.cwd);
  const sessions = await (await fetch('http://127.0.0.1:4349/api/sessions')).json();
  assert.equal(sessions.connected, true);
  assert.ok(sessions.sessions.some(s => s.id === session.id && s.mode === 'live'));
  const state = await (await fetch('http://127.0.0.1:4349/api/state?id=' + encodeURIComponent(session.id))).json();
  assert.equal(state.mode, 'live');
  assert.equal(state.busy, false);
  const result = { at: new Date().toISOString(), passed: true, scope: 'Real dsh SDK process + plugin + real idle session + panel API', modelRequests: 0, sessionId: session.id };
  writeFileSync(join(setup.dir, 'verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally { await harness.close(); }
