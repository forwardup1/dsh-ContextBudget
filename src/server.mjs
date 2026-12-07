import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { BudgetError, plan, commitPlan, undoPlan, stats, project, validateState } from './core.mjs';
import { demo } from './demo.mjs';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const defaultData = fileURLToPath(new URL('../.state/', import.meta.url));
export function createApp({ port = 4318, dataDir = defaultData, bridge = null, demoFactory = demo } = {}) {
  mkdirSync(dataDir, { recursive: true });
  const states = new Map(), pending = new Map();
  const statePath = id => join(dataDir, createHash('sha256').update(id).digest('hex') + '.json');
  function save(s) {
    const path = statePath(s.id); writeFileSync(path + '.tmp', JSON.stringify(s), { mode: 0o600 }); renameSync(path + '.tmp', path); states.set(s.id, s);
  }
  function load(id) {
    if (!states.has(id) && existsSync(statePath(id))) { const s = JSON.parse(readFileSync(statePath(id), 'utf8')); validateState(s); states.set(id, s); }
    return states.get(id);
  }
  const demoState = load('demo-northstar') || validateState(demoFactory());
  states.set(demoState.id, demoState);
  function get(id) {
    let s = load(id);
    if (bridge && id !== 'demo-northstar') { s = bridge.read(id, s); states.set(id, s); }
    if (!s) throw new BudgetError('会话不存在', 404);
    return s;
  }
  function payload(s) { return { ...s, undo: undefined, undoCount: s.undo?.length || 0, stats: stats(s), projected: project(s) }; }
  const json = (res, code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  async function body(req) {
    let size = 0; const chunks = [];
    for await (const chunk of req) { size += chunk.length; if (size > 8 * 1024 * 1024) throw new BudgetError('请求超过 8 MB', 413); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new BudgetError('JSON 格式错误'); }
  }
  const server = http.createServer(async (req, res) => {
    try {
      const allowedHost = `127.0.0.1:${server.address().port}`;
      if (req.headers.host !== allowedHost) throw new BudgetError('仅允许本地访问', 403);
      if (req.headers.origin && req.headers.origin !== `http://${allowedHost}`) throw new BudgetError('不允许跨站访问', 403);
      const url = new URL(req.url, `http://${allowedHost}`);
      if (!url.pathname.startsWith('/api/')) {
        const assets = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
        const asset = assets[url.pathname]; if (!asset) throw new BudgetError('页面不存在', 404);
        res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'" });
        res.end(readFileSync(join(publicDir, asset[0]))); return;
      }
      if (req.method === 'GET') {
        if (url.pathname === '/api/sessions') { json(res, 200, { sessions: [{ id: demoState.id, title: demoState.title, mode: 'demo' }, ...(bridge?.list() || [])], connected: !!bridge }); return; }
        if (url.pathname === '/api/state') { json(res, 200, payload(get(url.searchParams.get('id') || 'demo-northstar'))); return; }
        if (url.pathname === '/api/export') { json(res, 200, get(url.searchParams.get('id') || 'demo-northstar')); return; }
      }
      if (req.method !== 'POST') throw new BudgetError('接口不存在', 404);
      if (req.headers['x-context-budget'] !== '1' || !req.headers['content-type']?.startsWith('application/json')) throw new BudgetError('请求校验失败', 403);
      const input = await body(req), s = get(input.id || 'demo-northstar');
      if (s.busy) throw new BudgetError('Agent 正在运行，请等当前回合结束后再管理上下文', 409);
      if (url.pathname === '/api/preview') {
        const undone = input.action.type === 'undo' ? undoPlan(s) : null;
        const result = undone ? { next: undone, before: stats(s), after: stats(undone), label: '撤销上次管理操作', changes: [] } : plan(s, input.action);
        const token = randomUUID();
        if (pending.size > 100) pending.clear();
        pending.set(token, { id: s.id, revision: s.revision, seq: s.sessionSeq, result, undo: input.action.type === 'undo', expires: Date.now() + 300000 });
        json(res, 200, { token, before: result.before, after: result.after, changes: result.changes, label: result.label, projected: project(result.next) }); return;
      }
      if (url.pathname === '/api/commit') {
        const p = pending.get(input.token); pending.delete(input.token);
        if (!p || p.id !== s.id || p.expires < Date.now() || p.revision !== s.revision || p.seq !== s.sessionSeq) throw new BudgetError('预览已过期或会话发生变化，请重新预览', 409);
        let next = p.undo ? p.result.next : commitPlan(s, p.result);
        if (s.mode === 'live') next = bridge.apply(s, next);
        save(next); json(res, 200, payload(next)); return;
      }
      if (url.pathname === '/api/simulate') {
        if (s.mode !== 'demo') throw new BudgetError('真实会话只记录实际模型请求，不允许模拟');
        const next = structuredClone(s); next.requests.push({ at: new Date().toISOString(), kind: 'simulation', tokens: stats(s).current, blocks: project(s) }); next.requests = next.requests.slice(-10); next.revision++;
        save(next); json(res, 200, payload(next)); return;
      }
      if (url.pathname === '/api/reset') {
        if (s.mode !== 'demo') throw new BudgetError('只能重置演示会话');
        const next = validateState(demoFactory()); next.revision = s.revision + 1; save(next); json(res, 200, payload(next)); return;
      }
      if (url.pathname === '/api/import') {
        if (s.mode !== 'demo') throw new BudgetError('导入只用于演示会话');
        const clean = validateState(input.state);
        const next = { schema: 1, id: 'demo-northstar', title: String(clean.title || '导入的演示会话').slice(0, 100), mode: 'demo', revision: s.revision + 1, budget: clean.budget, activeTask: clean.activeTask, tasks: clean.tasks.map(t => ({ id: t.id, name: t.name })), blocks: clean.blocks.map(b => ({ id: b.id, title: b.title, task: b.task, role: ['user', 'assistant', 'tool'].includes(b.role) ? b.role : 'tool', raw: b.raw, summary: b.summary, mode: b.mode, pinned: b.pinned, protected: b.protected })), undo: [], requests: [], activity: [] };
        save(next); json(res, 200, payload(next)); return;
      }
      throw new BudgetError('接口不存在', 404);
    } catch (e) { json(res, e.status || 500, { error: e.message }); }
  });
  return { server, loadState: load, listen: () => new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', () => resolve(server.address())); }) };
}
