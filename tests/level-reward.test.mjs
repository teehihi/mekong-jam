import test from 'node:test';
import assert from 'node:assert/strict';
import { levelReward } from '../src/level-reward.ts';

const messy = { nearFull: true, blockedTap: true };
const clean = { nearFull: false, blockedTap: false };

test('Thưởng theo màn, may mắn chỉ dao động 0–7 và không lấn thưởng kỹ năng', () => {
  assert.equal(levelReward({ rank: 1, ...messy }, () => 0), 50);
  assert.equal(levelReward({ rank: 1, ...messy }, () => .999), 57);
  assert.equal(levelReward({ rank: 1, ...clean }, () => .999), 80);
  assert.equal(levelReward({ rank: 2, ...messy }, () => 0), 85);
  assert.equal(levelReward({ rank: 5, ...clean }, () => .999), 220);
});
