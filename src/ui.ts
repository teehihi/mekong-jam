import { levels } from './levels.ts';
import { makeJourney } from './journey.ts';
import { AVATARS, COINS_PER_LEVEL, HEART_MAX, PROFILE_NAME_MAX, displayName, loadProfile, refillHearts, heartCaption, saveProfile, type Avatar } from './home-profile.ts';
import { hapticAvailable, hapticOn, play, selectMusic, soundOn, toggleHaptic, toggleSound } from './audio.ts';
import type { Level, State } from './rules.ts';
import { profileIcon } from './profile-icons.ts';
import { RoundResult } from './round-result.ts';
import { Finale } from './finale.ts';

const element = (id: string) => document.getElementById(id)!;
const dialog = element('modal') as HTMLDialogElement;

export class GameUI {
  private level = levels[0];
  private total = 0;
  private readonly round = new RoundResult();
  private readonly finale = new Finale();
  private get finished() { return !!this.round.outcome; }
  private readonly captain = loadProfile(levels.map(level => level.id));
  private readonly completed = this.captain.completed;
  private noteTimer?: number;
  private walletTimer?: number;

  constructor(private readonly start: (level: Level) => void, private readonly clear: () => void) {
    this.level = levels.find(level => !this.completed.has(level.id)) ?? levels[0];
    element('play').onclick = () => this.enter(this.level);
    element('choose').onclick = () => this.picker();
    element('play-settings').onclick = () => this.settings(true);
    element('play-wallet').onclick = () => this.wallet();
    element('help').onclick = () => {
      this.panel('Cách chơi', 'Chạm ghe mở mắt để đưa về bến. Ghe cần một cạnh giáp nước trống. Cồn đất chặn lối.\n\nBến có 5 chỗ. Ba ghe cùng loại sẽ rời bến, kể cả khi ghe cuối vừa lấp chỗ thứ 5. Dọn hết ghe để thắng. Bến đầy mà chưa đủ bộ thì thua.');
      this.action('Đã hiểu', 'lime', () => dialog.close());
    };
    element('profile').onclick = () => this.profileSummary();
    element('wallet').onclick = () => this.wallet();
    element('lives').onclick = () => this.lives();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && element('app').dataset.screen === 'home') this.refreshWallet();
    });
    element('fleet').onclick = () => this.fleet();
    element('achievements').onclick = () => this.achievements();
    element('home-settings').onclick = () => this.settings();
    element('home-tab').onclick = () => {
      // Đang ở nhà. Trở về nút chơi chính và cho thuyền chào.
      element('play').focus();
      if (!this.captain.still) element('mascot').click();
    };
    element('close').onclick = () => dialog.close();
    this.home();
  }

  get acceptingInput() {
    return !element('hud').hidden && !dialog.open && !this.finished;
  }

  private displayProfile() {
    element('profile').dataset.avatar = this.captain.avatar;
    element('profile').setAttribute('aria-label', 'Mở hồ sơ của ' + this.captain.name);
    element('harbour').classList.toggle('still', this.captain.still);
    this.refreshWallet();
  }

  private persist() {
    this.displayProfile();
    if (!saveProfile(this.captain)) {
      element('home-note').textContent = 'Chỉ lưu trong lần chơi này';
      window.clearTimeout(this.noteTimer);
      this.noteTimer = window.setTimeout(() => { element('home-note').textContent = ''; }, 4000);
    }
  }

  private get coins() {
    return this.completed.size * COINS_PER_LEVEL;
  }

  private refreshWallet() {
    if (refillHearts(this.captain)) saveProfile(this.captain);
    const { hearts, nextHeartAt } = this.captain;
    const balance = new Intl.NumberFormat('vi-VN').format(this.coins);
    for (const id of ['home-coins', 'play-coins']) element(id).textContent = balance;
    element('play-wallet').setAttribute('aria-label', balance + ' Xu Bến');
    element('home-hearts').textContent = String(hearts);
    const caption = element('heart-caption');
    const nextCaption = heartCaption(hearts, nextHeartAt);
    if (caption.textContent !== nextCaption) caption.textContent = nextCaption;
    element('wallet').setAttribute('aria-label', this.coins + ' Xu Bến');
    element('lives').setAttribute('aria-label', hearts + '/' + HEART_MAX + ' tim');
  }

  private wallet() {
    this.panel('Xu Bến', 'Lần đầu thắng mỗi màn nhận ' + COINS_PER_LEVEL +
      ' Xu Bến. Xu được ghi vào hồ sơ, chưa có cửa hàng hay mua bằng tiền thật.');
    this.action('Đã hiểu', 'lime', () => dialog.close());
  }

  private lives() {
    this.refreshWallet();
    this.panel('Tim', 'Hiện có ' + this.captain.hearts + '/' + HEART_MAX +
      ' tim. Thua mất một tim, hồi một tim mỗi 30 phút. Hết tim vẫn có thể chơi và thử lại.');
    this.action('Đã hiểu', 'lime', () => dialog.close());
  }

  private portrait(avatar: Avatar) {
    const image = document.createElement('span');
    image.className = 'portrait';
    image.dataset.avatar = avatar;
    image.setAttribute('aria-hidden', 'true');
    return image;
  }

  private profileSummary() {
    this.refreshWallet();
    this.panel('Hồ sơ');
    dialog.dataset.profile = 'summary';
    const identity = document.createElement('div');
    identity.className = 'profile-identity';
    const name = document.createElement('bdi');
    name.textContent = this.captain.name;
    const level = document.createElement('span');
    level.className = 'profile-level';
    level.textContent = 'Màn ' + this.level.id;
    const edit = document.createElement('button');
    edit.className = 'profile-edit-trigger';
    edit.setAttribute('aria-label', 'Chỉnh sửa hồ sơ');
    const pencil = document.createElement('span');
    pencil.className = 'edit-pencil';
    pencil.setAttribute('aria-hidden', 'true');
    edit.append(this.portrait(this.captain.avatar), pencil);
    edit.onclick = () => this.editProfile();
    identity.append(edit, name, level);

    const title = document.createElement('h3');
    title.className = 'profile-section';
    title.textContent = 'Thống kê';
    const stats = document.createElement('dl');
    stats.className = 'profile-stats';
    const rows = [
      ['flag', 'Màn đã qua', this.completed.size],
      ['cup', 'Ván thắng', this.captain.wins],
      ['anchor', 'Ván thua', this.captain.losses],
      ['coin', 'Xu Bến', this.coins],
      ['heart', 'Tim', this.captain.hearts + '/' + HEART_MAX],
      ['portrait', 'Ảnh đại diện', Object.keys(AVATARS).length],
    ] as const;
    for (const [kind, caption, value] of rows) {
      const card = document.createElement('div');
      const term = document.createElement('dt');
      const icon = profileIcon(kind);
      term.append(icon, caption);
      const count = document.createElement('dd');
      count.textContent = String(value);
      card.append(term, count);
      stats.append(card);
    }
    element('actions').append(identity, title, stats);
  }

  private fleet() { this.editProfile(); }

  private editProfile() {
    this.panel('Sửa hồ sơ');
    dialog.dataset.profile = 'edit';
    let draft = this.captain.avatar;
    const form = document.createElement('form');
    form.className = 'captain-form';
    const label = document.createElement('label');
    label.htmlFor = 'display-name';
    label.textContent = 'Tên hiển thị';
    const input = document.createElement('input');
    input.id = label.htmlFor;
    input.value = this.captain.name;
    input.setAttribute('autocomplete', 'nickname');
    input.enterKeyHint = 'done';
    input.required = true;
    input.maxLength = PROFILE_NAME_MAX;
    const selected = this.portrait(draft);
    const row = document.createElement('div');
    row.className = 'profile-edit-row';
    const field = document.createElement('span');
    field.append(label, input);
    const preview = document.createElement('span');
    preview.className = 'profile-avatar-preview';
    preview.setAttribute('aria-live', 'polite');
    preview.append(selected);
    const avatarName = document.createElement('small');
    avatarName.textContent = AVATARS[draft];
    preview.append(avatarName);
    row.append(preview, field);

    const grid = document.createElement('div');
    grid.className = 'fleet-grid profile-avatars';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Ảnh đại diện');
    for (const id of Object.keys(AVATARS) as Avatar[]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.avatar = id;
      button.setAttribute('aria-pressed', String(draft === id));
      button.setAttribute('aria-label', AVATARS[id]);
      button.append(this.portrait(id));
      button.onclick = () => {
        draft = id;
        selected.dataset.avatar = id;
        avatarName.textContent = AVATARS[id];
        grid.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      };
      grid.append(button);
    }
    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'action lime';
    save.textContent = 'Lưu hồ sơ';
    const validate = () => {
      input.setCustomValidity(displayName(input.value) ? '' : 'Hãy nhập tên.');
      save.disabled = !input.validity.valid;
    };
    input.oninput = validate;
    form.onsubmit = event => {
      event.preventDefault();
      const name = displayName(input.value);
      if (!name) return;
      this.captain.name = name;
      this.captain.avatar = draft;
      this.persist();
      this.profileSummary();
    };
    form.append(row, grid, save);
    element('actions').append(form);
    grid.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
  }

  private achievements() {
    this.panel('Thành tích', 'Đã qua ' + this.completed.size + ' màn');
    const list = document.createElement('ol');
    list.className = 'captain-record';
    for (const level of levels) {
      const row = document.createElement('li');
      const mark = document.createElement('span');
      const done = this.completed.has(level.id);
      mark.textContent = done ? '★' : '☆';
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', done ? 'Đã qua' : 'Chưa qua');
      row.classList.toggle('done', done);
      row.append(mark, level.id + ' · ' + level.name);
      list.append(row);
    }
    element('actions').append(list);
    const next = levels.find(level => !this.completed.has(level.id));
    if (next) this.action('Chơi màn ' + next.id, 'lime', () => this.enter(next));
    else this.action('Đã hiểu', 'lime', () => dialog.close());
  }

  private settings(inPlay = false) {
    this.panel('Cài đặt');
    dialog.dataset.settings = '';
    const toggles = document.createElement('div');
    toggles.className = 'settings-toggles';
    element('actions').append(toggles);
    const option = (label: string, enabled: () => boolean, change: (event: MouseEvent) => void) => {
      const button = document.createElement('button');
      button.className = 'home-setting';
      button.setAttribute('role', 'switch');
      button.setAttribute('aria-label', label);
      const value = document.createElement('span');
      const update = () => {
        button.setAttribute('aria-checked', String(enabled()));
        value.textContent = enabled() ? 'Bật' : 'Tắt';
      };
      button.onclick = event => { change(event); update(); };
      button.append(label, value);
      toggles.append(button);
      update();
    };
    option('Âm thanh', () => soundOn, toggleSound);
    if (hapticAvailable()) option('Rung', () => hapticOn, toggleHaptic);
    option('Giảm chuyển động trang chủ', () => this.captain.still, () => {
      this.captain.still = !this.captain.still;
      element('mascot').classList.remove('sulking');
      this.persist();
    });
    if (!inPlay) {
      this.action('Xong', 'lime', () => dialog.close());
      return;
    }
    this.action('Chơi tiếp', 'lime', () => dialog.close());
    this.action('Chơi lại', 'gold', () => this.enter(this.level));
    this.action('Chọn màn', '', () => this.picker());
    this.action('Về bến', 'coral', () => this.home());
  }

  private leaveRound() {
    this.finale.close();
    window.clearInterval(this.walletTimer);
    window.clearTimeout(this.noteTimer);
    element('home-note').textContent = '';
    this.round.reset();
    element('hud').inert = false;
    dialog.close();
  }

  private home() {
    this.leaveRound();
    this.clear();
    selectMusic('harbour');
    element('app').dataset.screen = 'home';
    this.walletTimer = window.setInterval(() => {
      if (!document.hidden) this.refreshWallet();
    }, 1000);
    element('harbour').hidden = false;
    element('home').hidden = false;
    element('hud').hidden = true;
    this.displayProfile();
    element('play').textContent = 'Chơi màn ' + this.level.id;
  }

  private enter(level: Level) {
    this.level = level;
    this.total = level.rows.join('').replace(/[.#]/g, '').length;
    this.leaveRound();
    element('app').dataset.screen = 'play';
    element('home').hidden = true;
    element('harbour').hidden = true;
    element('hud').hidden = false;
    element('level-name').textContent = 'Màn ' + level.id;
    this.start(level);
    selectMusic('gameplay');
    play('start');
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
    delete dialog.dataset.settings;
    delete dialog.dataset.profile;
    delete dialog.dataset.journey;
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
    this.panel('Hành trình');
    dialog.dataset.journey = '';
    element('close').hidden = false;
    const actions = element('actions');
    const map = makeJourney(levels, this.completed, level => this.enter(level));
    actions.append(map);
    // Hạ lưu là điểm xuất phát: mở bản đồ ở dưới, cuộn lên để đi xa hơn.
    actions.scrollTop = actions.scrollHeight;
  }

  /** Chốt kết quả một lần ngay sau nước đi hợp lệ, trước khi chạy hoạt ảnh. */
  finish(state: State) {
    if (!this.round.commit(state, this.captain, this.level.id)) return;
    element('hud').inert = true;
    // Không đợi đếm xu xong mới lưu. HUD giữ nguyên số cũ cho đến khi chuyển cảnh.
    if (!saveProfile(this.captain)) this.round.sessionOnly = true;
  }

  result() {
    const outcome = this.round.outcome;
    if (!outcome) return;
    const next = levels[levels.indexOf(this.level) + 1];
    this.refreshWallet();
    this.finale.show(outcome, !!next, this.round.sessionOnly, {
      home: () => {
        if (outcome.won) this.level = next ?? levels.find(l => !this.completed.has(l.id)) ?? this.level;
        this.home();
      },
      proceed: () => {
        if (!outcome.won) this.enter(this.level);
        else if (next) this.enter(next);
        else {
          this.home();
          this.picker();
        }
      },
    });
  }
}
