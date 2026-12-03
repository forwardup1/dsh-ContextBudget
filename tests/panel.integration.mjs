import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../src/server.mjs';
import { demo } from '../src/demo.mjs';

const runtime = resolve(process.env.CONTEXTBUDGET_TEST_RUNTIME || '.state/desktop-0.2.2-rc.5');
const load = name => import(pathToFileURL(join(runtime, 'node_modules', name, 'lib/index.js')).href);
const { Context } = await load('@deepseek-ai/cordis');
const { default: Registry } = await load('@deepseek-ai/dsh-typert-registry');
const { default: Access } = await load('@deepseek-ai/dsh-api-remote-access');
const { default: Gateway } = await load('@deepseek-ai/dsh-api-gateway');
const { Peer } = await load('@deepseek-ai/dsh-client-connection');
// Stage the unmodified source beneath the runtime to resolve its exact host dependencies.
const stage = mkdtempSync(join(runtime, 'contextbudget-panel-test-'));
cpSync(resolve('src'), join(stage, 'src'), { recursive: true });
cpSync(resolve('dist'), join(stage, 'dist'), { recursive: true });
const { registerPanelHost } = await import(pathToFileURL(join(stage, 'dist/panel-host.mjs')).href);

test('installed Harness gateway reads, previews, commits and undoes panel state', async () => {
  const ctx = new Context(), fibers = [];
  const initial = { ...demo(), id: 'panel-integration' };
  const app = createApp({ port: 0, dataDir: join(stage, 'data'), bridge: {
    read: (_id, saved) => saved || structuredClone(initial),
    apply: (_before, next) => next,
  } });
  await app.listen();
  try {
    for (const plugin of [Registry, Access, Gateway]) {
      const fiber = ctx.plugin(plugin); fibers.push(fiber); await fiber.await();
    }
    const panel = ctx.plugin({ inject: ['typert'], apply: scope => registerPanelHost(scope, app) });
    fibers.push(panel); await panel.await();
    const peer = new Peer(ctx, { principal: { kind: 'owner' } });
    const request = async (path, input = {}) => JSON.parse(await ctx.typertGateway.invoke({
      peer, namespace: 'contextBudget', method: 'request',
      args: { payload: JSON.stringify({ path, id: initial.id, ...input }) },
    }));
    const before = await request('state');
    const block = before.blocks.find(b => !b.protected && !b.pinned && b.raw.length > 1000 && before.projected.find(p => p.id === b.id)?.mode === 'full');
    assert.ok(block);
    const preview = await request('preview', { action: { type: 'compress', id: block.id, summary: '保留测试失败信息和修复约束。' } });
    assert.ok(preview.after.current < preview.before.current);
    assert.equal((await request('state')).revision, before.revision);
    const after = await request('commit', { token: preview.token });
    assert.equal(after.blocks.find(b => b.id === block.id).mode, 'summary');
    const undo = await request('preview', { action: { type: 'undo' } });
    assert.equal((await request('commit', { token: undo.token })).stats.current, before.stats.current);
    await assert.rejects(request('export'), /无效/);
    await assert.rejects(request('state', { id: 'demo-northstar' }), /无效/);
  } finally {
    for (const fiber of fibers.reverse()) await fiber.dispose();
    app.server.closeAllConnections(); await new Promise(resolve => app.server.close(resolve));
  }
});
