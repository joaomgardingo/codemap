import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settle } from './beats.ts';
import type { GraphNode } from './types.ts';

const node = (id: string, hidden?: boolean): GraphNode => ({ id, kind: 'server', title: id, short: id, plain: '', at: [0, 0], hidden });

test('settle builds on earlier beats and lets later beats clear them', () => {
  const nodes = [node('a'), node('b'), node('spare', true)];
  const steps = [
    { id: 'a', say: '', state: { a: 'fail' as const }, badges: { a: { text: 'down', tone: 'bad' as const } }, hud: [{ label: 'errors', value: '1' }] },
    { id: 'b', say: '', show: ['spare'], hud: [{ label: 'errors', value: '9' }] },
    { id: 'b', say: '', state: { a: 'ok' as const }, badges: { a: { text: '', tone: 'bad' as const } }, hide: ['b'] },
  ];
  const mid = settle(nodes, steps, 1);
  assert.equal(mid.state.a, 'fail');
  assert.ok(mid.visible.has('spare'));
  assert.deepEqual(mid.hud, [{ label: 'errors', value: '9' }]);
  const end = settle(nodes, steps, 2);
  assert.equal(end.state.a, undefined);
  assert.equal(end.badges.a, undefined);
  assert.ok(!end.visible.has('b'));
  assert.ok(!settle(nodes, steps, 0).visible.has('spare'));
});
