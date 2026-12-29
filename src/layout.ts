import { DOCK_CAPACITY, width, type Level } from './rules.ts';

export const GAME_W = 720;
export const GAME_H = 1280;
// Phaser đã fit khung này vào vùng an toàn. Bàn dùng tối đa 92% khung ngang.
export const BOARD_WIDTH_RATIO = .92;
const BOARD_MAX_HEIGHT = 805;
const CELL_ASPECT = .87;
export const DOCK = { x: 360, y: 1114, width: 680, slots: DOCK_CAPACITY, foot: 75 };
// Chọn sáu đầu cọc từ atlas cũ. Ghép lại dầm theo đúng năm khoảng neo.
export const PIER_POSTS = [50, 182, 302, 654, 773, 904];

export function grid(level: Level) {
  const columns = width(level);
  const rows = level.rows.length;
  // Ô chữ nhật theo dáng ghe. Cả hình, tâm chạm và đường đi dùng hai bước này.
  const maxStepX = Math.floor(GAME_W * BOARD_WIDTH_RATIO / columns);
  const stepY = Math.floor(Math.min(115, (level.challenge ? 756 : BOARD_MAX_HEIGHT) / rows, maxStepX / CELL_ASPECT));
  const stepX = Math.min(maxStepX, Math.round(stepY * CELL_ASPECT));
  const left = (GAME_W - stepX * columns) / 2;
  // Giữ hành lang quay ghe trước bến, hạ các bàn ngắn về gần phao hơn.
  const top = Math.min(940 - rows * stepY, 557.5 - rows * stepY / 2 + (level.challenge ? 90 : level.id >= 21 ? 48 : 0));
  const length = stepY - 4;
  // Chừa đĩa quay cho cả mũi và đuôi ở sát mép đất.
  const turnRoom = length / 2 + 3.5;
  const insetX = turnRoom - stepX / 2;
  const insetY = turnRoom - stepY / 2;
  const bankToEdge = left < length + 6;
  return { columns, rows, stepX, stepY, left, top, length, insetX, insetY, bankToEdge };
}

export function point(level: Level, index: number) {
  const q = grid(level);
  return {
    x: q.left + (index % q.columns + .5) * q.stepX,
    y: q.top + (Math.floor(index / q.columns) + .5) * q.stepY,
  };
}

/** Chiều dài phần thân nhìn thấy, cố định trên bàn, trong luồng và ở bến. */
export function hullLength(level: Level) {
  return grid(level).length;
}

// Trục nước trước hàng cọc. Hai thân tàu cách nhau ít nhất 9 px theo chiều dọc.
export function approachY(level: Level) {
  return DOCK.y - hullLength(level) - 9;
}

/** Cả ô là vùng chạm. Hình tàu nhún hoặc xoay không làm đổi đích chạm. */
export function hitCell(level: Level, x: number, y: number) {
  const q = grid(level);
  const col = Math.floor((x - q.left) / q.stepX);
  const row = Math.floor((y - q.top) / q.stepY);
  if (col < 0 || col >= q.columns || row < 0 || row >= q.rows) return -1;
  return row * q.columns + col;
}

// Tâm chỗ neo chia đều dầm cầu, không phụ thuộc lưới ghe phía trên.
export function postX(index: number, slots = DOCK.slots) {
  return DOCK.x - DOCK.width / 2 + index * DOCK.width / slots;
}

export function dockPoint(slot: number, slots = DOCK.slots) {
  return { x: postX(slot + .5, slots), y: DOCK.y };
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
