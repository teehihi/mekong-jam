import type { Outcome } from './round-result.ts';
import { BrandReveal } from './brand-reveal.ts';
import { festivalFx } from './finale-fx.ts';
import { FINALE as at, payout } from './finale-timing.ts';
import { play, resetSounds } from './audio.ts';
import { DOCK_CAPACITY } from './rules.ts';

const el = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
type Actions = { home: () => void; proceed: () => void };
const praise = ['AMAZING!', 'WELL DONE!', 'FANTASTIC!', 'EXCELLENT!', 'BRILLIANT!'];

// Pháo hoa và thưởng chạy một lần; chuyển động chờ nằm trong CSS.
export class Finale {
  private readonly screen = el<HTMLDialogElement>('#finale');
  private readonly home = el<HTMLButtonElement>('#finish-home');
  private readonly primary = el<HTMLButtonElement>('#finish-primary');
  private readonly skip = el<HTMLButtonElement>('#finish-skip');
  private readonly hull = el('#mascot .hull');
  private readonly logo = new BrandReveal();
  private readonly motions: Animation[] = [];
  private frame = 0;
  private resize?: ResizeObserver;

  close() {
    cancelAnimationFrame(this.frame);
    this.resize?.disconnect();
    this.resize = undefined;
    for (const motion of this.motions) motion.cancel();
    this.motions.length = 0;
    this.skip.onclick = this.primary.onclick = this.home.onclick = null;
    this.screen.oncancel = null;
    if (!this.screen.open) return;
    this.screen.close();
    for (const canvas of this.screen.querySelectorAll('canvas')) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (this.hull.parentElement?.id === 'stranded') el('#mascot .droplets').before(this.hull);
  }

  private pop(selector: string, delay: number, duration: number, lift: number, tilt = 0) {
    // Giữ nguyên mặt tròn của đồng xu cả khi bảng thưởng bật lên và nảy lại.
    const [entry, peak, settle] = selector === '#finish-reward'
      ? ['.55', '1.1', '.98'] : ['.45,.65', '1.09,1.12', '1.03,.95'];
    const motion = el(selector).animate([
      { opacity: 0, transform: 'translateY(' + lift + '%) scale(' + entry + ') rotate(' + tilt + 'deg)' },
      { opacity: 1, transform: 'translateY(-5%) scale(' + peak + ') rotate(' + (-tilt * .18) + 'deg)', offset: .56 },
      { opacity: 1, transform: 'translateY(2%) scale(' + settle + ')', offset: .79 },
      { opacity: 1, transform: 'none' },
    ], { duration, delay, fill: 'backwards', easing: 'ease-out' });
    this.motions.push(motion);
  }

