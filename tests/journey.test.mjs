import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyStops } from '../src/journey.ts';

test('Chặng đầu có 5 màn; hai chặng không có dữ liệu để trống', () => {
  const levels = Array.from({ length: 5 }, (_, index) => ({ id: index + 1, district: 'orchard' }));
  assert.deepEqual(journeyStops(levels).map(x => x.levels.map(level => level.id)), [[1, 2, 3, 4, 5], [], []]);
  const withSixth = [...levels, { id: 6, district: 'market' }];
  assert.deepEqual(journeyStops(withSixth).map(x => x.levels.map(level => level.id)), [[1, 2, 3, 4, 5], [6], []]);
  assert.equal(journeyStops([{ id: 1 }])[0].levels[0].id, 1);
});
