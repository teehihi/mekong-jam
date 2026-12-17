/** Tiến trình thành tích không phụ thuộc DOM, Phaser hoặc đồng hồ hệ thống. */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type AchievementId = 'first-win' | 'clean-dock' | 'quick-win' | 'streak' | 'comeback'
  | 'wealthy' | 'hundred' | 'perfect-final' | 'all-levels' | 'legend';
export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Thường', rare: 'Hiếm', epic: 'Sử thi', legendary: 'Huyền thoại',
};

export interface AchievementProgress {
  docked: number;
  streak: number;
  bestStreak: number;
  cleanWin: boolean;
  quickWin: boolean;
  comeback: boolean;
  perfectFinal: boolean;
  paid: AchievementId[];
  seen: AchievementId[];
}

export interface AchievementRound {
  startedAt: number;
  docked: number;
  nearFull: boolean;
  blockedTap: boolean;
  comeback: boolean;
  settled: boolean;
}

export interface AchievementCampaign {
  completed: ReadonlySet<number>;
  levelIds: readonly number[];
  /** Xu từ thắng màn, chưa tính thưởng thành tích. */
  levelCoins: number;
}

interface Goal {
  id: AchievementId;
  title: string;
  blurb: string;
  condition: string;
  rarity: Rarity;
  coins: number;
  measure: (p: AchievementProgress, c: AchievementCampaign) => [now: number, goal: number];
}

function flag(value: boolean): [number, number] { return [Number(value), 1]; }
export const ACHIEVEMENTS: readonly Goal[] = [
  { id: 'first-win', title: 'Khởi đầu thuận lợi', blurb: 'Chuyến ghe đầu tiên đã về bến an toàn.',
    condition: 'Thắng màn 1.', rarity: 'common', coins: 50,
    measure: (_p, c) => flag(c.completed.has(c.levelIds[0] ?? 1)) },
  { id: 'clean-dock', title: 'Bậc thầy cập bến', blurb: 'Chừa một khoảng thở cho cả bến.',
    condition: 'Thắng một màn mà bến chưa từng chạm mức chỉ còn một chỗ trống.', rarity: 'rare', coins: 100,
    measure: p => flag(p.cleanWin) },
  { id: 'quick-win', title: 'Ghe thần tốc', blurb: 'Sóng còn chưa kịp lặng.',
    condition: 'Thắng một màn trong 30 giây.', rarity: 'rare', coins: 100,
    measure: p => flag(p.quickWin) },
  { id: 'streak', title: 'Bất bại', blurb: 'Năm chuyến liền về bến ngon lành.',
    condition: 'Thắng 5 ván liên tiếp, tính cả ván chơi lại.', rarity: 'epic', coins: 200,
    measure: p => [p.bestStreak, 5] },
  { id: 'comeback', title: 'Lội ngược dòng', blurb: 'Chỉ còn một chỗ mà vẫn xoay xở được.',
    condition: 'Ghép bộ ba khi bến chỉ còn 1 chỗ.', rarity: 'rare', coins: 150,
    measure: p => flag(p.comeback) },
  { id: 'wealthy', title: 'Đại gia chợ nổi', blurb: 'Một túi xu đầy ắp sau những chuyến buôn.',
    condition: 'Kiếm tổng cộng 1.000 Xu Bến từ màn chơi và các huy hiệu thường, hiếm hoặc sử thi.', rarity: 'epic', coins: 200,
    measure: (p, c) => [c.levelCoins + rewardCoins(p, new Set(['wealthy', 'legend'])), 1000] },
  { id: 'hundred', title: 'Trăm ghe về bến', blurb: 'Từng chuyến nhỏ làm nên một chợ lớn.',
    condition: 'Đưa tổng cộng 100 ghe cập bến qua các ván.', rarity: 'rare', coins: 150,
    measure: p => [p.docked, 100] },
  { id: 'perfect-final', title: 'Không một sai sót', blurb: 'Lướt qua khúc sông khó nhất mà không dồn bến.',
    condition: 'Thắng màn cuối mà không chạm vào ghe đang bị kẹt. Có thể thử lại.', rarity: 'epic', coins: 300,
    measure: p => flag(p.perfectFinal) },
  { id: 'all-levels', title: 'Vua chợ nổi', blurb: 'Mọi chuyến hàng trong hành trình đều đã giao.',
    condition: 'Hoàn thành tất cả màn của hành trình hiện tại.', rarity: 'epic', coins: 300,
    measure: (_p, c) => [c.levelIds.filter(id => c.completed.has(id)).length, Math.max(1, c.levelIds.length)] },
  { id: 'legend', title: 'Huyền thoại Mekong', blurb: 'Cả chợ nổi đã nghe danh thuyền trưởng.',
    condition: 'Mở khóa toàn bộ 9 huy hiệu còn lại.', rarity: 'legendary', coins: 500,
    measure: p => [new Set(p.paid.filter(id => id !== 'legend')).size, ACHIEVEMENTS.length - 1] },
];
const KNOWN_IDS = new Set<string>(ACHIEVEMENTS.map(goal => goal.id));
const n = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

