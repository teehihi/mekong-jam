import layouts from '../src/replays.json' with { type: 'json' };
import { planMove } from '../src/plan-move.ts';
import { start } from '../src/rules.ts';

export async function currentBoard(page, level) {
  const index = await page.evaluate(id =>
    JSON.parse(localStorage.getItem('mekong-jam.replay.v1.' + id) ?? '[]').at(-1), level.id);
  return index === undefined ? level : { ...level, rows: layouts[level.id][index] };
}

// Lượt thứ năm có thể làm đầy bến hoặc cứu bến, tùy bố cục.
export function fifthMove(level, rescue = false) {
  function visit(state, path) {
    for (const i of Object.keys(state.boats).map(Number)) {
      const plan = planMove(level, state, i);
      if (!plan.accepted) continue;
      const next = plan.move.next;
      if (path.length === 4) {
        if (rescue ? next.dock.length === 2 : next.status === 'lost') return [...path,i];
      } else if (!plan.move.removed.length) {
        const result = visit(next, [...path,i]);
        if (result) return result;
      }
    }
  }
  return visit(start(level), []);
}
