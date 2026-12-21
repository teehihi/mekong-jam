import { isNativeIOS } from './audio.ts';
import { TIMING } from './timing.ts';
import type Phaser from 'phaser';
import { dockPoint, hullLength, point } from './layout.ts';
import { positionAt, type Position, type Trip } from './navigation.ts';
import { width, type Level, type State } from './rules.ts';

type Effect = 'launch' | 'blocked' | 'dock' | 'match';
type Splash = Position & { kind: Effect; start: number; flash?: Phaser.GameObjects.Image };
const FOAM = 0xfffee7;
const SURF = 0xb6fff5;

/** Hai lớp nét vẽ dùng lại, không tạo sprite hoặc tween cho từng giọt. */
export class WaterFx {
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly splashes: Splash[] = [];
  private readonly trails: Trip[] = [];
  private readonly slots: number;
  private readonly size: number;
  private readonly compactWake = isNativeIOS();
  private readonly flashes: Phaser.GameObjects.Image[];
  private nextFlash = 0;
  private warningAt?: number;
  private flare?: { x: number; y: number; width: number; start: number };
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(scene: Phaser.Scene, level: Level) {
    this.water = scene.add.graphics().setDepth(3);
    this.light = scene.add.graphics().setDepth(22);
    this.size = hullLength(level);
    this.slots = level.dockCapacity;
    this.flashes = Array.from({ length: 3 }, () => scene.add.image(0, 0, 'match-light').setDepth(21).setAlpha(0));
  }

  splash(kind: Effect, { x, y }: Position, now: number) {
    if (this.reducedMotion && kind !== 'match') return;
    if (this.splashes.length >= 20) this.splashes.shift();
    const flash = kind === 'match' ? this.flashes[this.nextFlash++ % 3].setPosition(x, y) : undefined;
    this.splashes.push({ x, y, kind, start: now, flash });
  }

  celebrate(boats: Position[], now: number) {
    const first = boats[0], last = boats.at(-1);
    if (first && last) this.flare = {
      x: (first.x + last.x) / 2, y: first.y,
      width: Math.abs(last.x - first.x) / 2 + this.size * .4, start: now,
    };
  }

  private dockFlare(now: number) {
    const pulse = this.flare;
    if (!pulse || now < pulse.start) return;
    const t = (now - pulse.start) / TIMING.flare;
    if (t >= 1) { this.flare = undefined; return; }
    const swell = this.reducedMotion ? .25 : 1 - (1 - t) ** 2;
    const fade = (1 - t) ** 1.8;
    this.water.fillStyle(0xffda7d, .22 * fade)
      .fillEllipse(pulse.x, pulse.y + 11, pulse.width * (1.6 + .65 * swell), 42 + 43 * swell);
    this.light.lineStyle(3 + 2 * fade, 0xfffad8, .78 * fade)
      .strokeEllipse(pulse.x, pulse.y + 11, pulse.width * (1.88 + .88 * swell), 29 + 46 * swell);
  }

  sail(trip: Trip) {
    // Một vệt chỉ giữ đường đã có và thời điểm, không lưu cả lịch sử khung hình.
    if (this.reducedMotion) return;
    if (this.trails.length >= 12) this.trails.shift();
    this.trails.push(trip);
  }

