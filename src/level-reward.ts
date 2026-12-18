export interface RewardRun {
  rank: number;
  nearFull: boolean;
  blockedTap: boolean;
}

/** Màn sau có thưởng cao hơn. Tay chơi ảnh hưởng nhiều hơn phần may mắn. */
export function levelReward({ rank, nearFull, blockedTap }: RewardRun, random = Math.random) {
  const base = 50 + (rank - 1) * 35;
  const skill = (nearFull ? 0 : 15) + (blockedTap ? 0 : 8);
  return base + skill + Math.floor(random() * 8);
}

export const totalLevelCoins = (awards: Record<number, number>) =>
  Object.values(awards).reduce((sum, amount) => sum + amount, 0);
