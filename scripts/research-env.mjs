import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
export const root = fileURLToPath(new URL('../', import.meta.url));
export const cli = resolve(root, '../deepseek-harness/apps/cli/lib/bin.js');
export function cleanEnvironment(source = process.env) {
  const allow = new Set(['path','pathext','systemroot','windir','temp','tmp','userprofile','appdata','localappdata','comspec','processor_architecture','number_of_processors']);
  const env = Object.fromEntries(Object.entries(source).filter(([k]) => allow.has(k.toLowerCase())));
  if (source.CONTEXTBUDGET_API_KEY) env.CONTEXTBUDGET_API_KEY = source.CONTEXTBUDGET_API_KEY;
  return env;
}
export function prepare({ smoke = false, official = false, port = 4319 } = {}) {
  const dir = join(root, '.state', smoke ? 'research-smoke' : official ? 'official' : 'research');
  mkdirSync(dir, { recursive: true });
  const cwd = join(dir, 'workspace'); mkdirSync(cwd, { recursive: true });
  const configPath = join(root, '.state/research/model.json');
  let model = null;
  if (!smoke && !official && existsSync(configPath)) {
    model = JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
    if (model.baseURL || model.model) {
      const url = new URL(model.baseURL);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Base URL must be HTTP(S), without credentials, query or fragment');
      if (!model.model || !['openai-completions','anthropic-messages'].includes(model.api)) throw new Error('Set the model ID and protocol');
      if (!Number.isInteger(model.contextWindow) || model.contextWindow < 1024) throw new Error('Invalid contextWindow');
    } else model = null;
  }
  const patches = [{ insert: [{ id: 'context-budget', name: pathToFileURL(join(root, 'src/plugin.mjs')).href, config: { port, dataDir: join(dir, 'panel') } }] }];
  if (model) patches.push({ id: 'llm-pi-ai', config: { providers: { 'contextbudget-research': { displayName: 'ContextBudget Research', apiKeyEnv: 'CONTEXTBUDGET_API_KEY', api: model.api, baseURL: model.baseURL, retryPolicy: { mode: 'normal', maxRetries: 0 }, models: [{ id: model.model, contextWindow: model.contextWindow }] } } } });
  const patch = join(dir, 'runtime.patch.yml');
  writeFileSync(patch, JSON.stringify(patches, null, 2)); // JSON is valid YAML; no secret is embedded.
  const env = { ...cleanEnvironment(), DSH_HOME: join(dir, 'harness-home') };
  if (official && env.CONTEXTBUDGET_API_KEY) env.DEEPSEEK_API_KEY = env.CONTEXTBUDGET_API_KEY;
  if (smoke) delete env.CONTEXTBUDGET_API_KEY;
  return { dir, cwd, patch, env, model, home: env.DSH_HOME };
}
