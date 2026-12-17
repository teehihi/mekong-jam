import type { Fruit } from './rules.ts';

export type Face = 'open' | 'closed' | 'pupils';
export const FACES: readonly Face[] = ['open', 'closed', 'pupils'];
export const FACE_W = 80, FACE_H = 24;
export const BLINK_STEPS = 12;
export const LID_POSES = [-1, 0, 1] as const;

export function lidFrame(blink: number, gaze: number) {
  const lean = gaze < -3 ? -1 : gaze > 3 ? 1 : 0;
  return (lean + 1) * (BLINK_STEPS + 1) + Math.round(blink * BLINK_STEPS);
}

/** Mép mí cong theo hướng nhìn, lướt qua tròng thay vì bóp dẹp tròng. */
export function lidCurve(t: number, lean: number) {
  const base = 8.1 + t * 15.9;
  const curve = 1 - t;
  return {
    left: base + curve * lean * 1.5,
    right: base - curve * lean * 1.5,
    dip: base + curve * .6,
    rise: curve * 6.2,
    center: 40 + curve * lean * 10,
  };
}

/** Vị trí kính trên sprite, tính từ tâm thân ghe. Không sửa footprint. */
export const FACE_Y: Record<Fruit, number> = { B: -7, D: -9, W: -13, M: -11 };
const hull: Record<Fruit, string> = { B: '#f2b731', D: '#e74d60', W: '#74ab2b', M: '#9230d5' };
const outlines: Record<Fruit, [number, number, number, number]> = {
  B: [45, 104, 38.4, 112], D: [45, 105, 39.4, 112],
  W: [46, 104, 39.4, 112], M: [45, 105, 37.4, 113],
};

function traceGlass(ctx: CanvasRenderingContext2D, fruit: Fruit) {
  const [tl, tr, bl, br] = outlines[fruit].map(x => x - 36);
  ctx.beginPath();
  ctx.moveTo(tl, 2);
  ctx.lineTo(tr, 2);
  ctx.bezierCurveTo(tr + 4, 2, br + 1, 15, br, 18);
  ctx.quadraticCurveTo(br - 1, 21.5, br - 6, 21.5);
  ctx.lineTo(bl + 6, 21.5);
  ctx.quadraticCurveTo(bl - 1, 21, bl, 17.7);
  ctx.bezierCurveTo(bl, 15, tl - 4, 2.2, tl, 2);
  ctx.closePath();

}

export function drawFace(ctx: CanvasRenderingContext2D, fruit: Fruit, face: Face) {
  if (face === 'pupils') {
    drawPupils(ctx);
    return;
  }
  traceGlass(ctx, fruit);
  // Nhắm: một mặt phẳng cùng màu ghe. Không có mí riêng, nét mắt hay viền.
  ctx.fillStyle = face === 'closed' ? hull[fruit] : '#fff4dc';
  ctx.fill();
}

export function drawLid(ctx: CanvasRenderingContext2D, fruit: Fruit, t: number, lean: number) {
  const { left, right, dip, rise, center } = lidCurve(t, lean);
  ctx.save();
  traceGlass(ctx, fruit);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-2, left);
  // Hai vòm ôm tròng, gặp nhau bằng một nhịp bo mềm ở giữa.
  ctx.bezierCurveTo(-2 + (center + 2) * .4, left - rise, center - 10, dip - rise, center - 2, dip - rise * .23);
  ctx.quadraticCurveTo(center, dip + rise * .22, center + 2, dip - rise * .23);
  ctx.bezierCurveTo(center + 10, dip - rise, 82 - (82 - center) * .4, right - rise, 82, right);
  ctx.lineTo(82, -2);
  ctx.lineTo(-2, -2);
  ctx.closePath();
  const paint = ctx.createLinearGradient(0, 1, 0, 22);
  paint.addColorStop(0, '#fff7e2');
  paint.addColorStop(.10, hull[fruit]);
  paint.addColorStop(1, hull[fruit]);
  ctx.fillStyle = paint;
  ctx.fill();
  if (t < .90) {
    ctx.lineWidth = .62;
    ctx.strokeStyle = '#4d281757';
    ctx.stroke();
  }
  ctx.restore();
}

function drawPupils(ctx: CanvasRenderingContext2D) {
  for (const x of [29, 51]) {
    const dot = (cx: number, cy: number, rx: number, ry: number, color: string) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    dot(x, 12.9, 6.5, 7.1, '#175c68');
    dot(x + .25, 13.3, 5.4, 5.9, '#132939');
    dot(x - 2, 10, 1.65, 1.3, '#fffaf0');
    dot(x + 2.4, 15.3, .62, .49, '#a9d6d265');
  }
}

// Di chuyển cả hai tròng cùng lúc, dừng nhìn rồi mới trở về giữa.
export function eyePose(time: number) {
  const cycle = time % 5700;
  const smooth = (t: number) => {
    const k = Math.max(0, Math.min(1, t));
    return k * k * (3 - 2 * k);
  };
  const gaze = smooth((cycle - 3400) / 175) * (1 - smooth((cycle - 4450) / 230));
  const blinkAt = (start: number) => {
    const age = cycle - start;
    return smooth(age / 70) * (1 - smooth((age - 101) / 106));
  };
  return { x: gaze * 13, y: gaze * -.25, tilt: gaze * -.15,
    blink: Math.max(blinkAt(855), blinkAt(2420)) };
}
