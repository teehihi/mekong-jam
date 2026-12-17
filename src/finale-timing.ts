// Mốc tính từ khi bộ cuối đã tan. Bản nhạc trong scripts/festival.mjs dùng cùng nhịp.
// Nhịp chạm đích của MEKONG JAM. Mỗi khoảng ngắn hơn 7 ms, từ 97 xuống 48 ms.
const hits = [320, 417, 507, 590, 666, 735, 797, 852, 900] as const;
export const letterTime = (index: number) => hits[index];

export const FINALE = {
  boat: 0, letterLead: 80, burst: hits[hits.length - 1], praise: 1500,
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
