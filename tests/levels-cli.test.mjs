import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function fixture(t, rows) {
  const dir = mkdtempSync(join(tmpdir(), 'mekong-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.json');
  writeFileSync(file, JSON.stringify({ id: 6, rows, name: 'Test', hint: '', dockCapacity: 5 }));
  return { file, dir };
}

function check(...args) {
  return spawnSync(process.execPath, ['scripts/check-levels.mjs', ...args], { encoding: 'utf8' });
}

test('Một file bên ngoài, in thứ tự và số lượt tối thiểu', t => {
  const result = check(fixture(t, ['BBB.']).file);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /tối thiểu 3 lượt/);
  assert.match(result.stdout, /2 1 0/);
});

test('Thư mục có màn bắt buộc đầy bến trước khi ghép được ba', t => {
  const result = check(fixture(t, ['BWDBWDB', '######W', '######D', '######.']).dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Không có lời giải/);
});

test('Dữ liệu lỗi bị từ chối trước khi giải', t => {
  const result = check(fixture(t, ['BB.']).file);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /chia hết cho 3/);
});

test('Hết ngân sách chưa đủ kết luận vô nghiệm', t => {
  const result = check(fixture(t, ['BBB.']).file, '--limit', '1');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Chưa kết luận sau 1 trạng thái/);
  assert.doesNotMatch(result.stderr, /Không có lời giải/);
});

test('Ghe ở ô 15 có thể mở lối cho vùng nước tạm bị chặn', async () => {
  const { checkLevel } = await import('../src/check-level.ts');
  const level = { id: 6, name: 'Chợ sớm', hint: '', dockCapacity: 5,
    rows: ['.ggg.', '.#b##', '.cbb.', 'c#c..', '.....'] };
  const result = checkLevel(level);
  assert.equal(result.path?.length, 9);
  assert.equal(result.frames.at(-1)?.status, 'won');
});
