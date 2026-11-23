/** Pure context planning. All originals survive every transformation. */
export class BudgetError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function estimate(text) {
  let n = 0;
  for (const ch of text) n += /[\u2e80-\u9fff\uff00-\uffef]/u.test(ch) ? 1 : 0.28;
  return Math.ceil(n);
}
export function excerpt(text) {
  const lines = text.split('\n');
  const picked = [...lines.slice(0, 3), ...lines.filter(x => /error|fail|assert|错误|失败|约束|必须/i.test(x)).slice(0, 8), ...lines.slice(-3)];
  const short = [...new Set(picked)].join('\n');
  return [...short].slice(0, 1100).join('');
}
export function effectiveMode(state, block) {
  if (block.pinned || block.protected) return 'full';
  if (block.task !== 'shared' && block.task !== state.activeTask) return 'archived';
  return block.mode;
}
export function blockText(state, block) {
  const mode = effectiveMode(state, block);
  if (mode === 'full') return block.raw;
  if (mode === 'summary') return `[ContextBudget 摘录 ${block.id}；原文保留，可在管理面板恢复]\n${block.summary}`;
  return `[ContextBudget ${block.id} 已移出工作集；任务：${state.tasks.find(t => t.id === block.task)?.name || block.task}；标题：${block.title}。原文仍保留，需要时请用户在管理面板恢复。]`;
}
export function project(state) {
  return state.blocks.map(b => ({ id: b.id, title: b.title, role: b.role, mode: effectiveMode(state, b), text: blockText(state, b) }));
}
export function stats(state) {
  const original = state.blocks.reduce((n, b) => n + estimate(b.raw), 0);
  const current = project(state).reduce((n, b) => n + estimate(b.text), 0);
  return { original, current, saved: original - current, budget: state.budget, pinned: state.blocks.filter(b => b.pinned).length, archived: state.blocks.filter(b => effectiveMode(state, b) === 'archived').length };
}
export function validateState(s) {
  if (!s || s.schema !== 1 || !Array.isArray(s.blocks) || !Array.isArray(s.tasks)) throw new BudgetError('不是 ContextBudget v1 数据文件');
  if (s.blocks.length > 2000 || s.tasks.length > 100) throw new BudgetError('数据规模超过第一版限制');
  if (!Number.isSafeInteger(s.budget) || s.budget < 100 || s.budget > 2000000) throw new BudgetError('预算需在 100–2,000,000 之间');
  if (!s.tasks.some(t => t.id === 'shared') || !s.tasks.some(t => t.id === s.activeTask)) throw new BudgetError('缺少共同约束或当前任务');
  if (new Set(s.tasks.map(t => t.id)).size !== s.tasks.length || new Set(s.blocks.map(b => b.id)).size !== s.blocks.length) throw new BudgetError('ID 重复');
  for (const t of s.tasks) if (typeof t.id !== 'string' || typeof t.name !== 'string' || t.name.length > 100) throw new BudgetError('任务格式无效');
  for (const b of s.blocks) {
    if (typeof b.id !== 'string' || typeof b.title !== 'string' || typeof b.raw !== 'string' || typeof b.summary !== 'string' || !['full', 'summary', 'archived'].includes(b.mode) || !s.tasks.some(t => t.id === b.task)) throw new BudgetError('上下文块格式无效');
    if (typeof b.pinned !== 'boolean' || typeof b.protected !== 'boolean') throw new BudgetError('保护状态无效');
  }
  return s;
}
/** Prepare a complete candidate; no state is changed until commit. */
export function plan(state, action) {
  const next = structuredClone(state);
  let label;
  if (action.type === 'switch') {
    if (!next.tasks.some(t => t.id === action.task) || action.task === 'shared') throw new BudgetError('请选择一个工作任务');
    next.activeTask = action.task; label = '切换任务工作集';
  } else if (action.type === 'budget') {
    next.budget = Number(action.budget); label = '调整上下文预算';
  } else if (action.type === 'task') {
    const name = String(action.name || '').trim();
    if (!name || name.length > 60) throw new BudgetError('任务名需为 1–60 个字符');
    next.tasks.push({ id: `task-${next.revision + 1}-${next.tasks.length}`, name }); label = `新建任务：${name}`;
  } else {
    const block = next.blocks.find(b => b.id === action.id);
    if (!block) throw new BudgetError('上下文块不存在', 404);
    if (block.protected) throw new BudgetError('此内容受保护，第一版不支持修改');
    if (action.type === 'pin') { block.pinned = !block.pinned; label = block.pinned ? '固定保留' : '取消固定'; }
    else if (action.type === 'assign') {
      if (!next.tasks.some(t => t.id === action.task)) throw new BudgetError('任务不存在');
      block.task = action.task; label = '重新分配任务';
    } else {
      if (block.pinned && action.type !== 'restore') throw new BudgetError('内容已固定，请先取消固定');
      if (action.type === 'compress') {
        const summary = String(action.summary ?? excerpt(block.raw)).trim();
        if (!summary) throw new BudgetError('摘录不能为空');
        block.summary = summary; block.mode = 'summary';
        if (estimate(blockText({ ...next, activeTask: block.task }, block)) >= estimate(block.raw)) throw new BudgetError('摘录加引用后并未节省空间，请缩短摘录');
        label = '压缩为可编辑摘录';
      } else if (action.type === 'archive') { block.mode = 'archived'; label = '暂时移出'; }
      else if (action.type === 'restore') { block.mode = 'full'; if (block.task !== 'shared') next.activeTask = block.task; label = '恢复原文到工作集'; }
      else throw new BudgetError('未知操作');
    }
    label += ` · ${block.title}`;
  }
  validateState(next);
  const before = stats(state), after = stats(next);
  if (after.current > after.budget && (after.current > before.current || next.budget < state.budget)) throw new BudgetError(`预算不足：预计 ${after.current.toLocaleString()}，预算 ${after.budget.toLocaleString()}。请先释放空间或调高预算。`, 409);
  const old = new Map(project(state).map(b => [b.id, b]));
  const changes = project(next).filter(b => b.text !== old.get(b.id)?.text).map(b => ({ id: b.id, title: b.title, before: estimate(old.get(b.id)?.text || ''), after: estimate(b.text), mode: b.mode }));
  return { next, before, after, changes, label };
}
export function checkpoint(state) {
  const { undo, activity, requests, ...copy } = state;
  return structuredClone(copy);
}
export function commitPlan(state, result) {
  const next = result.next;
  next.revision = state.revision + 1;
  next.undo = [...(state.undo || []), checkpoint(state)].slice(-20);
  next.activity = [...(state.activity || []), { at: new Date().toISOString(), label: result.label, before: result.before.current, after: result.after.current }].slice(-100);
  return next;
}
export function undoPlan(state) {
  if (!state.undo?.length) throw new BudgetError('没有可撤销的操作');
  const next = { ...structuredClone(state.undo.at(-1)), requests: structuredClone(state.requests || []), activity: structuredClone(state.activity || []), undo: structuredClone(state.undo.slice(0, -1)) };
  next.revision = state.revision + 1;
  next.activity.push({ at: new Date().toISOString(), label: '撤销上次管理操作', before: stats(state).current, after: stats(next).current });
  next.activity = next.activity.slice(-100);
  return next;
}
