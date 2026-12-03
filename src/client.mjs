import React, { useState, useEffect, useRef } from 'react';
import { z } from 'zod';
import { remoteContribution } from './remote.mjs';
import { loadPanelState } from './panel-load.mjs';
export const inject=['slots','sidebarRightTabs','remote'];
const h=React.createElement;
const modeLabel={full:'原文',summary:'摘录',archived:'已移出'};
const fieldStyle={width:'100%',boxSizing:'border-box',padding:8,border:'1px solid #b8bfd2',borderRadius:6,background:'transparent',color:'inherit',font:'inherit'};
function Panel({request,sessionId}) {
 const [state,setState]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(null),[preview,setPreview]=useState(null),[working,setWorking]=useState(false),[showReadonly,setReadonly]=useState(false);
 const [summary,setSummary]=useState(''),[budget,setBudget]=useState(''),[taskName,setTaskName]=useState('');
 const generation=useRef(0);
 async function refresh(){const current=++generation.current;setWorking(true);setError('');try{const s=await loadPanelState(request,{active:()=>current===generation.current});if(!s||current!==generation.current)return;setState(s);setBudget(String(s.budget));setPreview(null);setError('');}catch(e){if(current===generation.current)setError(e.message);}finally{if(current===generation.current)setWorking(false);}}
 useEffect(()=>{refresh();return()=>{generation.current++;};},[sessionId]);
 async function plan(action){setWorking(true);setPreview(null);setError('');try{setPreview(await request('preview',{action}));}catch(e){setError(e.message);}finally{setWorking(false);}}
 async function commit(){setWorking(true);setError('');try{const next=await request('commit',{token:preview.token});setState(next);setBudget(String(next.budget));setPreview(null);}catch(e){setError(e.message);setPreview(null);}finally{setWorking(false);}}
 const button=(label,onClick,disabled=false)=>h('button',{onClick,disabled:disabled||working,style:{padding:'7px 11px',border:'1px solid #c9d0e8',borderRadius:7,background:'transparent',color:'inherit',cursor:'pointer'}},label);
 const b=state?.blocks.find(b=>b.id===selected),p=state?.projected.find(b=>b.id===selected);
 return h('div',{style:{padding:16,height:'100%',overflow:'auto',boxSizing:'border-box',fontSize:13,color:'var(--dsw-alias-label-primary)',background:'var(--dsw-alias-bg-base)'}},
 h('h3',null,'ContextBudget'),h('p',null,'当前会话的上下文预算 · Token 为文本估算'),button('刷新',refresh),
 error&&h('p',{role:'alert',style:{color:'#c33'}},error),!state?h('p',null,error?'读取未完成，请确认插件已启用，再点击刷新。':'正在读取会话…'):h(React.Fragment,null,
 h('p',null,`${state.stats.current.toLocaleString()} / ${state.budget.toLocaleString()} tokens · 原文 ${state.stats.original.toLocaleString()}`),
 h('p',null,state.busy?'Agent 正在运行，结束后刷新再操作。':'仅改变后续请求，原始会话日志保持完整。'),
 h('progress',{'aria-label':'文本预算占用',max:state.budget,value:Math.min(state.stats.current,state.budget),style:{width:'100%',accentColor:'#585be1'}}),
 h('details',{style:{margin:'12px 0'}},h('summary',null,'预算与任务工作集'),
 h('p',null,'预算是管理目标，不会改变模型的上下文上限。'),
 h('label',null,'文本预算',h('input',{'aria-label':'文本预算',type:'number',min:100,max:2000000,value:budget,onChange:e=>setBudget(e.target.value),style:fieldStyle})),button('预览预算调整',()=>plan({type:'budget',budget:Number(budget)}),state.busy),
 h('label',{style:{display:'block',marginTop:10}},'当前任务',h('select',{'aria-label':'当前任务',value:state.activeTask,disabled:working||state.busy,onChange:e=>plan({type:'switch',task:e.target.value}),style:fieldStyle},state.tasks.filter(t=>t.id!=='shared').map(t=>h('option',{key:t.id,value:t.id},t.name)))),
 h('p',null,'切换任务会暂时收起其他任务的工具结果；共同约束与固定内容继续保留。'),
 h('input',{'aria-label':'新任务名称',placeholder:'新任务名称',value:taskName,onChange:e=>setTaskName(e.target.value),maxLength:60,style:fieldStyle}),button('新建任务',()=>plan({type:'task',name:taskName}),state.busy||!taskName.trim())),
 h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},button('撤销',()=>plan({type:'undo'}),!state.undoCount||state.busy),button(showReadonly?'隐藏只读消息':'查看只读消息',()=>setReadonly(!showReadonly))),
 h('p',null,`可管理 ${state.blocks.filter(b=>!b.protected).length} 项 · 只读 ${state.blocks.filter(b=>b.protected).length} 项`),
 h('div',{style:{marginTop:14,maxHeight:340,overflow:'auto'}},state.blocks.filter(b=>showReadonly||!b.protected).length===0?h('p',null,'暂无可管理的工具结果。请让 Agent 读取文件、搜索代码或运行测试，结束后刷新。普通聊天保持只读。'):state.blocks.filter(b=>showReadonly||!b.protected).map(b=>h('button',{key:b.id,onClick:()=>{setSelected(b.id);setSummary(b.summary||'');setPreview(null);},'aria-pressed':selected===b.id,style:{display:'block',width:'100%',textAlign:'left',padding:10,marginBottom:6,border:selected===b.id?'1px solid #585be1':'1px solid #dbe0ee',borderRadius:8,background:'transparent',color:'inherit',overflowWrap:'anywhere'}},b.title,h('small',{style:{display:'block',opacity:.75}},b.protected?'只读 · 保留需求、指令和调用结构':`${modeLabel[state.projected.find(p=>p.id===b.id)?.mode]||b.mode}${b.pinned?' · 已固定':''} · ${b.raw.length.toLocaleString()} 字符`)))),
 b&&h('section',{style:{borderTop:'1px solid #dbe0ee',marginTop:16,paddingTop:12}},h('h4',null,b.title),b.protected?h('p',null,'此内容保持只读。可管理范围是纯文本工具结果。'):h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},button('压缩摘录',()=>plan({type:'compress',id:b.id}),state.busy||b.pinned),button('恢复原文',()=>plan({type:'restore',id:b.id}),state.busy),button(b.pinned?'取消固定':'固定保留',()=>plan({type:'pin',id:b.id}),state.busy),button('暂时移出',()=>plan({type:'archive',id:b.id}),state.busy||b.pinned)),
 !b.protected&&h('div',null,
 h('label',{style:{display:'block',marginTop:12}},'所属任务',h('select',{'aria-label':'所属任务',style:fieldStyle,value:b.task,disabled:working||state.busy,onChange:e=>plan({type:'assign',id:b.id,task:e.target.value})},state.tasks.map(t=>h('option',{key:t.id,value:t.id},t.name)))),
 h('label',{style:{display:'block',marginTop:12}},'自行编写摘录',h('textarea',{'aria-label':'自行编写摘录',value:summary,onChange:e=>setSummary(e.target.value),rows:4,placeholder:'写下需要继续携带的结论、错误和约束；完整原文仍然保留。',style:fieldStyle})),button('预览自定义摘录',()=>plan({type:'compress',id:b.id,summary}),state.busy||b.pinned||!summary.trim())),
 h('details',{style:{marginTop:12}},h('summary',null,'查看完整原文（不改变输入）'),h('pre',{style:{whiteSpace:'pre-wrap',wordBreak:'break-word',maxHeight:260,overflow:'auto'}},b.raw)),h('h4',null,'下一次输入预览'),h('pre',{style:{whiteSpace:'pre-wrap',wordBreak:'break-word',maxHeight:240,overflow:'auto'}},p?.text)),
 preview&&h('section',{'aria-label':'待确认的修改',style:{padding:12,border:'1px solid #585be1',borderRadius:8,marginTop:12}},h('h4',null,preview.label),h('p',null,`${preview.before.current} → ${preview.after.current} tokens`),h('p',null,'确认后仅作用于后续模型请求。'),preview.changes.map(change=>h('details',{key:change.id},h('summary',null,`${change.title}：${change.before} → ${change.after}`),h('pre',{style:{whiteSpace:'pre-wrap',maxHeight:180,overflow:'auto'}},preview.projected.find(p=>p.id===change.id)?.text))),button('确认应用',commit,state.busy),button('取消',()=>setPreview(null))),
 h('details',{style:{marginTop:18}},h('summary',null,`请求记录（${state.requests.length}）`),h('p',null,'记录本插件在请求钩子中看到的文本；不是完整账单或服务端实测 Token。'),state.requests.slice().reverse().map((r,i)=>h('details',{key:i},h('summary',null,`${new Date(r.at).toLocaleString()} · ${r.tokens.toLocaleString()} 估算 tokens`),h('pre',{style:{maxHeight:260,overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},r.blocks.map(b=>b.text).join('\n\n'))))),
 h('details',{style:{marginTop:12}},h('summary',null,'操作记录'),state.activity.slice(-10).reverse().map((a,i)=>h('p',{key:i},`${new Date(a.at).toLocaleTimeString()} · ${a.label}`)))
 ));
}
export function apply(ctx){
 ctx.remote.$mount(remoteContribution(z));
 ctx.effect(()=>ctx.sidebarRightTabs.register({id:'dsh-context-budget',kind:'context-budget',priority:'builtin',title:()=> 'ContextBudget',guide:[{id:'open',order:35,title:()=> 'ContextBudget',description:()=> '管理当前会话的上下文预算'}]}));
 ctx.inject(['remote.contextBudget'], scope => scope.effect(()=>scope.slots.inject('sidebar.right.pane.tab',()=>scope.slots.register({name:'sidebar.right.pane.tab',key:'dsh-context-budget',inject:sessionId=>({sessionId,request:async(path,input={})=>{const result=await scope.remote.contextBudget.request(JSON.stringify({...input,path,id:sessionId}));if(!result.ok)throw new Error(result.error.message);return JSON.parse(result.value);}})},props=>h(Panel,{...props,key:props.sessionId})))));
}
