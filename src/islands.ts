import { GAME_W, grid, landMask, mudKey, point } from './layout.ts';
import type { Level } from './rules.ts';

type Brush = CanvasRenderingContext2D;
type Corner = { x: number; y: number };

/**
 * Duyệt các cạnh lộ nước của ô # theo chiều kim đồng hồ. Cạnh chung biến mất,
 * nên bao nhiêu ô ghép lại cũng chỉ có một mép bùn. Ưu tiên rẽ phải khi hai
 * cồn chỉ chạm góc để không bắc cầu qua nước.
 */
export function shores(level: Level) {
  const { columns, rows, left, top, stepX, stepY, insetX, insetY, bankToEdge } = grid(level);
  const stride = columns + 1;
  const offsets = [1, stride, -1, -stride];
  const edges = new Map<number, number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    if (level.rows[r][c] !== '#') continue;
    const mask = landMask(level, r, c);
    const nw = r * stride + c;
    [nw, nw + 1, nw + stride + 1, nw + stride].forEach((start, dir) => {
      if (!(mask & (1 << dir))) edges.set(start * 4 + dir, start + offsets[dir]);
    });
  }
  const loops: Corner[][] = [];
  while (edges.size) {
    let key = edges.keys().next().value!;
    const start = Math.floor(key / 4);
    const loop: Corner[] = [];
    while (true) {
      const end = edges.get(key)!;
      edges.delete(key);
      const dir = key % 4;
      const turn = [1, 0, 3].find(d => edges.has(end * 4 + (dir + d) % 4));
      if (turn !== 0 || end === start) {
        const col = end % stride;
        let x = left + col * stepX;
        if (bankToEdge && col === 0) x = -stepX * .5;
        if (bankToEdge && col === columns) x = GAME_W + stepX * .5;
        loop.push({ x, y: top + Math.floor(end / stride) * stepY });
      }
      if (end === start) break;
      key = end * 4 + (dir + turn!) % 4;
    }
    // Lùi đúng các cạnh giáp nước, kể cả quanh ao và góc lõm.
    loops.push(loop.map(({ x, y }, i) => {
      const a = loop[(i + loop.length - 1) % loop.length];
      const b = loop[(i + 1) % loop.length];
      return { x: x - Math.sign(b.y - a.y) * insetX, y: y + Math.sign(b.x - a.x) * insetY };
    }));
  }
  return loops;
}

function outline(loops: Corner[][], radius: number) {
  const shape = new Path2D();
  for (const loop of loops) {
    const a = loop.at(-1)!, b = loop[0];
    shape.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length];
      shape.arcTo(p.x, p.y, q.x, q.y, radius);
    });
    shape.closePath();
  }
  return shape;
}

/** Cùng vùng đất với bộ tìm đường, tạo một lần khi mở màn. */
export function drawIslands(g: Brush, level: Level, image: (key: string) => HTMLImageElement) {
  const { columns, stepX, stepY: s, left, bankToEdge, insetY } = grid(level);
  const loops = shores(level);
  if (!loops.length) return;
  const land = outline(loops, s * .21);
  const cells: { x: number; y: number; row: number; col: number }[] = [];
  level.rows.forEach((line, row) => [...line].forEach((kind, col) => {
    if (kind === '#') cells.push({ ...point(level, row * columns + col), row, col });
  }));
  g.save();
  g.lineJoin = 'round';
  g.shadowBlur = s * .105;
  g.shadowOffsetY = s * .066;
  g.shadowColor = '#005563b3';
  g.fillStyle = '#723b28';
  g.fill(land);
  g.shadowColor = 'transparent';
  g.clip(land);

  // Vách phù sa ướt. Phần bùn lộ nhiều về phía người chơi, rất mỏng ở mép xa.
  const wall = (dy: number, color: string) => {
    g.save();
    g.translate(0, dy * s);
    g.fillStyle = color;
    g.fill(land);
    g.restore();
  };
  wall(0, '#73391f');
  wall(-.043, '#a74c24');
  wall(-.077, '#d27b3c');
  for (const { x, y, row, col } of cells) {
    if (landMask(level, row, col) & 4) continue;
    g.save();
    g.translate(x, y + s * .5 - insetY);
    g.scale((row + col) % 2 ? stepX / 100 : -stepX / 100, s / 100);
    g.fillStyle = '#76321357';
    g.fill(new Path2D('M-35 -15l10 1 3 10h-8ZM-6 -17l18 2 -5 12H-1ZM23 -16l6 1 -2 11h-6Z'));
    g.fillStyle = '#ffd8887a';
    g.fill(new Path2D('M-24 -14h5l2 7h-4ZM12 -14h4l-4 8h-3Z'));
    g.restore();
  }
  // Tán cỏ lùi vào hai bên và lùi sâu hơn phía vách trước.
  const grass = new Path2D();
  grass.addPath(land, new DOMMatrix().translate(0, -s * .186));
  g.clip(grass);

  // Lát cỏ chỉ dùng phần giữa ảnh, không lấy viền của từng ô.
  g.fillStyle = '#96cb44';
  g.fill(land);
  for (const { x, y, row, col } of cells) {
    const tile = image(mudKey(level, row, col));
    // Bờ bám sát màn hình cần phủ luôn phần lề giữa lưới và mép nước.
    const extra = bankToEdge ? left : 0;
    const west = col === 0 ? extra : 0;
    const east = col === columns - 1 ? extra : 0;
    g.drawImage(tile, 10, 12, 108, 90, x - stepX / 2 - west - 1, y - s / 2 - 1, stepX + west + east + 2, s + 2);
  }
  const tone = g.createLinearGradient(0, 290, 100, 960);
  tone.addColorStop(0, '#91ce39b8');
  tone.addColorStop(.55, '#79be2eb8');
  tone.addColorStop(1, '#6eba32bd');
  g.fillStyle = tone;
  g.fill(land);
  // Tạo bóng sát chân cỏ và một chút sáng từ phía trên, không kẻ viền quanh cồn.
  const shade = (shape: Path2D, color: string, drop: number) => {
    const outside = new Path2D(shape);
    outside.rect(-100, -100, GAME_W + 200, 1500);
    g.save();
    g.fillStyle = color;
    g.shadowColor = color;
    g.shadowBlur = s * .09;
    g.shadowOffsetY = drop;
    g.fill(outside, 'evenodd');
    g.restore();
  };
  shade(grass, '#3e7613', -6);
  shade(land, '#d6ed70', 4);
  g.strokeStyle = '#925126';
  g.lineWidth = s * .041;
  g.stroke(land);
  g.strokeStyle = '#5a8421';
  g.lineWidth = s * .017;
  g.stroke(grass);
  let last: Corner | undefined;
  for (const { x, y, row, col } of cells) {
    const id = row * columns + col;
    const mask = landMask(level, row, col);
    if (id % 3 !== 0 && !(mask === 8 || mask === 1 || mask === 2) && cells.length > 2) continue;
    if (last && Math.hypot(last.x - x, last.y - y) < s * 1.9) continue;
    last = { x, y };
    const w = s * (.53 + (row + col) % 3 * .046);
    g.save();
    g.translate(x, y - s * .107);
    if ((row + col) % 2) g.scale(-1, 1);
    g.shadowColor = '#2756158a';
    g.shadowBlur = 4;
    g.shadowOffsetY = 3;
    g.drawImage(image('sedge'), -w / 2, -w * .5, w, w);
    if (id % 2) g.drawImage(image('sedge'), w * .18, w * .015, w * .5, w * .48);
    g.restore();
  }
  g.restore();
}
