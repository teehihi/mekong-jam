import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { start, isHidden, choices, canCollect, neighbors, collect, validateLevel } from '../src/rules.ts';
import { solve } from '../src/solver.ts';

const levels = readdirSync('levels').filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync('levels/' + f, 'utf8')));
const find = id => levels.find(level => level.id === id);
const sample = (rows, barriers = []) => ({ id: 42, name: 'Test', hint: '', rows, dockCapacity: 5, barriers });

function replay(level, moves) {
  let state = start(level);
  for (const i of moves) {
    const move = collect(level, state, i);
    assert.ok(move.accepted, 'Nước hợp lệ ở ô ' + i);
    state = move.next;
  }
  return state;
}

test('Chỉ cạnh chung trong lưới là lối ra, không xuyên cồn, đi chéo hay vòng hàng', () => {
  const level = sample(['B#.', 'BB.', '...']);
  const state = start(level);
  assert.deepEqual(neighbors(level, 0), [3]);
  assert.equal(canCollect(level, state, 0), false);
  assert.equal(canCollect(level, state, 3), true);
  assert.equal(canCollect(level, replay(level, [3]), 0), true);
  assert.equal(collect(level, state, 0).reason, 'blocked');
});

test('Gờ đất chặn hai chiều, chỉ chặn cạnh được khai báo', () => {
  const level = sample(['BBB', '...'], [[[1, 1], [0, 1]]]);
  assert.deepEqual(neighbors(level, 1), [2, 0]);
  assert.ok(!neighbors(level, 4).includes(1));
  assert.deepEqual(choices(level, start(level)), [0, 2]);
  assert.ok(canCollect(level, replay(level, [0]), 1));
});

test('Nước trống nằm trong vũng kín vẫn mở mặt tàu', () => {
  const level = sample(['#####', '#BBB#', '##.##', '#####']);
  assert.deepEqual(choices(level, start(level)), [7]);
  assert.equal(replay(level, [7, 6, 8]).status, 'won');
});

test('Trạng thái bất biến, chạm trùng, nước trống và ngoài bàn không thêm lượt', () => {
  const level = find(1);
  const before = start(level);
  const move = collect(level, before, 6);
  assert.deepEqual(before, start(level));
  assert.deepEqual(move.next.dock, ['y']);
  for (const i of [6, 0, -1, 25]) assert.equal(collect(level, move.next, i).reason, 'missing');
  assert.deepEqual(start(level).dock, []);
});

test('Ba tàu không sát nhau vẫn ghép, giữ thứ tự các tàu còn lại', () => {
  const level = find(1);
  const before = replay(level, [6, 16, 7, 17]);
  const move = collect(level, before, 8);
  assert.deepEqual(move.removed, [0, 2, 4]);
  assert.equal(move.arrival, 4);
  assert.deepEqual(move.next.dock, ['g', 'g']);
  const win = collect(level, move.next, 18).next;
  assert.equal(win.status, 'won');
  assert.deepEqual(win.dock, []);
  assert.equal(collect(level, win, 18).reason, 'finished');
});

for (const [id, prefix, rescue, fail] of [
  [4, [22, 15, 8, 9], 23, 2],
  [5, [30, 23, 16, 9], 22, 2]
]) {
  test('Màn ' + id + ' · cùng 4 ô đã lấp, lượt thứ 5 có thể cứu bến hoặc thua', () => {
    const level = find(id);
    const before = replay(level, prefix);
    assert.equal(before.dock.length, 4);
    const saved = collect(level, before, rescue);
    const lost = collect(level, before, fail);
    assert.equal(saved.next.status, 'playing');
    assert.equal(saved.next.dock.length, 2);
    assert.equal(saved.removed.length, 3);
    assert.equal(lost.next.dock.length, 5);
    assert.equal(lost.next.status, 'lost');
    assert.equal(collect(level, lost.next, rescue).reason, 'finished');
    assert.deepEqual(start(level).dock, []);
  });
}

