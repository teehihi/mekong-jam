import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getOnlineLevels, readLevelFeed } from '../src/level-feed.ts';

const original = { id: 5, name: 'Gốc', hint: '', rows: ['yyy'], dockCapacity: 5 };
const newLevel = { ...original, id: 6, name: 'Ghe tím', rows: ['vvv'] };
const bundle = [original];
const feed = (...levels) => ({ version: 1, levels });

test('Nhận màn JSON mới theo ID và không sửa danh sách màn gốc', () => {
  const result = readLevelFeed(feed({ ...newLevel, id: 7 }, newLevel), bundle);
  assert.deepEqual(result.map(x => x.id), [6, 7]);
  assert.deepEqual(bundle.map(x => x.id), [5]);
});

test('Từ chối ghi đè, trùng ID, sai phiên bản hoặc lưới không hợp lệ', () => {
  for (const bad of [feed(original), feed(newLevel, newLevel),
    feed({ ...newLevel, rows: ['vv'] }), { version: 2, levels: [] }]) {
    assert.throws(() => readLevelFeed(bad, bundle));
  }
});

test('Chỉ nạp HTTPS; mất mạng hoặc JSON lỗi vẫn dùng màn gốc', async t => {
  const mocked = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(feed(newLevel))));
  assert.deepEqual(await getOnlineLevels('http://example.com/levels.json', bundle), []);
  assert.equal(mocked.mock.callCount(), 0);
  assert.deepEqual((await getOnlineLevels('https://example.com/levels.json', bundle)).map(x => x.id), [6]);
  mocked.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.deepEqual(await getOnlineLevels('https://example.com/levels.json', bundle), []);
  mocked.mock.mockImplementation(async () => new Response('not a catalog'));
  assert.deepEqual(await getOnlineLevels('https://example.com/levels.json', bundle), []);
});
