import { choices, collect, start, type Level, type State } from './rules.ts';

/**
 * DFS ưu tiên loại đã có trong bến. Ghi nhớ những thế đã xét.
 * Lượt nào cũng lấy đúng một tàu nên mọi lời giải dài bằng số tàu lúc đầu.
 * Nếu hết ngân sách, trả capped = true để phân biệt với màn vô nghiệm.
 */
export function solve(level: Level, visitLimit = 180_000,
  navigable: (state: State, index: number) => boolean = () => true) {
  const seen = new Set<string>();
  let capped = false;

  function search(state: State): number[] | null {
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
    const moves = choices(level, state).filter(index => navigable(state, index)).sort((a, b) => priority(b) - priority(a));
    for (const index of moves) {
      const move = collect(level, state, index);
      if (!move.accepted) continue;
      const tail = search(move.next);
      if (tail) return [index, ...tail];
      if (capped) break;
    }
    return null;
  }

  const path = search(start(level));
  return { path, visited: seen.size, capped };
}
