import { createApp } from './server.mjs';
import { resolvePluginDataDir } from './data-dir.mjs';
import { createBridge } from './harness-bridge.mjs';
import { requestHook } from './request-hook.mjs';
export const name = 'context-budget';
export const inject = ['sessions', 'agents'];
export async function apply(ctx, config = {}) {
  const port = config.port ?? 4319;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('ContextBudget port must be 1024–65535');
  const bridge = createBridge(ctx);
  const app = createApp({ port, bridge, dataDir: resolvePluginDataDir(config) });
  ctx.on('llm/stream', requestHook(bridge, app.loadState));
  ctx.effect(() => () => { app.server.closeAllConnections(); app.server.close(); });
  await app.listen();
  if (ctx.inject) ctx.inject(['typert'], async scope => { const { registerPanelHost } = await import('../dist/panel-host.mjs'); registerPanelHost(scope, app); });
  console.log(`[ContextBudget] http://127.0.0.1:${port} — live Harness sessions + isolated demo`);
}
