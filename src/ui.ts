import { levels } from './levels.ts';
import { play, soundOn, toggleSound } from './audio.ts';
import type { Level, State } from './rules.ts';

const element = (id: string) => document.getElementById(id)!;
const dialog = element('modal') as HTMLDialogElement;

export class GameUI {
  private level = levels[0];
  private total = 0;
  private finished = false;
  private readonly completed = new Set<number>();

  constructor(private readonly start: (level: Level) => void, private readonly clear: () => void) {
    element('play').onclick = () => this.enter(this.level);
    element('choose').onclick = element('level').onclick = () => this.picker();
    element('home-button').onclick = () => this.home();
    element('retry').onclick = () => this.enter(this.level);
    element('sound').onclick = event => { toggleSound(event); this.soundIcon(); };
    element('help').onclick = () => {
      this.panel('Cách chơi', 'Chạm tàu mở mắt để đưa vào bến. Tàu chỉ cần một cạnh giáp nước trống. Cồn đất chặn lối.\n\nBa tàu cùng loại sẽ rời bến. Dọn hết tàu để thắng. Bến đầy mà chưa đủ bộ thì thua.');
      this.action('Đã hiểu', 'lime', () => dialog.close());
    };
    element('close').onclick = () => dialog.close();
    dialog.oncancel = e => { if (this.finished) e.preventDefault(); };
    this.soundIcon();
    element('sound').hidden = false;
    this.home();
  }

  get acceptingInput() {
    return !element('hud').hidden && !dialog.open && !this.finished;
  }

  private soundIcon() {
    element('sound').setAttribute('aria-label', soundOn ? 'Tắt âm thanh' : 'Bật âm thanh');
    element('sound-icon').setAttribute('d', soundOn ?
      'M22 11q5 5 0 10M26 6q8 10 0 20' : 'M22 12l7 8m0-8-7 8');
  }

  private home() {
    this.finished = false;
    dialog.close();
    this.clear();
    element('app').dataset.screen = 'home';
    element('harbour').hidden = false;
    element('home').hidden = false;
    element('hud').hidden = true;
    element('home-progress').textContent = this.completed.size + '/' + levels.length + ' màn';
    element('play').textContent = 'Chơi màn ' + this.level.id;
  }

  private enter(level: Level) {
    this.level = level;
    this.total = level.rows.join('').replace(/[.#]/g, '').length;
    this.finished = false;
    dialog.close();
    element('app').dataset.screen = 'play';
    element('home').hidden = true;
    element('harbour').hidden = true;
    element('hud').hidden = false;
    element('level-name').textContent = 'Màn ' + level.id;
    this.start(level);
    play('entry');
  }

  update(state: State) {
    const occupied = state.dock.length;
    const matched = this.total - Object.keys(state.boats).length - occupied;
    const risk = occupied === this.level.dockCapacity - 1;
    element('dock-count').textContent = `Bến ${occupied}/${this.level.dockCapacity}`;
    element('goal').textContent = `${matched / 3}/${this.total / 3} bộ`;
    element('stats').classList.toggle('warn', risk || state.status === 'lost');
  }

  missingChannel(id: number, index: number) {
    this.panel('Thiếu đường nước', 'Màn ' + id + ' cần thêm lối ra bến cho ô ' + index + '.');
    this.action('Chơi lại', 'lime', () => this.enter(this.level));
  }

  private panel(title: string, description = '') {
    delete dialog.dataset.result;
    element('title').textContent = title;
    element('description').textContent = description;
    element('actions').replaceChildren();
    element('close').hidden = this.finished;
    if (!dialog.open) dialog.showModal();
  }

  private action(text: string, style: string, click: () => void) {
    const button = document.createElement('button');
    button.className = 'action ' + style;
    button.textContent = text;
    button.onclick = click;
    element('actions').append(button);
  }

  private picker() {
    this.panel('Chọn màn');
    for (const level of levels) {
      const tick = this.completed.has(level.id) ? ' ✓' : '';
      const color = level === this.level ? 'lime' : 'gold';
      this.action(`${level.id} · ${level.name}${tick}`, color + ' level-entry', () => this.enter(level));
    }
    this.action('Trang chủ', '', () => this.home());
  }

  result(won: boolean) {
    this.finished = true;
    const next = levels[levels.indexOf(this.level) + 1];
    if (won) this.completed.add(this.level.id);
    this.panel(won ? 'Thông bến!' : 'Bến đã đầy!',
      won ? `Đã ghép đủ ${this.total / 3} bộ ở màn ${this.level.id}.` :
        'Thử ưu tiên loại đã có hai tàu ở bến.');
    dialog.dataset.result = won ? 'win' : 'loss';
    if (won && next) this.action('Màn tiếp theo', 'lime', () => this.enter(next));
    this.action('Chơi lại', won && next ? '' : 'lime', () => this.enter(this.level));
    this.action('Chọn màn', 'gold', () => this.picker());
    if (won && !next) this.action('Trang chủ', '', () => this.home());
  }
}
