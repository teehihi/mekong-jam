import {
  ACHIEVEMENTS, achievementStatus, RARITY_LABELS,
  type AchievementCampaign, type AchievementId, type AchievementProgress,
} from './achievements.ts';
import './achievements.css';

type BadgeGoal = typeof ACHIEVEMENTS[number];
type BadgeStatus = ReturnType<typeof achievementStatus>;

// Bảng sprite ảnh 5 × 2, sắp theo ô cố định chứ không phụ thuộc thứ tự duyệt điều kiện.
const badgeCell: Record<AchievementId, number> = {
  'first-win': 0, 'clean-dock': 1, 'quick-win': 2, streak: 3, comeback: 4,
  wealthy: 5, hundred: 6, 'perfect-final': 7, 'all-levels': 8, legend: 9,
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, content?: string) {
  const el = document.createElement(tag);
  el.className = name;
  if (content !== undefined) el.textContent = content;
  return el;
}

export function createAchievementBadge(id: AchievementId, owned = true) {
  const badge = element('span', 'achievement-badge' + (owned ? '' : ' achievement-badge-quiet'));
  badge.setAttribute('aria-hidden', 'true');
  const cell = badgeCell[id];
  badge.dataset.sprite = '';
  badge.style.setProperty('--badge-pos', `${cell % 5 * 25}% ${cell < 5 ? 0 : 100}%`);
  return badge;
}

function progressBar(status: BadgeStatus, label: string) {
  const bar = element('span', 'achievement-track');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', label);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(status.target));
  bar.setAttribute('aria-valuenow', String(status.current));
  const fill = element('span', 'achievement-fill');
  fill.style.width = (status.current / status.target * 100) + '%';
  bar.append(fill);
  return bar;
}

function coinTag(amount: number, claimed = false) {
  const tag = element('span', 'achievement-coins');
  tag.setAttribute('aria-label', (claimed ? 'Đã nhận ' : 'Thưởng ') + amount + ' Xu Bến');
  const icon = element('span', 'achievement-coin-icon');
  icon.setAttribute('aria-hidden', 'true');
  tag.append(icon, element('span', '', '+' + amount));
  return tag;
}

function makeCard(goal: BadgeGoal, status: BadgeStatus, open: () => void) {
  const action = element('button', 'achievement-tile' + (goal.id === 'legend' ? ' achievement-legend' : ''));
  action.type = 'button';
  action.dataset.rarity = goal.rarity;
  action.dataset.owned = String(status.owned);
  action.setAttribute('aria-label', goal.title + ' · ' + (status.owned ? 'Đã mở' : 'Chưa mở'));
  const badge = createAchievementBadge(goal.id, status.owned);
  const wording = element('span', 'achievement-tile-wording');
  wording.append(element('strong', 'achievement-label', goal.title));
  if (goal.id === 'legend') wording.append(element('small', 'achievement-caption', 'Mở toàn bộ huy hiệu còn lại'));
  const rarity = element('small', 'achievement-rarity', RARITY_LABELS[goal.rarity]);
  const metrics = element('span', 'achievement-card-metrics');
  if (status.owned) {
    metrics.append(coinTag(goal.coins, true));
  } else if (status.target > 1) {
    const counter = element('small', 'achievement-card-count', status.current + ' / ' + status.target);
    metrics.append(progressBar(status, 'Tiến trình ' + goal.title), counter);
  } else {
    metrics.append(element('small', 'achievement-caption', 'Chưa mở'));
  }
  wording.append(rarity, metrics);
  const mark = element('span', 'achievement-corner ' + (status.owned ? 'achievement-check' : 'achievement-lock'));
  mark.setAttribute('aria-hidden', 'true');
  action.append(badge, wording, mark);
  action.onclick = open;
  return action;
}

export function renderAchievementCollection(
  progress: AchievementProgress, campaign: AchievementCampaign,
  options: { onOpenDetail?: (id: AchievementId) => void } = {},
) {
  const root = element('section', 'mj-achievements');
  root.setAttribute('aria-label', 'Bộ sưu tập thành tích');
  const list = element('div', 'achievement-list');
  const details = element('div', 'achievement-details');
  details.hidden = true;
  const owned = ACHIEVEMENTS.filter(goal => progress.paid.includes(goal.id)).length;
  const summary = element('div', 'achievement-overview');
  const mascot = element('span', 'achievement-collector-mascot');
  mascot.setAttribute('aria-hidden', 'true');
  const stage = element('div', 'achievement-stage');
  const caption = element('span', 'achievement-overview-caption');
  caption.append('Mở huy hiệu mới', document.createElement('br'), 'trên dòng Mekong!');
  stage.append(element('strong', 'achievement-overview-title', 'Nhà sưu tầm chợ nổi'),
    caption, element('span', 'achievement-count', owned + ' / ' + ACHIEVEMENTS.length));
  const progressBarElement = progressBar({ owned: false, current: owned, target: ACHIEVEMENTS.length }, 'Tổng thành tích đã mở');
  const percent = element('span', 'achievement-overview-percent', Math.round(owned / ACHIEVEMENTS.length * 100) + '%');
  percent.setAttribute('aria-hidden', 'true');
  progressBarElement.append(percent);
  summary.append(mascot, stage, progressBarElement);

  const grid = element('div', 'achievement-grid');
  let picked: HTMLButtonElement | undefined;
  const open = (goal: BadgeGoal, status: BadgeStatus, button: HTMLButtonElement) => {
    picked = button;
    options.onOpenDetail?.(goal.id);
    const back = element('button', 'achievement-back', '‹  Tủ huy hiệu');
    back.type = 'button';
    back.onclick = () => {
      details.hidden = true; list.hidden = false;
      picked?.focus({ preventScroll: true });
    };
    const sheet = element('article', 'achievement-sheet');
    sheet.dataset.rarity = goal.rarity;
    sheet.dataset.owned = String(status.owned);
    const title = element('h3', 'achievement-sheet-title', goal.title);
    const requirement = element('div', 'achievement-condition');
    requirement.append(element('strong', '', 'Cách mở'), element('p', '', goal.condition));
    const statusText = status.owned ? 'Đã mở · Xu đã vào ví' : 'Đang tiến hành';
    const count = element('span', 'achievement-sheet-state');
    count.append(element('strong', '', statusText), element('span', '', status.current + ' / ' + status.target));
    sheet.append(createAchievementBadge(goal.id, status.owned), title,
      element('span', 'achievement-rarity', RARITY_LABELS[goal.rarity]), element('p', 'achievement-sheet-blurb', goal.blurb),
      requirement, count, progressBar(status, 'Tiến trình ' + goal.title), coinTag(goal.coins, status.owned));
    details.replaceChildren(back, sheet);
    list.hidden = true;
    details.hidden = false;
    back.focus({ preventScroll: true });
  };
  let hero: HTMLButtonElement | undefined;
  for (const goal of ACHIEVEMENTS) {
    const status = achievementStatus(goal, progress, campaign);
    const card = makeCard(goal, status, () => open(goal, status, card));
    if (goal.id === 'legend') hero = card;
    else grid.append(card);
  }
  list.append(summary, grid);
  if (hero) list.append(hero);
  root.append(list, details);
  return root;
}
