import { createApp } from './server.mjs';
import { resolvePluginDataDir } from './data-dir.mjs';
import { createBridge } from './harness-bridge.mjs';
export const name = 'context-budget';
export const inject = ['sessions', 'agents'];
export async function apply(ctx, config = {}) {
  const port = config.port ?? 4319;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('ContextBudget port must be 1024–65535');
  const bridge = createBridge(ctx);
  const app = createApp({ port, bridge, dataDir: resolvePluginDataDir(config) });
  ctx.on('llm/stream', (options, next) => { bridge.observe(options); return next(); });
  ctx.effect(() => () => { app.server.closeAllConnections(); app.server.close(); });
  await app.listen();
  console.log(`[ContextBudget] http://127.0.0.1:${port} — live Harness sessions + isolated demo`);
}
