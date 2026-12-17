import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawFace, eyePose, lidCurve, lidFrame } from '../src/boat-face.ts';
import { COLORS } from '../src/rules.ts';

function record(color, face) {
  const fills = [], pupils = [];
  const ctx = {
    fillStyle: '',
    beginPath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {},
    quadraticCurveTo() {}, closePath() {}, save() {}, restore() {}, clip() {},
    fill() { fills.push(this.fillStyle); },
    ellipse(x) { pupils.push(x); },
  };
  drawFace(ctx, color, face);
  return { fills, pupils };
}
test('Nhắm mắt chỉ còn một mảng phẳng, có màu riêng cho mỗi ghe', () => {
  const colors = Object.keys(COLORS).map(color => {
    const closed = record(color, 'closed');
    assert.equal(closed.fills.length, 1);
    assert.deepEqual(closed.pupils, []);
    return closed.fills[0];
  });
  assert.equal(new Set(colors).size, 9);
});
test('Hai tròng tách riêng để liếc liên tục, không nhảy qua lại', () => {
  assert.deepEqual(record('y', 'pupils').pupils.filter((_, i) => i % 4 === 0), [29, 51]);
  assert.equal(eyePose(0).x, 0);
  assert.ok(eyePose(3475).x > 0 && eyePose(3475).x < 13);
  assert.equal(eyePose(4000).x, 13);
  assert.ok(eyePose(4000).tilt < 0);
  assert.equal(eyePose(5000).x, 0);
  assert.equal(eyePose(935).blink, 1);
  assert.equal(eyePose(2500).blink, 1);
});

test('Ghe bị kẹt rung mà không hé mắt', async () => {
  const { BoatView } = await import('../src/view.ts');
  const boat = Object.create(BoatView.prototype);
  const faces = [];
  Object.assign(boat, { ready: false, reduced: false, sprite: {},
    face: (key) => faces.push(key), x: 0, y: 0 });
  boat.shake(0);
  boat.idle(60);
  assert.notEqual(boat.sprite.x, 0);
  assert.deepEqual(faces, ['closed', 'closed']);
});

test('Mí cong che tròng dần và nghiêng theo hướng liếc', () => {
  const open = lidCurve(0, 0);
  const left = lidCurve(0, -1);
  const right = lidCurve(0, 1);
  assert.equal(open.left, open.right);
  assert.equal(open.center, 40);
  assert.ok(open.rise > 0);
  assert.equal(left.left, right.right);
  assert.equal(left.right, right.left);
  assert.ok(lidCurve(1, 0).right > 21.5);
  assert.deepEqual([lidFrame(0, -8), lidFrame(.5, 0), lidFrame(1, 8)], [0, 19, 38]);
});
