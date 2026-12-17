import { GAME_H, GAME_W, grid, landMask, mudKey, point } from './layout.ts';
import type { Level } from './rules.ts';

type Brush = CanvasRenderingContext2D;

// Gờ đất theo cạnh chung của hai ô. Hai cạnh chung đỉnh ghép thành một doi.
function addShoals(level: Level, land: Path2D) {
  const { left, top, size: s } = grid(level);
  const crest = new Path2D();
  const wet = new Path2D();
  const tips = new Map<number, { row: number; col: number; count: number; dx: number; dy: number }>();
  const tufts: [number, number][] = [];
  const width = level.rows[0].length + 1;
  const shape = new Path2D(
    'M4 -1 Q9 -13 25 -10 C42 -5 47 -12 60 -9 Q66 -7 76 -12 Q89 -14 96 -3 ' +
    'Q99 1 89 7 C76 13 68 6 53 10 Q46 12 37 10 C28 8 12 15 4 -1Z',
  );
  for (const [a, b] of level.barriers ?? []) {
    const horizontal = a[1] === b[1];
    const r = Math.max(a[0], b[0]);
    const c = Math.max(a[1], b[1]);
    const x = left + c * s;
    const y = top + r * s;
    const angle = horizontal ? 0 : 90;
    const depth = horizontal ? .66 : 1.19;
    const base = new DOMMatrix().translate(x, y - s * .025).rotate(angle).scale(s / 100, s * depth / 100);
    wet.addPath(shape, base);
    crest.addPath(shape, base.translate(0, -1).scale(1, .68));
    tufts.push(horizontal ? [x + s * .78, y - s * .01] : [x, y + s * .46]);
    for (const step of [0, 1]) {
      const row = r + (horizontal ? 0 : step);
      const col = c + (horizontal ? step : 0);
      const id = row * width + col;
      const tip = tips.get(id) ?? { row, col, count: 0, dx: 0, dy: 0 };
      tip.count++;
      if (horizontal) tip.dx += step === 0 ? 1 : -1;
      else tip.dy += step === 0 ? 1 : -1;
      tips.set(id, tip);
    }
  }
  for (const { row, col, count, dx, dy } of tips.values()) {
    const x = left + col * s;
    const y = top + row * s;
    const connect = (ox: number, oy: number, angle: number, length: number) => {
      const joint = new Path2D();
      joint.ellipse(x + ox * s, y + (oy - .025) * s, s * length, s * .097, angle, 0, Math.PI * 2);
      wet.addPath(joint);
      crest.addPath(joint, new DOMMatrix().translate(x * .22, y * .22 - s * .007).scale(.78));
    };
    // Vuốt góc theo hai nhánh, giữ cho mép ngoài không phình thành đầu cọc.
    if (count === 2 && dx && dy) connect(dx * .054, dy * .068, Math.atan2(-dy, dx), .163);
    else if (count > 1) connect(0, 0, 0, .119);
    // Chỉ nối vào phần cồn chạm chính đỉnh này, không bắc ngang ô nước khác.
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      if (level.rows[row + (j - 1) / 2]?.[col + (i - 1) / 2] === '#') {
        connect(i * .082, j * .082, Math.atan2(j, i), .243);
      }
    }
  }
  land.addPath(wet);
  return { wet, crest, tufts };
}

// Uốn nhẹ mép lộ nước. Cạnh nối hai ô luôn thẳng để ghép kín.
function rim(path: Path2D, l: number, t: number, r: number, b: number, mask: number, seed: number) {
  const s = Math.min(r - l, b - t);
  const [nw, ne, se, sw] = [9, 3, 6, 12].map((pair, i) =>
    mask & pair ? 0 : s * (.27 + (seed + i) % 4 * .054));
  const wave = s * (seed % 2 ? .071 : -.078);
  const x = (l + r) / 2;
  const y = (t + b) / 2;
  path.moveTo(l + nw, t);
  if (mask & 1) path.lineTo(r, t);
  else path.bezierCurveTo(x - s * .12, t + wave, x + s * .12, t - wave, r - ne, t);
  path.quadraticCurveTo(r, t, r, t + ne);
  if (mask & 2) path.lineTo(r, b);
  else path.bezierCurveTo(r - wave, y - s * .12, r + wave, y + s * .12, r, b - se);
  path.quadraticCurveTo(r, b, r - se, b);
  if (mask & 4) path.lineTo(l, b);
  else path.bezierCurveTo(x + s * .12, b - wave, x - s * .12, b + wave, l + sw, b);
  path.quadraticCurveTo(l, b, l, b - sw);
  if (mask & 8) path.lineTo(l, t);
  else path.bezierCurveTo(l - wave, y + s * .12, l + wave, y - s * .12, l, t + nw);
  path.quadraticCurveTo(l, t, l + nw, t);
  path.closePath();
}

