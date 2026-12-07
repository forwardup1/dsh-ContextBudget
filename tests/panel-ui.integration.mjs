import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';
import { createApp } from '../src/server.mjs';

const require = createRequire(import.meta.url);
function dependency(name) {
  try { return require(name); } catch {
    const store = resolve(process.env.CONTEXTBUDGET_UI_DEPS || '../deepseek-harness/node_modules/.pnpm');
    const base = name.split('/')[0];
    const pkg = readdirSync(store).find(p => p.startsWith(base + '@'));
    if (!pkg) throw new Error(`Install ${name} or set CONTEXTBUDGET_UI_DEPS to a pnpm store`);
    return require(join(store, pkg, 'node_modules', name));
  }
}
const { JSDOM } = dependency('jsdom');

test('task selection is visibly pending, cancellable and confirmed above the material list', async t => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const React = dependency('react'), ReactDOM = dependency('react-dom/client'), { act } = React;
  let exported;
  runInNewContext(readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load: mod => { exported = mod.factory(name => { if (name === 'react') return React; throw Error(name); }); } } },
    console, setTimeout, clearTimeout,
  });
  const app = createApp({ port: 0, dataDir: mkdtempSync(join(tmpdir(), 'cb-ui-')) });
  await app.listen();
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const request = async (path, input = {}) => {
    const response = await fetch(base + '/api/' + path, path === 'state' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Context-Budget': '1' }, body: JSON.stringify(input) }).catch(e => { throw new Error(`${e.message}: ${e.cause?.message || e.cause}`); });
    const result = await response.json(); if (!response.ok) throw Error(result.error); return result;
  };
  let renderTab;
  const scope = { effect: fn => fn(), remote: {}, slots: { inject: (_name, fn) => fn(), register: (_spec, render) => { renderTab = render; return () => {}; } } };
  exported.apply({ remote: { $mount() {} }, effect: fn => fn(), sidebarRightTabs: { register: () => () => {} }, inject: (_deps, fn) => fn(scope) });
  const root = ReactDOM.createRoot(document.getElementById('root'));
  t.after(async () => { await act(async () => root.unmount()); app.server.closeAllConnections(); await new Promise(r => app.server.close(r)); dom.window.close(); });
  const waitFor = async check => {
    for (let i = 0; i < 120; i++) { if (check()) return; await act(async () => { await new Promise(r => setTimeout(r, 10)); }); }
    assert.ok(check(), 'UI condition timed out: ' + document.body.textContent.slice(0, 1600));
  };
  const click = async el => act(async () => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
  const choose = async value => act(async () => { const el = document.querySelector('select[aria-label="当前任务"]'); el.value = value; el.dispatchEvent(new window.Event('change', { bubbles: true })); });
  const button = label => [...document.querySelectorAll('button')].find(el => el.textContent === label);
  const input = async (label, value) => act(async () => {
    const el = document.querySelector(`input[aria-label="${label}"]`);
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await act(async () => root.render(renderTab({ request, sessionId: 'demo-northstar' })));
  await waitFor(() => document.querySelector('select[aria-label="当前任务"]'));
  await choose('login');
  await waitFor(() => document.querySelector('[aria-label="待确认的修改"]'));
  assert.equal(document.querySelector('select[aria-label="当前任务"]').value, 'login', 'selection must show the pending task rather than snap back');
  assert.equal((await request('state')).activeTask, 'export', 'preview must not apply the task');
  const confirm = button('确认应用');
  const materials = document.querySelector('[aria-label="上下文材料"]');
  assert.ok(materials, 'material browsing has an identifiable region');
  assert.ok(confirm.compareDocumentPosition(materials) & window.Node.DOCUMENT_POSITION_FOLLOWING, 'confirmation precedes the long material list');
  await click(button('取消'));
  assert.equal(document.querySelector('select[aria-label="当前任务"]').value, 'export');
  await choose('login');
  await waitFor(() => button('确认应用'));
  await click(button('确认应用'));
  await waitFor(() => !document.querySelector('[aria-label="待确认的修改"]'));
  assert.equal((await request('state')).activeTask, 'login');
  const filter = document.querySelector('select[aria-label="浏览任务"]');
  assert.ok(filter);
  await act(async () => { filter.value = 'export'; filter.dispatchEvent(new window.Event('change', { bubbles: true })); });
  assert.equal((await request('state')).activeTask, 'login', 'browsing another task does not switch the request');

  await input('新任务名称', '分析异常');
  await click(button('预览新建任务'));
  await waitFor(() => button('确认应用'));
  await input('新任务名称', '分析延迟异常');
  assert.ok(!button('确认应用'), 'editing a task draft invalidates its earlier preview');
  await click(button('预览新建任务'));
  await waitFor(() => button('确认应用'));
  await click(button('确认应用'));
  await waitFor(() => !button('确认应用'));
  const newTask = (await request('state')).tasks.find(task => task.name === '分析延迟异常');
  assert.ok(newTask);
  await act(async () => { filter.value = newTask.id; filter.dispatchEvent(new window.Event('change', { bubbles: true })); });
  assert.equal(document.querySelectorAll('.cb-material').length, 0);
  await click(button('撤销'));
  await waitFor(() => button('确认应用'));
  await click(button('确认应用'));
  await waitFor(() => !button('确认应用'));
  assert.equal(filter.value, 'all', 'undoing task creation resets a filter that no longer exists');
  assert.ok(document.querySelectorAll('.cb-material').length > 0, 'materials reappear after the task filter is invalidated');

  const originalBudget = (await request('state')).budget;
  await input('文本预算', '120000');
  await click(button('预览预算调整'));
  await waitFor(() => button('确认应用'));
  await input('文本预算', '150000');
  assert.ok(!button('确认应用'), 'editing the budget invalidates an earlier preview');
  assert.equal((await request('state')).budget, originalBudget, 'editing a draft never commits it');
});
