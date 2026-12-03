import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { z } from 'zod';
import { remoteContribution } from './remote.mjs';
export function registerPanelHost(ctx, app) {
 class Controller extends TypertRemoteService {
  constructor(ctx) {super(ctx,'contextBudget');}
  async request(payload) {
   const input=JSON.parse(payload);
   if (!['state','preview','commit'].includes(input.path) || typeof input.id!=='string' || input.id==='demo-northstar') throw new Error('无效的面板请求');
   const base=`http://127.0.0.1:${app.server.address().port}/api/`;
   const response=await fetch(base+input.path+(input.path==='state'?'?id='+encodeURIComponent(input.id):''),input.path==='state'?undefined:{method:'POST',headers:{'Content-Type':'application/json','X-Context-Budget':'1'},body:JSON.stringify({...input,id:input.id})});
   const data=await response.json();
   if(!response.ok) throw new Error(data.error || '面板操作失败');
   return JSON.stringify(data);
  }
 }
 ctx.plugin(Controller);
 ctx.typert.register({package:'dsh-context-budget',face:'host',schemas:[],model:{services:[],events:[],objects:[]},invocations:remoteContribution(z).descriptors});
}
