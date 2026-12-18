import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile, saveProfile } from '../src/home-profile.ts';
import { FINALE, letterTime, payout } from '../src/finale-timing.ts';
import { RoundResult } from '../src/round-result.ts';
import { TIMING } from '../src/timing.ts';

const win = { boats: {}, dock: [], status: 'won' };
const loss = { boats: { 0: 'B' }, dock: [...'BBWDM'], status: 'lost' };

test('Tải hồ sơ cũ, chốt trước hoạt ảnh, tải lại không thưởng thêm, ván mới được tính', t => {
  t.mock.method(Math, 'random', () => 0.5);
  let data = JSON.stringify({ completed: [1, 2, 2], wins: 11, avatar: 'M', name: 'Bến Tre' });
  globalThis.localStorage = { getItem: () => data, setItem: (_, value) => { data = value; } };
  t.after(() => { delete globalThis.localStorage; });
  const user = loadProfile([1, 2, 3]), round = new RoundResult();
  assert.equal(user.completed.size, 2);
  assert.ok(!round.commit({ ...win, status: 'playing' }, user, 2));
  assert.ok(!round.commit({ ...win, dock: ['B'] }, user, 2));
  assert.ok(round.commit(win, user, 3));
  assert.ok(saveProfile(user));
  for (let i = 0; i < 12; i++) {
    assert.equal(round.commit(win, user, 3), false);
    assert.equal(round.commit(loss, user, 2), false);
  }
  assert.deepEqual(round.outcome, { won: true, reward: 147, level: 3 });
  assert.equal(user.wins, 12);
  assert.equal(user.completed.size, 3);
  assert.equal(user.hearts, 5);
  const loaded = loadProfile([1, 2, 3]);
  assert.deepEqual(loaded, user);
  assert.deepEqual(loaded.levelAwards, { 1: 60, 2: 60, 3: 147 });
  round.reset();
  assert.equal(round.outcome, undefined);
  assert.ok(round.commit(win, loaded, 3));
  assert.deepEqual(round.outcome, { won: true, reward: 0, level: 3 });
  assert.equal(loaded.wins, 13);
  assert.ok(saveProfile(loaded));
  assert.equal(loadProfile([1, 2, 3]).completed.size, 3);
});

test('Bến chưa đầy không trừ tim, thông báo thua lặp chỉ mất một tim', () => {
  const user = loadProfile([1, 2, 3]), round = new RoundResult();
  assert.ok(!round.commit({ ...loss, dock: [...'BBWD'] }, user, 2));
  assert.ok(round.commit(loss, user, 2));
  assert.ok(!round.commit(loss, user, 2));
  assert.deepEqual([user.hearts, user.losses, user.completed.size], [4, 1, 0]);
});

test('Chín chữ dồn nhịp, pháo hoa trùng chữ cuối và có thời gian đọc lời khen trước khi đếm xu', () => {
  const hits = Array.from({ length: 9 }, (_, index) => letterTime(index));
  const gaps = hits.slice(1).map((hit, i) => hit - hits[i]);
  const firstLetter = hits[0] - FINALE.letterLead;
  assert.ok(firstLetter > FINALE.boat && firstLetter <= 250);
  assert.ok(gaps[0] < 100 && gaps.at(-1) <= 50);
  assert.ok(gaps.every((gap, i) => gap > 0 && (i === 0 || gap < gaps[i - 1])));
  assert.equal(hits.at(-1), FINALE.burst);
  assert.ok(FINALE.burst <= 1000);
  assert.deepEqual([FINALE.praise, FINALE.coin, FINALE.count, FINALE.paid, FINALE.navigation, FINALE.ready],
    [1500, 2250, 2420, 3050, 3170, 3520]);
  assert.ok(FINALE.coin - FINALE.praise >= 600);
  assert.ok(FINALE.paid + TIMING.result >= 3000 && FINALE.paid + TIMING.result <= 4000);
  assert.ok(FINALE.burst < FINALE.praise && FINALE.praise < FINALE.coin);
  assert.ok(FINALE.coin < FINALE.count && FINALE.paid < FINALE.navigation);
  assert.ok(FINALE.ready + TIMING.result >= 3000 && FINALE.ready + TIMING.result <= 5000);
  assert.equal(payout(60, FINALE.count), 0);
  let prev = 0;
  for (let time = FINALE.count; time < FINALE.paid; time++) {
    const value = payout(60, time);
    assert.ok(value >= prev && value < 60);
    prev = value;
  }
  assert.equal(payout(60, FINALE.paid), 60);
  assert.equal(payout(60, 1e6), 60);
});
