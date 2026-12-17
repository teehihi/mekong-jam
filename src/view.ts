import type Phaser from 'phaser';
import { hullLength, point } from './layout.ts';
import { TIMING } from './timing.ts';
import type { Face } from './assets.ts';
import type { Fruit, Level } from './rules.ts';

export { drawTerrain } from './river.ts';

// Tâm kính theo từng sprite để mặt vẫn nằm trong kính khi tàu bồng bềnh.
const EYE_Y: Record<Fruit, number> = { B: -8, D: -10, O: -12, W: -14 };

/** Thân và mắt nằm chung trong một container, gốc luôn ở giữa ô. */
export class BoatView {
  readonly sprite: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly eyes: Phaser.GameObjects.Image;
  private readonly wake: Phaser.GameObjects.Image;
  private readonly phase: number;
  private readonly x: number;
  private readonly y: number;
  private shakeUntil = 0;
  private ready = false;
  private readonly reduced: boolean;

  constructor(scene: Phaser.Scene, level: Level, index: number, fruit: Fruit, reduced = false) {
    this.reduced = reduced;
    const { x, y } = point(level, index);
    this.x = x;
    this.y = y;
    this.phase = (index * 1229) % 4900;
    const body = scene.add.image(0, 0, 'boat-' + fruit);
    this.eyes = scene.add.image(0, EYE_Y[fruit], 'open').setScale(.94);
    this.wake = scene.add.image(0, 0, 'wake');
    this.shadow = scene.add.image(0, 0, 'hull-shadow');
    // Chỉ đặt tỉ lệ một lần cho cả thân, mắt, bóng và bọt.
    const scale = hullLength(level) / 168;
    this.sprite = scene.add.container(x, y, [this.shadow, this.wake, body, this.eyes])
      .setScale(scale).setDepth(8);
  }

  private face(key: Face) {
    if (this.eyes.texture.key !== key) this.eyes.setTexture(key);
  }

  setReady(ready: boolean) {
    this.ready = ready;
    this.wake.setVisible(ready);
    this.wake.setAlpha(.38);
    this.face(ready ? 'open' : 'closed');
    if (ready) this.shakeUntil = 0;
  }

  shake(now: number) {
    this.shakeUntil = now + TIMING.shake;
    this.face('peek');
  }

  idle(now: number) {
    if (this.reduced) {
      this.face(now < this.shakeUntil ? 'peek' : this.ready ? 'open' : 'closed');
      return;
    }
    if (now < this.shakeUntil) {
      const remaining = (this.shakeUntil - now) / TIMING.shake;
      const wiggle = Math.sin(remaining * Math.PI * 3) * remaining;
      this.sprite.x = this.x + wiggle * 3.2;
      this.sprite.rotation = wiggle * .052;
      this.face('peek');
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
    const cycle = t % 4600;
    this.face(cycle < TIMING.blink ? 'closed' :
      cycle > 1200 && cycle < 1900 ? 'left' : cycle > 3100 && cycle < 3700 ? 'right' : 'open');
  }

  depart() {
    this.face('open');
    this.wake.setVisible(true).setAlpha(.94);
    this.shadow.setTexture('moored-shadow');
    this.sprite.setDepth(20);
    return this.wake;
  }
}
