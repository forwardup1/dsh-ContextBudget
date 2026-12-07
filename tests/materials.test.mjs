import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge } from '../src/harness-bridge.mjs';
import { project } from '../src/core.mjs';
import { describeMaterial } from '../src/materials.mjs';

test('file preview shows content rather than Harness read-file wrapper, preserving raw', () => {
  const raw='<path>C:/runs/llm_006.log</path>\n<type>file</type>\n<content>1: SYNTHETIC TRACE\n2: queue_ms=1280\n</content>';
  const message={content:[{type:'text',text:raw}]};
  const info=describeMaterial({name:'read_file',arguments:'{"path":"C:/runs/llm_006.log"}'},message,{});
  assert.equal(info.snippet,'SYNTHETIC TRACE queue_ms=1280');
  assert.equal(message.content[0].text,raw);
  const ordinary='The <path> tag is part of this research output.';
  assert.equal(describeMaterial({name:'shell'}, {content:[{type:'text',text:ordinary}]},{}).snippet,ordinary);
});

function fixture(name = 'read_file', args = JSON.stringify({ path: 'runs/run_017/config.json' })) {
  const message = { role: 'tool', source: { callId: 'call-17' }, content: [{ type: 'text', text: 'batch_size=8\n'.repeat(200) }] };
  const events = [
    { seq: 0, type: 'tool/call', data: { callId: 'call-17', name, arguments: args, turn: 1, step: 2 } },
    { seq: 1, type: 'tool/result', data: { message, turn: 1, step: 2 } },
  ];
  const session = { id: 'material-test', seq: 2, surface: { nodes: [1] }, eventAt: seq => events[seq], deriveEventMessage: e => e?.data?.message };
  const bridge = createBridge({ sessions: { get: () => session }, agents: { turnBoundaryOf: () => ({ openTurnStartSeq: null }) } });
  return { bridge, session, events, message };
}

test('file material is recognizable from its source rather than a call ID', () => {
  const { bridge } = fixture();
  const block = bridge.read('material-test').blocks[0];
  assert.match(block.displayTitle || block.title, /config\.json/);
  assert.match(block.sourceLabel, /run_017/);
  assert.equal(block.callId, 'call-17');
  assert.equal(block.toolName, 'read_file');
});

test('long source paths retain the actual filename in their readable title', () => {
  const path = 'C:/research/' + 'experiment-configurations/'.repeat(8) + 'run_017/parameters.json';
  const { bridge } = fixture('read_file', JSON.stringify({ path }));
  const block = bridge.read('material-test').blocks[0];
  assert.equal(block.displayTitle, '读取 parameters.json');
  assert.ok(block.sourceLabel.endsWith('run_017/parameters.json'));
  assert.ok(block.sourceLabel.length <= 180);
  assert.equal(JSON.parse(block.sourceArguments).path, path);
});

test('presentation migration preserves existing summaries, assignment and projected content', () => {
  const { bridge, message } = fixture();
  const saved = bridge.read('material-test');
  Object.assign(saved.blocks[0], { title: '工具结果 · call-17', mode: 'archived', summary: 'retain me' });
  delete saved.blocks[0].displayTitle;
  const before = project(saved);
  const after = bridge.read('material-test', saved);
  assert.match(after.blocks[0].displayTitle || '', /config\.json/);
  assert.equal(after.blocks[0].raw, message.content[0].text);
  assert.equal(after.blocks[0].summary, 'retain me');
  assert.equal(after.blocks[0].task, saved.blocks[0].task);
  assert.deepEqual(project(after), before);
});

test('command and unknown-tool materials use factual bounded descriptions', () => {
  const command = fixture('shell', JSON.stringify({ command: 'python evaluate.py --run run_017', description: '检查实验指标' }));
  const block = command.bridge.read('material-test').blocks[0];
  assert.match(block.displayTitle || '', /检查实验指标|evaluate\.py/);
  assert.match(block.sourceLabel, /evaluate\.py/);
  const unknown = fixture('custom_probe', '{broken json');
  assert.doesNotThrow(() => unknown.bridge.read('material-test'));
  assert.ok(unknown.bridge.read('material-test').blocks[0].displayTitle?.length > 0);
});
