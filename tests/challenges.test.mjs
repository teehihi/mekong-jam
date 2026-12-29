import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {progress,restriction,start,validateLevel} from '../src/rules.ts';
import {planMove} from '../src/plan-move.ts';
import {solve} from '../src/solver.ts';
import {RoundResult} from '../src/round-result.ts';
import {loadProfile} from '../src/home-profile.ts';
const level=id=>JSON.parse(readFileSync('levels/'+id+'.json'));
function play(l,path) {
  let s=start(l);
  for(const i of path) {
    const plan=planMove(l,s,i);
    assert.ok(plan.accepted,'ô '+i);
    s=plan.move.next;
  }
  return s;
}
test('Ổ khóa chỉ mở sau khi chốt màu yêu cầu',()=>{
  const l=level(24);
  assert.equal(restriction(l,play(l,[16,18]),17),'lock');
  assert.equal(planMove(l,play(l,[16,18]),17).accepted,false);
  assert.ok(planMove(l,play(l,[16,18,22]),17).accepted);
});
test('Nước đổi sau một lượt hợp lệ, chạm sai không đổi',()=>{
  const l=level(26), s=start(l);
  assert.equal(planMove(l,s,22).accepted,false);
  assert.equal(progress(l,s).phase,0);
  const next=play(l,[16]);
  assert.equal(restriction(l,next,18),'tide');
  assert.ok(planMove(l,next,22).accepted);
});
test('Ghe 2 chỉ chạy ngay sau ghe 1',()=>{
  const l=level(28);
  assert.equal(restriction(l,start(l),16),'tow');
  assert.equal(restriction(l,play(l,[21]),22),'follow');
  assert.ok(planMove(l,play(l,[21,16]),22).accepted);
});
test('Có thể đợi ở bến nhưng không được giao sai đơn',()=>{
  const l={...level(30),rows:['.ggg.','.rrr.','.yyy.','.....']};
  const s=play(l,[11,12]);
  assert.equal(restriction(l,s,13),'order');
  assert.equal(planMove(l,s,13).accepted,false);
  assert.equal(progress(l,play(l,[6,7,8])).order,'y');
});
test('Ghe sao phải chốt bộ',()=>{
  const l=level(32);
  assert.equal(restriction(l,start(l),22),'closer');
  const s=play(l,[18,13,8,7]);
  assert.ok(planMove(l,s,22).accepted);
});
test('Kẹt luồng trước khi bến đầy vẫn có kết quả, chỉ trừ một tim',()=>{
  const l=level(39), s=play(l,[43,51]);
  assert.equal(s.stranded,true);
  assert.equal(s.status,'lost');
  assert.equal(s.dock.length,2);
  const result=new RoundResult(), user=loadProfile([39]);
  assert.ok(result.commit(s,user,39));
  assert.ok(!result.commit(s,user,39));
  assert.equal(user.hearts,4);
  assert.equal(play(l,solve(l).path).status,'won');
});
test('Kiểm tra chỉ số ô, trùng dấu, đơn quá số hàng và chiều nước',()=>{
  for(const challenge of [{tow:[16,16]},{tides:[[99,0]]},{tides:[[16,2]]},{orders:['r','r']},
    {closers:[17],locks:[[17,'y']]},{locks:[[17,'r']]},{tow:[0,1]},{tides:[]}]){
    assert.throws(()=>validateLevel({...level(24),challenge}));
  }
});
test('Mỗi màn 24–40 dùng luật mới và chơi lại được từ trạng thái đầu',()=>{
  for(let id=24;id<=40;id++){
    const l=level(id),before=start(l);
    assert.ok(Object.keys(l.challenge).length);
    assert.equal(play(l,solve(l).path).status,'won');
    assert.deepEqual(start(l),before);
  }
});