/** Cồn bùn ghép theo cạnh, đất lộ ra dưới tán cỏ. Mép ngoài nối thẳng vào bờ sông. */
export function drawIslands(g: Brush, level: Level, image: (key: string) => HTMLImageElement) {
  const { size: s, columns, left } = grid(level);
  const land = new Path2D();
  const grass = new Path2D();
  const cells: { x: number; y: number; row: number; col: number; mask: number }[] = [];
  level.rows.forEach((line, row) => [...line].forEach((cell, col) => {
    if (cell !== '#') return;
    const { x, y } = point(level, row * columns + col);
    const mask = landMask(level, row, col);
    const west = col === 0 && left < s * .25 ? -s * .24 : x - s / 2;
    const east = col === columns - 1 && left < s * .25 ? GAME_W + s * .24 : x + s / 2;
    const seed = 3 * row + col;
    rim(land, west, y - s / 2, east, y + s / 2, mask, seed);
    const l = west + (mask & 8 ? 0 : s * .026);
    const r = east - (mask & 2 ? 0 : s * .026);
    const t = y - s / 2 - (mask & 1 ? 0 : s * .019);
    const b = y + s / 2 - (mask & 4 ? 0 : s * .163);
    rim(grass, l, t, r, b, mask, seed);
    cells.push({ x, y, row, col, mask });
  }));
  if (!cells.length && !level.barriers?.length) return;
  const { wet, crest, tufts } = addShoals(level, land);
  g.save();
  g.strokeStyle = 'rgba(154,255,244,.72)';
  g.lineWidth = s * .046;
  g.stroke(wet);
  g.restore();

  // Các lớp đất là các khối liền, không có đường kẻ giữa những ô kề nhau.
  g.save();
  g.translate(0, s * .083);
  g.fillStyle = 'rgba(149,255,247,.62)';
  g.fill(land);
  g.translate(0, -s * .027);
  g.shadowColor = '#005969ba';
  g.shadowOffsetY = s * .08;
  g.shadowBlur = 14;
  g.fillStyle = '#793c20';
  g.fill(land);
  g.shadowColor = 'transparent';
  g.translate(0, -s * .056);
  g.fillStyle = '#b65e2b';
  g.fill(land);
  g.translate(0, -s * .027);
  g.fillStyle = '#d9813c';
  g.fill(land);
  g.restore();

  g.save();
  g.fillStyle = '#7bac2c';
  g.fill(crest);
  g.translate(0, -s * .027);
  g.fillStyle = '#93cf38';
  g.fill(crest);
  // Lấy phần cỏ giữa ảnh cồn đã tải, không cần thêm texture cho gờ.
  if (cells.length && tufts.length) {
    const { row, col } = cells[0];
    const tile = image(mudKey(level, row, col));
    g.clip(crest);
    g.globalAlpha = .34;
    for (const [x, y] of tufts) {
      g.drawImage(tile, 10, 12, 108, 91, x - s * .88, y - s * .68, s * 1.46, s * 1.32);
    }
  }
  g.restore();

  g.save();
  g.clip(grass);
  g.fillStyle = '#88bf36';
  g.fill(grass);
  for (const { x, y, row, col } of cells) {
    g.drawImage(image(mudKey(level, row, col)), x - s / 2 - 2, y - s / 2 - 1, s + 4, s * 1.14);
  }
  const tint = g.createLinearGradient(0, 290, 85, 945);
  tint.addColorStop(0, 'rgba(134,202,47,.75)');
  tint.addColorStop(.6, 'rgba(90,181,36,.67)');
  tint.addColorStop(1, 'rgba(106,196,40,.68)');
  g.fillStyle = tint;
  g.fill(grass);
  const outside = new Path2D(grass);
  outside.rect(-100, -100, GAME_W + 200, GAME_H + 200);
  g.fillStyle = '#3c711e';
  g.shadowColor = '#40801a';
  g.shadowBlur = 13;
  g.shadowOffsetY = -7;
  g.fill(outside, 'evenodd');
  g.shadowColor = '#e9ff8b';
  g.shadowBlur = 9;
  g.shadowOffsetY = 6;
  g.fill(outside, 'evenodd');
  g.restore();

  for (const { x, y, row, col, mask } of cells) {
    if (!(mask & 4)) {
      // Chia vách bùn thành các mảng sáng tối sát chân cỏ.
      g.save();
      g.clip(land);
      g.translate(x, y + s * .345);
      g.scale((row + col) % 2 ? s / 100 : -s / 100, s / 100);
      g.fillStyle = '#91451559';
      g.fill(new Path2D('M-33 2l9 3 3 14h-8ZM-6 2l17 2 -5 18H-1ZM23 1l5 1 -1 17h-5Z'));
      g.fillStyle = '#ffd46a8c';
      g.fill(new Path2D('M-24 4h5l2 10h-4ZM11 4h4l-4 8h-3Z'));
      g.restore();
    }
    if (!mask || (row + col * 2) % 3 === 0 || mask === 4 || mask === (row % 4 ? 8 : 2)) {
      const variant = (col * 4 + row) % 5;
      const w = s * (.58 + variant * .067);
      g.save();
      g.translate(x + s * (.11 - variant * .055), y - s * .13);
      if ((row + col) % 2) g.scale(-1, 1);
      g.shadowColor = '#265514aa';
      g.shadowBlur = 6;
      g.shadowOffsetY = 4;
      g.drawImage(image('sedge'), -w / 2, -w * .5, w, w);
      if (variant % 2 === 0) g.drawImage(image('sedge'), -w * .65, w * .04, w * .46, w * .45);
      g.restore();
    }
    if (mask === 5 && (col + row) % 2 === 0) {
      g.drawImage(image('sedge'), x - s * .27, y - s * .06, s * .32, s * .32);
    }
  }
  for (const [x, y] of tufts) {
    g.drawImage(image('sedge'), x - s * .14, y - s * .245, s * .28, s * .28);
  }
}
