import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyRoute, journeyStatuses, journeyStops } from '../src/journey.ts';

const levels = Array.from({ length: 5 }, (_, index) => ({ id: index + 1, district: 'orchard' }));

test('Chặng đầu có 5 màn; hai chặng không có dữ liệu để trống', () => {
  assert.deepEqual(journeyStops(levels).map(x => x.levels.map(level => level.id)), [[1, 2, 3, 4, 5], [], []]);
  const withSixth = [...levels, { id: 6, district: 'market' }];
  assert.deepEqual(journeyStops(withSixth).map(x => x.levels.map(level => level.id)), [[1, 2, 3, 4, 5], [6], []]);
  assert.equal(journeyStops([{ id: 1 }])[0].levels[0].id, 1);
});

test('Giữ màn đã qua có thể chơi lại, mở kế tiếp và khóa phần còn lại', () => {
  assert.deepEqual([...journeyStatuses(levels, new Set())].map(([, status]) => status),
    ['next', 'locked', 'locked', 'locked', 'locked']);
  assert.deepEqual([...journeyStatuses(levels, new Set([1, 3]))].map(([, status]) => status),
    ['done', 'next', 'done', 'locked', 'locked']);
  assert.deepEqual([...journeyStatuses([...levels, { id: 6 }], new Set([1, 2, 3, 4, 5]))].map(([, status]) => status),
    ['done', 'done', 'done', 'done', 'done', 'next']);
});

test('Điểm xuất phát nằm dưới cùng; các điểm luân phiên theo đường cong', () => {
  const path = journeyRoute(6);
  assert.equal(path.length, 6);
  assert.ok(path[0].y > path.at(-1).y);
  assert.deepEqual(path.map(({ x }) => x), [41, 59, 41, 59, 41, 59]);
  assert.deepEqual(journeyRoute(0), []);
});
