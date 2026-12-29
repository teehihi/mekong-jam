import layouts from './replays.json' with { type: 'json' };
import type { Level } from './rules.ts';

const variants: Record<number, string[][]> = layouts;
const memory = new Map<number, number[]>();

// Xáo từng túi bốn bàn. Không lặp cả ở ranh giới giữa hai túi.
function nextLayout(count: number, history: number[]) {
  const last = history.at(-1);
  const used = history.length >= count ? [] : history;
  const choices = Array.from({ length: count }, (_, i) => i)
    .filter(i => !used.includes(i) && (count === 1 || i !== last));
  return [...used, choices[Math.floor(Math.random() * choices.length)]];
}

export function boardForRound(level: Level, seen: boolean): Level {
  const pool = variants[level.id];
  if (!seen || !pool?.length) return level;
  const key = 'mekong-jam.replay.v1.' + level.id;
  let history = memory.get(level.id) ?? [];
  if (!memory.has(level.id)) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (Array.isArray(saved) && saved.length <= pool.length &&
          saved.every(i => Number.isInteger(i) && i >= 0 && i < pool.length)) history = saved;
    } catch { /* Dùng lịch sử trong phiên khi trình duyệt chặn lưu trữ. */ }
  }
  const next = nextLayout(pool.length, history);
  memory.set(level.id, next);
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Chỉ lưu trong phiên. */ }
  return { ...level, rows: pool[next[next.length - 1]] };
}