  show(outcome: Outcome, hasNext: boolean, sessionOnly: boolean, actions: Actions, slots = DOCK_CAPACITY) {
    if (this.screen.open) return;
    const { won, level, reward } = outcome;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const readyAt = reduced ? at.quiet : won ? at.ready : at.lossReady;
    const label = won ? hasNext ? 'NEXT LEVEL' : 'HÀNH TRÌNH' : 'CHƠI LẠI';
    this.screen.dataset.result = won ? 'win' : 'loss';
    this.screen.dataset.ready = 'false';
    this.primary.disabled = this.home.disabled = this.skip.disabled = true;
    this.skip.hidden = !won || reduced;
    el('#finish-primary span').textContent = label;
    const heading = el('#finish-level');
    // Khi thắng, chỉ dùng tên màn cho aria-labelledby của hộp thoại.
    heading.hidden = won;
    heading.textContent = (won ? 'Thắng màn ' : 'Màn ') + level;
    const hasReward = won && reward > 0;
    const replay = won && !hasReward;
    el('#finish-reward').hidden = !hasReward;
    this.screen.toggleAttribute('data-replay', replay);
    el('#finish-summary').textContent = won ? replay ? 'Bạn đã nhận Xu Bến của màn này.' : '+' + reward + ' Xu Bến' :
      outcome.stranded ? 'Không còn ghe hợp lệ. Thử đổi thứ tự cập bến nhé!' :
      'Cả ' + slots + ' chỗ đã kín mà chưa đủ bộ ba.\nƯu tiên loại đã có hai ghe ở bến nhé!';
    el('#finish-praise').textContent = won ? praise[(level - 1) % praise.length] : outcome.stranded ? 'KẸT LUỒNG!' : 'BẾN ĐÃ ĐẦY!';
    el('#session-only').hidden = !sessionOnly;
    const amount = el('#reward-number');
    amount.textContent = hasReward ? '+0' : '';
    if (!won) el('#stranded').append(this.hull);
    this.screen.showModal();
    const start = performance.now();
    play(!won ? 'lost' : reduced ? 'won' : replay ? 'festivalReplay' : 'festival');
    let ready = false;

    const finish = (action: () => void) => {
      if (!ready) return;
      ready = false;
      this.close();
      action();
    };
    this.home.onclick = () => finish(actions.home);
    this.primary.onclick = () => finish(actions.proceed);

    if (!reduced) {
      this.motions.push(this.screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }));
      if (won) {
        // Bắt đầu ở giữa mặt nước, nhường chỗ cho ruy băng khi ghép đủ chữ.
        this.motions.push(el('#brand-reveal').animate([
          { transform: 'translateY(40%)' },
          { transform: 'translateY(35%)', offset: .71 },
          { transform: 'translateY(-2%)', offset: .94 },
          { transform: 'none' },
        ], { duration: at.praise + 80, easing: 'ease-in-out' }));
        this.pop('.finish-ribbon', at.praise, 420, 38, -6);
        if (hasReward) {
          this.pop('#finish-reward', at.coin, 365, 54, -5);
          this.motions.push(el('.finish-coin').animate([
            { transform: 'none' }, { transform: 'scale(1.17) rotate(-12deg)' }, { transform: 'none' },
          ], { delay: at.paid - 32, duration: 286 }));
        }
      } else {
        this.pop('#stranded', 0, 390, -15, 5);
        this.pop('.finish-ribbon', 235, 310, 22);
        this.pop('#finish-level', 340, 272, 20);
        this.pop('#finish-summary', 412, 245, 12);
      }
      const nav = won ? at.navigation : at.retry;
      this.pop('#finish-home', nav, 271, 50, -4);
      this.pop('#finish-primary', nav + 44, 301, 50, 3);
    }

    const brand = won ? el<HTMLCanvasElement>('#brand-reveal').getContext('2d') : null;
    const fx = won ? el<HTMLCanvasElement>('#festival-fx').getContext('2d') : null;
    const badges = el<HTMLImageElement>('#finish-badges');
    const resize = () => {
      if (!fx) return;
      const height = Math.round(720 * fx.canvas.clientHeight / Math.max(1, fx.canvas.clientWidth));
      if (fx.canvas.height !== height) fx.canvas.height = height;
      if (ready) festivalFx(fx, badges, at.lastSpark, reward > 0);
    };
    if (fx) {
      resize();
      this.resize = new ResizeObserver(resize);
      this.resize.observe(el('.finish-safe'));
    }

    let lastAmount = -1, drawn = false;
    const paint = (time: number) => {
      if (!brand || !fx) return;
      if (!drawn) {
        this.logo.draw(brand, time);
        drawn = time >= at.burst + 360;
      }
      festivalFx(fx, badges, time, reward > 0);
      const value = payout(reward, time);
      if (reward && lastAmount !== value) {
        lastAmount = value;
        amount.textContent = '+' + value;
      }
    };
    const enable = () => {
      this.skip.hidden = true;
      this.skip.disabled = true;
      this.primary.disabled = this.home.disabled = false;
      ready = true;
      this.screen.dataset.ready = 'true';
      this.primary.focus({ preventScroll: true });
    };
    const jump = () => {
      if (ready || this.skip.hidden || this.skip.disabled) return;
      cancelAnimationFrame(this.frame);
      for (const motion of this.motions) motion.finish();
      resetSounds();
      play('won');
      paint(at.lastSpark);
      enable();
    };
    this.skip.onclick = jump;
    this.screen.oncancel = event => { event.preventDefault(); jump(); };
    const loop = (now: number) => {
      const time = Math.max(0, now - start);
      if (!reduced || !drawn) paint(reduced ? at.lastSpark : time);
      if (!ready && time >= readyAt) enable();
      else if (!ready && time >= 550 && won && !reduced) this.skip.disabled = false;
      if (!ready || (won && !reduced && time < at.lastSpark)) this.frame = requestAnimationFrame(loop);
    };
    loop(start);
  }
}
