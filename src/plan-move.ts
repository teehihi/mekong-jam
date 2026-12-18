import { planBerth } from './berths.ts';
import { waterway } from './navigation.ts';
import { collect, type Level, type State } from './rules.ts';

/** Dự tính một lượt, không đổi bàn cờ. Mắt ghe, thao tác bấm và solver dùng cùng kết quả. */
export function planMove(level: Level, state: State, index: number) {
  const move = collect(level, state, index);
  if (!move.accepted) return move;
  const berth = planBerth(state.dock, move.color);
  const channel = waterway(level, state, index, berth.slot);
  if (!channel) return { accepted: false, reason: 'no-route' } as const;
  return { accepted: true, move, berth, channel } as const;
}
