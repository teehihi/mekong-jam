import { levelReward, type RewardRun } from './level-reward.ts';
import { readAchievementProgress, type AchievementProgress } from './achievements.ts';

const key = 'mekong-jam.home.v1';
const guest = 'Thuyền trưởng';
export const AVATARS = {
  B: 'Chuối', D: 'Thanh long', W: 'Dưa hấu', O: 'Quýt',
  M: 'Măng cụt', R: 'Chôm chôm', L: 'Hoa sen', C: 'Dừa', S: 'Khế',
  b: 'Việt quất', p: 'Bưởi hồng', i: 'Mãng cầu', n: 'Nhãn',
} as const;
export type Avatar = keyof typeof AVATARS;
export const PROFILE_NAME_MAX = 24;
export const HEART_MAX = 5;
export const HEART_INTERVAL = 30 * 60 * 1000;
const LEGACY_LEVEL_REWARD = 60;

export interface HomeProfile {
  name: string;
  avatar: Avatar;
  completed: Set<number>;
  levelAwards: Record<number, number>;
  seenLevels: Set<number>;
  achievements?: AchievementProgress;
  unreadFleet?: Avatar[];
  still: boolean;
  wins: number;
  losses: number;
  hearts: number;
  nextHeartAt: number;
}

export function displayName(raw: string) {
  return Array.from(raw.normalize('NFC').replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim()).slice(0, PROFILE_NAME_MAX).join('');
}

const count = (n: unknown, fallback: number) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : fallback;

export function heartCaption(hearts: number, nextHeartAt: number, now = Date.now()) {
  if (hearts >= HEART_MAX) return 'Đầy';
  const seconds = Math.max(0, Math.ceil((nextHeartAt - now) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function refillHearts(profile: HomeProfile, now = Date.now()) {
  if (profile.hearts >= HEART_MAX || !profile.nextHeartAt || now < profile.nextHeartAt) return false;
  const gained = 1 + Math.floor((now - profile.nextHeartAt) / HEART_INTERVAL);
  profile.hearts = Math.min(HEART_MAX, profile.hearts + gained);
  profile.nextHeartAt = profile.hearts === HEART_MAX ? 0 : profile.nextHeartAt + gained * HEART_INTERVAL;
  return true;
}

export function recordResult(profile: HomeProfile, won: boolean, level: number, now = Date.now(),
  run: RewardRun = { rank: level, nearFull: false, blockedTap: false }) {
  refillHearts(profile, now);
  if (won) {
    profile.wins++;
    profile.completed.add(level);
    profile.seenLevels.add(level);
    if (Object.hasOwn(profile.levelAwards, level)) return 0;
    const reward = levelReward(run);
    profile.levelAwards[level] = reward;
    return reward;
  }
  profile.losses++;
  if (profile.hearts > 0) {
    profile.hearts--;
    if (!profile.nextHeartAt) profile.nextHeartAt = now + HEART_INTERVAL;
  }
  return 0;
}

export function loadProfile(validLevels: number[]): HomeProfile {
  const profile: HomeProfile = {
    name: guest, avatar: 'D', completed: new Set(), levelAwards: {}, seenLevels: new Set(), still: false,
    wins: 0, losses: 0, hearts: HEART_MAX, nextHeartAt: 0,
  };
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    if (typeof stored?.name === 'string') profile.name = displayName(stored.name) || guest;
    if (typeof stored?.avatar === 'string' && Object.hasOwn(AVATARS, stored.avatar)) profile.avatar = stored.avatar;
    if (Array.isArray(stored?.completed)) {
      profile.completed = new Set(validLevels.filter(id => stored.completed.includes(id)));
    }
    if (stored?.levelAwards && typeof stored.levelAwards === 'object' && !Array.isArray(stored.levelAwards)) {
      for (const [id, amount] of Object.entries(stored.levelAwards)) {
        if (/^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) && count(amount, 0) > 0) {
          profile.levelAwards[Number(id)] = amount as number;
        }
      }
    }
    // Hồ sơ cũ đã nhận 60 xu/màn; giữ nguyên số dư và không thưởng lại.
    for (const id of profile.completed) profile.levelAwards[id] ??= LEGACY_LEVEL_REWARD;
    const seen: unknown[] = Array.isArray(stored?.seenLevels) ? stored.seenLevels : [];
    profile.seenLevels = new Set(validLevels.filter(id => profile.completed.has(id) || seen.includes(id)));
    if (stored?.achievements) profile.achievements = readAchievementProgress(stored.achievements);
    if (Array.isArray(stored?.unreadFleet)) {
      profile.unreadFleet = [...new Set<Avatar>(stored.unreadFleet.filter((id: unknown): id is Avatar =>
        typeof id === 'string' && Object.hasOwn(AVATARS, id)))];
    }
    profile.still = stored?.still === true;
    profile.wins = Math.max(profile.completed.size, count(stored?.wins, 0));
    profile.losses = count(stored?.losses, 0);
    profile.hearts = Math.min(HEART_MAX, count(stored?.hearts, HEART_MAX));
    profile.nextHeartAt = profile.hearts < HEART_MAX ? count(stored?.nextHeartAt, 0) || Date.now() + HEART_INTERVAL : 0;
    refillHearts(profile);
  } catch { /* Nếu không lưu được, hồ sơ vẫn dùng được trong phiên. */ }
  return profile;
}

export function saveProfile(profile: HomeProfile) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...profile, completed: [...profile.completed], seenLevels: [...profile.seenLevels] }));
    return true;
  } catch { return false; }
}
