import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../src/server.mjs';

const fixture = () => JSON.parse(readFileSync(new URL('../examples/group-meeting/demo-state.json',import.meta.url),'utf8'));
test('meeting demo metrics agree with source logs and disclose incomparable settings', () => {
  const state = fixture();
  for (const [id,expected] of [['run_001',80],['run_002',48],['run_003',110]]) {
    const log = state.blocks.find(b=>b.id===id+'-log').raw;
    const values = [...log.matchAll(/phase=complete latency_ms=(\d+)/g)].map(m=>Number(m[1])).sort((a,b)=>a-b);
    assert.equal(values.length,20);
    assert.equal(values[Math.ceil(.95*values.length)-1],expected);
  }
  assert.equal(JSON.parse(state.blocks.find(b=>b.id==='run_003-config').raw).concurrency,4);
  assert.match(state.blocks.find(b=>b.id==='meeting-brief').raw,/不能直接断言/);
});
test('isolated meeting preview resets to the meeting scenario and persists its changes', async t => {
  const dataDir = mkdtempSync(join(tmpdir(),'cb-meeting-'));
  const app = createApp({port:0,dataDir,demoFactory:fixture});
  await app.listen();
  t.after(async()=>{ app.server.closeAllConnections(); await new Promise(r=>app.server.close(r)); rmSync(dataDir,{recursive:true,force:true}); });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const reset = await fetch(base+'/api/reset',{method:'POST',headers:{'Content-Type':'application/json','X-Context-Budget':'1'},body:'{}'});
  assert.equal(reset.status,200);
  const state = await reset.json();
  assert.match(state.title,/组会前一晚/);
  assert.equal(state.blocks.length,9);
  assert.equal(state.activeTask,'compare');
  assert.equal(state.revision,1);
  assert.equal(app.loadState('demo-northstar').title,state.title);
});
