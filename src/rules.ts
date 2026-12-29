/** Luật thuần TypeScript. Game, kiểm thử và solver gọi chung các hàm này. */
export const DOCK_CAPACITY = 5;
// Mã màu trên bản đồ độc lập với tên file và ID avatar đã lưu.
export const COLORS = {
  y: { color: 'Vàng', name: 'Chuối', asset: 'banana', avatar: 'B', hull: '#f2b731' },
  g: { color: 'Xanh lá', name: 'Dưa hấu', asset: 'watermelon', avatar: 'W', hull: '#74ab2b' },
  r: { color: 'Đỏ', name: 'Thanh long', asset: 'dragonfruit', avatar: 'D', hull: '#e74d60' },
  v: { color: 'Tím', name: 'Măng cụt', asset: 'mangosteen', avatar: 'M', hull: '#9230d5' },
  b: { color: 'Xanh dương', name: 'Việt quất', asset: 'blueberry', avatar: 'b', hull: '#2876dd' },
  c: { color: 'Xanh ngọc', name: 'Dừa', asset: 'coconut', avatar: 'C', hull: '#11cdd1' },
  p: { color: 'Hồng', name: 'Bưởi hồng', asset: 'pomelo', avatar: 'p', hull: '#f8bfd9' },
  i: { color: 'Trắng ngà', name: 'Mãng cầu', asset: 'soursop', avatar: 'i', hull: '#fff2d7' },
  n: { color: 'Nâu', name: 'Nhãn', asset: 'longan', avatar: 'n', hull: '#99552d' },
} as const;
export type Color = keyof typeof COLORS;
export const colorCodes = Object.keys(COLORS) as Color[];
const legacy: Record<string, Color> = { B: 'y', W: 'g', D: 'r', M: 'v' };
export function colorOf(cell: string): Color | undefined {
  if (Object.hasOwn(COLORS, cell)) return cell as Color;
  return Object.hasOwn(legacy, cell) ? legacy[cell] : undefined;
}
export function colorRows(rows: string[]) {
  return rows.map(row => [...row].map(ch => colorOf(ch) ?? ch).join(''));
}
export type Cell = readonly [row: number, col: number];
export type Barrier = readonly [Cell, Cell];

export interface Level {
  id: number;
  name: string;
  hint: string;
  dockCapacity: number;
  rows: string[];
  challenge?: Challenge;
  hidden?: Cell[];
  barriers?: Barrier[];
}

export interface State {
  readonly boats: Readonly<Record<number, Color>>;
  readonly dock: readonly Color[];
  readonly stranded?: true;
  readonly status: 'playing' | 'won' | 'lost';
}

export type Move =
  | { accepted: false; reason: 'blocked' | 'missing' | 'finished' }
  | { accepted: true; next: State; color: Color; arrival: number; removed: number[] };

export const width = (level: Level) => level.rows[0].length;
const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const;

function water(level: Level, row: number, col: number) {
  const cell = level.rows[row]?.[col];
  return cell !== undefined && cell !== '#';
}

/** Ô nước kề theo bốn hướng, bỏ qua ô ngoài bản đồ, cồn và cạnh có gờ đất. */
export function neighbors(level: Level, index: number): number[] {
  const w = width(level);
  const row = Math.floor(index / w);
  const col = index % w;
  const result: number[] = [];
  for (const [dr, dc] of SIDES) {
    const r = row + dr;
    const c = col + dc;
    if (!water(level, r, c)) continue;
    const blocked = level.barriers?.some(([a, b]) =>
      (a[0] === row && a[1] === col && b[0] === r && b[1] === c) ||
      (b[0] === row && b[1] === col && a[0] === r && a[1] === c));
    if (!blocked) result.push(r * w + c);
  }
  return result;
}