  blocked(level: Level, state: State, i: number, tap: Position, now: number) {
    const origin = point(level, i);
    const w = width(level);
    let best = -Infinity;
    let edge = origin;
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const r = Math.floor(i / w) + dy, c = i % w + dx;
      const ch = level.rows[r]?.[c];
      if (!ch || (ch !== '#' && !state.boats[r * w + c])) continue;
      const score = dx * (tap.x - origin.x) + dy * (tap.y - origin.y);
      if (score <= best) continue;
      best = score;
      edge = { x: origin.x + dx * this.size * .41, y: origin.y + dy * this.size * .50 };
    }
    if (best > -Infinity) this.splash('blocked', edge, now);
  }

  private glint(x: number, y: number, r: number, alpha: number) {
    this.light.fillStyle(0xffb928, alpha * .92).fillTriangle(x - r, y, x + r, y, x, y - r * .36)
      .fillTriangle(x - r, y, x + r, y, x, y + r * .36);
    this.light.fillStyle(FOAM, alpha).fillTriangle(x, y - r * 1.2, x, y + r * 1.2, x - r * .33, y)
      .fillTriangle(x, y - r * 1.2, x, y + r * 1.2, x + r * .33, y);
  }

  private spray({ kind, x, y, flash }: Splash, t: number) {
    if (this.reducedMotion) {
      flash?.setAlpha(.5 * (1 - t));
      return;
    }
    const blocked = kind === 'blocked', match = kind === 'match', dock = kind === 'dock';
    const progress = 1 - (1 - t) ** 3;
    const fade = (1 - t) ** 1.45;
    const g = this.water;
    if (!blocked) {
      // Gợn hở ở hai đầu, tránh vòng sáng kín quanh quân.
      for (const side of [-1, 1]) {
        const radius = this.size * (.36 + progress * (dock ? .13 : .24));
        g.lineStyle(3.4 - 1.7 * t, FOAM, fade * .94).beginPath();
        for (let i = -7; i <= 7; i++) {
          const a = i * .18;
          const px = x + side * radius * Math.cos(a);
          const py = y + radius * Math.sin(a) * .78;
          if (i === -7) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.strokePath();
      }
    }
    const count = match ? 8 : blocked ? 3 : dock ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const extent = blocked ? 10 : match ? 42 : 22;
      const px = x + side * ((blocked ? 0 : this.size * .28) + progress * extent * (.55 + .2 * (i % 3)));
      const py = y + (blocked ? 0 : Math.sin(i * 3.8 + .9) * 24) -
        (blocked ? 11 : match ? 55 : 23) * (Math.sin(t * Math.PI) + t * .16) * (.6 + .1 * (i % 5));
      const r = (blocked ? 2.6 : match ? 4.8 : 3.9) * (1 - t * .63) * (1 - (i % 3) * .12);
      const layer = match || blocked ? this.light : g;
      layer.fillStyle(SURF, 1 - t).fillCircle(px, py + 1.4, r + 1);
      layer.fillStyle(FOAM, 1 - t * t).fillCircle(px, py, r * .88);
    }
    if (match) {
      flash?.setAlpha(Math.min(1, 1.42 * fade));
      for (let i = 0; i < 3; i++) {
        this.glint(x + (i - 1) * 33 * progress, y - (i === 1 ? 63 : 38) * progress, 12 * (1 - t), 1 - t);
      }
    }
  }

  private wake(trip: Trip, now: number) {
    const g = this.water;
    const head = positionAt(trip, now);
    let a = head;
    // Lấy mẫu ngược theo tuyến thật. Vệt cũ còn lại một nhịp sau khi cập bến.
    const samples = this.compactWake ? 8 : 14;
    for (let i = 1; i <= samples; i++) {
      const at = now - TIMING.wake * i / samples;
      const b = positionAt(trip, at);
      const distance = i * 14 / samples;
      const strength = 1 - distance / 15;
      if (Math.hypot(b.x - a.x, b.y - a.y) > .1) {
        g.lineStyle(14 * strength, SURF, .23 * strength).lineBetween(a.x, a.y, b.x, b.y);
        for (const side of [-1, 1]) {
          const wave = Math.sin(at * .043 + side * 2.1);
          const offset = side * (6 + distance * .82 + wave * 2.2);
          const x = b.x + offset * Math.cos(b.angle), y = b.y + offset * Math.sin(b.angle);
          g.lineStyle(1.3 + 3.1 * strength, wave > 0 ? FOAM : SURF, strength * (.61 + wave * .3))
            .lineBetween(a.x + offset * Math.cos(a.angle), a.y + offset * Math.sin(a.angle), x, y);
          if (wave > .57) g.fillStyle(FOAM, strength).fillCircle(x + side * 4, y - 3, 1 + strength * 2);
        }
      }
      if (at <= trip.start) break;
      a = b;
    }
    const past = positionAt(trip, now - 30);
    const power = Math.min(1, Math.hypot(head.x - past.x, head.y - past.y) / 6);
    if (power < .05) return;
    // Hai dải bọt ở mũi trong hệ tọa độ của ghe. Trục +Y là hướng chạy.
    const c = Math.cos(head.angle) * this.size, s = Math.sin(head.angle) * this.size;
    for (const side of [-1, 1]) {
      let x = head.x + c * .04 * side - s * .49, y = head.y + s * .04 * side + c * .49;
      const segments = this.compactWake ? 6 : 9;
      for (let i = 1; i <= segments; i++) {
        const u = i / segments;
        const lateral = side * (.04 + .429 * (2 * u - u * u));
        const forward = .49 - u * .69;
        const px = head.x + c * lateral - s * forward, py = head.y + s * lateral + c * forward;
        const alpha = power * (1 - u * .48);
        g.lineStyle(8, SURF, .8 * alpha).lineBetween(x, y, px, py);
        g.lineStyle(1.2 + 3.9 * Math.sin(u * Math.PI), FOAM, alpha).lineBetween(x, y, px, py);
        if (i === Math.round(5 * segments / 9) || i === Math.round(8 * segments / 9)) {
          const blink = Math.sin(now * .022 + i + side);
          g.fillStyle(FOAM, alpha).fillCircle(px + c * .066 * side, py + s * .066 * side, 2 + blink);
        }
        x = px;
        y = py;
      }
    }
  }

  draw(now: number, lastSlot: number | null) {
    const g = this.water.clear();
    this.light.clear();
    for (const flash of this.flashes) flash.setAlpha(0);
    this.dockFlare(now);
    // Lóe nắng ít và chỉ ở dải nước ngoài bàn, không làm lẫn màu tàu.
    if (!this.reducedMotion) {
      for (let i = 0; i < 6; i++) {
        const q = ((now / 3900 + i * .179) % 1);
        const a = Math.sin(q * Math.PI) ** 14 * .28;
        if (a > .035) this.water.lineStyle(2.4, FOAM, a)
          .lineBetween(43 + i * 125 - q * 15, 980 + (i % 3) * 25, 57 + i * 125, 980 + (i % 3) * 25);
      }
    }
    if (lastSlot === null) {
      this.warningAt = undefined;
    } else {
      this.warningAt ??= now;
      const { x, y } = dockPoint(lastSlot, this.slots);
      // Chỉ đổi màu gợn nước quanh phao cuối. Bến vẫn không có viền.
      const age = (now - this.warningAt) / TIMING.lastSlot;
      const pulse = this.reducedMotion || age >= 1 ? 0 : Math.sin(age * Math.PI);
      g.fillStyle(0xffb42c, .33).fillEllipse(x, y, 66 + pulse * 5, 34 + pulse * 3);
      g.lineStyle(5, 0xc8490a, .9).strokeEllipse(x, y, 55 + pulse * 5, 27 + pulse * 3);
      g.lineStyle(3, 0xffea72, 1).strokeEllipse(x, y, 50 + pulse * 5, 22 + pulse * 3);
    }
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const trip = this.trails[i];
      if (now > trip.end + TIMING.wake) this.trails.splice(i, 1);
      else if (now >= trip.start) this.wake(trip, now);
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const event = this.splashes[i];
      const duration = TIMING.splash[event.kind];
      const t = (now - event.start) / duration;
      if (t >= 1) this.splashes.splice(i, 1);
      else if (t >= 0) this.spray(event, t);
    }
  }
}
