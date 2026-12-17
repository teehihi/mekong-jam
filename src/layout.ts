import { width, type Level } from './rules.ts';

export const GAME_W = 720;
export const GAME_H = 1280;
export const DOCK = { x: 360, y: 1100, width: 700 };
const centers = [.122, .254, .382, .507, .632, .753, .879];

export function grid(level: Level) {
  const columns = width(level);
  const rows = level.rows.length;
  const size = Math.floor(Math.min(142, 696 / columns, 696 / rows));
  const left = (GAME_W - size * columns) / 2;
  const top = 615 - rows * size / 2;
  return { columns, rows, size, left, top };
}

export function point(level: Level, index: number) {
  const q = grid(level);
  return {
    x: q.left + (index % q.columns + .5) * q.size,
    y: q.top + (Math.floor(index / q.columns) + .5) * q.size,
  };
}

/** Cả ô là vùng chạm. Hình tàu nhún hoặc xoay không làm đổi đích chạm. */
export function hitCell(level: Level, x: number, y: number) {
  const q = grid(level);
  const col = Math.floor((x - q.left) / q.size);
  const row = Math.floor((y - q.top) / q.size);
  if (col < 0 || col >= q.columns || row < 0 || row >= q.rows) return -1;
  return row * q.columns + col;
}

export function dockPoint(slot: number) {
  return { x: DOCK.x + DOCK.width * (centers[slot] - .5), y: DOCK.y };
}

/** Mã tile bùn theo bốn cạnh ghép nối: bắc 1, đông 2, nam 4, tây 8. */
export function landMask(level: Level, row: number, col: number) {
  return Number(level.rows[row - 1]?.[col] === '#')
    + 2 * Number(level.rows[row]?.[col + 1] === '#')
    + 4 * Number(level.rows[row + 1]?.[col] === '#')
    + 8 * Number(level.rows[row]?.[col - 1] === '#');
}

export function mudKey(level: Level, row: number, col: number) {
  return 'mud-' + String(landMask(level, row, col)).padStart(2, '0');
}
