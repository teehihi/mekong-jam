import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkLevel } from '../src/check-level.ts';

function inputs() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { limit: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help || positionals.length > 1) {
    console.log('npm run levels -- [file.json | thư-mục] [--limit N] (N trạng thái mỗi màn)');
    process.exit(values.help ? 0 : 1);
  }
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw Error('--limit cần số nguyên dương');
  }
  const [target = 'levels'] = positionals;
  const files = statSync(target).isDirectory()
    ? readdirSync(target).filter(f => f.endsWith('.json')).sort().map(f => join(target, f))
    : [target];
  if (!files.length) throw Error('Chưa có màn');
  return { files, limit };
}

let options;
try {
  options = inputs();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const ids = new Set();
for (const name of options.files) {
  try {
    const level = JSON.parse(readFileSync(name, 'utf8'));
    const { path, visited, capped, free, count } = checkLevel(level, options.limit);
    if (ids.has(level.id)) throw Error('Trùng ID ' + level.id);
    ids.add(level.id);
    if (capped) {
      console.error(name, `Chưa kết luận sau ${visited} trạng thái`);
      process.exitCode ??= 2;
      continue;
    }
    if (!path) throw Error('Không có lời giải');
    console.log(`${name} · ${level.name} · ${free}/${count} tàu mở · ${visited} trạng thái · có lời giải · tối thiểu ${path.length} lượt`);
    console.log('  Ô (từ 0, theo hàng):', path.join(' '));
  } catch (error) {
    console.error(name, error.message);
    process.exitCode = 1;
  }
}
