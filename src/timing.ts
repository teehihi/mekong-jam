/** Thời gian tính bằng ms trên vùng chơi 720 × 1280. */
export const TIMING = {
  anticipation: 22, // Chạm là rẽ nước, sau đó ghe mới lướt đi.
  pushOff: 70,
  sail: 54,         // Lấy đà và hãm cộng thêm vào thời gian theo quãng đường.
  sailSpeed: 2250,  // px/giây.
  corner: 42,       // Cộng thêm cho mỗi cua 90°.
  pivot: 76,
  align: 26,
  finishBoost: .26,
  betweenArrivals: 60,
  clearance: 12,
  queueStep: 24,
  makeRoom: 90,
  settle: 54,       // Chỉ nảy nhẹ sau khi cập lẻ. Bộ ba nhấc lên ngay.
  join: 12,
  matchLift: 68,
  match: 148,       // Tính cả nhấc và tan.
  squeeze: 100,
  shake: 160,
  blink: 115,
  result: 368,
  maxPace: 2.2,
  paceStep: .25,
  paceRamp: 96,
  maxFrame: 40,
  wake: 168,
  splash: { launch: 218, blocked: 135, dock: 205, match: 304 },
  flare: 192,
  lastSlot: 360,
};
