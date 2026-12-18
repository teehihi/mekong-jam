import { start, type Level } from './rules.ts';
import { planMove } from './plan-move.ts';
import { waterway } from './navigation.ts';
import { solve } from './solver.ts';

// CLI và Studio phân biệt túi nước do địa hình với lối tạm thời bị ghe chắn.
export function checkLevel(level: Level, limit?: number) {
  if (!level || typeof level !== 'object') throw Error('Cần một đối tượng JSON mô tả màn');
  const initial = start(level);
  const terrain = { ...initial, boats: {} };
  for (const [i, cell] of [...level.rows.join('')].entries()) {
    if (cell === '.' && !waterway(level, terrain, i, 0)) throw Error('Túi nước kín ở ô ' + i);
  }
  const indices = Object.keys(initial.boats).map(Number);
  const count = indices.length;
  const free = indices.filter(i => planMove(level, initial, i).accepted).length;
  const result = solve(level, limit);
  const frames = [initial];
  // Phát lại cả đường giải theo đúng ô bến của game.
  let state = initial;
  if (result.path) {
    for (const index of result.path) {
      const planned = planMove(level, state, index);
      if (!planned.accepted) throw Error('Nước sai ở ô ' + index + ': ' + planned.reason);
      state = planned.move.next;
      frames.push(state);
    }
    if (state.status !== 'won' || result.path.length !== count) throw Error('Chưa thắng sau mô phỏng');
  }
  return { ...result, count, free, frames };
}
