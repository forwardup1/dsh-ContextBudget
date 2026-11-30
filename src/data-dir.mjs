import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
export function resolvePluginDataDir(config = {}, env = process.env, home = homedir()) {
  if (config.dataDir) return resolve(config.dataDir);
  return join(env.DSH_HOME ? resolve(env.DSH_HOME) : join(home, '.dsh'), 'plugins', 'context-budget');
}
