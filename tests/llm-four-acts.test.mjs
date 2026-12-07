import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const dir=new URL('../examples/llm-four-acts/data/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir),'utf8');
test('four-act LLM fixture has consistent trace, aggregate and configuration data',()=>{
  const runs=JSON.parse(read('runs.json'));
  const csv=read('metrics.csv').trim().split(/\r?\n/);
  assert.equal(runs.length,6); assert.equal(new Set(runs.map(r=>r.run_id)).size,6);
  for(const run of runs){
    const config=JSON.parse(read(run.run_id+'.config.json'));
    assert.equal(config.synthetic,true); assert.deepEqual(config,run.config);
    const trace=read(run.run_id+'.log').split('\n').filter(l=>l.startsWith('TRACE ')).map(l=>JSON.parse(l.slice(6)));
    assert.equal(trace.length,30); assert.deepEqual(trace,run.requests);
    for(const q of trace){assert.equal(q.ttft_ms,q.queue_ms+q.prefill_ms);assert.equal(q.e2e_ms,q.ttft_ms+q.decode_ms);}
    for(const key of ['ttft','e2e'])assert.equal(run[key+'_p95_ms'],trace.map(q=>q[key+'_ms']).sort((a,b)=>a-b)[28]);
    assert.equal(run.throughput_tokens_s,trace.reduce((s,q)=>s+q.output_tokens,0)/config.observation_window_seconds);
    assert.ok(csv.includes([run.run_id,true,run.concurrency,run.max_batch_size,run.ttft_p95_ms,run.e2e_p95_ms,run.throughput_tokens_s].join(',')));
  }
  const q=runs[5].requests.find(q=>q.request_id==='q027');
  assert.equal(q.queue_ms,1280); assert.equal(q.prefill_ms,120); assert.equal(q.ttft_ms,1400);
});
