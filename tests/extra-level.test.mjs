import assert from 'node:assert/strict';
import test from 'node:test';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { solve } from '../src/solver.ts';
import { start, collect } from '../src/rules.ts';
import { waterway } from '../src/navigation.ts';

// Dùng đúng mã đọc màn và bản sao thư mục dữ liệu. Không đụng đến màn chính.
test('Vite tự nạp thêm một JSON trong bản sao, màn mới có thể chơi tới thắng', async t => {
  const root = mkdtempSync(join(tmpdir(), 'mekong-level-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'src'));
  for (const name of ['levels.ts', 'rules.ts']) copyFileSync('src/' + name, join(root, 'src', name));
  cpSync('levels', join(root, 'levels'), { recursive: true });
  const files = readdirSync('levels').filter(file => file.endsWith('.json'));
  const current = files.map(file => JSON.parse(readFileSync(join('levels', file), 'utf8')));
  const id = Math.max(...current.map(l => l.id)) + 1;
  const extra = { id, name: 'Chợ chiều', hint: '', dockCapacity: 7, rows: ['.BWB.', '.WBW.', '.....'] };
  writeFileSync(join(root, 'levels', String(id).padStart(2, '0') + '.json'), JSON.stringify(extra), { flag: 'wx' });
  const bundle = await build({
    root, configFile: false, publicDir: false, logLevel: 'silent',
    build: { ssr: join(root, 'src/levels.ts'), write: false, minify: false },
  });
  const entry = bundle.output.find(item => item.isEntry);
  const { levels } = await import('data:text/javascript;base64,' + Buffer.from(entry.code).toString('base64'));
  assert.equal(levels.length, current.length + 1);
  const level = levels.at(-1);
  assert.deepEqual(level, extra);
  let state = start(level);
  for (const index of solve(level).path) {
    assert.ok(waterway(level, state, index, 0));
    state = collect(level, state, index).next;
  }
  assert.equal(state.status, 'won');
});