test('Màn 5 · chọn sai thứ tự có thể mất mọi cơ hội ghép dù còn một chỗ', () => {
  const level = find(5);
  const state = replay(level, [30, 32, 33, 36]);
  const moves = choices(level, state);
  assert.ok(moves.length > 1);
  assert.ok(moves.every(i => collect(level, state, i).next.status === 'lost'));
});

test('Từ chối dữ liệu hỏng ngay lúc đọc', () => {
  const valid = sample(['BBB', '...']);
  for (const patch of [
    { id: 0 }, { dockCapacity: 7 }, { dockCapacity: 4 }, { rows: [] }, { rows: ['...'] },
    { rows: ['BB.'] }, { rows: ['BBB?'] }, { rows: ['BBB', '..'] }, { rows: ['BBB.....'] },
    { barriers: [[[0, 0], [1, 1]]] }, { barriers: [[[0, 1], [0, 3]]] },
    { barriers: [[[0, 1], [1, 1]], [[1, 1], [0, 1]]] }, { barriers: [[null]] },
    { rows: ['BBB', '.#.'], barriers: [[[0, 1], [1, 1]]] }
  ]) assert.throws(() => validateLevel({ ...valid, ...patch }), /Màn /);
});

test('Solver phân biệt vô nghiệm và dừng vì quá giới hạn', () => {
  const impossible = sample(['BBB']);
  assert.deepEqual(solve(impossible), { path: null, visited: 1, capped: false });
  assert.deepEqual(solve(find(1), 1), { path: null, visited: 1, capped: true });
  const tight = sample(['.BWDBWD', '######D', '###..BW'], [[[2,4],[2,5]]]);
  assert.equal(solve(tight).path, null);
});

for (const level of levels) {
  test('Mô phỏng lại lời giải màn ' + level.id, () => {
    const { path, capped } = solve(level);
    assert.ok(path);
    assert.equal(capped, false);
    assert.equal(path.length, Object.keys(start(level).boats).length);
    assert.deepEqual(replay(level, path), { boats: {}, dock: [], status: 'won' });
  });
}

test('Ghe ẩn chỉ mở khi ghe kề cạnh rời ô, chơi lại phủ bạt như cũ', () => {
  const level = find(6);
  const initial = start(level);
  assert.equal(collect(level, initial, 7).accepted, false);
  const next = replay(level, [6]);
  assert.equal(canCollect(level, next, 7), true);
  assert.equal(next.boats[7], 'y');
  assert.equal(isHidden(level, start(level), 7), true);
  const pair = find(7);
  const opened = replay(pair, [13, 9]);
  for (const i of [8, 10]) {
    assert.equal(isHidden(pair, start(pair), i), true);
    assert.equal(canCollect(pair, opened, i), true);
  }
});

test('Không mở chéo, qua gờ đất, hay khi chỉ có nước trống ban đầu', () => {
  const level = { ...sample(['yy.', 'y..'], [[[0,0],[0,1]]]), hidden: [[0,1]] };
  assert.equal(isHidden(level, replay(level, [3, 0]), 1), true);
  assert.equal(solve(level).path, null);
  for (const hidden of [[[1,1]], [[0,0],[0,0]], [[0,3]], null]) {
    assert.throws(() => start({ ...level, hidden }));
  }
});

for (const [id, path] of [[21,[28,23,18,13,8]], [22,[44,37,30,23,16]], [23,[37,30,23,22,21]]]) {
  test('Chợ đêm ' + id + ' · đầy bến, chơi lại khôi phục toàn bộ bạt', () => {
    const level = find(id);
    assert.equal(replay(level, path).status, 'lost');
    const fresh = start(level);
    assert.equal(fresh.dock.length, 0);
    for (const [r,c] of level.hidden) assert.ok(isHidden(level, fresh, r*level.rows[0].length+c));
  });
}
