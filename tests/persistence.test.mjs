import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge } from '../src/harness-bridge.mjs';
import { plan, commitPlan } from '../src/core.mjs';
test('compression leaves durable session events untouched and projects only matching tool result', () => {
 const message = {role:'tool',source:{callId:'c1'},content:[{type:'text',text:'long original log'.repeat(100)}]};
 const event = {seq:0,type:'tool/result',data:{message}};
 const session = {id:'s',seq:1,surface:{nodes:[0]},eventAt:()=>event,deriveEventMessage:()=>message,append:()=>{throw Error('must not append durable events')}};
 const bridge=createBridge({sessions:{get:()=>session},agents:{turnBoundaryOf:()=>({openTurnStartSeq:null})}});
 const before=bridge.read('s');
 const next=bridge.apply(before,commitPlan(before,plan(before,{type:'compress',id:'event-0',summary:'short'})));
 assert.equal(session.seq,1);
 assert.equal(bridge.read('s',next).blocks[0].mode,'summary');
 const projected=bridge.projectMessages('s',[message],next);
 assert.match(projected[0].content[0].text,/short/);
 assert.equal(message.content[0].text,'long original log'.repeat(100));
 assert.equal(bridge.projectMessages('s',[{...message,source:{callId:'other'}}],next)[0].content[0].text,'long original log'.repeat(100));
});
