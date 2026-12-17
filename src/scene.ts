import Phaser from 'phaser';
import { drawDetails, loadArt } from './assets.ts';
import { play } from './audio.ts';
import { dockPoint, hitCell } from './layout.ts';
import { canCollect, collect, start, type Level, type Move, type State } from './rules.ts';
import { TIMING } from './timing.ts';
import { GameUI } from './ui.ts';
import { BoatView, drawTerrain, pop, ripple } from './view.ts';

type Sprite = Phaser.GameObjects.Container;
type Accepted = Extract<Move, { accepted: true }>;

interface Flight {
  sprite: Sprite;
  move: Accepted;
  start: number;
  end: number;
  fromX: number;
  fromY: number;
  scaleX: number;
  scaleY: number;
}

export class RiverScene extends Phaser.Scene {
  private ui!: GameUI;
  private level!: Level;
  private state!: State;
  private readonly onWater = new Map<number, BoatView>();
  private readonly flights: Flight[] = [];
  private berths: Sprite[] = [];
  private clockMs = 0;
  private nextArrival = 0;
  private resultAt = Infinity;
  private loadError = false;

  preload() {
    this.load.on('loaderror', () => { this.loadError = true; });
    loadArt(this);
  }

  create() {
    if (this.loadError) {
      document.getElementById('loading')!.textContent = 'Thiếu ảnh. Vui lòng tải lại trang.';
      return;
    }
    drawDetails(this);
    this.ui = new GameUI(level => this.openLevel(level), () => this.resetView());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.ui.acceptingInput || this.state.status !== 'playing' || p.button > 0) return;
      this.pick(hitCell(this.level, p.x, p.y));
    });
  }

  private resetView() {
    this.resultAt = Infinity;
    this.tweens.killAll();
    // destroy() tự xóa đối tượng khỏi danh sách, nên duyệt trên bản sao.
    for (const child of [...this.children.getChildren()]) child.destroy();
    this.onWater.clear();
    this.berths = [];
    this.flights.length = 0;
    this.nextArrival = 0;
  }

  private openLevel(level: Level) {
    this.resetView();
    this.level = level;
    this.state = start(level);
    drawTerrain(this, level);
    for (const [key, fruit] of Object.entries(this.state.boats)) {
      const index = Number(key);
      this.onWater.set(index, new BoatView(this, level, index, fruit));
    }
    this.refresh();
  }

  private refresh() {
    for (const [i, boat] of this.onWater) boat.setReady(canCollect(this.level, this.state, i));
    this.ui.update(this.state);
  }

  private pick(index: number) {
    const boat = this.onWater.get(index);
    if (!boat) return;
    const move = collect(this.level, this.state, index);
    if (!move.accepted) {
      if (move.reason === 'blocked') {
        boat.shake(this.clockMs);
        this.ui.blocked(this.state);
        play('blocked');
      }
      return;
    }
    // Chốt lượt ngay tại lúc chạm. Chạm lại ô này sẽ không còn tàu.
    this.state = move.next;
    this.onWater.delete(index);
    this.refresh();
    play('tap');
    boat.depart();
    this.sail(boat.sprite, move);
  }

  private sail(sprite: Sprite, move: Accepted) {
    // Nhiều tàu được chạy cùng lúc. Giữ thứ tự cập bến và chừa thời gian gỡ bộ ba.
    const end = Math.max(this.clockMs + TIMING.sail, this.nextArrival);
    this.nextArrival = end + (move.removed.length ? TIMING.match : TIMING.betweenArrivals);
    this.flights.push({
      sprite, move, start: this.clockMs, end,
      fromX: sprite.x, fromY: sprite.y, scaleX: sprite.scaleX, scaleY: sprite.scaleY,
    });
    ripple(this, sprite.x, sprite.y);
  }

  private animateFlight(f: Flight) {
    const t = Phaser.Math.Clamp((this.clockMs - f.start) / (f.end - f.start), 0, 1);
    const progress = t * (2 - t);
    const arc = Math.sin(Math.PI * t);
    const target = dockPoint(f.move.arrival);
    const x = Phaser.Math.Linear(f.fromX, target.x, progress);
    const y = Phaser.Math.Linear(f.fromY, target.y, progress) - 36 * arc;
    const sizeX = Phaser.Math.Linear(f.scaleX, .63, progress) + arc * .07;
    const sizeY = Phaser.Math.Linear(f.scaleY, .63, progress) + arc * .07;
    f.sprite.setPosition(x, y).setScale(sizeX, sizeY);
    f.sprite.rotation = Math.sign(f.fromX - target.x) * .23 * arc;
  }

  private land({ sprite, move }: Flight) {
    this.berths.push(sprite.setDepth(9).setRotation(0));
    if (move.removed.length) {
      play('match');
      for (const index of move.removed) pop(this, this.berths[index]);
      this.berths = this.berths.filter((_, i) => !move.removed.includes(i));
      this.berths.forEach((boat, i) => {
        this.tweens.add({ targets: boat, x: dockPoint(i).x, ease: 'Cubic.Out', duration: TIMING.squeeze });
      });
    }
    if (move.next.status !== 'playing') this.resultAt = this.clockMs + TIMING.result;
  }

  update(_time: number, delta: number) {
    this.clockMs += delta;
    for (const boat of this.onWater.values()) boat.idle(this.clockMs);
    for (const f of this.flights) this.animateFlight(f);
    while (this.flights.length && this.flights[0].end <= this.clockMs) {
      this.land(this.flights.shift()!);
    }
    if (this.clockMs >= this.resultAt) {
      this.resultAt = Infinity;
      const won = this.state.status === 'won';
      play(won ? 'won' : 'lost');
      this.ui.result(won);
    }
  }
}
