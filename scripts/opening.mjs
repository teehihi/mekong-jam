// Đếm thế cờ trước bộ ba đầu tiên, không dự đoán tỷ lệ người chơi thua.
import { readdirSync, readFileSync } from 'node:fs';
import { choices, collect, start } from '../src/rules.ts';

for (const name of readdirSync('levels').filter(f => f.endsWith('.json')).sort()) {
  const level = JSON.parse(readFileSync('levels/' + name, 'utf8'));
  const seen = new Set();
  let nearFull = 0;
  let noRescue = 0;
  let firstMatch = Infinity;

  function visit(state) {
    // Chưa ghép lần nào nên tập ô đã lấy quyết định các loại trong bến.
    const key = Object.keys(state.boats).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    const moves = choices(level, state).map(i => collect(level, state, i));
    if (state.dock.length === level.dockCapacity - 1) {
      nearFull++;
      if (moves.length && moves.every(m => m.next.status === 'lost')) noRescue++;
    }
    for (const move of moves) {
      if (move.removed.length) firstMatch = Math.min(firstMatch, state.dock.length + 1);
      else if (move.next.status === 'playing') visit(move.next);
    }
  }
  visit(start(level));
  console.log(`${name} · ghép sớm nhất ở lượt ${Number.isFinite(firstMatch) ? firstMatch : '—'}` +
    ` · ${nearFull} thế còn 1 chỗ trước bộ đầu · ${noRescue} thế buộc thua ở lượt kế`);
}
