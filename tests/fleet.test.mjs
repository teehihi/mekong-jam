import test from 'node:test';
import assert from 'node:assert/strict';
import { fleetCatalog, newlyDiscoveredBoats } from '../src/fleet.ts';

const levels = [
  { id: 1, rows: ['B.W'] },
  { id: 2, rows: ['.DB'] },
  { id: 3, rows: ['M.D'] },
];

test('Ô avatar và ghe dự trữ; chỉ mở ghe khi người chơi đã gặp', () => {
  const opened = seen => fleetCatalog(levels, new Set(seen)).filter(b => b.discovered).map(b => b.avatar);
  assert.deepEqual(opened([]), ['B']);
  assert.deepEqual(opened([1]), ['B', 'W']);
  assert.deepEqual(opened([1, 2]), ['B', 'W', 'D']);
  assert.deepEqual(opened([1, 2, 3]), ['B', 'W', 'D', 'M']);
  const full = fleetCatalog(levels, new Set([1, 2, 3]));
  assert.equal(full.length, 9);
  assert.equal(full.filter(b => !b.discovered).length, 5);
  assert.equal(full.filter(b => b.collectible).length, 4);
});

test('Ghe khóa chỉ có tên ???, không có trái cây, tên hay gợi ý màn', () => {
  const fleet = fleetCatalog(levels, new Set());
  for (const boat of fleet.filter(b => !b.discovered)) {
    assert.equal(boat.name, '???');
    assert.deepEqual(Object.keys(boat).sort(), ['avatar', 'collectible', 'discovered', 'name']);
  }
});

test('Thông báo chỉ chứa ghe mới gặp, không lặp khi quay lại một màn', () => {
  const before = new Set([1]);
  const after = new Set([1, 2, 3]);
  assert.deepEqual(newlyDiscoveredBoats(levels, before, after).map(b => b.name), ['Thanh long', 'Măng cụt']);
  assert.deepEqual(newlyDiscoveredBoats(levels, after, after), []);
});
