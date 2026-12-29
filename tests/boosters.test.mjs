import test from 'node:test';
import assert from 'node:assert/strict';
import six from '../levels/06.json' with { type: 'json' };
import bank from '../src/replays.json' with { type: 'json' };
import { Boosters } from '../src/boosters.ts';
import { start, isHidden } from '../src/rules.ts';
import { planMove } from '../src/plan-move.ts';
import { safeHint, solve } from '../src/solver.ts';
import { dockPoint } from '../src/layout.ts';
import { RoundResult } from '../src/round-result.ts';
import { loadProfile } from '../src/home-profile.ts';

function play(level, state, ...cells) {
  for (const i of cells) {
    const p = planMove(level, state, i);
    assert.ok(p.accepted);
    state = p.move.next;
  }
  return state;
}

test('Lùi lượt phục hồi bạt và bộ ba, không hoàn trợ giúp', () => {
  const initial = start(six);
  const exposed = play(six, initial, 6);
  assert.equal(isHidden(six, exposed, 7), false);
  const a = new Boosters();
  assert.equal(a.undo(initial), undefined);
  a.previous = initial;
  assert.ok(isHidden(six, a.undo(exposed), 7));
  assert.equal(a.undo(exposed), undefined);
  const b = new Boosters();
  b.previous = play(six, exposed, 3);
  const extended = b.extend(six, b.previous);
  const matched = play(extended, b.previous, 0);
  assert.deepEqual(matched.dock, []);
  const back = b.undo(matched);
  assert.deepEqual(back.dock, ['r','r']);
  assert.equal(back.boats[0], 'r');
  assert.equal(b.extend(six, back), undefined);
  assert.equal(extended.dockCapacity, 6);
  assert.equal(six.dockCapacity, 5);
});

test('Gợi ý theo biến thể đang chơi, không tự đi, hủy không mất lượt', async t => {
  globalThis.requestAnimationFrame = cb => setImmediate(cb);
  t.after(() => { delete globalThis.requestAnimationFrame; });
  for (const rows of bank[6]) {
    const level = { ...six, rows };
    const [first, second] = solve(level).path;
    const state = play(level, start(level), first);
    const before = structuredClone(state);
    const aids = new Boosters();
    assert.equal(await safeHint(level, state, () => true, 0), undefined);
    assert.equal(await aids.guide(level, state, () => false), undefined);
    assert.ok(aids.available('guide', state));
    const hint = await aids.guide(level, state, () => true);
    assert.equal(hint, second);
    assert.equal(isHidden(level, state, hint), false);
    assert.deepEqual(state, before);
    assert.equal(await aids.guide(level, state, () => true), undefined);
  }
});

test('Bến sáu chỗ ghép trước khi thua và chỉ trừ tim một lần', () => {
  const aids = new Boosters();
  const state = play(six, start(six), 6,3,4,1);
  const large = aids.extend(six, state);
  assert.equal(play(six,state,2).status, 'lost');
  const five = play(large,state,2);
  assert.equal(five.status, 'playing');
  assert.equal(play(large,five,0).dock.length,3);
  const lost = play(large,five,5);
  assert.equal(lost.status,'lost');
  assert.ok(dockPoint(5,6).x < 680);
  const user = loadProfile([6]);
  const round = new RoundResult();
  assert.equal(round.commit(lost,user,6),false);
  assert.ok(round.commit(lost,user,6,undefined,6));
  assert.equal(round.commit(lost,user,6,undefined,6),false);
  assert.equal(user.hearts,4);
  assert.deepEqual(user.levelAwards,{});
  assert.equal(aids.undo(lost),undefined);
});
