import { validateLevel, type Level } from './rules.ts';

// Vite tự đọc tất cả JSON. Thêm levels/06.json là màn tự xuất hiện.
const files = import.meta.glob<Level>('../levels/*.json', { eager: true, import: 'default' });
export const levels = Object.values(files).sort((a, b) => a.id - b.id);
const ids = new Set<number>();
for (const level of levels) {
  validateLevel(level);
  if (ids.has(level.id)) throw Error(`ID màn bị trùng: ${level.id}`);
  ids.add(level.id);
}
if (!levels.length) throw Error('Chưa có file JSON trong levels/');
