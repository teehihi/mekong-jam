/** Luật thuần TypeScript. Game, kiểm thử và solver gọi chung các hàm này. */
export const FRUITS = { B: 'banana', W: 'watermelon', D: 'dragonfruit', O: 'orange' } as const;
export type Fruit = keyof typeof FRUITS;
export type Cell = readonly [row: number, col: number];
export type Barrier = readonly [Cell, Cell];

export interface Level {
  id: number;
  name: string;
  hint: string;
  dockCapacity: number;
  rows: string[];
  barriers?: Barrier[];
}

export interface State {
  readonly boats: Readonly<Record<number, Fruit>>;
  readonly dock: readonly Fruit[];
  readonly status: 'playing' | 'won' | 'lost';
}

export type Move =
  | { accepted: false; reason: 'blocked' | 'missing' | 'finished' }
  | { accepted: true; next: State; fruit: Fruit; arrival: number; removed: number[] };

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
  if (!Number.isInteger(level.dockCapacity) || level.dockCapacity < 3 || level.dockCapacity > 7) {
    error('Sức chứa bến phải từ 3 đến 7');
  }
  if (!Array.isArray(level.rows) || !level.rows.length || level.rows.length > 8 ||
      typeof level.rows[0] !== 'string' || !width(level) || width(level) > 7) {
    error('Lưới phải có 1–8 hàng và 1–7 cột');
  }
  const counts: Record<Fruit, number> = { B: 0, W: 0, D: 0, O: 0 };
  for (const row of level.rows) {
    if (typeof row !== 'string' || row.length !== width(level) || /[^.#BWDO]/u.test(row)) {
      error('Ký tự lạ hoặc lưới không chữ nhật');
    }
    for (const ch of row) if (ch in FRUITS) counts[ch as Fruit]++;
  }
  if (!Object.values(counts).some(Boolean) || Object.values(counts).some(n => n % 3)) {
    error('Cần ít nhất một bộ, số tàu từng loại phải chia hết cho 3');
  }
  if (level.barriers !== undefined && !Array.isArray(level.barriers)) error('Gờ đất phải là một danh sách');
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
  const boats: Record<number, Fruit> = {};
  [...level.rows.join('')].forEach((ch, i) => {
    if (ch in FRUITS) boats[i] = ch as Fruit;
  });
  return { boats, dock: [], status: 'playing' };
}

/** Chỉ cần một cạnh mở. Không kiểm đường tới bến hay hướng mũi tàu. */
export function canCollect(level: Level, state: State, index: number): boolean {
  return state.status === 'playing' && !!state.boats[index] &&
    neighbors(level, index).some(i => !state.boats[i]);
}

export function choices(level: Level, state: State) {
  return Object.keys(state.boats).map(Number).filter(i => canCollect(level, state, i));
}

export function collect(level: Level, state: State, index: number): Move {
  if (state.status !== 'playing') return { accepted: false, reason: 'finished' };
  const fruit = state.boats[index];
  if (!fruit) return { accepted: false, reason: 'missing' };
  if (!canCollect(level, state, index)) return { accepted: false, reason: 'blocked' };

  const boats = { ...state.boats };
  delete boats[index];
  const dock = [...state.dock, fruit];
  const same = dock.flatMap((type, i) => type === fruit ? [i] : []);
  const removed = same.length === 3 ? same : [];
  const remaining = dock.filter((_, i) => !removed.includes(i));

  // Xử lý bộ ba trước. Tàu ở ô cuối vẫn có thể giải phóng bến.
  const won = Object.keys(boats).length === 0 && remaining.length === 0;
  const full = remaining.length >= level.dockCapacity;
  const next: State = { boats, dock: remaining, status: won ? 'won' : full ? 'lost' : 'playing' };
  return { accepted: true, next, fruit, arrival: state.dock.length, removed };
}
