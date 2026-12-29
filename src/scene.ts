import { markBoats } from './challenge.ts';
import { lightMarket, nightMarket } from './night.ts';
import Phaser from 'phaser';
import { drawDetails, loadArt } from './assets.ts';
import { blockedHaptic, duckMusic, matchHaptic, play, isNativeIOS, preloadAudio, resetSounds, tapHaptic } from './audio.ts';
import { Boosters, type Aid } from './boosters.ts';
import { dockPoint, hitCell, hullLength, point } from './layout.ts';
import { isHidden, start, type Level, type Move, type State } from './rules.ts';
import { planMove } from './plan-move.ts';
import { driftAt, matchPose, type BerthPlan } from './berths.ts';
import { positionAt, reserveTrip, type Channel, type Trip } from './navigation.ts';
import { TIMING } from './timing.ts';
import { artReady, progress, showProblem } from './intro.ts';
import { GameUI } from './ui.ts';
import { BoatView, drawTerrain } from './view.ts';
import { WaterFx } from './waterFx.ts';

type Sprite = Phaser.GameObjects.Container;
type Accepted = Extract<Move, { accepted: true }>;

interface Flight extends Trip {
  index: number;
  sprite: Sprite;
  move: Accepted;
  picked: number;
  foam: Phaser.GameObjects.Image;
  bob: number;
  plan: BerthPlan;
  makeRoomAt: number;
}

interface Slide {
  boats: Sprite[];
  from: number;
  offset: number;
  start: number;
  duration: number;
}

export class RiverScene extends Phaser.Scene {
  private ui!: GameUI;
  private markers?: Sprite;
  private level!: Level;
  private state!: State;
  private readonly onWater = new Map<number, BoatView>();
  private readonly flights: Flight[] = [];
  private berths: Sprite[] = [];
  private slide?: Slide;
  private settling?: { boat: Sprite; restY: number; start: number };
  private clearing?: { boats: Sprite[]; restY: number[]; start: number; sounded: boolean };
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private fx?: WaterFx;
  private clockMs = 0;
  private dockFreeAt = 0;
  private pace = 1;
  private resultAt = Infinity;
  private winClockOrigin?: number;
  private loadError = false;
  private aids = new Boosters();
  private highlighted?: number;
  private marker?: Phaser.GameObjects.Graphics;
  private readonly buttons = new Map<Aid, HTMLButtonElement>();
  private messageTimer?: number;
  private readyAt = 0;

  preload() {
    this.load.on('progress', (value: number) => progress(Math.min(value, .99)));
    this.load.on('loaderror', () => { this.loadError = true; });
    loadArt(this);
  }

  create() {
    if (this.loadError) return showProblem();
    drawDetails(this);
    preloadAudio();
    void artReady().then(() => this.connect()).catch(showProblem);
  }