export function validateLevel(level: Level): void {
  const error = (message: string): never => { throw Error(`Màn ${level.id}: ${message}`); };
  if (!Number.isSafeInteger(level.id) || level.id < 1 ||
      typeof level.name !== 'string' || !level.name.trim() || typeof level.hint !== 'string') {
    error('Cần ID nguyên dương, tên và lời gợi ý');
  }
  if (level.dockCapacity !== DOCK_CAPACITY) {
    error(`Bến phải có đúng ${DOCK_CAPACITY} chỗ`);
  }
  if (!Array.isArray(level.rows) || !level.rows.length || level.rows.length > 8 ||
      typeof level.rows[0] !== 'string' || !width(level) || width(level) > 7) {
    error('Lưới phải có 1–8 hàng và 1–7 cột');
  }
  const counts: Partial<Record<Color, number>> = {};
  for (const row of level.rows) {
    if (typeof row !== 'string' || row.length !== width(level)) {
      error('Ký tự lạ hoặc lưới không chữ nhật');
    }
    for (const ch of row) {
      if (ch === '.' || ch === '#') continue;
      const code = colorOf(ch) ?? error('Ký tự lạ: ' + ch);
      counts[code] = (counts[code] ?? 0) + 1;
    }
  }
  if (!Object.values(counts).some(Boolean) || Object.values(counts).some(n => n % 3)) {
    error('Cần ít nhất một bộ, số ghe từng màu phải chia hết cho 3');
  }
  if (level.hidden !== undefined && !Array.isArray(level.hidden)) error('Cần danh sách ghe ẩn');
  const covered = new Set<string>();
  for (const cell of level.hidden ?? []) {
    if (!Array.isArray(cell) || cell.length !== 2 || !cell.every(Number.isInteger) ||
        !colorOf(level.rows[cell[0]]?.[cell[1]] ?? '')) error('Ghe ẩn phải nằm trên một ghe');
    if (covered.has(cell.join())) error('Trùng ghe ẩn');
    covered.add(cell.join());
  }
  if (level.barriers !== undefined && !Array.isArray(level.barriers)) error('Gờ đất phải là một danh sách');
  validateChallenge(level, counts);
  const edges = new Set<string>();
  for (const edge of level.barriers ?? []) {
    if (!Array.isArray(edge) || edge.length !== 2 || edge.some(cell => !Array.isArray(cell) ||
        cell.length !== 2 || !cell.every(Number.isInteger) || !water(level, cell[0], cell[1]))) {
      error('Mỗi gờ đất cần hai tọa độ ô nước hợp lệ');
    }
    const [a, b] = edge;
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) error('Gờ đất phải nối hai ô kề cạnh');
    const key = [a.join(','), b.join(',')].sort().join('|');
    if (edges.has(key)) error('Trùng gờ đất');
    edges.add(key);
  }
}

export function start(level: Level): State {
  validateLevel(level);
  const boats: Record<number, Color> = {};
  [...level.rows.join('')].forEach((ch, i) => {
    const code = colorOf(ch);
    if (code) boats[i] = code;
  });
  return { boats, dock: [], status: 'playing' };
}

// Mỗi ghe chỉ rời ô một lần. Suy ra từ bàn gốc để restart và khóa nhớ DFS luôn đồng nhất.
export function isHidden(level: Level, state: State, index: number): boolean {
  const w = width(level);
  if (!state.boats[index] || !level.hidden?.some(([r, c]) => r * w + c === index)) return false;
  return !neighbors(level, index).some(i =>
    !state.boats[i] && colorOf(level.rows[Math.floor(i / w)][i % w]));
}

/** Chỉ cần một cạnh mở. Không kiểm đường tới bến hay hướng mũi tàu. */
export function canCollect(level: Level, state: State, index: number): boolean {
  return state.status === 'playing' && !!state.boats[index] && !isHidden(level, state, index) &&
    neighbors(level, index).some(i => !state.boats[i]) && !restriction(level, state, index);
}

export function choices(level: Level, state: State) {
  return Object.keys(state.boats).map(Number).filter(i => canCollect(level, state, i));
}

