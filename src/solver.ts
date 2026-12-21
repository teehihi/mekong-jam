import { start, type Level, type State } from './rules.ts';
import { planMove } from './plan-move.ts';

/**
 * DFS ưu tiên loại đã có trong bến. Ghi nhớ những thế đã xét.
 * Lượt nào cũng lấy đúng một tàu nên mọi lời giải dài bằng số tàu lúc đầu.
 * Nếu hết ngân sách, trả capped = true để phân biệt với màn vô nghiệm.
 */
function* explore(level: Level, initial: State, visitLimit: number) {
  const seen = new Set<string>();
  let capped = false;

  function* search(state: State): Generator<void, number[] | null> {
    if (state.status === 'won') return [];
    if (state.status === 'lost') return null;
    // Chỉ số ô cố định loại tàu. Vị trí trong bến không ảnh hưởng ghép ba.
    const key = Object.keys(state.boats).join(',') + '|' + [...state.dock].sort().join('');
    if (seen.has(key)) return null;
    if (seen.size >= visitLimit) {
      capped = true;
      return null;
    }
    seen.add(key);

    const priority = (index: number) => state.dock.filter(f => f === state.boats[index]).length;
    const candidates = Object.keys(state.boats).map(Number).sort((a, b) => priority(b) - priority(a));
    for (const index of candidates) {
      yield;
      const planned = planMove(level, state, index);
      if (!planned.accepted) continue;
      const tail = yield* search(planned.move.next);
      if (tail) return [index, ...tail];
      if (capped) break;
    }
    return null;
  }

  const path = yield* search(initial);
  return { path, visited: seen.size, capped };
}

export function solve(level: Level, visitLimit = 180_000) {
  const search = explore(level, start(level), visitLimit);
  for (;;) {
    const step = search.next();
    if (step.done) return step.value;
  }
}

// Dùng đúng DFS của Kiểm màn, nhường khung hình sau mỗi lát tính toán.
export async function safeHint(level: Level, state: State, active: () => boolean, budget = 1500) {
  const search = explore(level, state, 2500);
  const deadline = performance.now() + budget;
  while (active() && performance.now() < deadline) {
    const until = Math.min(deadline, performance.now() + 5);
    while (performance.now() < until) {
      const step = search.next();
      if (step.done) return step.value.path?.[0];
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
}
