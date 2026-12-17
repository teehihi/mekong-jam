import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { start, collect } from '../src/rules.ts';
import { planBerth } from '../src/berths.ts';
import { waterway, route, schedule, approachTime, positionAt } from '../src/navigation.ts';
import { dockPoint, approachY } from '../src/layout.ts';

const level = n => JSON.parse(readFileSync('levels/0' + n + '.json', 'utf8'));

function play(id, taps) {
  const board = level(id);
  let state = start(board);
  const visible = [];
  const steps = [];
  for (const i of taps) {
    const move = collect(board, state, i);
    assert.ok(move.accepted);
    const { slot, shiftCount } = planBerth(state.dock, move.fruit);
    const channel = waterway(board, state, i, slot);
    const path = route(board, channel, slot);
    const trip = schedule(board, path, 0, []);
    const p = positionAt(trip, approachTime(path));
    assert.ok(p.y <= approachY(board) + .01 && p.y >= approachY(board) - 1);
    const dock = dockPoint(slot);
    assert.equal(path.at(-1).x, dock.x);
    visible.splice(slot, 0, move.fruit);
    assert.ok(visible.length <= 7);
    const joined = visible.join('');
    if (move.removed.length) assert.deepEqual(visible.splice(slot - 2, 3), Array(3).fill(move.fruit));
    state = move.next;
    assert.deepEqual([...visible].sort(), [...state.dock].sort());
    steps.push({ slot, shiftCount, joined, after: visible.join(''), result: state.status });
  }
  return steps;
}

test('Màn 4 · sau BBWW, ghe B phải vào ô 3, hai W nhường chỗ và ở lại', () => {
  const steps = play(4, [27, 33, 20, 22, 19]);
  assert.equal(steps[3].after, 'BBWW');
  assert.deepEqual(steps[4], { slot: 2, shiftCount: 2, joined: 'BBBWW', after: 'WW', result: 'playing' });
});

test('Thứ tự xen kẽ và nhóm đã ghép ra khỏi bến', () => {
  const steps = play(1, [6, 16, 7, 17, 8, 18]);
  assert.deepEqual(steps.map(s => s.after), ['B', 'BW', 'BBW', 'BBWW', 'WW', '']);
  assert.equal(steps.at(-1).result, 'won');
});

test('Màn 5 · chỉ xét đầy sau khi thử ghép ở lượt 7', () => {
  const first = [30, 23, 16, 9, 2, 3];
  const rescue = play(5, [...first, 33]);
  assert.equal(rescue[5].after, 'OOWWBD');
  assert.deepEqual(rescue[6], { slot: 4, shiftCount: 2, joined: 'OOWWWBD', after: 'OOBD', result: 'playing' });
  const full = play(5, [...first, 36]);
  assert.equal(full[6].after, 'OOWWBDD');
  assert.equal(full[6].result, 'lost');
});

test('Mọi chuỗi bến chưa đầy · so vị trí chèn với thứ tự nhóm xuất hiện đầu tiên', () => {
  function tryGroup(dock) {
    const grouped = [...new Set(dock)].flatMap(f => dock.filter(c => c === f));
    for (const fruit of 'BWDO') {
      const { slot, shiftCount } = planBerth(dock, fruit);
      const same = grouped.lastIndexOf(fruit);
      assert.equal(slot, same === -1 ? grouped.length : same + 1);
      assert.equal(shiftCount, grouped.length - slot);
      if (dock.length < 6 && dock.filter(f => f === fruit).length < 2) tryGroup([...dock, fruit]);
    }
  }
  tryGroup([]);
});
