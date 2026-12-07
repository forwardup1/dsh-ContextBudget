import React, { useState, useEffect, useRef } from 'react';
import { loadPanelState } from './panel-load.mjs';
import { excerpt } from './core.mjs';
import { panelStyle } from './panel-style.mjs';

const h = React.createElement;
const labels = { full: '原文携带', summary: '摘录携带', archived: '暂时收起' };
const icons = { file: '▤', edit: '✎', command: '>_', search: '⌕', tool: '◇', message: '▧' };
const titleOf = block => block.displayTitle || block.title;
const pretty = number => Number(number || 0).toLocaleString();

export function Panel({ request, sessionId }) {
  const [state, setState] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null), [preview, setPreview] = useState(null), [pendingAction, setPendingAction] = useState(null);
  const [working, setWorking] = useState(false), [showReadonly, setReadonly] = useState(false);
  const [summary, setSummary] = useState(''), [budget, setBudget] = useState(''), [taskName, setTaskName] = useState('');
  const [query, setQuery] = useState(''), [filterTask, setFilterTask] = useState('all'), [filterMode, setFilterMode] = useState('all');
  const generation = useRef(0);
  const taskLabel = id => state?.tasks.find(task => task.id === id)?.name || id;
  const cancel = () => { generation.current++; setPreview(null); setPendingAction(null); setWorking(false); };

  async function refresh() {
    const current = ++generation.current;
    setWorking(true); setError(''); setPreview(null); setPendingAction(null); setNotice('');
    try {
      const next = await loadPanelState(request, { active: () => current === generation.current });
      if (!next || current !== generation.current) return;
      setState(next); setBudget(String(next.budget));
      setSelected(id => next.blocks.some(block => block.id === id) ? id : null);
    } catch (e) { if (current === generation.current) setError(e.message); }
    finally { if (current === generation.current) setWorking(false); }
  }
  useEffect(() => { refresh(); return () => { generation.current++; }; }, [sessionId]);
  useEffect(() => {
    if (state && filterTask !== 'all' && !state.tasks.some(task => task.id === filterTask)) setFilterTask('all');
  }, [state, filterTask]);

  async function plan(action) {
    const current = ++generation.current;
    setWorking(true); setPreview(null); setPendingAction(action); setError(''); setNotice('');
    try {
      const result = await request('preview', { action });
      if (current === generation.current) setPreview({ ...result, action });
    } catch (e) { if (current === generation.current) { setError(e.message); setPendingAction(null); } }
    finally { if (current === generation.current) setWorking(false); }
  }
  async function commit() {
    if (!preview) return;
    const current = ++generation.current, action = preview.action;
    setWorking(true); setError('');
    try {
      const next = await request('commit', { token: preview.token });
      if (current !== generation.current) return;
      setState(next); setBudget(String(next.budget)); setPreview(null); setPendingAction(null);
      if (action.type === 'task') setTaskName('');
      setNotice(action.type === 'switch' ? `已切换至「${next.tasks.find(t => t.id === next.activeTask)?.name}」，下一轮请求将使用该工作集。`
        : action.type === 'task' ? `已创建「${action.name}」。可在下方浏览材料并分配到此任务。` : '修改已应用，可在原文与请求记录中核对。');
    } catch (e) { if (current === generation.current) { setError(e.message); setPreview(null); setPendingAction(null); } }
    finally { if (current === generation.current) setWorking(false); }
  }
  const button = (label, onClick, disabled = false, primary = false) => h('button', { type: 'button', onClick, disabled: disabled || working, className: `cb-button${primary ? ' cb-button-primary' : ''}` }, label);
  const tag = (text, kind = '') => h('span', { className: `cb-tag cb-tag-${kind}` }, text);
  const field = props => ({ className: 'cb-field', ...props });
  const projections = new Map((state?.projected || []).map(item => [item.id, item]));
  const block = state?.blocks.find(item => item.id === selected), projected = projections.get(selected);
  const managed = state?.blocks.filter(item => !item.protected) || [];
  const visible = state?.blocks.filter(item => {
    if (item.protected && !showReadonly) return false;
    if (filterTask !== 'all' && item.task !== filterTask) return false;
    if (filterMode === 'pinned' ? !item.pinned : filterMode !== 'all' && projections.get(item.id)?.mode !== filterMode) return false;
    const text = [titleOf(item), item.sourceLabel, item.summary, item.raw].join('\n').toLocaleLowerCase();
    return !query.trim() || text.includes(query.trim().toLocaleLowerCase());
  }) || [];
  const pendingTitle = !preview ? '' : preview.action.type === 'switch'
    ? `切换到「${taskLabel(preview.action.task)}」`
    : preview.action.type === 'assign' ? `分配到「${taskLabel(preview.action.task)}」`
    : preview.action.id ? preview.label.replace(state.blocks.find(b => b.id === preview.action.id)?.title || '', titleOf(state.blocks.find(b => b.id === preview.action.id) || { title: '' })) : preview.label;
  const changed = preview?.changes || [];

  return h('div', { className: 'cb-panel' },
    h('style', null, panelStyle),
    h('header', { className: 'cb-top' },
      h('div', { className: 'cb-row' }, h('h3', null, 'ContextBudget'), button('刷新', refresh)),
      state && h(React.Fragment, null,
        h('div', { className: 'cb-stats' }, h('span', { className: 'cb-number' }, pretty(state.stats.current)), h('span', { className: 'cb-muted' }, `/ ${pretty(state.budget)} 估算 tokens`)),
        h('progress', { 'aria-label': '文本预算占用', max: state.budget, value: Math.min(state.stats.current, state.budget) }),
        h('div', { className: 'cb-row cb-muted' }, h('span', null, `已生效：${taskLabel(state.activeTask)}`), h('span', null, `原文 ${pretty(state.stats.original)}`))),
      working && h('p', { role: 'status', className: 'cb-muted' }, '正在处理…'),
      error && h('p', { role: 'alert', className: 'cb-notice cb-error' }, error),
      notice && h('p', { role: 'status', className: 'cb-notice' }, notice),
      preview && h('section', { 'aria-label': '待确认的修改', className: 'cb-pending' },
        h('h4', null, pendingTitle), h('p', { className: 'cb-muted' }, `尚未应用 · ${pretty(preview.before.current)} → ${pretty(preview.after.current)} 估算 tokens`),
        preview.action.type === 'switch' && !managed.some(item => item.task === preview.action.task) && h('p', { className: 'cb-muted' }, '目标任务还没有分配材料；确认后，其他任务的未固定材料仍会收起。'),
        h('div', { className: 'cb-actions' }, button('确认应用', commit, state.busy, true), button('取消', cancel)),
        changed.length > 0 && h('details', null, h('summary', null, `查看 ${changed.length} 项携带变化`), h('div', { className: 'cb-pending-detail' }, changed.map(change => h('details', { key: change.id },
          h('summary', null, `${titleOf(state.blocks.find(item => item.id === change.id) || change)}：${pretty(change.before)} → ${pretty(change.after)}`),
          h('pre', null, preview.projected.find(item => item.id === change.id)?.text))))))),
    !state ? h('p', { className: 'cb-empty' }, error ? '读取未完成，请确认插件已启用，再点击刷新。' : '正在读取会话…') : h(React.Fragment, null,
      state.busy && h('p', { className: 'cb-notice' }, 'Agent 正在运行，结束后刷新再管理。'),
      h('section', { className: 'cb-section', 'aria-label': '任务工作集' },
        h('div', { className: 'cb-row' }, h('h4', null, '下一轮工作集'), button('撤销', () => plan({ type: 'undo' }), !state.undoCount || state.busy)),
        h('label', { className: 'cb-label' }, '当前任务', h('select', field({ 'aria-label': '当前任务', value: pendingAction?.type === 'switch' ? pendingAction.task : state.activeTask, disabled: working || state.busy,
          onChange: e => e.target.value === state.activeTask ? cancel() : plan({ type: 'switch', task: e.target.value }) }), state.tasks.filter(task => task.id !== 'shared').map(task => h('option', { key: task.id, value: task.id }, task.name)))),
        h('p', { className: 'cb-muted' }, '切换需确认：其他任务的未固定材料将收起，共同约束与固定材料继续携带。'),
        !managed.some(item => item.task === state.activeTask) && h('p', { className: 'cb-notice' }, '此任务还没有材料。可在下方浏览全部内容，选中材料后分配到此任务。'),
        h('details', null, h('summary', null, '新建任务'), h('label', { className: 'cb-label' }, '你正在解决什么问题？', h('input', field({ 'aria-label': '新任务名称', placeholder: '例如：解释第 17 次实验的延迟异常', value: taskName, disabled: working, onChange: e => { setTaskName(e.target.value); if (pendingAction?.type === 'task') cancel(); }, maxLength: 60 }))),
          h('div', { className: 'cb-actions' }, button('预览新建任务', () => plan({ type: 'task', name: taskName }), state.busy || !taskName.trim()))),
        h('details', { className: 'cb-budget' }, h('summary', null, '调整文本预算'), h('p', { className: 'cb-muted' }, '预算是人工管理目标，不会自动压缩或修改模型上限。'),
          h('input', field({ 'aria-label': '文本预算', type: 'number', min: 100, max: 2000000, value: budget, disabled: working, onChange: e => { setBudget(e.target.value); if (pendingAction?.type === 'budget') cancel(); } })),
          h('div', { className: 'cb-actions' }, button('预览预算调整', () => plan({ type: 'budget', budget: Number(budget) }), state.busy)))),
      h('section', { className: 'cb-section', 'aria-label': '上下文材料' },
        h('div', { className: 'cb-row' }, h('h4', null, '上下文材料'), h('span', { className: 'cb-muted' }, `${visible.length} / ${state.blocks.length} 项`)),
        h('p', { className: 'cb-muted' }, '浏览和搜索不会改变下一轮输入。'),
        h('input', field({ 'aria-label': '搜索上下文材料', className: 'cb-field cb-search', type: 'search', placeholder: '搜索文件、命令或原文…', value: query, onChange: e => setQuery(e.target.value) })),
        h('div', { className: 'cb-filters' },
          h('select', field({ 'aria-label': '浏览任务', value: filterTask, onChange: e => setFilterTask(e.target.value) }), h('option', { value: 'all' }, '全部任务'), state.tasks.map(task => h('option', { key: task.id, value: task.id }, task.name))),
          h('select', field({ 'aria-label': '携带状态', value: filterMode, onChange: e => setFilterMode(e.target.value) }), h('option', { value: 'all' }, '全部状态'), Object.entries(labels).map(([value, label]) => h('option', { key: value, value }, label)), h('option', { value: 'pinned' }, '已固定'))),
        h('label', { className: 'cb-muted' }, h('input', { type: 'checkbox', checked: showReadonly, onChange: e => setReadonly(e.target.checked) }), ` 显示只读消息（${state.blocks.length - managed.length}）`),
        h('div', { className: 'cb-list' }, visible.length ? visible.map(item => {
          const mode = projections.get(item.id)?.mode || item.mode;
          return h('button', { key: item.id, type: 'button', className: 'cb-material', disabled: working, 'aria-pressed': selected === item.id, onClick: () => { cancel(); setSelected(item.id); setSummary(item.summary || ''); setNotice(''); } },
            h('div', { className: 'cb-material-heading' }, h('span', { className: 'cb-kind-icon', 'aria-hidden': true }, icons[item.kind] || icons.tool), h('div', null,
              h('div', { className: 'cb-material-title' }, titleOf(item)), item.sourceLabel && h('div', { className: 'cb-source', title: item.sourceLabel }, item.sourceLabel))),
            item.snippet && h('div', { className: 'cb-snippet' }, item.snippet),
            h('div', { className: 'cb-tags' }, tag(item.protected ? '只读' : labels[mode], item.protected ? 'archived' : mode), item.pinned && tag('固定', 'pin'), item.isError && tag('工具报错', 'error'), tag(taskLabel(item.task)), h('span', { className: 'cb-size' }, `${pretty(item.raw.length)} 字符`)));
        }) : h('p', { className: 'cb-empty' }, managed.length ? '没有匹配材料。可更换任务筛选或搜索词。' : '让 Agent 读取文件、搜索或运行实验后，刷新即可整理工具返回的材料。')),
        block && h('section', { className: 'cb-detail', 'aria-label': '所选材料' },
          h('h4', null, titleOf(block)), block.sourceLabel && h('p', { className: 'cb-muted' }, block.sourceLabel),
          block.protected ? h('p', { className: 'cb-muted' }, '此内容保持只读。当前管理范围是纯文本工具结果，需求、指令、调用结构及非文本内容保持完整。') : h(React.Fragment, null,
            h('div', { className: 'cb-actions' }, button(block.pinned ? '取消固定' : '固定保留', () => plan({ type: 'pin', id: block.id }), state.busy), button('恢复原文', () => plan({ type: 'restore', id: block.id }), state.busy || projected?.mode === 'full'), button('暂时收起', () => plan({ type: 'archive', id: block.id }), state.busy || block.pinned)),
            h('label', { className: 'cb-label' }, '所属任务', h('select', field({ 'aria-label': '所属任务', value: pendingAction?.type === 'assign' && pendingAction.id === block.id ? pendingAction.task : block.task, disabled: working || state.busy,
              onChange: e => plan({ type: 'assign', id: block.id, task: e.target.value }) }), state.tasks.map(task => h('option', { key: task.id, value: task.id }, task.name)))),
            h('label', { className: 'cb-label' }, '审查摘录草稿', h('textarea', field({ 'aria-label': '摘录草稿', value: summary, onChange: e => { setSummary(e.target.value); if (preview?.action.type === 'compress') cancel(); }, rows: 5, placeholder: '保留关键结论、配置、指标和未解决问题。可先生成本地摘录，再修改。', disabled: working }))),
            h('div', { className: 'cb-actions' }, button('生成本地摘录', () => { cancel(); setSummary(excerpt(block.raw)); setNotice('已按本地规则提取草稿；请审查修改，再预览压缩。未调用 AI。'); }, state.busy || block.pinned), button('预览压缩', () => plan({ type: 'compress', id: block.id, summary }), state.busy || block.pinned || !summary.trim(), true))),
          h('details', null, h('summary', null, '查看完整原文（只查看）'), h('pre', null, block.raw)),
          h('details', null, h('summary', null, '下一轮携带内容'), h('pre', null, projected?.text)),
          h('details', null, h('summary', null, '技术详情'), h('dl', { className: 'cb-technical' }, h('dt', null, '内容 ID'), h('dd', null, block.id), h('dt', null, '调用 ID'), h('dd', null, block.callId || '—'), h('dt', null, '工具'), h('dd', null, block.toolName || '—'), block.step !== undefined && h(React.Fragment, null, h('dt', null, '来源步骤'), h('dd', null, `第 ${block.turn} 轮 / 第 ${block.step} 步`))), block.sourceArguments && h('pre', null, block.sourceArguments)))),
      h('details', { className: 'cb-section' }, h('summary', null, `请求观测（${state.requests.length}）`), h('p', { className: 'cb-muted' }, '本插件在请求钩子中看到的文本；不是完整账单。最近记录不保证跨重启保留。'), state.requests.slice().reverse().map((record, i) => h('details', { key: i }, h('summary', null, `${new Date(record.at).toLocaleString()} · ${pretty(record.tokens)} 估算 tokens`), h('pre', null, record.blocks.map(item => item.text).join('\n\n'))))),
      h('details', null, h('summary', null, '操作记录'), state.activity.slice(-10).reverse().map((item, i) => h('p', { key: i, className: 'cb-muted' }, `${new Date(item.at).toLocaleTimeString()} · ${item.label}`))),
      h('p', { className: 'cb-muted', style: { marginTop: 16 } }, '管理后续请求，保留原始会话记录。')));
}
