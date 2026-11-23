import { createApp } from './server.mjs';
const port = Number(process.env.CONTEXT_BUDGET_PORT || 4318);
const app = createApp({ port });
await app.listen();
console.log(`ContextBudget preview: http://127.0.0.1:${port}`);
console.log('Local demo only. No model requests. DSH plugin serves on 4319 when loaded.');
