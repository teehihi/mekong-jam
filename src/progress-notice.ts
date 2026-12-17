import { play } from './audio.ts';

export type ProgressNotice = {
  title: string; name: string; kind: 'achievement' | 'boat';
  icon: HTMLElement; reward?: number; rarity?: 'common' | 'rare' | 'epic' | 'legendary';
};

const node = (tag: string, cls: string, text?: string) => {
  const result = document.createElement(tag);
  result.className = cls;
  if (text) result.textContent = text;
  return result;
};

/** Một hàng đợi dùng chung; chỉ chạy ở sảnh, không chặn nút và không chồng nhạc thắng. */
export class ProgressNotices {
  private readonly waiting: ProgressNotice[] = [];
  private active?: ProgressNotice;
  private timer?: number;
  private readonly live = node('div', 'progress-live');

  constructor(private readonly host: HTMLElement, private readonly canShow: () => boolean) {
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-atomic', 'true');
    this.host.append(this.live);
  }

  enqueue(...notices: ProgressNotice[]) {
    this.waiting.push(...notices);
    this.showNext();
  }

  resume() {
    if (!this.active) this.showNext();
  }

  pause() {
    window.clearTimeout(this.timer);
    this.active = undefined;
    this.host.querySelector('.progress-notice')?.remove();
    this.live.textContent = '';
  }

  dismiss(kind: ProgressNotice['kind']) {
    if (this.active?.kind === kind) this.pause();
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      if (this.waiting[i].kind === kind) this.waiting.splice(i, 1);
    }
  }

  private showNext() {
    if (this.active || !this.canShow()) return;
    const item = this.waiting.shift();
    if (!item) return;
    this.active = item;
    const card = node('aside', 'progress-notice');
    card.setAttribute('aria-hidden', 'true');
    card.dataset.kind = item.kind;
    card.dataset.rarity = item.rarity ?? 'common';
    const text = node('div', 'progress-copy');
    text.append(node('b', 'progress-title', item.title), node('strong', 'progress-name', item.name));
    if (item.reward) text.append(node('span', 'progress-payout', '+' + item.reward + ' Xu'));
    card.append(item.icon, text);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const flecks = node('span', 'progress-flecks');
      const count = item.rarity === 'legendary' ? 12 : item.rarity === 'epic' ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const dot = node('i', 'progress-fleck');
        const angle = i * (2 * Math.PI / count);
        dot.style.setProperty('--dx', (Math.cos(angle) * (11 + (i % 3) * 2)) + 'cqw');
        dot.style.setProperty('--dy', (Math.sin(angle) * (10 + (i % 3) * 2)) + 'cqw');
        dot.style.setProperty('--delay', (i % 3 * 28) + 'ms');
        flecks.append(dot);
      }
      card.append(flecks);
    }
    this.host.append(card);
    this.live.textContent = item.title + ' ' + item.name + (item.reward ? ', cộng ' + item.reward + ' Xu' : '');
    play(item.kind === 'boat' ? 'boatUnlock' : 'achievementUnlock');
    if (item.reward && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const wallet = document.getElementById('wallet')?.getBoundingClientRect();
      const from = card.getBoundingClientRect();
      if (wallet) {
        const coin = node('span', 'progress-fly');
        card.append(coin);
        coin.animate([
          { transform: 'translate(0,0) scale(.45)', opacity: 0 },
          { transform: 'translate(0,0) scale(1.1)', opacity: 1, offset: .25 },
          { transform: `translate(${wallet.x + wallet.width * .2 - from.right + 20}px,${wallet.y - from.y - 9}px) scale(.55)`, opacity: .25 },
        ], { duration: 810, delay: 330, fill: 'both', easing: 'ease-in-out' });
      }
    }
    this.timer = window.setTimeout(() => {
      this.active = undefined;
      card.remove();
      this.live.textContent = '';
      this.showNext();
    }, 2300);
  }
}
