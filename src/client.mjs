import React from 'react';
import { z } from 'zod';
import { remoteContribution } from './remote.mjs';
import { Panel } from './panel.mjs';

export const inject = ['slots', 'sidebarRightTabs', 'remote'];
export function apply(ctx) {
  ctx.remote.$mount(remoteContribution(z));
  ctx.effect(() => ctx.sidebarRightTabs.register({ id: 'dsh-context-budget', kind: 'context-budget', priority: 'builtin', title: () => 'ContextBudget', guide: [{ id: 'open', order: 35, title: () => 'ContextBudget', description: () => '管理当前会话的上下文工作集' }] }));
  ctx.inject(['remote.contextBudget'], scope => scope.effect(() => scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
    name: 'sidebar.right.pane.tab', key: 'dsh-context-budget',
    inject: sessionId => ({ sessionId, request: async (path, input = {}) => {
      const result = await scope.remote.contextBudget.request(JSON.stringify({ ...input, path, id: sessionId }));
      if (!result.ok) throw new Error(result.error.message);
      return JSON.parse(result.value);
    } }),
  }, props => React.createElement(Panel, { ...props, key: props.sessionId })))));
}
