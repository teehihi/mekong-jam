import { levels } from './levels.ts';
import { play, soundOn, toggleSound } from './audio.ts';
import type { Level, State } from './rules.ts';

const element = (id: string) => document.getElementById(id)!;
const dialog = element('modal') as HTMLDialogElement;

export class GameUI {
  private level = levels[0];
  private total = 0;
  private hintTimer = 0;
  private finished = false;
  private readonly completed = new Set<number>();

  constructor(private readonly start: (level: Level) => void, private readonly clear: () => void) {
    element('play').onclick = () => this.enter(this.level);
    element('choose').onclick = element('level').onclick = () => this.picker();
    element('home-button').onclick = () => this.home();
    element('retry').onclick = () => this.enter(this.level);
    element('sound').onclick = () => { toggleSound(); this.soundIcon(); };
    element('help').onclick = () => {
      this.panel('Cách chơi', 'Chạm tàu mở mắt để đưa vào bến. Tàu chỉ cần một cạnh giáp nước trống. Cồn và gờ đất chặn lối.\n\nBa tàu cùng loại sẽ rời bến. Dọn hết tàu để thắng. Bến đầy mà chưa đủ bộ thì thua.');
      this.action('Đã hiểu', 'lime', () => dialog.close());
    };
    element('close').onclick = () => dialog.close();
    dialog.oncancel = e => { if (this.finished) e.preventDefault(); };
    this.soundIcon();
    element('loading').hidden = true;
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
    window.clearTimeout(this.hintTimer);
    this.finished = false;
    dialog.close();
    this.clear();
    element('home').hidden = false;
    element('hud').hidden = true;
    element('play').textContent = this.level === levels[0] ? 'Chơi ngay' : 'Chơi màn ' + this.level.id;
  }

  private enter(level: Level) {
    play('tap');
    this.level = level;
    this.total = level.rows.join('').replace(/[.#]/g, '').length;
    this.finished = false;
    dialog.close();
    element('home').hidden = true;
    element('hud').hidden = false;
    element('level-name').textContent = 'Màn ' + level.id;
    this.start(level);
  }

  update(state: State) {
    const occupied = state.dock.length;
    const matched = this.total - Object.keys(state.boats).length - occupied;
    const risk = occupied === this.level.dockCapacity - 1;
    element('dock-count').textContent = `Bến ${occupied}/${this.level.dockCapacity}`;
    element('goal').textContent = `${matched / 3}/${this.total / 3} bộ`;
    element('stats').classList.toggle('warn', risk || state.status === 'lost');
    if (state.status === 'won') this.hint('Đã dọn sạch luồng!', false);
    else if (state.status === 'lost') this.hint('Không còn chỗ trống!', true);
    else this.hint(risk ? 'Còn 1 chỗ! Cần ghép đủ ba.' : this.level.hint, risk);
  }

  private hint(text: string, warning: boolean) {
    window.clearTimeout(this.hintTimer);
    element('hint').textContent = text;
    element('hint').classList.toggle('warn', warning);
  }

  blocked(state: State) {
    this.hint('Tàu bị kẹt! Cần một cạnh thoáng.', true);
    this.hintTimer = window.setTimeout(() => this.update(state), 1300);
  }

  private panel(title: string, description = '') {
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
    if (won && next) this.action('Màn tiếp theo', 'lime', () => this.enter(next));
    this.action('Chơi lại', won && next ? '' : 'lime', () => this.enter(this.level));
    this.action('Chọn màn', 'gold', () => this.picker());
  }
}
