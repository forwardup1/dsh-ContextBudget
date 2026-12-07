import { BudgetError, blockText, estimate, project } from './core.mjs';
import { describeMaterial } from './materials.mjs';

/** Adapter for the locally inspected DSH 0.2.3-alpha.2 Session surface API.
 * Only text-only tool results are mutable. Management is stored in a sidecar;
 * tool-call identity, error metadata and original source events survive.
 */
export function createBridge(ctx) {
  const observed = new Map();
  const callIndexes = new WeakMap();
  function callsOf(s) {
    let index = callIndexes.get(s);
    if (!index || index.seq > s.seq) index = { seq: 0, calls: new Map() };
    for (let seq = index.seq; seq < s.seq; seq++) {
      const event = s.eventAt(seq);
      if (event?.type === 'tool/call') index.calls.set(event.data.callId, event.data);
    }
    index.seq = s.seq; callIndexes.set(s, index); return index.calls;
  }
  function session(id) { const s = ctx.sessions.get(id); if (!s) throw new BudgetError('请先在 Harness 中打开此会话', 404); return s; }
  function busy(s) { return ctx.agents.turnBoundaryOf(s).openTurnStartSeq !== null; }
  function read(id, saved) {
    const s = session(id);
    const calls = callsOf(s);
    const state = saved ? structuredClone(saved) : { schema: 1, id, title: `Harness · ${id.slice(0, 12)}`, mode: 'live', revision: 0, activeTask: 'main', budget: 200000, tasks: [{ id: 'shared', name: '共同约束' }, { id: 'main', name: '当前任务' }], blocks: [], undo: [], activity: [], requests: [] };
    const old = new Map(state.blocks.map(b => [b.surfaceSeq, b]));
    const blocks = [];
    for (const seq of s.surface.nodes) {
      const e = s.eventAt(seq), m = s.deriveEventMessage(e);
      if (!m) continue;
      const text = m.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
      const presentation = e.type === 'tool/result'
        ? describeMaterial(calls.get(m.source?.callId), m, e)
        : { displayTitle: ({ user: '用户需求', assistant: 'Agent 回复与调用', system: '系统指令', developer: '开发者指令' })[m.role] || '会话消息', kind: 'message' };
      const existing = old.get(seq);
      if (existing && existing.raw === text) { blocks.push({ ...existing, ...presentation }); continue; }
      const mutable = e.type === 'tool/result' && m.content.length > 0 && m.content.every(c => c.type === 'text');
      blocks.push({ id: `event-${seq}`, surfaceSeq: seq, originalSeq: seq, title: mutable ? `工具结果 · ${m.source.callId}` : `${m.role} · 受保护消息 ${seq}`, role: m.role, task: mutable ? state.activeTask : 'shared', raw: text || '[非文本内容：第一版只读]', summary: '', mode: 'full', pinned: false, protected: !mutable, ...presentation });
    }
    if (saved && (saved.sessionSeq !== s.seq)) { state.undo = []; state.revision++; }
    state.blocks = blocks; state.sessionSeq = s.seq; state.busy = busy(s);
    state.requests = observed.get(id) || state.requests;
    return state;
  }
  function apply(before, next) {
    const s = session(before.id);
    if (busy(s) || before.sessionSeq !== s.seq) throw new BudgetError('会话正在运行或已变化，请重新预览', 409);
    for (const b of next.blocks) {
      if (b.protected) continue;
      const e = s.eventAt(b.surfaceSeq);
      if (!s.surface.nodes.includes(b.surfaceSeq) || e?.type !== 'tool/result') throw new BudgetError('工具结果已变化，请刷新', 409);
      const text = s.deriveEventMessage(e).content.map(c => c.text || '').join('\n');
      if (text !== b.raw) throw new BudgetError('原文已变化，请重新预览', 409);
    }
    next.sessionSeq = s.seq;
    return next;
  }
  function projectMessages(id, messages, saved) {
    if (!saved) return messages;
    const state = read(id, saved), replacements = new Map();
    for (const b of state.blocks) {
      if (b.protected) continue;
      const m = session(id).deriveEventMessage(session(id).eventAt(b.surfaceSeq));
      const key = m.source?.callId;
      if (key) replacements.set(key, { raw: b.raw, text: blockText(state, b) });
    }
    return messages.map(m => {
      const r = replacements.get(m.source?.callId);
      if (m.role !== 'tool' || !r || r.text === r.raw || !m.content.every(c => c.type === 'text') || m.content.map(c => c.text).join('\n') !== r.raw) return m;
      return { ...m, content: [{ type: 'text', text: r.text }] };
    });
  }
  function observe(options) {
    if (!options.sessionId || !Array.isArray(options.messages)) return;
    const entries = options.messages.map((m, i) => ({ id: `request-${i}`, title: m.role, role: m.role, mode: 'full', text: (m.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n') }));
    const record = { at: new Date().toISOString(), kind: 'observed', tokens: entries.reduce((n, b) => n + estimate(b.text), 0), blocks: entries };
    observed.set(options.sessionId, [...(observed.get(options.sessionId) || []), record].slice(-5));
  }
  return { read, apply, projectMessages, observe, list: () => ctx.sessions.list().map(s => ({ id: s.id, title: `Harness · ${s.id.slice(0, 12)}`, mode: 'live' })) };
}