function readIds(raw: unknown): AchievementId[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((value): value is AchievementId =>
    typeof value === 'string' && KNOWN_IDS.has(value)))] : [];
}

export function readAchievementProgress(raw: unknown): AchievementProgress {
  const p = raw && typeof raw === 'object' ? raw as Partial<AchievementProgress> : {};
  const paid = readIds(p.paid);
  return {
    docked: n(p.docked), streak: n(p.streak), bestStreak: Math.max(n(p.bestStreak), n(p.streak)),
    cleanWin: p.cleanWin === true, quickWin: p.quickWin === true,
    comeback: p.comeback === true, perfectFinal: p.perfectFinal === true,
    paid, seen: readIds(p.seen).filter(id => paid.includes(id)),
  };
}

export function newAchievementRound(now = performance.now()): AchievementRound {
  return { startedAt: now, docked: 0, nearFull: false, blockedTap: false, comeback: false, settled: false };
}

/** Ghi lựa chọn hợp lệ trước khi GameUI chốt ván; chưa cộng lượt cập bến. */
export function trackAchievementChoice(round: AchievementRound, dockBefore: number, matched: boolean, capacity = 5) {
  if (round.settled) return;
  if (dockBefore === capacity - 1) {
    round.nearFull = true;
    if (matched) round.comeback = true;
  }
  // Lượt không ghép đã để bến ở mức nguy cơ, dù sau đó người chơi thoát màn.
  if (!matched && dockBefore === capacity - 2) round.nearFull = true;
}

export function recordAchievementBump(round: AchievementRound) {
  if (!round.settled) round.blockedTap = true;
}

export function recordAchievementArrival(progress: AchievementProgress) {
  progress.docked = Math.min(Number.MAX_SAFE_INTEGER, progress.docked + 1);
}

/** Biến thể dùng khi lựa chọn và cập bến được xử lý trong cùng một bước. */
export function trackAchievementMove(round: AchievementRound, dockBefore: number, matched: boolean, capacity = 5) {
  if (round.settled) return;
  trackAchievementChoice(round, dockBefore, matched, capacity);
  round.docked++;
}

/** Gộp tiến trình có thật kể cả khi người chơi trở về Home giữa ván. Gọi lại không đếm trùng. */
export function bankAchievementVisits(progress: AchievementProgress, round: AchievementRound) {
  progress.docked = Math.min(Number.MAX_SAFE_INTEGER, progress.docked + round.docked);
  round.docked = 0;
  progress.comeback ||= round.comeback;
}

function rewardCoins(progress: AchievementProgress, exclude: ReadonlySet<AchievementId>) {
  const paid = new Set(progress.paid);
  return ACHIEVEMENTS.reduce((sum, goal) => sum + (paid.has(goal.id) && !exclude.has(goal.id) ? goal.coins : 0), 0);
}

export function achievementCoins(progress: AchievementProgress) {
  return rewardCoins(progress, new Set());
}

export function achievementStatus(goal: typeof ACHIEVEMENTS[number], p: AchievementProgress, c: AchievementCampaign) {
  const [measured, target] = goal.measure(p, c);
  const owned = p.paid.includes(goal.id);
  return { owned, current: owned ? target : Math.max(0, Math.min(target, measured)), target };
}

/** Giải các mốc phụ thuộc theo thứ tự đến điểm cố định; mỗi id được ghi/thưởng duy nhất một lần. */
export function unlockAchievements(progress: AchievementProgress, campaign: AchievementCampaign): AchievementId[] {
  const unlocked: AchievementId[] = [];
  let changed: boolean;
  do {
    changed = false;
    for (const goal of ACHIEVEMENTS) {
      const { owned, current, target } = achievementStatus(goal, progress, campaign);
      if (!owned && current >= target) {
        progress.paid.push(goal.id);
        unlocked.push(goal.id);
        changed = true;
      }
    }
  } while (changed);
  return unlocked;
}

export function settleAchievements(
  progress: AchievementProgress, round: AchievementRound,
  won: boolean, levelId: number, campaign: AchievementCampaign, now = performance.now(),
): AchievementId[] {
  if (round.settled) return [];
  round.settled = true;
  bankAchievementVisits(progress, round);
  if (won) {
    progress.streak++;
    progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
    progress.cleanWin ||= !round.nearFull;
    progress.quickWin ||= now >= round.startedAt && now - round.startedAt <= 30_000;
    progress.perfectFinal ||= !round.blockedTap && campaign.levelIds.at(-1) === levelId;
  } else {
    progress.streak = 0;
  }
  return unlockAchievements(progress, campaign);
}

export function markAchievementsSeen(progress: AchievementProgress) {
  progress.seen = [...progress.paid];
}
export function unseenAchievementCount(progress: AchievementProgress) {
  return progress.paid.filter(id => !progress.seen.includes(id)).length;
}
