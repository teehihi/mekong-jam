import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { start, choices, collect, neighbors } from '../src/rules.ts';
import { solve } from '../src/solver.ts';
import { approachY, dockPoint, landMask, grid, hullLength, point, PIER_POSTS, postX, DOCK } from '../src/layout.ts';
import { positionAt, waterway, route, schedule } from '../src/navigation.ts';
import { planBerth, driftAt } from '../src/berths.ts';
import { shores } from '../src/islands.ts';

const levels = readdirSync('levels').filter(n => n.endsWith('.json'))
  .map(n => JSON.parse(readFileSync('levels/' + n, 'utf8')));
const level5 = levels.find(l => l.id === 5);

// Biên bao từ ảnh bốn tàu. Dùng khi hai vùng bao thô giao nhau ở sát ô.
const footprint = JSON.parse(readFileSync('tests/fixtures/boat-footprint.json', 'utf8'));
function clearSilhouettes(p, q, scale, bob) {
  const cx = Math.cos(p.angle), sy = Math.sin(p.angle);
  const moving = footprint.map(([x, y]) => [p.x + scale * (x * cx - y * sy), p.y + scale * (x * sy + y * cx)]);
  const still = footprint.map(([x, y]) => [q.x + scale * x, q.y + scale * y]);
  const projection = (poly, nx, ny) => {
    let min = Infinity, max = -Infinity;
    for (const [x, y] of poly) {
      const dot = x * nx + y * ny;
      min = Math.min(min, dot);
      max = Math.max(max, dot);
    }
    return [min, max];
  };
  return [moving, still].some(poly => poly.some(([x, y], i) => {
    const [a, b] = poly[(i + 1) % poly.length];
    const nx = b - y, ny = x - a;
    const [m0, m1] = projection(moving, nx, ny);
    const [s0, s1] = projection(still, nx, ny);
    const margin = Math.abs(ny) * bob + Math.hypot(nx, ny) * .45;
    return s0 - m1 >= margin || m0 - s1 >= margin;
  }));
}

for (const level of levels) {
  test('Màn ' + level.id + ' · nước trống thông bến trước và sau mọi lượt', () => {
    const first = start(level);
    const { columns } = grid(level);
    // Bất biến: mọi ô trống ban đầu đều thông bến. Mỗi ô vừa dọn kề một ô
    // trống theo neighbors nên cũng thông bến, bất kể thứ tự người chơi chọn.
    for (const [i, ch] of [...level.rows.join('')].entries()) {
      if (ch === '.') assert.ok(waterway(level, first, i, 0), 'Túi nước ở ô ' + i);
    }
    const path = solve(level).path;
    let state = first;
    for (const source of path) {
      const { slot } = planBerth(state.dock, state.boats[source]);
      const channel = waterway(level, state, source, slot);
      assert.ok(channel);
      assert.equal(channel.cells[0], source);
      for (let k = 1; k < channel.cells.length; k++) {
        const here = channel.cells[k];
        assert.ok(neighbors(level, channel.cells[k - 1]).includes(here));
        assert.equal(state.boats[here], undefined);
        assert.notEqual(level.rows[Math.floor(here / columns)][here % columns], '#');
      }
      const course = route(level, channel, slot);
      const dock = dockPoint(slot);
      assert.equal(course.at(-1).x, dock.x);
      assert.equal(course.at(-1).y, dock.y);
      state = collect(level, state, source).next;
    }
    assert.equal(state.status, 'won');
  });

  test('Màn ' + level.id + ' · cả thân tàu lọt luồng khi bo góc và vào các ô bến', () => {
    const { stepX, stepY, columns, insetX, insetY } = grid(level);
    const h = hullLength(level), w = h * 130 / 168;
    // Khung tàu cabin nằm trong bán kính dự phòng 86 px.
    // Quét cả đĩa ngoại tiếp, rộng hơn diện tích thân thật ở mọi góc quay.
    const radius = h * 86 / 168;
    const land = [...level.rows.join('')].flatMap((c, i) => {
      if (c !== '#') return [];
      const mask = landMask(level, Math.floor(i / columns), i % columns);
      const { x, y } = point(level, i);
      return [{
        left: x - stepX / 2 + (mask & 8 ? 0 : insetX), right: x + stepX / 2 - (mask & 2 ? 0 : insetX),
        top: y - stepY / 2 + (mask & 1 ? 0 : insetY), bottom: y + stepY / 2 - (mask & 4 ? 0 : insetY),
      }];
    });
    const piers = PIER_POSTS.map((_, i) => postX(i));
    const s = start(level);
    const seen = new Set();
    for (let slot = 0; slot < DOCK.slots; slot++) {
      for (const from of choices(level, s)) {
        check(from, s, slot);
      }
    }
    let state = s;
    for (const i of solve(level).path) {
      check(i, state, planBerth(state.dock, state.boats[i]).slot);
      state = collect(level, state, i).next;
    }
    if (level.id === 5) {
      for (const taps of [[30, 23, 22, 21, 33, 28, 36], [30, 23, 16, 9, 2]]) {
        let board = s;
        for (const i of taps) {
          check(i, board, planBerth(board.dock, board.boats[i]).slot);
          board = collect(level, board, i).next;
        }
      }
    }
    if (level.id === 4) {
      let board = s;
      for (const i of [22, 15, 8, 9, 23]) {
        check(i, board, planBerth(board.dock, board.boats[i]).slot);
        board = collect(level, board, i).next;
      }
    }
    function check(i, state, slot) {
      const channel = waterway(level, state, i, slot);
      assert.ok(channel);
      const key = channel.cells.join(',') + '/' + slot;
      if (seen.has(key)) return;
      seen.add(key);
      const trip = schedule(level, route(level, channel, slot), 0, []);
      const still = Object.keys(state.boats).map(Number).filter(b => b !== i).map(b => point(level, b));
      assert.ok(Math.abs(Math.sin(trip.path.at(-1).angle)) < 1e-8 && Math.cos(trip.path.at(-1).angle) > 0);
      for (let t = 0; t <= trip.end + 2; t += 2) {
        const p = positionAt(trip, t);
        const label = 'ô ' + i + ', bến ' + slot + ', t=' + t;
        const q = positionAt(trip, t + .01);
        const dx = q.x - p.x, dy = q.y - p.y;
        if (Math.hypot(dx, dy) > 1e-6) {
          const dot = (-dx * Math.sin(p.angle) + dy * Math.cos(p.angle)) / Math.hypot(dx, dy);
          assert.ok(dot > .99999, 'Mũi phải theo tiếp tuyến ' + label);
        }
        assert.ok(p.x >= radius && p.x + radius <= 720, 'Biên màn hình ' + label);
        for (const b of land) {
          const x = Math.max(0, b.left - p.x, p.x - b.right);
          const y = Math.max(0, b.top - p.y, p.y - b.bottom);
          assert.ok(x*x + y*y >= radius*radius, 'Cồn ' + label);
        }
        const clearOf = (q, bob) => {
          const x = Math.max(0, Math.abs(q.x - p.x) - w/2 - .5);
          const y = Math.max(0, Math.abs(q.y - p.y) - h/2 - bob);
          return x*x + y*y >= radius*radius || clearSilhouettes(p, q, h / 168, bob);
        };
        for (const q of still) assert.ok(clearOf(q, 1), 'Tàu ' + label);
        for (let other = 0; other < DOCK.slots; other++) {
          if (other === slot) continue;
          assert.ok(clearOf(dockPoint(other), 0), 'Tàu đã đậu ' + label);
        }
        for (const x of piers) {
          const a = Math.max(0, Math.abs(p.x - x) - 13);
          const b = Math.max(0, DOCK.y + DOCK.foot - 17 - p.y);
          assert.ok(a*a + b*b >= radius*radius, 'Cọc ' + label);
        }
      }
    }
  });
}

