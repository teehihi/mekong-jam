import './fleet-panel.css';
import type { Avatar } from './home-profile.ts';
import type { DiscoveredBoat, FleetBoat } from './fleet.ts';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, label?: string) {
  const el = document.createElement(tag);
  el.className = cls;
  if (label !== undefined) el.textContent = label;
  return el;
}

function icon(kind: 'lock' | 'tick' | 'cup') {
  const badge = make('span', 'fleet-icon fleet-icon--' + kind);
  badge.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', {
    lock: 'M8 10V7a4 4 0 0 1 8 0v3M6 10h12v10H6zM12 14v2',
    tick: 'm5 12 5 5L19 7',
    cup: 'M7 4h10v7a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 4v4m-4 0h8',
  }[kind]);
  svg.append(path);
  badge.append(svg);
  return badge;
}

function portrait(avatar: Avatar) {
  const art = make('span', 'portrait fleet-portrait');
  art.dataset.avatar = avatar;
  art.setAttribute('aria-hidden', 'true');
  return art;
}

export function makeFleetPanel(
  boats: readonly FleetBoat[], current: Avatar, onEquip: (avatar: Avatar) => void,
) {
  const section = make('section', 'fleet-panel');
  const detailTitle = 'fleet-detail-heading';

  function renderGrid(focusBoat?: Avatar) {
    section.removeAttribute('aria-labelledby');
    const count = boats.filter(boat => boat.discovered).length;
    const available = boats.filter(boat => boat.collectible).length;
    const summary = make('p', 'fleet-summary');
    summary.append('Đã mở ', make('strong', 'fleet-count', count + '/' + boats.length), ' ghe');
    const grid = make('ul', 'fleet-board');
    let returnFocus: HTMLButtonElement | undefined;
    for (const boat of boats) {
      const slot = make('li', 'fleet-slot');
      const card = boat.discovered ? make('button', 'fleet-card') : make('div', 'fleet-card');
      card.dataset.avatar = boat.avatar;
      card.dataset.locked = String(!boat.discovered);
      if (boat.discovered && card instanceof HTMLButtonElement) {
        card.type = 'button';
        card.setAttribute('aria-label', boat.name + (boat.avatar === current ? ', avatar đang dùng' : ', xem chi tiết'));
        card.addEventListener('click', () => renderDetail(boat));
        if (focusBoat === boat.avatar) returnFocus = card;
      } else {
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', 'Ghe bí ẩn, chưa mở khóa');
      }
      const status = icon(boat.discovered ? 'tick' : 'lock');
      status.classList.add('fleet-status');
      card.append(portrait(boat.avatar), status, make('strong', 'fleet-label', boat.name));
      slot.append(card);
      grid.append(slot);
    }

    const banner = make('aside', 'fleet-banner');
    const message = make('div', 'fleet-banner-copy');
    const ready = count === available;
    message.append(
      make('strong', '', ready ? 'Đã gặp đủ ghe hiện có' : 'Sưu tầm đủ đội ghe'),
      make('span', '', ready ? 'Các ô bí ẩn còn lại dành cho chuyến sau.' : 'Ra bến, gặp thêm bạn mới.'),
    );
    const emblem = make('span', 'fleet-banner-emblem');
    emblem.setAttribute('aria-hidden', 'true');
    emblem.append(portrait('B'), icon('cup'));
    banner.append(emblem, message);
    section.replaceChildren(summary, grid, banner);
    returnFocus?.focus({ preventScroll: true });
  }

  function renderDetail(boat: DiscoveredBoat) {
    const back = make('button', 'fleet-back', '‹  Đội ghe');
    back.type = 'button';
    back.addEventListener('click', () => renderGrid(boat.avatar));
    const detail = make('article', 'fleet-detail');
    detail.dataset.avatar = boat.avatar;
    const stage = make('button', 'fleet-stage');
    stage.type = 'button';
    stage.setAttribute('aria-label', 'Chào ghe ' + boat.name);
    const figure = portrait(boat.avatar);
    stage.append(figure);
    stage.addEventListener('click', () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      stage.getAnimations().forEach(a => a.cancel());
      stage.animate([
        { transform: 'rotate(0)' },
        { transform: 'translateY(-5px) rotate(-5deg)', offset: 0.38 },
        { transform: 'translateY(-2px) rotate(4deg)', offset: 0.7 },
        { transform: 'rotate(0)' },
      ], { duration: 470, easing: 'ease-out' });
    });

    const heading = make('h3', 'fleet-detail-title', boat.name);
    heading.id = detailTitle;
    const ownership = make('p', 'fleet-owned');
    ownership.append(icon('tick'), 'Đã mở khóa');
    const text = make('p', 'fleet-personality', boat.personality);
    const notes = make('dl', 'fleet-facts');
    notes.append(
      make('dt', '', 'Trái cây'), make('dd', '', boat.fruit),
      make('dt', '', 'Mở khóa'), make('dd', '', boat.unlockText),
    );
    const equip = make('button', 'action lime fleet-equip');
    equip.type = 'button';
    function refreshEquip() {
      const equipped = boat.avatar === current;
      equip.textContent = equipped ? 'Đang dùng làm avatar' : 'Dùng làm avatar';
      equip.disabled = equipped;
    }
    equip.addEventListener('click', () => {
      onEquip(boat.avatar);
      current = boat.avatar;
      refreshEquip();
      back.focus({ preventScroll: true });
    });
    refreshEquip();
    detail.append(stage, heading, ownership, text, notes, equip);
    section.setAttribute('aria-labelledby', detailTitle);
    section.replaceChildren(back, detail);
    back.focus({ preventScroll: true });
  }

  renderGrid();
  return section;
}
