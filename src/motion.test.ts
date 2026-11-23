import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pointAt, roundCorners, track } from './motion.ts';

test('pointAt walks the track by length, not by segment count', () => {
  const tr = track([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 10 }]);
  assert.equal(tr.length, 40);
  assert.deepEqual(pointAt(tr, 0.5), { x: 20, y: 0 });
  assert.deepEqual(pointAt(tr, 1), { x: 30, y: 10 });
  assert.deepEqual(pointAt(tr, 2), { x: 30, y: 10 });
});

test('roundCorners keeps both ends and never overshoots a short leg', () => {
  const pts = roundCorners([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 10 }], 16);
  assert.deepEqual(pts[0], { x: 0, y: 0 });
  assert.deepEqual(pts.at(-1), { x: 100, y: 10 });
  assert.ok(pts.every((p) => p.x <= 100 && p.y >= 0 && p.y <= 10));
});
