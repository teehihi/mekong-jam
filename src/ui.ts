import { cue, instructions } from './challenge.ts';
import { nightMarket } from './night.ts';
import { boardForRound } from './replay.ts';
import { levels } from './levels.ts';
import { focusJourney, makeJourney } from './journey.ts';
import { totalLevelCoins } from './level-reward.ts';
import { fleetCatalog, profileAvatars, newlyDiscoveredBoats } from './fleet.ts';
import { makeFleetPanel } from './fleet-panel.ts';
import {
  ACHIEVEMENTS, achievementCoins, markAchievementsSeen, newAchievementRound, readAchievementProgress,
  recordAchievementArrival, recordAchievementBump, settleAchievements, trackAchievementChoice, unlockAchievements, unseenAchievementCount,
  type AchievementId,
} from './achievements.ts';
import { createAchievementBadge, renderAchievementCollection } from './achievements-ui.ts';
import { ProgressNotices } from './progress-notice.ts';
import { AVATARS, HEART_MAX, PROFILE_NAME_MAX, displayName, loadProfile, refillHearts, heartCaption, saveProfile, type Avatar } from './home-profile.ts';
import { hapticAvailable, hapticOn, musicVolume, play, selectMusic, setMusicVolume, setSfxVolume, sfxVolume, tapHaptic, toggleHaptic } from './audio.ts';
import { DOCK_CAPACITY, type Level, type State } from './rules.ts';
import { settingsSwitch, settingsVolume } from './settings-panel.ts';
import { profileIcon } from './profile-icons.ts';
import { RoundResult } from './round-result.ts';
import { Finale } from './finale.ts';

const element = (id: string) => document.getElementById(id)!;
const dialog = element('modal') as HTMLDialogElement;

export class GameUI {
  private level = levels[0];
  private total = 0;
  private slots = DOCK_CAPACITY;
  private readonly arrived = new Set<number>();
  private readonly round = new RoundResult();
  private readonly finale = new Finale();
  private get finished() { return !!this.round.outcome; }
  private readonly captain = loadProfile(levels.map(level => level.id));
  private readonly completed = this.captain.completed;
  private readonly progress = this.captain.achievements ??= readAchievementProgress(undefined);
  private achievementRound = newAchievementRound();
  private animateJourney = false;
  private readonly notices = new ProgressNotices(element('progress-notices'),
    () => element('app').dataset.screen === 'home' && !dialog.open && !document.hidden);
  private noteTimer?: number;
  private walletTimer?: number;