test('Màn 5 · ba lần rời ô theo ba hướng, kể cả lối phải đi ngược lên', () => {
  let state = start(level5);
  assert.deepEqual(waterway(level5, state, 33, 0).cells, [33, 40, 39, 38, 37, 44]);
  assert.deepEqual(waterway(level5, state, 36, 0).cells, [36, 37, 44]);
  for (const i of [30, 23, 22, 21]) state = collect(level5, state, i).next;
  assert.deepEqual(neighbors(level5, 28).filter(i => !state.boats[i]), [21]);
  assert.deepEqual(waterway(level5, state, 28, 4).cells, [28, 21, 22, 23, 30, 37, 44]);
});

test('Kiểm tra túi kín chỉ thuộc phần hình ảnh, không sửa luật chọn quân', () => {
  const level = { ...level5, rows: ['#######', '#BBB###', '##.####', '#######', '#######', '#######', '#######'] };
  const s = start(level);
  assert.deepEqual(choices(level, s), [9]);
  assert.equal(waterway(level, s, 9, 0), null);
  assert.ok(collect(level, s, 9).accepted);
});

test('Có thể vòng cả mép trên và mép bên nếu khung hình có đủ nước', () => {
  const narrow = { ...level5, rows: ['B.B', '###', '.B.'] };
  const top = waterway(narrow, start(narrow), 1, 0);
  assert.ok(top.outside[0].y < grid(narrow).top && top.outside[1].x < grid(narrow).left);
  const side = { ...level5, rows: ['###', '.BB', '###', 'B..', '###'] };
  const exit = waterway(side, start(side), 4, 0);
  assert.deepEqual(exit.cells, [4, 3]);
  assert.ok(exit.outside[0].x < grid(side).left);
  assert.equal(exit.outside.at(-1).y, approachY(side));
});

test('Mép cồn liền quanh cụm ô, kể cả góc lõm, đảo chạm góc và ao ở giữa', () => {
  const shapes = [ ['##.', '#..', '...'], ['#..', '.#.', '..#'], ['###', '#.#', '###'] ];
  assert.deepEqual(shapes.map(rows => shores({ rows }).length), [1, 3, 2]);
  assert.equal(shores({ rows: shapes[0] })[0].length, 6);
});

test('Dạt bến đồng thời · các ghe giữ thứ tự, không chạm nhau hay đầu cọc', () => {
  const h = hullLength(level5);
  for (const [first, shift, count] of [[2, 1, 2], [1, 1, 3], [3, -3, 2], [4, -3, 1]]) {
    for (let step = 0; step <= 100; step++) {
      let prev = first + Math.min(0, shift) > 0 ? dockPoint(first + Math.min(0, shift) - 1) : null;
      for (let i = first; i < first + count; i++) {
        const p = driftAt(i, i + shift, step / 100);
        const half = h * (65 * Math.cos(p.angle) + 84 * Math.abs(Math.sin(p.angle))) / 168;
        if (prev) assert.ok(p.x - prev.x > 2 * half);
        for (const index of PIER_POSTS.keys()) {
          const x = postX(index);
          const dx = Math.max(0, Math.abs(x - p.x) - 13);
          assert.ok(Math.hypot(dx, DOCK.y + DOCK.foot - 17 - p.y) > h * 86 / 168);
        }
        prev = p;
      }
    }
  }
});
