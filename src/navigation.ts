import { GAME_W, approachY, dockPoint, grid, hullLength, point } from './layout.ts';
import { neighbors, type Level, type State } from './rules.ts';
import type { BerthPlan } from './berths.ts';
import { TIMING } from './timing.ts';

export interface Position { x: number; y: number }
export interface Pose extends Position { angle: number }
interface Mark extends Pose {
  ms: number;
  center?: Position; // Tâm cung tròn từ mốc trước tới đây.
  drift?: boolean; // Căn nhẹ sang ô bến khi hai trục rất gần nhau.
}
export interface Trip {
  path: Mark[];
  start: number;
  end: number;
}

export interface Channel { cells: number[]; outside: Position[] }

/** Kiểm tra cả bốn mép. Chỉ dùng nước ngoài lưới nếu đủ chỗ cho nguyên thân tàu. */
function exits(level: Level, index: number): Position[][] {
  const { columns, rows, left, top, bankToEdge } = grid(level);
  const h = hullLength(level);
  const { x, y } = point(level, index);
  const row = Math.floor(index / columns), col = index % columns;
  const lane = approachY(level);
  const paths: Position[][] = [];
  if (row === rows - 1) paths.push([{ x, y: lane }]);

  // Bờ sát khung hình không phải là một đường vòng vô hình.
  if (bankToEdge) return paths;
  const topLimit = 240; // Chỉ dùng phần sông dưới quầy chợ.
  for (const side of [left / 2, GAME_W - left / 2]) {
    if (col === (side < x ? 0 : columns - 1)) paths.push([{ x: side, y }, { x: side, y: lane }]);
    if (row === 0 && top - topLimit >= h + 8) {
      const above = (topLimit + top) / 2;
      paths.push([{ x, y: above }, { x: side, y: above }, { x: side, y: lane }]);
    }
  }
  return paths;
}

/** BFS qua ô nước trống. Mỗi bước dùng lại neighbors để tôn trọng mọi ô # và cạnh chặn. */
export function waterway(level: Level, state: State, source: number, slot: number): Channel | null {
  const { columns, rows, stepX, stepY } = grid(level);
  const previous = new Map([[source, source]]);
  const queue = [source];
  const dock = dockPoint(slot, level.dockCapacity);
  let best: Channel | null = null;
  let bestCost = Infinity;
  for (const here of queue) {
    if (here < columns || here >= columns * (rows - 1) || here % columns === 0 || here % columns === columns - 1) {
      const outsidePaths = exits(level, here);
      for (const outside of outsidePaths) {
        const cells = [here];
        for (let i = here; i !== source;) {
          i = previous.get(i)!;
          cells.push(i);
        }
        let cost = 0;
        for (let k = 1; k < cells.length; k++) {
          cost += Math.abs(cells[k] - cells[k - 1]) === columns ? stepY : stepX;
        }
        let last = point(level, here);
        for (const p of outside) { cost += length(last, p); last = p; }
        cost += Math.abs(last.x - dock.x);
        if (cost < bestCost) {
          best = { cells: cells.reverse(), outside };
          bestCost = cost;
        }
      }
    }
    const forward = here + (here - previous.get(here)!);
    const rank = (i: number) => i === forward ? 0 : i === here + columns ? 1 : 2;
    const water = neighbors(level, here).sort((a, b) => rank(a) - rank(b));
    for (const next of water) {
      if (previous.has(next) || state.boats[next]) continue;
      previous.set(next, here);
      queue.push(next);
    }
  }
  return best;
}

function mix(a: Position, b: Position, t: number): Position {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function length(a: Position, b: Position) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Ảnh gốc nhìn xuống (+Y). Chỉ quay theo cung ngắn nhất, kể cả khi qua ±π.
const heading = (dx: number, dy: number) => Math.atan2(-dx, dy);
const smooth = (u: number) => u * u * (3 - 2 * u);
const travelMs = (distance: number) => 1000 * distance / TIMING.sailSpeed;
function turnTo(from: number, to: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Mỗi khúc ngoặt là một phần tư vòng tròn tiếp xúc với hai đoạn thẳng. */
export function route(level: Level, channel: Channel, slot: number) {
  const points = channel.cells.map(i => point(level, i)).concat(channel.outside);
  const dock = dockPoint(slot, level.dockCapacity);
  const lane = points.at(-1)!;
  const radius = grid(level).stepX * .37;
  // Khi gần thẳng hàng với bến, chọn một đường chữ S nông thay cho hai cua ngược sát nhau.
  const drift = Math.abs(lane.x - dock.x) < radius * .84;
  if (!drift) points.push({ x: dock.x, y: lane.y }, dock);

  const path: Mark[] = [{ ...points[0], angle: 0, ms: 0 }];
  const firstAngle = heading(points[1].x - points[0].x, points[1].y - points[0].y);
  if (firstAngle) {
    const ms = TIMING.pivot * (Math.abs(firstAngle) > 2 ? 1.55 : 1);
    path.push({ ...points[0], angle: firstAngle, ms });
  }
  function straight(p: Position) {
    const start = path.at(-1)!;
    const d = length(start, p);
    if (d > .001) path.push({ ...p, angle: start.angle, ms: start.ms + travelMs(d) });
  }
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) continue;
    const r = Math.min(radius, length(a, b) / 2, length(b, c) / 2);
    const enter = mix(b, a, r / length(a, b));
    const leave = mix(b, c, r / length(b, c));
    straight(enter);
    const start = path.at(-1)!;
    const center = { x: enter.x + leave.x - b.x, y: enter.y + leave.y - b.y };
    const angle = turnTo(start.angle, heading(c.x - b.x, c.y - b.y));
    path.push({ ...leave, center, angle, ms: start.ms + travelMs(r * Math.PI / 2) + TIMING.corner });
  }
  straight(points.at(-1)!);
  if (drift) {
    const start = path.at(-1)!;
    path.push({ ...dock, drift: true, angle: start.angle, ms: start.ms + travelMs(length(start, dock)) + TIMING.align });
  }
  return path;
}

