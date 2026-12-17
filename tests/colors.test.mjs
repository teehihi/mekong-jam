import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { colorCodes, colorRows, collect, start } from '../src/rules.ts';
import { checkLevel } from '../src/check-level.ts';
import { fleetCatalog, profileAvatars } from '../src/fleet.ts';

const sample = rows => ({id:6, name:'Mẫu', hint:'', dockCapacity:5, rows});

test('B cũ là vàng, b mới là xanh dương, chỉ ghép ba cùng màu', () => {
  const level = sample(['BbybBb.','.......']);
  let state = start(level);
  assert.deepEqual(Object.values(state.boats), [...'ybybyb']);
  for (const i of [0,1,2,3,4]) {
    const move = collect(level,state,i);
    assert.equal(move.removed.length, i === 4 ? 3 : 0);
    state = move.next;
  }
  assert.deepEqual(state.dock,['b','b']);
  assert.equal(collect(level,state,5).next.status,'won');
  assert.throws(() => start(sample(['xxx.'])),/Ký tự lạ/);
  assert.throws(() => start(sample(['Yyy.'])),/Ký tự lạ/);
});

test('Chín màu đều ghép được, avatar cũ giữ nguyên và ghe lạ khóa đến khi gặp', () => {
  assert.equal(colorCodes.length,9);
  for (const code of colorCodes) {
    const level = sample([code.repeat(3)+'.']);
    assert.deepEqual(checkLevel(level).path,[2,1,0]);
  }
  const levels = [sample(['bcpin.','......','bcpin.','......','bcpin.'])];
  assert.deepEqual(profileAvatars(levels,new Set(),'M'),[...'BDWOMRLCS']);
  const opened = seen => fleetCatalog(levels,new Set(seen)).filter(b=>b.discovered).map(b=>b.avatar);
  assert.deepEqual(opened([]),['B']);
  assert.deepEqual(opened([6]),['B','b','C','p','i','n']);
  assert.equal(checkLevel(levels[0]).path.length,15);
});

const originals = [
  ['#....', '.BBB.', '.....', '.WWW.', '....#'],
  ['#BDW#', '#WBD#', 'DB..W', '...##', '.....'],
  ['#DBWD#', '#BB#MW', 'DBM#WM', 'B..#B.', '......'],
  ['##WDBW#', '#BBMWD#', '#MD##BW', '#WBD#DD', '#.MW#B.', '#...#..', '#......'],
  ['##DBD##', '#BMWWM#', '#DB#MW#', 'WMW##BD', 'DBM#BWM', '#D....#', '##.####'],
];
test('Năm màn chuyển mã giữ nguyên bố cục, trạng thái và lời giải', () => {
  originals.forEach((rows,i) => {
    const level = JSON.parse(readFileSync('levels/0'+(i+1)+'.json','utf8'));
    assert.deepEqual(level.rows,colorRows(rows));
    assert.deepEqual(checkLevel(level),checkLevel({...level,rows}));
  });
});
