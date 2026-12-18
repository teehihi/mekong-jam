import test from 'node:test';
import assert from 'node:assert/strict';
import { AVATARS, HEART_INTERVAL, heartCaption, displayName, loadProfile, recordResult, refillHearts, saveProfile } from '../src/home-profile.ts';

test('Tên hiển thị hỗ trợ tiếng Việt, giới hạn 24 ký tự và bỏ khoảng trắng thừa', () => {
  assert.equal(displayName('  Nguyễn   Nhật   Thiên  '), 'Nguyễn Nhật Thiên');
  assert.equal(displayName(' \u202e  '), '');
  assert.equal(displayName('a'.repeat(23) + '🌴🌴'), 'a'.repeat(23) + '🌴');
});

test('Hồ sơ lưu tên và tàu, mỗi màn chỉ tính một lần, bỏ ID màn đã gỡ', () => {
  let json;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: () => json, setItem: (_, value) => { json = value; } } });
  try {
    const user = loadProfile([1, 2, 6]);
    user.name = 'Nguyễn Nhật Thiên';
    user.avatar = 'M';
    user.still = true;
    user.completed.add(1).add(1).add(6);
    user.levelAwards = { 1: 77, 6: 237 };
    user.seenLevels.add(1).add(6).add(2);
    user.wins = 2;
    assert.ok(saveProfile(user));
    assert.deepEqual(loadProfile([1, 2, 6]), user);
    assert.deepEqual([...loadProfile([1, 2]).completed], [1]);
    assert.deepEqual(loadProfile([1, 2]).levelAwards, { 1: 77, 6: 237 });
    assert.equal(recordResult(loadProfile([1, 2, 6]), true, 6), 0);
    assert.deepEqual([...loadProfile([1, 2]).seenLevels], [1, 2]);
    json = '{"avatar":"constructor","name":"  ","completed":[1,1,"2",4]}';
    assert.deepEqual(loadProfile([1, 2]), {
      name: 'Thuyền trưởng', avatar: 'D', still: false, completed: new Set([1]), levelAwards: { 1: 60 }, seenLevels: new Set([1]),
      wins: 1, losses: 0, hearts: 5, nextHeartAt: 0,
    });
    json = '{';
    assert.equal(loadProfile([1]).completed.size, 0);
  } finally { delete globalThis.localStorage; }
});

test('Tắt lưu trữ vẫn dùng được tên và tiến độ trong phiên', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  try {
    const user = loadProfile([1]);
    user.name = 'Bến Tre';
    user.completed.add(1);
    assert.equal(saveProfile(user), false);
    assert.equal(user.name, 'Bến Tre');
    assert.equal(user.completed.size, 1);
  } finally { delete globalThis.localStorage; }
});

test('Chỉ thưởng Xu Bến cho lần thắng đầu mỗi màn; giữ đủ 9 avatar cũ', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const profile = loadProfile([1, 2]);
  assert.equal(Object.keys(AVATARS).filter(id => id === id.toUpperCase()).length, 9);
  assert.equal(recordResult(profile, true, 1), 77);
  assert.equal(recordResult(profile, true, 1), 0);
  assert.equal(recordResult(profile, true, 2), 112);
  assert.equal(profile.wins, 3);
  assert.equal(profile.completed.size, 2);
});

test('Thua trừ tim, hồi dần theo giờ; hết tim vẫn ghi được ván thắng', () => {
  const profile = loadProfile([1]);
  const now = 20_000;
  for (let i = 0; i < 6; i++) recordResult(profile, false, 1, now);
  assert.equal(profile.hearts, 0);
  assert.equal(profile.losses, 6);
  assert.equal(profile.nextHeartAt, now + HEART_INTERVAL);
  assert.equal(refillHearts(profile, now + HEART_INTERVAL - 1), false);
  assert.ok(recordResult(profile, true, 1, now) >= 73);
  assert.equal(refillHearts(profile, now + HEART_INTERVAL * 2), true);
  assert.equal(profile.hearts, 2);
  refillHearts(profile, now + HEART_INTERVAL * 20);
  assert.equal(profile.hearts, 5);
  assert.equal(profile.nextHeartAt, 0);
});

test('Nền tim chỉ hiện Đầy hoặc thời gian đến tim kế tiếp', () => {
  const now = 5000;
  assert.equal(heartCaption(5, 0, now), 'Đầy');
  assert.equal(heartCaption(3, now + HEART_INTERVAL, now), '30:00');
  assert.equal(heartCaption(4, now + 63_200, now), '1:04');
  assert.equal(heartCaption(0, now - 10, now), '0:00');
});
