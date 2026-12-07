/** Factual presentation only: never infer research conclusions from tool names. */
const clean = (value, limit = 120) => typeof value === 'string'
  ? value.replace(/\u001b\[[0-9;]*m/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
  : '';
const leaf = path => path.split(/[\\/]/).filter(Boolean).at(-1) || path;
function previewContent(raw, kind) {
  // Strip only the recognized read-file envelope, only for display. Never change source text.
  if (kind !== 'file') return raw;
  const envelope = raw.match(/^\s*<path>[^\n]*<\/path>\s*<type>file<\/type>\s*<content>([\s\S]*)<\/content>\s*$/);
  return envelope ? envelope[1].replace(/^\s*\d+: ?/gm, '').trim() : raw;
}
export function describeMaterial(call, message, event) {
  const toolName = clean(call?.name, 100);
  let args = {};
  try { const parsed = JSON.parse(call?.arguments || '{}'); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed; } catch { /* Unknown tools keep their raw arguments in source details. */ }
  const path = clean(args.path || args.file_path || args.filename || args.file || args.target_file, Infinity);
  const pathLabel = path.length > 180 ? `…${path.slice(-179)}` : path;
  const command = clean(args.command || args.cmd || args.script, 180);
  const description = clean(args.description || args.justification || args.title, 90);
  const query = clean(args.query || args.pattern || args.search, 100);
  const raw = (message.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  let kind = 'tool', displayTitle, sourceLabel = '';
  if (/search|grep|find/i.test(toolName)) {
    kind = 'search'; displayTitle = `搜索${query ? `：${query}` : path ? `：${leaf(path)}` : '结果'}`; sourceLabel = pathLabel || query;
  } else if (path && /read|view|open|cat/i.test(toolName)) {
    kind = 'file'; displayTitle = `读取 ${leaf(path)}`; sourceLabel = pathLabel;
  } else if (path && /write|edit|patch|save/i.test(toolName)) {
    kind = 'edit'; displayTitle = `修改 ${leaf(path)}`; sourceLabel = pathLabel;
  } else if (command || /shell|bash|exec|run_code|python|powershell/i.test(toolName)) {
    kind = 'command'; displayTitle = description || `运行 ${clean(command || toolName, 80)}`; sourceLabel = command || clean(args.code, 160);
  } else if (path) {
    kind = 'file'; displayTitle = `${toolName || '文件'}：${leaf(path)}`; sourceLabel = pathLabel;
  } else {
    displayTitle = description || (toolName ? `${toolName} 返回结果` : '工具返回内容');
  }
  return {
    displayTitle: clean(displayTitle, 100), sourceLabel, kind,
    snippet: clean(previewContent(raw, kind), 120), toolName, callId: message.source?.callId || '',
    sourceArguments: call?.arguments || '', isError: message.isError === true,
    turn: event?.data?.turn ?? call?.turn, step: event?.data?.step ?? call?.step,
  };
}
