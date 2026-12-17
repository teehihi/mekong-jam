import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DOCK, GAME_H, GAME_W, PIER_POSTS, dockPoint, grid, hitCell, landMask, point } from '../src/layout.ts';

test('Tọa độ chạm và vị trí vẽ cùng dùng một lưới', () => {
  for (const file of readdirSync('levels').filter(name => name.endsWith('.json'))) {
    const level = JSON.parse(readFileSync('levels/' + file, 'utf8'));
    const { left, top, columns, rows, stepX, stepY } = grid(level);
    assert.ok(left >= 0 && left + stepX * columns <= GAME_W);
    assert.ok(top > 0 && top + stepY * rows < dockPoint(0).y - 90);
    for (let i = 0; i < columns * rows; i++) {
      const { x, y } = point(level, i);
      assert.equal(hitCell(level, x, y), i);
      assert.equal(hitCell(level, x + stepX * .49, y - stepY * .49), i);
    }
    for (const [x, y] of [[left - .1, top], [left, top - .1],
      [left + columns * stepX, top], [left, top + rows * stepY], [0, 0], [GAME_W, GAME_H]]) {
      assert.equal(hitCell(level, x, y), -1);
    }
  }
});

test('Năm chỗ đậu theo thứ tự trái qua phải và nằm trong khung hình', () => {
  assert.equal(DOCK.slots, 5);
  assert.equal(PIER_POSTS.length, DOCK.slots + 1);
  for (let slot = 0; slot < DOCK.slots; slot++) {
    const { x, y } = dockPoint(slot);
    assert.ok(x > 0 && x < GAME_W && y > 0 && y < GAME_H);
    if (slot) assert.ok(x - dockPoint(slot - 1).x >= 80);
  }
});

test('Đủ 16 mặt nạ ghép cồn, mỗi bit khớp cạnh bắc, đông, nam, tây', () => {
  for (let mask = 0; mask < 16; mask++) {
    const edge = bit => mask & bit ? '#' : '.';
    const rows = ['.' + edge(1) + '.', edge(8) + '#' + edge(2), '.' + edge(4) + '.'];
    assert.equal(landMask({ rows }, 1, 1), mask);
    const key = 'mud-' + String(mask).padStart(2, '0');
    assert.ok(readFileSync('public/assets/map/tiles/' + key + '.webp').length > 0);
  }
});

test('Hàng/cột trong dữ liệu tự giới hạn kích thước ô, không đổi bến', () => {
  const shape = (columns, rows) => ({ rows: Array(rows).fill('.'.repeat(columns)) });
  const normal = grid(shape(7, 7));
  const wide = grid(shape(9, 7));
  const tall = grid(shape(7, 10));
  for (const level of [shape(7, 7), shape(7, 8), shape(9, 7), shape(7, 10)]) {
    const q = grid(level);
    assert.ok(q.columns * q.stepX <= GAME_W * .92);
    assert.ok(q.rows * q.stepY <= 805);
    assert.ok(q.top + q.rows * q.stepY < dockPoint(0).y - 90);
    const end = q.rows * q.columns - 1;
    const { x, y } = point(level, end);
    assert.equal(hitCell(level, x, y), end);
  }
  assert.ok(wide.stepX < normal.stepX);
  assert.ok(tall.stepY < normal.stepY);
});
