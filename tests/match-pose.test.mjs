import test from 'node:test';
import assert from 'node:assert/strict';
import { matchPose } from '../src/berths.ts';
import { TIMING } from '../src/timing.ts';

test('Bộ ba nhấc lên trước pop, không biến mất trước đỉnh', () => {
  assert.deepEqual(matchPose(0), { lift: 0, alpha: 1, popped: false, done: false });
  assert.ok(matchPose(TIMING.matchLift - 1).lift > 20);
  assert.equal(matchPose(TIMING.matchLift - 1).alpha, 1);
  assert.equal(matchPose(TIMING.matchLift - 1).popped, false);
  assert.equal(matchPose(TIMING.matchLift).popped, true);
  assert.equal(matchPose(TIMING.matchLift * 1.5, true).lift, 0);
  assert.deepEqual(matchPose(TIMING.match), { lift: 25, alpha: 0, popped: true, done: true });
});
