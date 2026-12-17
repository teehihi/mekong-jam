import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choices, collect, start } from '../src/rules.ts';
import { solve } from '../src/solver.ts';
import { planBerth } from '../src/berths.ts';
import { hullLength, dockPoint } from '../src/layout.ts';
import { approachTime, positionAt, reserveTrip, waterway } from '../src/navigation.ts';
import { TIMING } from '../src/timing.ts';

const level = n => JSON.parse(readFileSync('levels/0' + n + '.json', 'utf8'));

function burst(board, taps, interval) {
  let state = start(board), now = 0, freeAt = 0;
  const pending = [], landed = [];
  for (const i of taps) {
    now += interval;
    const move = collect(board, state, i);
    assert.ok(move.accepted);
    const plan = planBerth(state.dock, move.fruit);
    const channel = waterway(board, state, i, plan.slot);
    const triple = move.removed.length > 0;
    const booked = reserveTrip(board, channel, plan, triple, now, freeAt, pending);
    const { trip, makeRoomAt } = booked;
    assert.ok(trip.start >= now + TIMING.anticipation);
    const approach = trip.start + approachTime(trip.path);
    assert.ok(approach >= freeAt + TIMING.clearance - .001, 'bến phải rảnh khi ghe tới');
    if (plan.shiftCount) {
      assert.ok(makeRoomAt >= freeAt - .001);
      assert.ok(makeRoomAt + TIMING.makeRoom <= approach);
    } else assert.equal(makeRoomAt, Infinity);
    for (const earlier of pending) {
      assert.ok(trip.end >= earlier.end + TIMING.betweenArrivals - .001);
      for (let t = trip.start; t < earlier.end; t += 1) {
        const a = positionAt(earlier, t), b = positionAt(trip, t);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= hullLength(board), 'hai ghe cùng luồng');
      }
    }
    const end = positionAt(trip, trip.end);
    assert.deepEqual({ x: end.x, y: end.y }, dockPoint(plan.slot));
    landed.splice(plan.slot, 0, move.fruit);
    if (triple) assert.deepEqual(landed.splice(plan.slot - 2, 3), Array(3).fill(move.fruit));
    assert.deepEqual([...landed].sort(), [...move.next.dock].sort());
    assert.equal(collect(board, move.next, i).accepted, false, 'không thể lấy lại tàu đã chạm');
    freeAt = booked.freeAt;
    state = move.next;
    pending.push(trip);
  }
  return state;
}

for (const id of [1, 2, 3, 4, 5]) {
  test('Chạm dồn màn ' + id + ' · giữ tuyến, thứ tự cập và chờ dồn xong', () => {
    const board = level(id);
    for (const gap of [0, 85, 315]) {
      const state = burst(board, solve(board).path, gap);
      assert.equal(state.status, 'won');
      assert.equal(state.dock.length, 0);
    }
  });
}

test('Tranh ô cuối ở màn 5 · chốt ghép trước khi báo đầy', () => {
  const board = level(5), taps = [30, 23, 16, 9, 2, 3];
  const rescue = burst(board, [...taps, 33], 20);
  assert.equal(rescue.status, 'playing');
  assert.equal(rescue.dock.length, 4);
  assert.equal(burst(board, [...taps, 36], 20).status, 'lost');
});

test('Phản hồi gọn khi bến rảnh, kể cả luồng quay đầu', () => {
  assert.ok(TIMING.anticipation < 80);
  assert.ok(TIMING.join + TIMING.match <= 180);
  const board = level(5), state = start(board);
  for (const i of choices(board, state)) {
    const { trip } = reserveTrip(board, waterway(board, state, i, 0),
      { slot: 0, shiftCount: 0 }, false, 0, 0, []);
    assert.ok(trip.end < 680);
  }
});
