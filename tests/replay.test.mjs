import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardForRound } from '../src/replay.ts';
import { checkLevel } from '../src/check-level.ts';
import { colorOf } from '../src/rules.ts';

for (let id = 1; id <= 20; id++) {
  test('Bốn bàn khác nhau, thắng được, không lặp ngay · ' + id, () => {
    const level = JSON.parse(readFileSync('levels/' + String(id).padStart(2,'0') + '.json'));
    const mask = rows => rows.join('').replace(/[a-z]/g,'x');
    const terrain = rows => rows.map(row => row.replace(/[^#]/g,'.'));
    const fruits = rows => [...rows.join('')].filter(colorOf).sort();
    const masks = new Set([mask(level.rows)]);
    assert.equal(boardForRound(level, false), level);
    let previous = level.rows;
    for (let n = 0; n < 8; n++) {
      const board = boardForRound(level, true);
      assert.notDeepEqual(board.rows, previous);
      previous = board.rows;
      if (n >= 4) continue;
      assert.deepEqual(terrain(board.rows), terrain(level.rows));
      assert.deepEqual(fruits(board.rows), fruits(level.rows));
      assert.deepEqual(board.hidden, level.hidden);
      assert.equal(board.dockCapacity, 5);
      masks.add(mask(board.rows));
      assert.equal(checkLevel(board, 550).frames.at(-1).status, 'won');
    }
    assert.equal(masks.size, 5);
  });
}

test('Màn ngoài kho giữ nguyên bố cục', () => {
  const extra = { id: 500, rows: ['ggg.'] };
  assert.equal(boardForRound(extra, true), extra);
});
