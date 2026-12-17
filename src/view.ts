import type Phaser from 'phaser';
import { hullLength, point } from './layout.ts';
import { TIMING } from './timing.ts';
import { eyePose, lidFrame, FACE_Y, type Face } from './boat-face.ts';
import type { Fruit, Level } from './rules.ts';

export { drawTerrain } from './river.ts';

/** Thân và mắt nằm chung trong một container, gốc luôn ở giữa ô. */
export class BoatView {
  readonly sprite: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly pupils: Phaser.GameObjects.Image;
  private readonly eyes: Phaser.GameObjects.Image;
  private readonly lid: Phaser.GameObjects.Image;

  private readonly wake: Phaser.GameObjects.Image;
  private readonly phase: number;
  private readonly x: number;
  private readonly y: number;
  private shakeUntil = 0;
  private ready = false;
  private readonly reduced: boolean;
  private readonly fruit: Fruit;

  constructor(scene: Phaser.Scene, level: Level, index: number, fruit: Fruit, reduced = false) {
    this.reduced = reduced;
    this.fruit = fruit;
    const { x, y } = point(level, index);
    this.x = x;
    this.y = y;
    this.phase = (index * 1229) % 4900;
    const body = scene.add.image(0, 0, 'boat-' + fruit);
    this.eyes = scene.add.image(0, FACE_Y[fruit], fruit + '-open');
    this.pupils = scene.add.image(0, FACE_Y[fruit], fruit + '-pupils');
    this.lid = scene.add.image(0, FACE_Y[fruit], fruit + '-lid', String(lidFrame(0, 0)));
    this.wake = scene.add.image(0, 0, 'wake');
    this.shadow = scene.add.image(0, 0, 'hull-shadow');
    // Chỉ đặt tỉ lệ một lần cho cả thân, mắt, bóng và bọt.
    const scale = hullLength(level) / 168;
    this.sprite = scene.add.container(x, y, [this.shadow, this.wake, body, this.eyes, this.pupils, this.lid])
      .setScale(scale).setDepth(8);
  }

  private face(key: Exclude<Face, 'pupils'>, frame = lidFrame(0, 0)) {
    this.pupils.setVisible(key === 'open');
    this.lid.setVisible(key === 'open');
    if (key === 'open' && this.lid.frame.name !== String(frame)) this.lid.setFrame(String(frame));
    const texture = this.fruit + '-' + key;
    if (this.eyes.texture.key !== texture) this.eyes.setTexture(texture);
  }

  setReady(ready: boolean) {
    this.ready = ready;
    this.wake.setVisible(ready);
    this.wake.setAlpha(.38);
    this.face(ready ? 'open' : 'closed');
    if (ready && this.shakeUntil) {
      this.shakeUntil = 0;
      this.sprite.setPosition(this.x, this.y).setRotation(0);
      this.pupils.setPosition(0, FACE_Y[this.fruit]).setScale(1).setRotation(0);
    }
  }

  shake(now: number) {
    this.shakeUntil = now + TIMING.shake;
    this.face('closed');
  }

  idle(now: number) {
    if (this.reduced) {
      this.face(this.ready ? 'open' : 'closed');
      return;
    }
    if (now < this.shakeUntil) {
      const remaining = (this.shakeUntil - now) / TIMING.shake;
      const wiggle = Math.sin(remaining * Math.PI * 3) * remaining;
      this.sprite.x = this.x + wiggle * 3.2;
      this.sprite.rotation = wiggle * .052;
      this.face('closed');
      return;
    }
    if (!this.ready) {
      this.sprite.setPosition(this.x, this.y).setRotation(0);
      this.face('closed');
      return;
    }
    const t = now + this.phase;
    this.sprite.x = this.x;
    this.sprite.y = this.y + Math.sin(t * .0028) * .88;
    this.sprite.rotation = Math.sin(t * .002) * .008;
    const pose = eyePose(t);
    this.face(pose.blink > .95 ? 'closed' : 'open', lidFrame(pose.blink, pose.x));
    this.pupils.setPosition(pose.x, FACE_Y[this.fruit] + pose.y).setRotation(pose.tilt);
  }

  depart() {
    this.pupils.setPosition(0, FACE_Y[this.fruit]).setScale(1).setRotation(0);
    this.face('open');
    this.wake.setVisible(true).setAlpha(.94);
    this.shadow.setTexture('moored-shadow');
    this.sprite.setDepth(20);
    return this.wake;
  }
}
