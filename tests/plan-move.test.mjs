import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canCollect, start } from '../src/rules.ts';
import { planMove } from '../src/plan-move.ts';
import { solve } from '../src/solver.ts';
import { checkLevel } from '../src/check-level.ts';

const custom = {
  id: 6, name: 'Chợ sớm', hint: '', dockCapacity: 5,
  rows: ['.ggg.', '.#b##', '.cbb.', 'c#c..', '.....'],
};

test('Ô 1 hở cạnh nhưng chỉ đến được bến sau khi dừa ở ô 15 rời chỗ', () => {
  const initial = start(custom);
  assert.equal(canCollect(custom, initial, 1), true);
  assert.deepEqual(planMove(custom, initial, 1), { accepted: false, reason: 'no-route' });
  const first = planMove(custom, initial, 15);
  assert.equal(first.accepted, true);
  assert.equal(first.berth.slot, 0);
  assert.deepEqual(first.channel.cells, [15, 20]);
  assert.equal(initial.boats[15], 'c');
  assert.deepEqual(initial.dock, []);

  const second = planMove(custom, first.move.next, 1);
  assert.equal(second.accepted, true);
  assert.equal(second.berth.slot, 1);
  assert.deepEqual(second.channel.cells, [1, 0, 5, 10, 15, 20]);
  const checked = checkLevel(custom);
  assert.equal(checked.free, 3);
  assert.deepEqual(checked.path, solve(custom).path);
  assert.equal(checked.path.length, 9);
  assert.equal(checked.frames.at(-1).status, 'won');
});

test('Checker vẫn báo túi nước kín do địa hình cố định', () => {
  assert.throws(() => checkLevel({ ...custom, rows: ['.####', '#####', '#####', 'c####', 'cc###'] }),
    /Túi nước kín ở ô 0/);
});

for (const [id, prefix, rescue, fail] of [
  [4, [22, 15, 8, 9], 23, 2],
  [5, [30, 23, 16, 9], 22, 2],
]) {
  test('Màn ' + id + ': ghe thứ năm ghép ba trước khi xét đầy bến', () => {
    const level = JSON.parse(readFileSync(new URL('../levels/0' + id + '.json', import.meta.url)));
    let state = start(level);
    for (const index of prefix) {
      const planned = planMove(level, state, index);
      assert.equal(planned.accepted, true);
      state = planned.move.next;
    }
    assert.equal(state.dock.length, 4);
    const saved = planMove(level, state, rescue).move;
    assert.equal(saved.removed.length, 3);
    assert.equal(saved.next.status, 'playing');
    assert.equal(saved.next.dock.length, 2);
    const lost = planMove(level, state, fail).move;
    assert.equal(lost.next.status, 'lost');
    assert.equal(lost.next.dock.length, 5);
  });
}
