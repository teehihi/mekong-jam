import { dockPoint } from './layout.ts';
import { TIMING } from './timing.ts';
import type { Color } from './rules.ts';

/**
 * Luật lưu thứ tự lấy quân. Bến vẽ các nhóm theo lần đầu mỗi loại xuất hiện.
 * Ví dụ y g y g được xếp thành y y g g. Ghe y kế tiếp nhắm vào ô thứ ba.
 */
export function planBerth(dock: readonly Color[], color: Color) {
  let slot = 0;
  for (const type of new Set(dock)) {
    slot += dock.filter(f => f === type).length;
    if (type === color) break;
  }
  return { slot, shiftCount: dock.length - slot };
}

export type BerthPlan = ReturnType<typeof planBerth>;

/** Ghe đã buộc bến dạt ngang cùng nhau, không tự quay ngang trong khe đậu. */
export function driftAt(from: number, to: number, progress: number, reduced = false, slots?: number) {
  const t = Math.min(1, Math.max(0, progress));
  const a = dockPoint(from, slots), b = dockPoint(to, slots);
  const sway = reduced ? 0 : Math.sin(Math.PI * t);
  return {
    x: a.x + (b.x - a.x) * t * t * (3 - 2 * t),
    y: a.y - 8 * sway, // Nhấc mũi khỏi đầu cọc rồi hạ lại.
    angle: Math.sign(from - to) * .048 * sway,
  };
}


/** Pose thuần hình ảnh của bộ ba, tách khỏi quy tắc ghép và xếp bến. */
export function matchPose(elapsed: number, reduceMotion = false) {
  const up = Math.max(0, Math.min(1, elapsed / TIMING.matchLift));
  const vanish = Math.max(0, Math.min(1, (elapsed - TIMING.matchLift) /
    (TIMING.match - TIMING.matchLift)));
  return {
    lift: (reduceMotion ? 0 : 25) * (1 - (1 - up) ** 2),
    alpha: (1 - vanish) ** 2,
    popped: elapsed >= TIMING.matchLift,
    done: elapsed >= TIMING.match,
  };
}
