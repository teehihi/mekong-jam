import type Phaser from 'phaser';
import { COLORS, progress, restriction, type Level, type State } from './rules.ts';
import { grid, point } from './layout.ts';

const tide = ['lên ↑','ròng ↓'];
export function instructions(level: Level) {
  const r = level.challenge!;
  return [
    r.locks && 'Khóa màu • Ghép một bộ ba cùng màu ổ khóa để mở ghe.',
    r.tides && 'Con nước • Mũi tên phải cùng chiều con nước. Nước đổi sau mỗi ghe rời ô.',
    r.tow && 'Ghe kéo • Khi ghe 1 đi, lượt kế phải chọn ghe 2. Chừa đường và chỗ cho cả hai.',
    r.orders && 'Đơn hàng • Chỉ chốt bộ ba theo thứ tự ' + r.orders?.map(c => COLORS[c].name).join(' → ') + '. Vẫn được đưa về hai ghe màu khác.',
    r.closers && 'Ghe sao • Chỉ được đi khi đã có hai ghe cùng màu ở bến.',
  ].filter(Boolean).join('\n\n');
}

export function cue(level: Level, state: State, blocked?: number) {
  const r = level.challenge!;
  const p = progress(level,state);
  const why = blocked === undefined ? undefined : restriction(level,state,blocked);
  const lock = r.locks?.find(([i,c]) => (blocked === undefined || i === blocked) && (p.delivered[c] ?? 0) < 3);
  if (why === 'lock' && lock) return 'Ghép 3 ghe ' + COLORS[lock[1]].name + ' để mở khóa';
  if (why === 'tide') return 'Nước ' + tide[p.phase] + ' · Chọn ghe khác để đổi chiều';
  if (why === 'tow') return 'Ghe 1 phải đi trước';
  if (why === 'closer') return 'Cần 2 ghe cùng màu ở bến';
  if (why === 'order' && p.order) return 'Chốt bộ ' + COLORS[p.order].name + ' trước';
  if (p.follow !== undefined) return 'Đến lượt ghe 2';
  const info = [];
  if (r.tides?.some(([i]) => state.boats[i])) info.push('Nước ' + tide[p.phase] + (level.id === 26 ? '  ·  Đổi sau mỗi lượt' : ''));
  if (p.order) info.push('Đơn ' + COLORS[p.order].name + ' ' + state.dock.filter(c => c === p.order).length + '/3');
  if (!info.length && lock) info.push('Mở khóa bằng 3 ghe ' + COLORS[lock[1]].name);
  if (!info.length && r.tow && state.boats[r.tow[0]]) info.push('Kéo liền hai ghe  1 → 2');
  if (!info.length && r.closers?.some(i => state.boats[i])) info.push('★ đi cuối bộ ba cùng màu');
  return info.join('   ·   ');
}

// Dấu vẽ trên góc ghe, giữ nguyên tâm chạm và biểu cảm mắt.
export function markBoats(scene: Phaser.Scene, level: Level, state: State, still: boolean) {
  const r = level.challenge!;
  const group = scene.add.container(0,0).setDepth(12);
  const {phase, follow, delivered} = progress(level,state);
  const q = grid(level);
  function token(i: number, symbol: string, fill: number, active: boolean) {
    if (!state.boats[i]) return;
    const {x,y} = point(level,i);
    const badge = scene.add.container(x+q.stepX*.29,y+q.stepY*.27);
    group.add(badge);
    const art = scene.add.graphics();
    art.fillStyle(0x102942,.78).fillCircle(0,3,21);
    art.fillStyle(fill).fillCircle(0,0,19);
    art.lineStyle(3,active ? 0xfff5ba : 0x193150).strokeCircle(0,0,19);
    badge.add(art);
    if (symbol === 'lock') {
      art.lineStyle(4,0x202743).strokeRoundedRect(-7,-12,14,17,6);
      art.fillStyle(0xfff6cf).fillRoundedRect(-11,-4,22,15,4);
      art.fillStyle(0x243452).fillCircle(0,2,3).fillRect(-1,2,3,6);
    } else if (symbol === '↑' || symbol === '↓') {
      const sign = symbol === '↑' ? 1 : -1;
      art.fillStyle(active ? 0xfffddc : 0xc8cbe5)
        .fillTriangle(0,-13*sign,-11,sign,11,sign).fillRect(-4,sign===1?0:-11,8,11);
    } else {
      const label = scene.add.text(0,-1,symbol,{fontFamily:'Arial, sans-serif',fontStyle:'bold',
        fontSize:'28px',color:'#fffbe1',stroke:'#162345',strokeThickness:3}).setOrigin(.5);
      badge.add(label);
    }
    if (active && !still) scene.tweens.add({targets:badge,scale:1.11,yoyo:true,duration:420,repeat:-1});
  }
  for (const [i,c] of r.locks ?? []) {
    if ((delivered[c] ?? 0) < 3)
      token(i,'lock',parseInt(COLORS[c].hull.slice(1),16),true);
  }
  for (const [i,p] of r.tides ?? []) token(i,p ? '↓' : '↑',phase===p ? 0x009db7 : 0x505378,phase===p);
  for (const i of r.closers ?? []) token(i,'★',0xed8713, state.dock.filter(c=>c===state.boats[i]).length===2);
  if (r.tow) {
    const [a,b] = r.tow;
    if (state.boats[a] && state.boats[b]) {
      const u=point(level,a),v=point(level,b);
      const rope=scene.add.graphics();
      for(const [w,c] of [[10,0x733926],[6,0xffc45d],[2,0xfff9b7]]) {
        rope.lineStyle(w,c).lineBetween(u.x+q.stepX*.29,u.y+q.stepY*.27,v.x+q.stepX*.29,v.y+q.stepY*.27);
      }
      group.add(rope);
    }
    token(a,'1',0xdc542b,true);
    token(b,'2',follow===b?0x00954d:0xad4326,follow===b);
  }
  return group;
}
