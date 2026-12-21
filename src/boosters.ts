import { DOCK_CAPACITY, type Level, type State } from './rules.ts';
import { safeHint } from './solver.ts';

export type Aid = 'undo' | 'guide' | 'extend';

export class Boosters {
  previous?: State;
  readonly spent = new Set<Aid>();
  searching = false;

  available(aid: Aid, state: State) {
    return state.status === 'playing' && !this.searching && !this.spent.has(aid) &&
      (aid !== 'undo' || !!this.previous);
  }

  undo(state: State) {
    if (!this.available('undo', state)) return;
    this.spent.add('undo');
    return this.previous;
  }

  extend(level: Level, state: State) {
    if (!this.available('extend', state) || level.dockCapacity !== DOCK_CAPACITY) return;
    this.spent.add('extend');
    return { ...level, dockCapacity: DOCK_CAPACITY + 1 };
  }

  async guide(level: Level, state: State, active: () => boolean) {
    if (!this.available('guide', state)) return;
    this.searching = true;
    try {
      const index = await safeHint(level, state, active);
      if (index === undefined || !active()) return;
      this.spent.add('guide');
      return index;
    } finally {
      this.searching = false;
    }
  }
}
