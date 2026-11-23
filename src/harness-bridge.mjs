import { BudgetError, blockText, estimate, project } from './core.mjs';

/** Adapter for the locally inspected DSH 0.2.3-alpha.2 Session surface API.
 * Only text-only tool results are mutable. Replacements are appended atomically;
 * tool-call identity, error metadata and original source events survive.
 */
export function createBridge(ctx) {
  const observed = new Map();
  function session(id) { const s = ctx.sessions.get(id); if (!s) throw new BudgetError('请先在 Harness 中打开此会话', 404); return s; }
  function busy(s) { return ctx.agents.turnBoundaryOf(s).openTurnStartSeq !== null; }
  function read(id, saved) {
    const s = session(id);
    const state = saved ? structuredClone(saved) : { schema: 1, id, title: `Harness · ${id.slice(0, 12)}`, mode: 'live', revision: 0, activeTask: 'main', budget: 200000, tasks: [{ id: 'shared', name: '共同约束' }, { id: 'main', name: '当前任务' }], blocks: [], undo: [], activity: [], requests: [] };
    const old = new Map(state.blocks.map(b => [b.surfaceSeq, b]));
    const blocks = [];
    for (const seq of s.surface.nodes) {
      const e = s.eventAt(seq), m = s.deriveEventMessage(e);
      if (!m) continue;
      const text = m.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
      const existing = old.get(seq);
      if (existing && blockText(state, existing) === text) { blocks.push(existing); continue; }
      const mutable = e.type === 'tool/result' && m.content.length > 0 && m.content.every(c => c.type === 'text');
      blocks.push({ id: `event-${seq}`, surfaceSeq: seq, originalSeq: seq, title: mutable ? `工具结果 · ${m.source.callId}` : `${m.role} · 受保护消息 ${seq}`, role: m.role, task: mutable ? state.activeTask : 'shared', raw: text || '[非文本内容：第一版只读]', summary: '', mode: 'full', pinned: false, protected: !mutable });
    }
    if (saved && (saved.sessionSeq !== s.seq)) { state.undo = []; state.revision++; }
    state.blocks = blocks; state.sessionSeq = s.seq; state.busy = busy(s);
    state.requests = observed.get(id) || state.requests;
    return state;
  }
  function apply(before, next) {
    const s = session(before.id);
    if (busy(s) || before.sessionSeq !== s.seq) throw new BudgetError('会话正在运行或已变化，请重新预览', 409);
    const updates = [];
    for (const b of next.blocks) {
      if (b.protected) continue;
      const previous = before.blocks.find(x => x.id === b.id);
      if (!previous || previous.surfaceSeq !== b.surfaceSeq) throw new BudgetError('上下文定位失效', 409);
      const e = s.eventAt(previous.surfaceSeq);
      if (!s.surface.nodes.includes(previous.surfaceSeq) || e?.type !== 'tool/result') throw new BudgetError('工具结果已被其他插件修改，请刷新', 409);
      const desired = blockText(next, b), current = s.deriveEventMessage(e);
      if (current.content.map(c => c.text || '').join('\n') === desired) continue;
      updates.push({ block: b, input: ['tool/result', { ...e.data, message: { ...current, content: [{ type: 'text', text: desired }] } }, { surfaceOp: { op: 'replace', startSeq: e.seq, endSeq: e.seq }, sourceEventSeqs: [e.seq] }] });
    }
    const events = s.append(updates.map(x => x.input));
    updates.forEach((x, i) => { x.block.surfaceSeq = events[i].seq; });
    // Undo points address the new surface nodes, while retaining prior content.
    for (const snap of next.undo || []) for (const b of snap.blocks) { const now = next.blocks.find(x => x.id === b.id); if (now) b.surfaceSeq = now.surfaceSeq; }
    next.sessionSeq = s.seq;
    return next;
  }
  function observe(options) {
    if (!options.sessionId || !Array.isArray(options.messages)) return;
    const entries = options.messages.map((m, i) => ({ id: `request-${i}`, title: m.role, role: m.role, mode: 'full', text: (m.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n') }));
    const record = { at: new Date().toISOString(), kind: 'observed', tokens: entries.reduce((n, b) => n + estimate(b.text), 0), blocks: entries };
    observed.set(options.sessionId, [...(observed.get(options.sessionId) || []), record].slice(-5));
  }
  return { read, apply, observe, list: () => ctx.sessions.list().map(s => ({ id: s.id, title: `Harness · ${s.id.slice(0, 12)}`, mode: 'live' })) };
}
