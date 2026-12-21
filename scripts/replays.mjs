// node scripts/replays.mjs — sinh ngoại tuyến, chỉ ghi các bàn đã chơi thử tới thắng.
import { readFileSync, writeFileSync } from 'node:fs';
import { checkLevel } from '../src/check-level.ts';
import { colorOf, neighbors, width } from '../src/rules.ts';
let seed = 20261221;
function draw(n) {
  seed = seed * 16807 % 2147483647;
  return seed % n;
}
function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
const bank = {};
for (let id = 1; id <= 20; id++) {
  const level = JSON.parse(readFileSync('levels/' + String(id).padStart(2,'0') + '.json'));
  const w = width(level);
  const base = [...level.rows.join('')];
  const { free, count } = checkLevel(level);
  const fixed = new Set(level.hidden?.map(([r,c]) => r*w+c));
  if (id === 7) fixed.add(9); // Ô giữa mở hai bạt.
  const boats = base.flatMap((v,i) => colorOf(v) && !fixed.has(i) ? [i] : []);
  const water = base.flatMap((v,i) => v === '.' && neighbors(level,i).some(j => colorOf(base[j])) ? [i] : []);
  const result = bank[id] = [];
  const masks = new Set();
  for (let attempt = 0; result.length < 4 && attempt < 1500; attempt++) {
    const cells = base.slice();
    const from = shuffle(boats.slice());
    const to = shuffle(water.slice());
    const swaps = Math.min(to.length, id === 1 ? 3 : 1 + draw(2));
    for (let n = 0; n < swaps; n++) {
      cells[to[n]] = cells[from[n]];
      cells[from[n]] = '.';
    }
    const mask = cells.map(v => colorOf(v) ? 'x' : v).join('');
    if (masks.has(mask)) continue;
    const colors = shuffle(cells.filter(colorOf));
    const mixed = cells.map(v => colorOf(v) ? colors.pop() : v);
    const rows = mixed.join('').match(new RegExp('.{' + w + '}', 'g'));
    let check;
    try { check = checkLevel({ ...level, rows }, 550); }
    catch (e) { if (e.message.includes('Túi nước kín')) continue; throw e; }
    if (!check.path || check.count !== count || check.free < 2 || Math.abs(check.free-free) > 2) continue;
    if (id === 6 && ![6,8].some(i => check.frames[0].boats[i] && mixed[i+3] === '.')) continue;
    if (id === 7 && mixed[13] !== '.') continue;
    if (id >= 14 && check.visited < count + 5) continue;
    masks.add(mask);
    result.push(rows);
  }
  console.log(id, result.length);
  if (result.length !== 4) throw Error('Thiếu biến thể màn ' + id);
}
writeFileSync('src/replays.json', JSON.stringify(bank,null,2)+'\n');
