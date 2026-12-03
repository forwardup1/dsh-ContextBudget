const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => Number(n || 0).toLocaleString('en-US');
let state, selected = null, view = 'workspace', filter = 'editable', query = '', modalSubmit;
let sessionId = 'demo-northstar';
const modes = { full: '原文', summary: '已压缩', archived: '已归档' };
const roles = { user: '需求', tool: '工具输出', assistant: '助手', system: '系统', developer: '开发者' };
const icons = { user: '≡', tool: '>_', assistant: '◇', system: '⊞', developer: '⊞' };
const tokenEstimate = text => Math.ceil([...text].reduce((n, c) => n + (/[\u2e80-\u9fff\uff00-\uffef]/u.test(c) ? 1 : .28), 0));
async function api(path, body) {
  const response = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Context-Budget': '1' }, body: JSON.stringify({ id: sessionId, ...body }) } : undefined);
  const data = await response.json(); if (!response.ok) throw new Error(data.error || '请求失败'); return data;
}
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('#toast').classList.remove('show'), 3400); }
function error(e) { toast(e.message); }
async function refresh() {
  const sessions = await api('sessions');
  $('#sessions').innerHTML = sessions.sessions.map(s => `<option value="${esc(s.id)}">${s.mode === 'live' ? '实时 · ' : '示例 · '}${esc(s.title)}</option>`).join('');
  if (!sessions.sessions.some(s => s.id === sessionId)) sessionId = 'demo-northstar';
  $('#sessions').value = sessionId;
  $('#connection').textContent = sessions.connected ? '已加载 Harness 桥接' : '本地演示模式';
  state = await api('state?id=' + encodeURIComponent(sessionId));
  if (!state.blocks.some(b => b.id === selected)) selected = state.blocks.find(b => !b.protected && !b.pinned && b.task === state.activeTask)?.id || state.blocks[0]?.id;
  render();
}
function render() {
  const s = state.stats;
  $('#session-title').textContent = state.title;
  $('#mode-badge').textContent = state.mode === 'live' ? (state.busy ? 'Agent 运行中' : 'Harness 实时会话') : '演示会话';
  $('#notice').textContent = state.mode === 'demo' ? '演示数据 · 操作会真实改变本地请求草稿，并保存到本机；不会调用模型，也不会修改你的 Harness 会话。' : '真实会话 · 仅管理纯文本工具结果，请在 Agent 空闲时操作。固定规则仅约束本插件。预算为文本估算，不含工具定义、图片和输出预留。';
  $('#undo').disabled = !state.undoCount || state.busy;
  $('#simulate').textContent = state.mode === 'demo' ? '生成请求快照' : '查看实际请求';
  $('#reset').classList.toggle('hidden', state.mode !== 'demo');
  $('#import').classList.toggle('hidden', state.mode !== 'demo');
  const percentage = s.original ? Math.round(s.saved / s.original * 100) : 0;
  const metric = (title, number, unit, note, icon) => `<article class="metric"><div class="metric-head">${title}<span class="metric-icon">${icon}</span></div><div class="metric-number">${number} <small>${unit}</small></div><div class="metric-note">${note}</div></article>`;
  $('#metrics').innerHTML = metric('当前工作集', fmt(s.current), 'tokens', '下一次输入中的文本估算', '▤') + metric('原始内容', fmt(s.original), 'tokens', '所有上下文块的完整原文', '▦') + metric('减少携带', fmt(Math.max(0, s.saved)), 'tokens', `<em>${percentage}%</em> 相比原文 · 非实测成本节省`, '◴') + metric('固定保留', s.pinned, '项', '用户约束优先于任务切换', '⌑');
  $('#budget-caption').textContent = `${fmt(s.current)} / ${fmt(s.budget)} tokens · ${Math.round(s.current / s.budget * 100)}%`;
  const totals = { full: 0, summary: 0, archived: 0 }; state.projected.forEach(b => totals[b.mode] += tokenEstimate(b.text));
  $('#budget-track').innerHTML = Object.entries(totals).map(([key, v]) => `<span class="${{ full: 'teal', summary: 'purple', archived: 'gray' }[key]}" style="width:${Math.min(100, v / Math.max(s.budget, s.current) * 100)}%" title="${modes[key]} ${fmt(v)} tokens"></span>`).join('');
  $('#budget-free').textContent = s.current <= s.budget ? `可用 ${fmt(s.budget - s.current)} tokens` : `超出预算 ${fmt(s.current - s.budget)} tokens`;
  $('#task-list').innerHTML = state.tasks.map(t => `<button class="task ${t.id === state.activeTask ? 'active' : ''}" data-task="${esc(t.id)}" ${t.id === 'shared' ? 'disabled' : ''}><span class="task-icon"></span>${esc(t.name)}<small>${state.blocks.filter(b => b.task === t.id).length}</small></button>`).join('');
  $('#task-list').querySelectorAll('button').forEach(b => b.onclick = () => preview({ type: 'switch', task: b.dataset.task }));
  $('#block-count').textContent = state.blocks.length;
  $('#request-count').textContent = state.requests.length;
  $('#activity-count').textContent = state.activity.length;
  renderBlocks(); renderInspector(); renderRecords(); showView(view);
}
function renderBlocks() {
  const items = state.blocks.filter(b => {
    const p = state.projected.find(p => p.id === b.id);
    return (!query || (b.title + b.raw).toLowerCase().includes(query.toLowerCase())) && (filter === 'all' || (filter === 'editable' && !b.protected) || (filter === 'protected' && b.protected) || (filter === 'active' && p.mode !== 'archived') || (filter === 'pinned' && b.pinned) || (filter === 'archived' && p.mode === 'archived'));
  });
  $('#blocks').innerHTML = items.length ? items.map(b => {
    const p = state.projected.find(p => p.id === b.id), task = state.tasks.find(t => t.id === b.task);
    return `<button class="block ${selected === b.id ? 'selected' : ''}" data-block="${esc(b.id)}" aria-pressed="${selected === b.id}"><span class="block-icon">${icons[b.role] || '≡'}</span><div><div class="block-title">${esc(b.title)}</div><div class="block-meta"><span>${esc(task?.name)}</span><span>·</span><span>${roles[b.role] || esc(b.role)}</span>${b.pinned ? '<span class="chip pin">固定</span>' : ''}${b.protected ? '<span class="chip">受保护</span>' : ''}${p.mode !== 'full' ? `<span class="chip ${p.mode}">${modes[p.mode]}</span>` : ''}</div></div><div class="block-right">${fmt(tokenEstimate(p.text))} <small>${p.mode === 'full' ? 'tokens' : `原文 ${fmt(tokenEstimate(b.raw))}`}</small></div></button>`;
  }).join('') : '<div class="empty"><strong>没有匹配的上下文</strong>若“可管理”为空，请先让 Agent 读取文件或运行测试并等待完成。普通聊天和工具调用指令保持只读；可切换“全部”查看。</div>';
  $('#blocks').querySelectorAll('button').forEach(b => b.onclick = () => { selected = b.dataset.block; renderBlocks(); renderInspector(); });
}
function renderInspector() {
  const b = state.blocks.find(b => b.id === selected);
  if (!b) { $('#inspector').innerHTML = '<div class="empty">选择一段上下文查看详情</div>'; return; }
  const p = state.projected.find(p => p.id === b.id), disabled = b.protected || state.busy;
  $('#inspector').innerHTML = `<div class="inspector-label">CONTEXT DETAILS</div><h3>${esc(b.title)}</h3><div class="detail-meta"><span class="chip ${p.mode}">${modes[p.mode]}</span>${b.pinned ? '<span class="chip pin">已固定</span>' : ''}<span class="chip">${esc(b.id)}</span></div><div class="detail-row"><span>原文大小</span><strong>${fmt(tokenEstimate(b.raw))} tokens</strong></div><div class="detail-row"><span>当前携带</span><strong>${fmt(tokenEstimate(p.text))} tokens</strong></div><div class="detail-divider"></div><label class="preview-label" for="assign-task">所属任务</label><select id="assign-task" ${disabled ? 'disabled' : ''}>${state.tasks.map(t => `<option value="${esc(t.id)}" ${b.task === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select><div class="inspector-actions"><button class="btn wide" id="read-original">查看完整原文</button><button class="btn" id="pin" ${disabled ? 'disabled' : ''}>${b.pinned ? '取消固定' : '固定保留'}</button><button class="btn" id="compress" ${disabled || b.pinned ? 'disabled' : ''}>压缩摘录</button><button class="btn" id="restore" ${disabled || p.mode === 'full' ? 'disabled' : ''}>恢复给模型</button><button class="btn" id="archive" ${disabled || b.pinned || p.mode === 'archived' ? 'disabled' : ''}>暂时移出</button></div><div class="preview-label">下一次输入 · 内容预览</div><div class="content-preview">${esc(p.text.slice(0, 1500))}${p.text.length > 1500 ? '\n…' : ''}</div><p class="inspector-note">${b.protected ? '此消息保持只读，以保留用户需求、系统规则、工具调用配对或多模态内容。请在“可管理”中选择纯文本工具结果进行压缩。' : b.pinned ? '此内容跨任务保留。取消固定后，才能压缩或移出。' : '原文保留在本地。恢复操作会改变后续输入，查看原文则不会。'}</p>`;
  $('#read-original').onclick = () => { openModal('原文 · 只读查看', `<p class="modal-copy">这次查看不会把原文重新放入模型上下文。</p><pre class="full-text">${esc(b.raw)}</pre>`, null); };
  $('#pin').onclick = () => preview({ type: 'pin', id: b.id });
  $('#archive').onclick = () => preview({ type: 'archive', id: b.id });
  $('#restore').onclick = () => preview({ type: 'restore', id: b.id });
  $('#assign-task').onchange = e => preview({ type: 'assign', id: b.id, task: e.target.value });
  $('#compress').onclick = () => {
    const lines = b.raw.split('\n');
    const short = [...new Set([...lines.slice(0, 3), ...lines.filter(x => /error|fail|assert|错误|失败|约束|必须/i.test(x)).slice(0, 8), ...lines.slice(-3)])].join('\n').slice(0, 1100);
    openModal('压缩为可编辑摘录', `<p class="modal-copy">注意：本地规则选取首尾及错误行，未经模型概括。</p><div class="compress-grid"><div class="compress-pane"><label class="preview-label" for="summary">将替代原文的摘录<span id="summary-count" aria-live="polite"></span></label><textarea id="summary">${esc(b.summary || short)}</textarea></div><div class="compress-pane"><div class="preview-label">完整原文（只读）<span id="raw-count"></span></div><pre class="full-text" id="raw-text" tabindex="0">${esc(b.raw)}</pre></div></div>`, async () => preview({ type: 'compress', id: b.id, summary: $('#summary').value }), '预览更改', { wide: true });
    const summary = $('#summary'), count = $('#summary-count');
    $('#raw-count').textContent = ` · ${[...b.raw].length.toLocaleString()} 字符`;
    const updateCount = () => { count.textContent = ` · ${[...summary.value].length.toLocaleString()} 字符`; };
    summary.addEventListener('input', updateCount); updateCount();
  };
}
function openModal(title, content, submit, label = '应用更改', { wide = false } = {}) {
  $('#modal-title').textContent = title; $('#modal-body').innerHTML = content; $('#modal-error').textContent = ''; modalSubmit = submit;
  $('#modal').classList.toggle('wide', wide);
  $('#confirm-modal').textContent = label; $('#confirm-modal').classList.toggle('hidden', !submit); $('#confirm-modal').disabled = false;
  if (!$('#modal').open) $('#modal').showModal();
}
async function preview(action) {
  try {
    const p = await api('preview', { action });
    openModal(p.label, `<p class="modal-copy">应用后影响下一次请求。原始历史仍可恢复；已发出的请求不变。</p><div class="modal-stats"><div>调整前<strong>${fmt(p.before.current)}</strong>估算 tokens</div><div>调整后<strong>${fmt(p.after.current)}</strong>估算 tokens</div><div>变化<strong>${p.after.current - p.before.current > 0 ? '+' : ''}${fmt(p.after.current - p.before.current)}</strong>估算 tokens</div></div>${p.changes.length ? `<ul class="changes">${p.changes.map(c => `<li><span>${esc(c.title)}</span><small>${fmt(c.before)} → ${fmt(c.after)} · ${modes[c.mode]}</small></li>`).join('')}</ul>` : '<p class="modal-copy">此次调整管理规则；当前文本可能保持不变。</p>'}<details><summary class="text-btn">查看调整后的请求内容</summary><pre class="full-text">${esc(p.projected.map(b => `[${b.title}]\n${b.text}`).join('\n\n'))}</pre></details>`, async () => {
      state = await api('commit', { token: p.token }); $('#modal').close(); render(); toast('已应用 · 原文保留，可撤销');
    });
  } catch (e) { if ($('#modal').open) $('#modal-error').textContent = e.message; else error(e); renderInspector(); }
}
function showView(next) {
  view = next;
  $('#page-title').hidden = view === 'workspace';
  for (const v of ['workspace', 'requests', 'activity']) $(`#${v}-view`).classList.toggle('hidden', v !== view);
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('#page-title').textContent = { workspace: '', requests: '每一次输入，都有迹可循。', activity: '每一次调整，都可以回看。' }[view];
}
function renderRecords() {
  $('#requests-view').innerHTML = '<div class="section-head"><div><h2>请求快照</h2><p>演示快照与实际请求明确区分。这里只统计文本，不等于完整服务商计费。</p></div></div>' + (state.requests.length ? [...state.requests].reverse().map((r, i) => `<article class="record-card"><h3>${r.kind === 'simulation' ? '演示请求草稿 · 未发送模型' : 'Harness 请求钩子观测 · 非服务商回执'} #${state.requests.length - i}</h3><p>${esc(new Date(r.at).toLocaleString('zh-CN'))} · ${fmt(r.tokens)} 估算文本 tokens</p><details><summary>查看此时携带的内容</summary><pre>${esc(r.blocks.map(b => `[${b.title}]\n${b.text}`).join('\n\n'))}</pre></details></article>`).join('') : '<div class="record-card empty"><strong>还没有请求快照</strong>演示模式可生成草稿；真实模式需要 Harness 发起模型请求后刷新。</div>');
  $('#activity-view').innerHTML = '<div class="section-head"><div><h2>管理操作记录</h2><p>记录内容大小变化，不将估算节省冒充真实账单节省。</p></div></div><div class="record-card">' + (state.activity.length ? [...state.activity].reverse().map(r => `<div class="audit-row"><div>${esc(r.label)}<small>${esc(new Date(r.at).toLocaleString('zh-CN'))}</small></div><span>${fmt(r.before)} → ${fmt(r.after)}</span></div>`).join('') : '<div class="empty">尚无操作。试着压缩一段工具输出。</div>') + '</div>';
}
$('#modal-form').onsubmit = async e => {
  e.preventDefault(); if (!modalSubmit) return;
  $('#confirm-modal').disabled = true;
  try { await modalSubmit(); } catch (e) { $('#modal-error').textContent = e.message; }
  finally { $('#confirm-modal').disabled = false; }
};
$('#close-modal').onclick = $('#cancel-modal').onclick = () => { $('#modal').close(); renderInspector(); };
$('#modal').addEventListener('cancel', () => renderInspector());
$('#sessions').onchange = async e => { sessionId = e.target.value; selected = null; await refresh().catch(error); };
$('#refresh').onclick = () => refresh().then(() => toast('已刷新')).catch(error);
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));
document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; document.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('selected', x === b)); renderBlocks(); });
$('#search').oninput = e => { query = e.target.value; renderBlocks(); };
$('#undo').onclick = () => preview({ type: 'undo' });
$('#simulate').onclick = async () => {
  try { if (state.mode === 'demo') state = await api('simulate', {}); else await refresh(); render(); showView('requests'); toast(state.mode === 'demo' ? '已保存演示草稿 · 没有调用模型' : '已刷新请求观测'); } catch (e) { error(e); }
};
$('#budget-edit').onclick = () => openModal('调整上下文预算', `<p class="modal-copy">这是 ContextBudget 管理内容的文本预算，不能代替模型实际窗口和输出预留。固定内容不会被偷偷压缩。</p><input class="modal-input" id="new-budget" aria-label="预算 tokens" type="number" min="100" max="2000000" value="${state.budget}">`, () => preview({ type: 'budget', budget: $('#new-budget').value }), '预览更改');
$('#add-task').onclick = () => openModal('新建任务工作集', '<p class="modal-copy">创建后，在上下文详情中将内容分配到该任务。</p><input class="modal-input" id="new-task" maxlength="60" aria-label="任务名称" placeholder="例如：支付模块">', () => preview({ type: 'task', name: $('#new-task').value }), '预览更改');
$('#reset').onclick = () => openModal('重置演示会话', '<p class="modal-copy">将清空此演示会话的管理记录和快照，恢复内置示例。真实 Harness 会话不受影响。</p>', async () => { state = await api('reset', {}); $('#modal').close(); selected = null; await refresh(); toast('已恢复初始示例'); }, '重置示例');
$('#export').onclick = async () => { try { const data = await api('export?id=' + encodeURIComponent(sessionId)); const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'context-budget-session.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { error(e); } };
$('#import').onclick = () => $('#import-file').click();
$('#import-file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { if (f.size > 8 * 1024 * 1024) throw new Error('文件超过 8 MB'); const imported = JSON.parse(await f.text()); openModal('导入演示数据', '<p class="modal-copy">导入内容将替换当前演示会话。不会写入真实 Harness 会话。</p>', async () => { state = await api('import', { state: imported }); $('#modal').close(); await refresh(); toast('已导入演示数据'); }, '导入'); } catch (e) { error(e); }
  e.target.value = '';
};
refresh().catch(e => { $('#notice').textContent = '无法加载：' + e.message; });
