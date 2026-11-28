import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildGraph } from './graph.ts';

test('the example map builds with every anchor resolved, before and after', async () => {
  const { graph, errors } = await buildGraph(join(import.meta.dirname, '..', 'examples', 'bookshop'));
  assert.deepEqual(errors, []);
  const before = graph.scenes[0].journeys.find((j) => j.id === 'pay-before')!;
  assert.equal(before.steps[3].code?.at, 'base');
  assert.ok(graph.scenes[0].nodes.some((n) => n.change === 'added'));
});

test('a stale anchor, a broken pair, a missing block and an unknown kind are all reported', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'codemap-'));
  writeFileSync(join(dir, 'a.ts'), 'export const one = 1;\nexport const one2 = 2;\n');
  writeFileSync(
    join(dir, 'map.ts'),
    `export default {
      title: 'T',
      sources: { app: { path: '.', url: 'javascript:alert(1)' } },
      system: {
        id: 'system', title: 'T', subtitle: '',
        nodes: [
          { id: 'x', kind: 'server', at: [0, 0], short: 'x', title: 'x', plain: 'x', anchor: { file: 'app/a.ts', find: 'export const one' } },
          { id: 'y', kind: 'robot', at: [1, 0], short: 'y', title: 'y', plain: 'y' },
        ],
        edges: [],
        journeys: [
          { id: 'j1', title: 'j', trigger: 't', version: 'after', pair: 'nope', steps: [{ id: 'ghost', say: 's' }] },
        ],
      },
    };`,
  );
  const { errors } = await buildGraph(dir);
  assert.ok(errors.some((e) => e.includes('found 2 times')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('pair nope')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('missing block ghost')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('must start with http')), errors.join('\n'));
  assert.ok(errors.some((e) => e.includes('unknown kind "robot"') && e.includes('sqldb')), errors.join('\n'));
});