  private connect() {
    this.ui = new GameUI(level => this.openLevel(level), () => this.resetView());
    for (const aid of ['undo', 'guide', 'extend'] as const) {
      const button = document.getElementById(aid) as HTMLButtonElement;
      button.onclick = () => void this.useAid(aid);
      this.buttons.set(aid, button);
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.ui.acceptingInput || this.state.status !== 'playing' || p.button > 0) return;
      this.pick(hitCell(this.level, p.x, p.y), p);
    });
  }

  private resetView() {
    this.highlighted = undefined;
    this.marker = undefined;
    this.message('');
    this.fx = undefined;
    this.resultAt = Infinity;
    this.winClockOrigin = undefined;
    this.cameras.main.setZoom(1);
    resetSounds();
    this.tweens.killAll();
    this.markers = undefined;
    // destroy() tự xóa đối tượng khỏi danh sách, nên duyệt trên bản sao.
    for (const child of [...this.children.getChildren()]) child.destroy();
    // Sau kết quả, Phaser đã ngủ nên sẽ không có lượt preRender để xóa ảnh cũ.
    // Dọn ngay bộ đệm dùng chung trước khi hiện sảnh hoặc mở màn khác.
    const canvas = this.game.canvas;
    const context = canvas.getContext('2d')!;
    context.save();
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    this.onWater.clear();
    this.berths = [];
    this.flights.length = 0;
    this.slide = undefined;
    this.clearing = undefined;
    this.settling = undefined;
    this.dockFreeAt = 0;
    this.pace = 1;
  }

  private openLevel(level: Level) {
    this.aids = new Boosters();
    this.renderBoard(level, start(level));
  }

  private renderBoard(level: Level, state: State) {
    this.resetView();
    this.level = level;
    this.state = state;
    drawTerrain(this, level);
    if (nightMarket(level.id)) lightMarket(this, this.reduceMotion);
    this.fx = new WaterFx(this, level);
    for (const [key, color] of Object.entries(this.state.boats)) {
      const index = Number(key);
      const view = new BoatView(this, level, index, color, this.reduceMotion);
      if (isHidden(level, this.state, index)) view.conceal();
      this.onWater.set(index, view);
    }
    // Dữ liệu giữ thứ tự lấy, còn bến gom theo lần đầu từng màu xuất hiện.
    for (const color of new Set(state.dock)) {
      for (const entry of state.dock) {
        if (entry !== color) continue;
        const view = new BoatView(this, level, 0, entry, this.reduceMotion);
        view.depart().setVisible(false);
        const { x, y } = dockPoint(this.berths.length, level.dockCapacity);
        this.berths.push(view.sprite.setPosition(x, y).setDepth(9));
      }
    }
    this.refresh();
    this.ui.update(this.state, level.dockCapacity);
    this.syncAids();
    this.game.loop.wake();
  }

  private message(text: string) {
    clearTimeout(this.messageTimer);
    const note = document.getElementById('aid-note')!;
    note.textContent = text;
    if (text) this.messageTimer = window.setTimeout(() => { note.textContent = ''; }, 2700);
  }

  private get stable() {
    return !!this.fx && !this.flights.length && !this.slide && !this.settling &&
      !this.clearing && this.clockMs >= this.readyAt;
  }

  private syncAids() {
    if (!this.fx) return;
    for (const [aid, button] of this.buttons) {
      const disabled = !this.stable || !this.aids.available(aid, this.state);
      if (button.disabled !== disabled) button.disabled = disabled;
      const spent = this.aids.spent.has(aid);
      // A temporarily disabled aid still has its free use.
      const count = spent ? '+' : '1';
      if (button.dataset.count !== count) {
        button.dataset.count = count;
        button.setAttribute('aria-description', spent
          ? 'Đã hết lượt. Chưa mở mua thêm bằng Xu Bến.'
          : 'Còn 1 lượt miễn phí trong ván này.');
        button.toggleAttribute('data-spent', spent);
      }
    }
  }

  private highlight(index: number) {
    this.highlighted = index;
    const { x, y } = point(this.level, index);
    const size = hullLength(this.level);
    this.marker = this.add.graphics().setDepth(19);
    this.marker.lineStyle(10, 0x07584f).strokeEllipse(x, y, size * .81, size);
    this.marker.lineStyle(6, 0xfff263).strokeEllipse(x, y, size * .81, size);
    this.marker.fillStyle(0xfff263).fillTriangle(x - 14, y - size * .7, x + 14, y - size * .7, x, y - size * .52);
  }

  private async useAid(aid: Aid) {
    const { state, level, aids } = this;
    if (!this.stable || !this.ui.acceptingInput || !aids.available(aid, state)) return;
    if (aid === 'guide') {
      this.message('Đang tìm đường…');
      const active = () => this.ui.acceptingInput && this.state === state && this.aids === aids;
      const pending = aids.guide(level, state, active);
      this.syncAids();
      const index = await pending;
      if (!active()) return;
      if (index === undefined) {
        this.message('Chưa có gợi ý an toàn · Còn 1 lượt');
        return;
      }
      this.highlight(index);
      this.message('Chọn ghe trong vòng vàng');
    } else if (aid === 'undo') {
      const previous = aids.undo(state);
      if (!previous) return;
      this.renderBoard(level, previous);
      this.message('Đã lùi một lượt');
    } else {
      const extended = aids.extend(level, state);
      if (!extended) return;
      const hint = this.highlighted;
      this.renderBoard(extended, state);
      if (hint !== undefined) this.highlight(hint);
      this.message('Bến có 6 chỗ đến hết ván');
    }
    this.syncAids();
    tapHaptic();
  }

  private refresh() {
    if (this.level.challenge) {
      if (this.markers) {
        this.tweens.killTweensOf(this.markers.list);
        this.markers.destroy();
      }
      this.markers = markBoats(this, this.level, this.state, this.reduceMotion);
      this.ui.challengeCue(this.state);
    }
    for (const [i, boat] of this.onWater) {
      if (!isHidden(this.level, this.state, i)) boat.reveal();
      boat.setReady(planMove(this.level, this.state, i).accepted);
    }
    this.ui.showCoverHint(this.level.id === 6 && [...this.onWater.keys()].some(i => isHidden(this.level, this.state, i)));
  }

  private pick(index: number, tap: Phaser.Input.Pointer) {
    const boat = this.onWater.get(index);
    if (!boat) return;
    const planned = planMove(this.level, this.state, index);
    if (!planned.accepted) {
      if (planned.reason === 'blocked' || planned.reason === 'no-route') {
        boat.shake(this.clockMs);
        if (this.level.challenge) this.ui.challengeCue(this.state, index);
        this.ui.achievementBump();
        blockedHaptic();
      }
      if (planned.reason === 'blocked') {
        this.fx!.blocked(this.level, this.state, index, tap, this.clockMs);
        play('blocked');
      }
      return;
    }
    const { move, berth, channel } = planned;
    // Chốt lượt ngay tại lúc chạm. Chạm lại ô này sẽ không còn tàu.
    this.ui.achievementChoice(this.state.dock.length, move.removed.length > 0);
    if (move.removed.length && !this.reduceMotion) {
      for (const [cell, key] of this.level.challenge?.locks ?? []) {
        if (key !== move.color || !this.onWater.has(cell)) continue;
        const target = this.onWater.get(cell)!.sprite;
        const ring = this.add.circle(target.x,target.y,32).setStrokeStyle(5,0xffdb51).setDepth(14);
        this.tweens.add({targets:ring,scale:1.9,alpha:0,duration:460,onComplete:()=>ring.destroy()});
      }
    }
    this.marker?.destroy();
    this.highlighted = undefined;
    this.marker = undefined;
    this.message('');
    this.aids.previous = this.state;
    this.readyAt = this.clockMs + 360;
    this.state = move.next;
    if (move.next.status !== 'playing') this.ui.finish(move.next);
    this.onWater.delete(index);
    this.refresh();
    play('tap');
    tapHaptic();
    this.sail(index, boat, move, channel, berth);
    this.syncAids();
  }

  private sail(index: number, boat: BoatView, move: Accepted, channel: Channel, plan: BerthPlan) {
    const { sprite } = boat;
    const { trip, makeRoomAt, freeAt } = reserveTrip(this.level, channel, plan,
      move.removed.length > 0, this.clockMs, this.dockFreeAt, this.flights);
    this.flights.push({
      ...trip, index, sprite, move, plan, makeRoomAt, picked: this.clockMs,
      foam: boat.depart(), bob: sprite.y - trip.path[0].y,
    });
    this.dockFreeAt = freeAt;
    this.fx!.splash('launch', sprite, this.clockMs);
    this.fx!.sail(trip);
  }

  private animateFlight(f: Flight) {
    const p = positionAt(f, this.clockMs);
    // Bọt sát mạn xác nhận ngay cả khi đang nhường luồng. Giữ nguyên cỡ ghe.
    f.foam.setVisible(this.clockMs < f.start);
    const u = Math.min(1, (this.clockMs - f.picked) / TIMING.pushOff);
    const bob = this.reduceMotion ? 0 : f.bob * (1 - u) - Math.sin(Math.PI * u) * 1.1;
    f.sprite.setPosition(p.x, p.y + bob).setRotation(p.angle);
  }

  private land({ index, sprite, move, plan, end }: Flight) {
    this.berths.splice(plan.slot, 0, sprite.setDepth(9));
    this.fx!.splash('dock', sprite, end);
    if (!move.removed.length) {
      play('dock');
      if (!this.reduceMotion) this.settling = { boat: sprite, restY: sprite.y, start: end };
    }
    this.ui.update(move.next);
    const before = move.next.dock.length + move.removed.length - 1;
    this.ui.achievementArrival(before, move.removed.length > 0, index);
    if (move.removed.length) {
      const first = plan.slot - 2;
      const boats = this.berths.splice(first, 3);
      const start = end + TIMING.join;
      this.clearing = { boats, restY: boats.map(boat => boat.y), start, sounded: false };
      this.fx!.celebrate(boats, start + TIMING.matchLift);
      if (plan.shiftCount) {
        this.slide = {
          boats: this.berths.slice(first), from: first + 3, offset: -3,
          start: start + TIMING.match, duration: TIMING.squeeze,
        };
      }
    }
    if (move.next.status !== 'playing') this.resultAt = Math.max(end + TIMING.result, this.dockFreeAt);
    // Từ lúc ghe cuối cập bến, dùng cùng đồng hồ với phần đếm xu, kể cả khi máy vẽ chậm.
    if (move.next.status === 'won') this.winClockOrigin = performance.now() - this.clockMs;
  }

  /** Cả dãy dùng cùng một tiến độ. Không hẹn callback cũ chạy sau khi bấm chơi lại. */
  private updateBerths() {
    const contact = this.settling;
    if (contact) {
      const t = Math.min(1, (this.clockMs - contact.start) / TIMING.settle);
      contact.boat.setY(contact.restY - 2.6 * Math.sin(Math.PI * t));
      if (t === 1) this.settling = undefined;
    }
    const clear = this.clearing;
    if (clear && this.clockMs >= clear.start) {
      const pose = matchPose(this.clockMs - clear.start, this.reduceMotion);
      for (const [i, boat] of clear.boats.entries()) {
        boat.setY(clear.restY[i] - pose.lift).setAlpha(pose.alpha);
      }
      if (pose.popped && !clear.sounded) {
        clear.sounded = true;
        play('match');
        if (!this.reduceMotion || isNativeIOS()) matchHaptic();
        for (const boat of clear.boats) this.fx!.splash('match', boat, this.clockMs);
      }
      if (pose.done) {
        for (const boat of clear.boats) boat.destroy();
        this.clearing = undefined;
      }
    }
    const slide = this.slide;
    if (!slide || this.clockMs < slide.start) return;
    const t = (this.clockMs - slide.start) / slide.duration;
    slide.boats.forEach((boat, i) => {
      const from = slide.from + i;
      const pose = driftAt(from, from + slide.offset, t, this.reduceMotion, this.level.dockCapacity);
      boat.setPosition(pose.x, pose.y).setRotation(pose.angle);
    });
    if (t >= 1) this.slide = undefined;
  }

  update(_time: number, delta: number) {
    // Rút ngắn thời gian chờ khi chạm liên tiếp. Dùng chung nhịp với hiệu ứng dồn bến.
    const target = Math.min(TIMING.maxPace, 1 + Math.max(0, this.flights.length - 1) * TIMING.paceStep);
    this.pace += (target - this.pace) * Math.min(delta / TIMING.paceRamp, 1);
    this.tweens.timeScale = this.pace;
    // Sau khung bị treo, không bỏ qua cả khúc cua hoặc lượt ghép.
    if (this.winClockOrigin === undefined) this.clockMs += Math.min(delta * this.pace, TIMING.maxFrame);
    else this.clockMs = performance.now() - this.winClockOrigin;
    for (const boat of this.onWater.values()) boat.idle(this.clockMs);
    for (const f of this.flights) this.animateFlight(f);
    this.updateBerths();
    while (this.flights.length) {
      const f = this.flights[0];
      if (this.clockMs >= f.makeRoomAt) {
        this.slide = {
          boats: this.berths.slice(f.plan.slot), from: f.plan.slot, offset: 1,
          start: f.makeRoomAt, duration: TIMING.makeRoom,
        };
        f.makeRoomAt = Infinity;
        this.updateBerths();
      }
      if (this.clockMs < f.end) break;
      this.land(this.flights.shift()!);
      this.updateBerths();
    }
    if (this.fx) {
      this.syncAids();
      const occupied = this.berths.length;
      const warn = occupied === this.level.dockCapacity - 1 && !this.slide && !this.flights.length;
      this.fx.draw(this.clockMs, warn ? occupied : null);
    }
    if (this.resultAt < Infinity) {
      const remaining = Math.max(0, this.resultAt - this.clockMs);
      const progress = Math.max(0, 1 - remaining / TIMING.result);
      duckMusic(progress);
      if (!this.reduceMotion && this.state.status === 'won') {
        this.cameras.main.setZoom(1 + .018 * Math.sin(progress * Math.PI));
      }
      if (remaining === 0 && !this.flights.length && !this.clearing && !this.slide) {
        this.resultAt = Infinity;
        // Giữ nguyên khung sông sau màn kết quả. DOM và Web Audio có đồng hồ riêng.
        this.game.loop.sleep();
        this.ui.result();
      }
    }
  }
}