  constructor(private readonly start: (level: Level) => void, private readonly clear: () => void) {
    this.level = levels.find(level => !this.completed.has(level.id)) ?? levels[0];
    element('play').onclick = () => this.enter(this.level);
    element('choose').onclick = () => this.picker();
    element('play-settings').onclick = () => this.settings(true);
    element('play-wallet').onclick = () => this.wallet();
    element('help').onclick = () => {
      this.panel('Cách chơi', 'Chạm ghe mở mắt để đưa về bến. Ghe cần một cạnh giáp nước trống và đường ra bến. Cồn đất chặn lối. Đưa ghe sát cạnh ghe ??? về bến để xé bạt.\n\nBến có 5 chỗ. Ba ghe cùng màu sẽ rời bến, kể cả khi ghe cuối vừa lấp chỗ thứ 5. Dọn hết ghe để thắng. Bến đầy mà chưa đủ bộ thì thua.\n\nMỗi ván miễn phí 1 lần mỗi nút, không tốn Xu Bến. Chờ ghe dừng rồi dùng Lùi lượt để trả lại ghe vừa đi, Soi đường để tìm một nước có thể thắng, hoặc Nới bến trước khi đầy để có 6 chỗ đến hết ván. Lùi lượt không trả lại trợ giúp đã dùng.');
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
    dialog.addEventListener('close', () => this.notices.resume());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.notices.pause(); else this.notices.resume();
    });
    const migrated = unlockAchievements(this.progress, this.campaign);
    if (migrated.length) saveProfile(this.captain);
    this.home();
  }

  get acceptingInput() {
    return !element('hud').hidden && !dialog.open && !this.finished;
  }

  private displayProfile() {
    element('profile').dataset.avatar = this.captain.avatar;
    element('profile').setAttribute('aria-label', 'Mở hồ sơ của ' + this.captain.name);
    element('harbour').classList.toggle('still', this.captain.still);
    element('achievements').toggleAttribute('data-new', unseenAchievementCount(this.progress) > 0);
    element('fleet').toggleAttribute('data-new', !!this.captain.unreadFleet?.length);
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

  private get campaign() {
    return { completed: this.completed, levelIds: levels.map(level => level.id),
      levelCoins: totalLevelCoins(this.captain.levelAwards) };
  }

  private get coins() {
    return this.campaign.levelCoins + achievementCoins(this.progress);
  }

  private announceAchievements(ids: AchievementId[]) {
    this.notices.enqueue(...ids.flatMap(id => {
      const goal = ACHIEVEMENTS.find(badge => badge.id === id);
      return goal ? [{ title: 'Thành tích mới', name: goal.title, reward: goal.coins, rarity: goal.rarity,
        kind: 'achievement' as const, icon: createAchievementBadge(id) }] : [];
    }));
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
    this.panel('Xu Bến', 'Lần đầu thắng mỗi màn nhận Xu Bến. Màn sau thưởng cao hơn. Giữ bến thoáng và tránh chạm ghe kẹt để nhận thêm, cộng một ít xu may mắn. Huy hiệu chỉ thưởng một lần. Chưa có cửa hàng hay mua bằng tiền thật.');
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
      ['portrait', 'Ảnh đại diện', profileAvatars(levels, this.captain.seenLevels, this.captain.avatar).length],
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

  private fleet() {
    this.panel('Đội ghe');
    dialog.dataset.collection = 'fleet';
    this.notices.dismiss('boat');
    this.captain.unreadFleet = [];
    this.persist();
    const panel = makeFleetPanel(fleetCatalog(levels, this.captain.seenLevels), this.captain.avatar, avatar => {
      this.captain.avatar = avatar;
      this.persist();
    });
    element('actions').append(panel);
  }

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
    for (const id of profileAvatars(levels, this.captain.seenLevels, this.captain.avatar)) {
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
    this.panel('Thành tích');
    dialog.dataset.collection = 'achievements';
    dialog.dataset.achievements = '';
    this.notices.dismiss('achievement');
    markAchievementsSeen(this.progress);
    this.persist();
    element('actions').append(renderAchievementCollection(this.progress, this.campaign));
  }

  private settings(inPlay = false) {
    this.panel('Cài đặt');
    dialog.dataset.settings = '';
    const actions = element('actions');
    const toggles = document.createElement('div');
    toggles.className = 'settings-toggles';
    actions.append(toggles);
    toggles.append(
      settingsVolume('music', 'Nhạc nền', musicVolume, setMusicVolume, tapHaptic),
      settingsVolume('effects', 'Hiệu ứng âm thanh', sfxVolume, setSfxVolume, () => { play('button'); tapHaptic(); }),
    );
    if (hapticAvailable()) toggles.append(settingsSwitch('haptic', 'Rung', () => hapticOn, toggleHaptic));
    toggles.append(settingsSwitch('motion', 'Giảm chuyển động', () => this.captain.still, () => {
      this.captain.still = !this.captain.still;
      element('mascot').classList.remove('sulking');
      this.persist();
    }, 'Chỉ ở sảnh'));

    this.action(inPlay ? 'Chơi tiếp' : 'Xong', 'lime settings-primary', () => dialog.close());
    if (!inPlay) return;

    const shortcuts = document.createElement('div');
    shortcuts.className = 'settings-shortcuts';
    actions.append(shortcuts);
    this.action('Chơi lại', 'gold', () => this.enter(this.level), shortcuts);
    this.action('Chọn màn', '', () => this.picker(), shortcuts);
    this.action('Về bến', 'coral', () => this.home(), shortcuts);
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
    const playButton = element('play');
    playButton.textContent = 'Màn ' + this.level.id;
    playButton.setAttribute('aria-label', 'Chơi màn ' + this.level.id);
    this.notices.resume();
  }

  private enter(level: Level) {
    this.notices.pause();
    this.level = level;
    const board = boardForRound(level, this.captain.seenLevels.has(level.id));
    this.slots = level.dockCapacity;
    this.arrived.clear();
    this.achievementRound = newAchievementRound();
    if (!this.captain.seenLevels.has(level.id)) {
      const previous = new Set(this.captain.seenLevels);
      this.captain.seenLevels.add(level.id);
      const found = newlyDiscoveredBoats(levels, previous, this.captain.seenLevels);
      this.captain.unreadFleet = [...new Set([...(this.captain.unreadFleet ?? []), ...found.map(boat => boat.avatar)])];
      this.persist();
      // Không hiện thông báo ngay lúc bắt đầu. Chờ khi người chơi trở về sảnh.
      queueMicrotask(() => this.notices.enqueue(...found.map(boat => ({
        title: 'Ghe mới!', name: boat.name, kind: 'boat' as const, icon: this.portrait(boat.avatar),
      }))));
    }
    this.total = level.rows.join('').replace(/[.#]/g, '').length;
    this.leaveRound();
    element('app').dataset.screen = 'play';
    element('app').classList.toggle('night', nightMarket(level.id));
    element('home').hidden = true;
    element('harbour').hidden = true;
    element('hud').hidden = false;
    element('level-name').textContent = 'Màn ' + level.id;
    const rules = element('rule-help');
    rules.hidden = !level.challenge;
    element('hud').classList.toggle('challenge', !!level.challenge);
    element('river-cue').textContent = '';
    rules.onclick = () => this.panel(level.name, instructions(level));
    this.start(board);
    selectMusic('gameplay');
    play('start');
  }

  challengeCue(state: State, blocked?: number) {
    const line = element('river-cue');
    const next = cue(this.level,state,blocked);
    if (next !== line.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      line.animate([{opacity:.4,transform:'translateY(-3px)'},{opacity:1,transform:'none'}],{duration:180});
    }
    line.textContent = next;
  }

  showCoverHint(show: boolean) {
    element('cover-hint').hidden = !show;
  }

  update(state: State, slots = this.slots) {
    this.slots = slots;
    element('capacity').textContent = state.dock.length + "/" + slots;
    const occupied = state.dock.length;
    const matched = this.total - Object.keys(state.boats).length - occupied;
    const risk = occupied === this.slots - 1;
    element('dock-count').textContent = `Bến ${occupied}/${this.slots}`;
    element('goal').textContent = `${matched / 3}/${this.total / 3} bộ`;
    element('stats').classList.toggle('warn', risk || state.status === 'lost');
  }

  private panel(title: string, description = '') {
    delete dialog.dataset.settings;
    delete dialog.dataset.profile;
    delete dialog.dataset.journey;
    delete dialog.dataset.collection;
    delete dialog.dataset.achievements;
    this.notices.pause();
    element('title').textContent = title;
    element('description').textContent = description;
    element('actions').replaceChildren();
    element('close').hidden = this.finished;
    if (!dialog.open) dialog.showModal();
  }

  private action(text: string, style: string, click: () => void, target = element('actions')) {
    const button = document.createElement('button');
    button.className = 'action ' + style;
    button.textContent = text;
    button.onclick = click;
    target.append(button);
  }

  private picker() {
    this.panel('Hành trình');
    dialog.dataset.journey = '';
    element('close').hidden = false;
    const actions = element('actions');
    const map = makeJourney(levels, this.completed, level => this.enter(level));
    actions.append(map);
    focusJourney(actions, map, { animate: this.animateJourney });
    this.animateJourney = false;
  }

  achievementChoice(dockBefore: number, matched: boolean) {
    trackAchievementChoice(this.achievementRound, dockBefore, matched, this.slots);
  }

  achievementBump() { recordAchievementBump(this.achievementRound); }

  achievementArrival(dockBefore: number, matched: boolean, index: number) {
    // Một ghe chỉ được tính một lần dù người chơi hoàn tác rồi chọn lại.
    if (!this.arrived.has(index)) recordAchievementArrival(this.progress);
    this.arrived.add(index);
    if (matched && dockBefore === this.slots - 1) this.progress.comeback = true;
    this.announceAchievements(unlockAchievements(this.progress, this.campaign));
    saveProfile(this.captain);
  }

  /** Chốt kết quả một lần ngay sau nước đi hợp lệ, trước khi chạy hoạt ảnh. */
  finish(state: State) {
    if (!this.round.commit(state, this.captain, this.level.id, {
      rank: levels.indexOf(this.level) + 1,
      nearFull: this.achievementRound.nearFull,
      blockedTap: this.achievementRound.blockedTap,
    }, this.slots)) return;
    element('hud').inert = true;
    const receipt = this.round.outcome!;
    this.animateJourney ||= receipt.reward > 0;
    this.announceAchievements(settleAchievements(this.progress, this.achievementRound,
      receipt.won, receipt.level, this.campaign));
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
    }, this.slots);
  }
}