// Cả hoạt ảnh, bọt nước và phép quét va chạm đọc chung một đồng hồ.
function progressAt(t: number) {
  return t * (1 - TIMING.finishBoost * (1 - t));
}

/** Mốc bước vào hàng bến. Đến lúc này các ghe cũ phải đã dạt xong. */
export function approachTime(path: Mark[]) {
  const last = path.at(-1)!;
  const entry = path.at(last.drift ? -2 : -3)!;
  const target = entry.ms / last.ms;
  // Tìm ngược thời gian theo đúng hàm tăng tốc, sai số dưới một khung hình.
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (progressAt(mid) < target) low = mid;
    else high = mid;
  }
  return low * (TIMING.sail + last.ms);
}

/** Vị trí, mũi ghe và bọt rẽ cùng lấy mẫu trên một tuyến, không dò hướng qua vài khung hình. */
export function positionAt({ path, start, end }: Trip, now: number): Pose {
  const last = path.at(-1)!;
  if (now <= start) return path[0];
  if (now >= end) return last;
  const ms = last.ms * progressAt((now - start) / (end - start));
  let i = 1;
  while (i < path.length - 1 && path[i].ms < ms) i++;
  const a = path[i - 1], b = path[i];
  const u = (ms - a.ms) / (b.ms - a.ms);
  if (b.center) {
    const delta = (b.angle - a.angle) * u;
    const dx = a.x - b.center.x, dy = a.y - b.center.y;
    const cos = Math.cos(delta), sin = Math.sin(delta);
    return {
      x: b.center.x + dx * cos - dy * sin, y: b.center.y + dx * sin + dy * cos,
      angle: a.angle + delta,
    };
  }
  if (a.x === b.x && a.y === b.y) {
    return { x: a.x, y: a.y, angle: a.angle + (b.angle - a.angle) * smooth(u) };
  }
  // Giảm tốc trước cua và lúc hãm. Giữ vận tốc ở đầu các đoạn thẳng liên tiếp.
  const prev = path[i - 2], next = path[i + 1];
  const inSpeed = a.center ? Math.PI * length(a, a.center) * .5 / (a.ms - prev.ms)
    : prev && length(prev, a) > .001 ? length(prev, a) / (a.ms - prev.ms) : 0;
  const outSpeed = next?.center ? Math.PI * length(b, next.center) * .5 / (next.ms - b.ms)
    : next?.drift ? length(b, next) / (next.ms - b.ms) : 0;
  const factor = (b.ms - a.ms) / length(a, b);
  const t = smooth(u) + u * (1 - u) * (Math.min(1.6, inSpeed * factor) * (1 - u) - outSpeed * factor * u);
  if (b.drift) {
    const dx = b.x - a.x, dy = b.y - a.y;
    // Có thể đã có ghe ở cả hai bên ô đậu. Căn sớm để vào thẳng.
    const span = .46;
    const v = Math.min(t / span, 1);
    const angle = turnTo(a.angle, heading(dx * 6 * v * (1 - v) / span, dy));
    return { x: a.x + dx * smooth(v), y: a.y + dy * t, angle };
  }
  return { ...mix(a, b, t), angle: a.angle };
}

/** Chạm nhanh vẫn nhận ngay. Hai tàu chung luồng chỉ khởi hành khi đủ khoảng cách. */
export function schedule(level: Level, path: Mark[], now: number, others: Trip[]): Trip {
  const duration = TIMING.sail + path.at(-1)!.ms;
  const previous = others.at(-1);
  const start = previous ? Math.max(now, previous.start, previous.end + TIMING.betweenArrivals - duration) : now;
  const trip = { path, start, end: start + duration };
  const h = hullLength(level);
  const step = 3; // ms. Dự phòng quãng đi tương đối giữa hai mẫu.
  function crosses(other: Trip) {
    for (let time = trip.start; time < other.end; time += step) {
      const a = positionAt(other, time);
      const b = positionAt(trip, time);
      if (Math.hypot(a.x - b.x, a.y - b.y) < h + 12) return true;
    }
    return false;
  }
  while (others.some(crosses)) {
    trip.start += TIMING.queueStep;
    trip.end += TIMING.queueStep;
  }
  return trip;
}

/** Đặt trước đúng ô theo thứ tự chạm. Ghe được đi sớm trên sông, chỉ phải đợi
 *  đến lượt khi sắp vào bến. Không để hai lượt dồn bến đè lên nhau. */
export function reserveTrip(level: Level, channel: Channel, plan: BerthPlan, triple: boolean,
  now: number, dockFreeAt: number, others: Trip[]) {
  const path = route(level, channel, plan.slot);
  const lead = approachTime(path);
  const opening = plan.shiftCount ? TIMING.makeRoom : 0;
  const earliest = Math.max(now, dockFreeAt) + opening + TIMING.clearance - lead;
  const trip = schedule(level, path, Math.max(now + TIMING.anticipation, earliest), others);
  const makeRoomAt = opening ? trip.start + lead - TIMING.clearance - opening : Infinity;
  const busy = triple ? TIMING.join + TIMING.match + (plan.shiftCount ? TIMING.squeeze : 0) : TIMING.settle;
  return { trip, makeRoomAt, freeAt: trip.end + busy };
}
