// Mốc tính từ khi bộ cuối đã tan. Bản nhạc trong scripts/festival.mjs dùng cùng nhịp.
export const FINALE = {
  boat: 0, letter: 480, step: 100, burst: 1500, praise: 1880,
  coin: 2250, count: 2420, paid: 3050, navigation: 3170, ready: 3520,
  quiet: 410, retry: 700, lossReady: 1010, lastSpark: 6380,
} as const;

export function phase(ms: number, start: number, duration: number) {
  return Math.max(0, Math.min(1, (ms - start) / duration));
}

export function payout(reward: number, ms: number) {
  const t = phase(ms, FINALE.count, FINALE.paid - FINALE.count);
  return Math.floor(reward * (1 - (1 - t) ** 1.35));
}

export const letterTime = (index: number) => FINALE.letter + FINALE.step * index;
