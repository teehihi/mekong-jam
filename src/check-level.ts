import { choices, collect, start, type Level } from './rules.ts';
import { planBerth } from './berths.ts';
import { waterway } from './navigation.ts';
import { solve } from './solver.ts';

// Dùng chung cho CLI và Worker. Loại túi kín trước vì solver chỉ xét cạnh mở.
export function checkLevel(level: Level, limit?: number) {
  if (!level || typeof level !== 'object') throw Error('Cần một đối tượng JSON mô tả màn');
  const initial = start(level);
  for (const [i, cell] of [...level.rows.join('')].entries()) {
    if (cell === '.' && !waterway(level, initial, i, 0)) throw Error('Túi nước kín ở ô ' + i);
  }
  const count = Object.keys(initial.boats).length;
  const free = choices(level, initial).length;
  const result = solve(level, limit);
  const frames = [initial];
  // Phát lại cả đường giải theo đúng ô bến của game.
  let state = initial;
  if (result.path) {
    for (const index of result.path) {
      const move = collect(level, state, index);
      if (!move.accepted) throw Error('Nước sai ở ô ' + index);
      const { slot } = planBerth(state.dock, move.color);
      if (!waterway(level, state, index, slot)) throw Error('Không có đường từ ô ' + index);
      state = move.next;
      frames.push(state);
    }
    if (state.status !== 'won' || result.path.length !== count) throw Error('Chưa thắng sau mô phỏng');
  }
  return { ...result, count, free, frames };
}
