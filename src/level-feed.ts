import type { JourneyLevel } from './journey.ts';
import { validateLevel } from './rules.ts';

const MAX_LEVELS = 500;
const MAX_BYTES = 1_000_000;

/** Chỉ nhận dữ liệu màn mới; không ghi đè bất kỳ màn kèm sẵn nào. */
export function readLevelFeed(data: unknown, bundled: readonly JourneyLevel[]): JourneyLevel[] {
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
      !('levels' in data) || !Array.isArray(data.levels) || data.levels.length > MAX_LEVELS) {
    throw new Error('Danh sách màn online không đúng định dạng v1');
  }
  const lastBundledId = bundled.reduce((max, level) => Math.max(max, level.id), 0);
  const seen = new Set<number>();
  const result: JourneyLevel[] = [];
  for (const raw of data.levels) {
    if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' ||
        raw.name.length > 100 || typeof raw.hint !== 'string' || raw.hint.length > 400 ||
        (raw.district !== undefined && !['orchard', 'market', 'junction'].includes(raw.district))) {
      throw new Error('Màn online có tên, gợi ý hoặc chặng không hợp lệ');
    }
    const { id, name, hint, rows, dockCapacity, barriers, hidden, district } = raw;
    const level: JourneyLevel = { id, name, hint, rows, dockCapacity, barriers, hidden, district };
    validateLevel(level);
    if (id <= lastBundledId || seen.has(id)) throw new Error('ID màn online bị trùng hoặc thuộc bản gốc: ' + id);
    seen.add(id);
    result.push(level);
  }
  return result.sort((a, b) => a.id - b.id);
}

export async function getOnlineLevels(url: string | undefined, bundled: readonly JourneyLevel[]) {
  if (!url) return [];
  try {
    if (new URL(url).protocol !== 'https:') return [];
    const response = await fetch(url, {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(2400),
    });
    if (!response.ok || Number(response.headers.get('content-length')) > MAX_BYTES) return [];
    const body = await response.text();
    if (body.length > MAX_BYTES) return [];
    return readLevelFeed(JSON.parse(body), bundled);
  } catch {
    // Không mạng, JSON lỗi hoặc endpoint chưa lên: vẫn khởi động bằng màn đóng gói.
    return [];
  }
}
