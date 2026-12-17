import type Phaser from 'phaser';
import { grid, point } from './layout.ts';
import { TIMING } from './timing.ts';
import type { Face } from './assets.ts';
import type { Fruit, Level } from './rules.ts';

export { drawTerrain } from './river.ts';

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

  constructor(scene: Phaser.Scene, level: Level, index: number, fruit: Fruit) {
    const { x, y } = point(level, index);
    const size = grid(level).size;
    this.x = x;
    this.y = y;
    this.phase = (index * 1229) % 4900;
    const body = scene.add.image(0, 0, 'boat-' + fruit);
    this.eyes = scene.add.image(0, 57, 'open');
    this.wake = scene.add.image(0, 0, 'wake');
    this.shadow = scene.add.image(0, 0, 'hull-shadow');
    // Ảnh 152 × 192 có thân tàu 98 × 168. Chừa chỗ cho nhịp nhún ở hai đầu.
    const scale = (size - 4) / 168;
    this.sprite = scene.add.container(x, y, [this.shadow, this.wake, body, this.eyes])
      .setScale(scale).setDepth(8);
  }

  private face(key: Face) {
    if (this.eyes.texture.key !== key) this.eyes.setTexture(key);
  }

  setReady(ready: boolean) {
    this.ready = ready;
    this.wake.setVisible(ready);
    this.face(ready ? 'open' : 'closed');
    if (ready) this.shakeUntil = 0;
  }

  shake(now: number) {
    this.shakeUntil = now + TIMING.shake;
    this.face('peek');
  }

  idle(now: number) {
    if (now < this.shakeUntil) {
      const remaining = (this.shakeUntil - now) / TIMING.shake;
      const wiggle = Math.sin(remaining * Math.PI * 5) * remaining;
      this.sprite.x = this.x + wiggle * 9;
      this.sprite.rotation = wiggle * .08;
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
    this.sprite.y = this.y + Math.sin(t * .0028) * 2.5;
    this.sprite.rotation = Math.sin(t * .002) * .015;
    const cycle = t % 4600;
    this.face(cycle < TIMING.blink ? 'closed' :
      cycle > 1200 && cycle < 1900 ? 'left' : cycle > 3100 && cycle < 3700 ? 'right' : 'open');
  }

  depart() {
    this.face('open');
    this.wake.setVisible(false);
    this.shadow.setTexture('moored-shadow');
    this.sprite.setDepth(20);
  }
}

export function ripple(scene: Phaser.Scene, x: number, y: number) {
  const ring = scene.add.image(x, y, 'ripple').setScale(.4).setDepth(3);
  scene.tweens.add({
    targets: ring, scale: 1.2, alpha: 0, duration: 300,
    onComplete: () => ring.destroy(),
  });
}

export function pop(scene: Phaser.Scene, sprite: Phaser.GameObjects.Container) {
  const { x, y } = sprite;
  ripple(scene, x, y);
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI * .25 + i * Math.PI / 8;
    const star = scene.add.star(x, y, 4, 4, 12, i % 2 ? 0xffcf28 : 0xfffcdb)
      .setStrokeStyle(1.5, 0xed8933).setDepth(22);
    scene.tweens.add({
      targets: star, x: x + Math.cos(angle) * 82, y: y - Math.sin(angle) * 100,
      scale: 0, angle: i * 70, duration: 330, ease: 'Cubic.Out', onComplete: () => star.destroy(),
    });
  }
  scene.tweens.add({
    targets: sprite, scaleX: 0, scaleY: 0, duration: TIMING.match, ease: 'Back.In',
    onComplete: () => sprite.destroy(),
  });
}
