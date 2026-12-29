import { recordResult, type HomeProfile } from './home-profile.ts';
import type { RewardRun } from './level-reward.ts';
import { DOCK_CAPACITY, type State } from './rules.ts';

export interface Outcome {
  readonly level: number;
  readonly won: boolean;
  readonly reward: number;
  readonly stranded?: true;
}

/** Một lần chốt cho mỗi lượt. Không có bộ đếm hay callback hình ảnh nào được sửa số dư. */
export class RoundResult {
  private receipt?: Outcome;
  sessionOnly = false;

  get outcome() { return this.receipt; }

  commit(state: State, profile: HomeProfile, level: number, run?: RewardRun, slots = DOCK_CAPACITY) {
    if (this.receipt || state.status === 'playing') return false;
    const won = state.status === 'won';
    if (won && (state.dock.length > 0 || Object.keys(state.boats).length > 0)) return false;
    if (!won && (![DOCK_CAPACITY, DOCK_CAPACITY + 1].includes(slots) || (!state.stranded && state.dock.length !== slots))) return false;
    const reward = recordResult(profile, won, level, Date.now(), run);
    this.receipt = { won, reward, level, ...(state.stranded ? { stranded: true as const } : {}) };
    return true;
  }

  reset() {
    this.receipt = undefined;
    this.sessionOnly = false;
  }
}
