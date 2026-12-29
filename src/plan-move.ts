import { planBerth } from './berths.ts';
import { waterway } from './navigation.ts';
import { choices, collect, type Level, type State } from './rules.ts';

/** Dự tính một lượt, không đổi bàn cờ. Mắt ghe, thao tác bấm và solver dùng cùng kết quả. */
export function planMove(level: Level, state: State, index: number) {
  const move = collect(level, state, index);
  if (!move.accepted) return move;
  const berth = planBerth(state.dock, move.color);
  const channel = waterway(level, state, index, berth.slot);
  if (!channel) return { accepted: false, reason: 'no-route' } as const;
  // Một con nước hoặc đơn hàng có thể khóa hết các lối trước khi bến đầy.
  if (level.challenge && move.next.status === 'playing' &&
      !choices(level, move.next).some(i => waterway(level, move.next, i, 0))) {
    return { accepted: true, move: { ...move, next: { ...move.next, status: 'lost', stranded: true } }, berth, channel } as const;
  }
  return { accepted: true, move, berth, channel } as const;
}
