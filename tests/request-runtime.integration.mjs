import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = resolve(process.env.CONTEXTBUDGET_TEST_RUNTIME || '.state/desktop-0.2.2-rc.5');
const load = name => import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai', name, 'lib/index.js')).href);
const { Context } = await load('cordis');
const { LlmRuntime, LlmAdapter, createToolResultMessage } = await load('dsh-llm');
import { requestHook } from '../src/request-hook.mjs';
test('desktop runtime dispatches a frozen projected request exactly once', async () => {
 const ctx=new Context(), fiber=ctx.plugin(LlmRuntime); await fiber.await();
 const seen=[];
 class Adapter extends LlmAdapter {async *stream(options){seen.push(options);yield {type:'finish',reason:{kind:'stop'}};}}
 const dispose=ctx.llm.registerAdapter(['test'],new Adapter());
 const original=createToolResultMessage({callId:'c1',content:[{type:'text',text:'original'}],isError:false});
 const changed={...original,content:[{type:'text',text:'excerpt'}]};
 ctx.on('llm/stream',requestHook({projectMessages:()=>[changed],observe:()=>{}},()=>({})));
 const request=Object.freeze({provider:'test',model:'test',sessionId:'s',messages:Object.freeze([original]),tools:[]});
 try {
  const prepared=await ctx.llm.prepareCall({provider:'test',model:'test'});
  const chunks=[];for await(const chunk of prepared.stream(request))chunks.push(chunk);
  assert.equal(chunks.at(-1).reason.kind,'stop');assert.equal(seen.length,1);
  assert.equal(seen[0].messages[0].content[0].text,'excerpt');assert.equal(original.content[0].text,'original');
 }finally{dispose();await fiber.dispose();}
});
