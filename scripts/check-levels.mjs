import { readdirSync, readFileSync } from 'node:fs';
import { choices, collect, start } from '../src/rules.ts';
import { waterway } from '../src/navigation.ts';
import { solve } from '../src/solver.ts';

const names = readdirSync('levels').filter(f => f.endsWith('.json')).sort();
const ids = new Set();
if (!names.length) throw Error('Chưa có màn');
for (const name of names) {
  try {
    const level = JSON.parse(readFileSync('levels/' + name, 'utf8'));
    let state = start(level);
    if (ids.has(level.id)) throw Error('Trùng ID ' + level.id);
    ids.add(level.id);
    // Mỗi lần lấy tàu chỉ mở rộng vùng nước hiện có.
    // Kiểm tất cả ô nước ban đầu để loại túi kín trước khi chạy solver.
    for (const [i, cell] of [...level.rows.join('')].entries()) {
      if (cell === '.' && !waterway(level, state, i, 0)) throw Error('Túi nước kín ở ô ' + i);
    }
    const count = Object.keys(state.boats).length;
    const free = choices(level, state).length;
    const { path, visited, capped } = solve(level);
    if (capped) throw Error(`Chưa kết luận sau ${visited} trạng thái`);
    if (!path) throw Error('Không có lời giải');
    for (const index of path) {
      const move = collect(level, state, index);
      if (!move.accepted) throw Error(`Nước sai ở ô ${index}`);
      state = move.next;
    }
    if (state.status !== 'won' || path.length !== count) throw Error('Chưa thắng sau mô phỏng');
    console.log(`${name} · ${level.name} · ${free}/${count} tàu mở · ${visited} trạng thái · thắng sau ${path.length} lượt`);
    console.log('  Ô (từ 0, theo hàng):', path.join(' '));
  } catch (error) {
    console.error(name, error.message);
    process.exitCode = 1;
  }
}