export function collect(level: Level, state: State, index: number): Move {
  if (state.status !== 'playing') return { accepted: false, reason: 'finished' };
  const color = state.boats[index];
  if (!color) return { accepted: false, reason: 'missing' };
  if (!canCollect(level, state, index)) return { accepted: false, reason: 'blocked' };

  const boats = { ...state.boats };
  delete boats[index];
  const dock = [...state.dock, color];
  const same = dock.flatMap((type, i) => type === color ? [i] : []);
  const removed = same.length === 3 ? same : [];
  const remaining = dock.filter((_, i) => !removed.includes(i));

  // Xử lý bộ ba trước. Tàu ở ô cuối vẫn có thể giải phóng bến.
  const won = Object.keys(boats).length === 0 && remaining.length === 0;
  const full = remaining.length >= level.dockCapacity;
  const next: State = { boats, dock: remaining, status: won ? 'won' : full ? 'lost' : 'playing' };
  return { accepted: true, next, color, arrival: state.dock.length, removed };
}

// Các mốc suy ra từ ghe còn lại, nên không cần lưu lịch sử nước đi trong DFS.
export interface Challenge {
  locks?: [number, Color][];
  tides?: [number, 0 | 1][];
  tow?: [number, number];
  orders?: Color[];
  closers?: number[];
}

function validateChallenge(level: Level, counts: Partial<Record<Color, number>>) {
  const rule = level.challenge;
  if (rule === undefined) return;
  if (!rule || typeof rule !== 'object' || Array.isArray(rule) ||
      Object.keys(rule).some(k => !['locks','tides','tow','orders','closers'].includes(k))) throw Error('Luật lạ');
  const used = new Set<number>();
  const cells = level.rows.join('');
  const add = (i: number) => {
    if (!Number.isInteger(i) || !colorOf(cells[i]) || used.has(i) ||
        level.hidden?.some(([r,c]) => r * width(level) + c === i)) throw Error('Dấu phải ở trên một ghe lộ riêng');
    used.add(i);
  };
  for (const list of Object.values(rule)) if (!Array.isArray(list) || !list.length) throw Error('Thiếu dữ liệu luật');
  for (const pair of rule.locks ?? []) {
    if (!Array.isArray(pair) || pair.length !== 2 || !colorCodes.includes(pair[1]) || !counts[pair[1]]) throw Error('Sai màu khóa');
    add(pair[0]);
    if (colorOf(cells[pair[0]]) === pair[1] && counts[pair[1]] === 3) throw Error('Khóa tự chặn');
  }
  for (const pair of rule.tides ?? []) {
    if (!Array.isArray(pair) || pair.length !== 2 || ![0,1].includes(pair[1])) throw Error('Sai con nước');
    add(pair[0]);
  }
  if (rule.tow) {
    if (rule.tow.length !== 2) throw Error('Cần hai ghe kéo');
    rule.tow.forEach(add);
  }
  rule.closers?.forEach(add);
  const left = { ...counts };
  for (const c of rule.orders ?? []) {
    if (!colorCodes.includes(c) || (left[c] ?? 0) < 3) throw Error('Đơn hàng không đủ ghe');
    left[c] = left[c]! - 3;
  }
}

export function progress(level: Level, state: State) {
  const delivered: Partial<Record<Color, number>> = {};
  let turns = 0;
  for (const [i, ch] of [...level.rows.join('')].entries()) {
    const color = colorOf(ch);
    if (color && !state.boats[i]) {
      turns++;
      delivered[color] = (delivered[color] ?? 0) + 1;
    }
  }
  const matched = (turns - state.dock.length) / 3;
  const pair = level.challenge?.tow;
  const follow = pair && !state.boats[pair[0]] && state.boats[pair[1]] ? pair[1] : undefined;
  return { delivered, phase: turns % 2, matched, follow, order: level.challenge?.orders?.[matched] };
}

export function restriction(level: Level, state: State, index: number) {
  const rule = level.challenge;
  if (!rule) return;
  const { delivered, phase, follow, order } = progress(level,state);
  if (follow !== undefined && index !== follow) return 'follow';
  if (rule.tow?.[1] === index && follow === undefined) return 'tow';
  const lock = rule.locks?.find(([i]) => i === index);
  if (lock && (delivered[lock[1]] ?? 0) < 3) return 'lock';
  if (rule.tides?.some(([i,p]) => i === index && p !== phase)) return 'tide';
  const color = state.boats[index];
  const third = state.dock.filter(c => c === color).length === 2;
  if (rule.closers?.includes(index) && !third) return 'closer';
  if (third && order && color !== order) return 'order';
}
