import type { Level } from './rules.ts';

export const journeyDistricts = {
  orchard: { name: 'Bến Vườn', caption: 'Qua vườn chuối và rặng dừa', art: 'orchard' },
  market: { name: 'Chợ Nổi', caption: 'Ghé phiên chợ buổi sớm', art: 'market' },
  junction: { name: 'Ngã Ba Mekong', caption: 'Theo dòng nước ra ngã ba sông', art: 'junction' },
  night: { name: 'Chợ đêm', caption: 'Theo ánh đèn về hội hoa đăng', art: 'market' },
  riverSchool: { name: 'Tập làm hoa tiêu', caption: 'Khóa màu, con nước và ghe kéo', art: 'junction' },
  orders: { name: 'Giao hàng chợ nổi', caption: 'Chốt bộ ba theo đơn hàng', art: 'market' },
  regatta: { name: 'Tay lái Mekong', caption: 'Phối hợp cả năm luật', art: 'orchard' },
} as const;

type DistrictId = keyof typeof journeyDistricts;
export type JourneyLevel = Level & { district?: DistrictId };
type StopState = 'done' | 'next' | 'locked';
export type JourneyStatus = ReadonlyMap<number, StopState>;

function districtOf(level: JourneyLevel): DistrictId {
  const key = level.district;
  return key && Object.hasOwn(journeyDistricts, key) ? key : 'orchard';
}

// Thêm màn JSON hoặc chặng mới không cần thay đổi mã vẽ bản đồ.
export function journeyStops(levels: readonly JourneyLevel[]) {
  const ids = Object.keys(journeyDistricts) as DistrictId[];
  return ids.filter(id => ['orchard','market','junction'].includes(id) || levels.some(level => level.district === id)).map((id, index) => ({
    id,
    chapter: index + 1,
    district: journeyDistricts[id],
    levels: levels.filter(level => districtOf(level) === id),
  }));
}

export function journeyStatuses(levels: readonly JourneyLevel[], completed: ReadonlySet<number>): JourneyStatus {
  const next = levels.find(level => !completed.has(level.id))?.id;
  return new Map(levels.map(level => [level.id, completed.has(level.id) ? 'done' : level.id === next ? 'next' : 'locked']));
}

// Tọa độ chuẩn hóa của nút và đường nét đứt dùng chung để luôn khớp ở mọi bề rộng.
export function journeyRoute(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    x: index % 2 ? 59 : 41,
    y: 100 - (index + .5) * 100 / count,
  }));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, content?: string) {
  const node = document.createElement(tag);
  node.className = name;
  if (content) node.textContent = content;
  return node;
}

function lockIcon() {
  const icon = el('i', 'journey-lock-icon');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function riverTrail(points: ReturnType<typeof journeyRoute>) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('journey-trail');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  const path = document.createElementNS(svg.namespaceURI!, 'path');
  let line = 'M49 100';
  let from = { x: 49, y: 100 };
  for (const to of [...points, { x: 51, y: 0 }]) {
    const bend = (from.y + to.y) / 2;
    line += ` C${from.x} ${bend} ${to.x} ${bend} ${to.x} ${to.y}`;
    from = to;
  }
  path.setAttribute('d', line);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return svg;
}

function regionCard(stop: ReturnType<typeof journeyStops>[number], atlas: HTMLImageElement, locked: boolean) {
  const card = el('header', 'journey-postcard');
  const art = el('div', 'journey-postcard-art');
  art.dataset.art = stop.district.art;
  art.setAttribute('aria-hidden', 'true');
  const image = el('img', 'journey-postcard-image');
  image.src = atlas.currentSrc || atlas.src;
  image.alt = '';
  art.append(image);
  const details = el('div', 'journey-region-details');
  const chapter = el('span', 'journey-chapter', 'Chặng ' + stop.chapter);
  const title = el('h3', 'journey-region-name', stop.district.name);
  const caption = el('p', 'journey-region-caption', stop.district.caption);
  details.append(title, caption);
  card.append(art, chapter, details);
  if (locked) {
    const lock = el('span', 'journey-lock', 'Chưa mở');
    lock.prepend(lockIcon());
    details.append(lock);
  }
  return card;
}

export function makeJourney(levels: JourneyLevel[], completed: ReadonlySet<number>, enter: (level: Level) => void) {
  const statuses = journeyStatuses(levels, completed);
  const atlas = document.querySelector<HTMLImageElement>('#journey-atlas')!;
  const map = el('div', 'journey-map');
  map.setAttribute('aria-label', 'Các bến trên hành trình');
  for (const stop of journeyStops(levels)) {
    const region = el('section', 'journey-region');
    const locked = !stop.levels.some(level => statuses.get(level.id) !== 'locked');
    region.dataset.locked = String(locked);
    region.dataset.district = stop.id;
    const postcard = regionCard(stop, atlas, locked);
    if (stop.levels.length === 0) {
      region.append(postcard);
      // Không có đích giả: chỉ thấy hình thẻ khóa ở thượng lưu.
      map.append(region);
      continue;
    }
    const river = el('div', 'journey-river');
    const route = el('ol', 'journey-route');
    const points = journeyRoute(stop.levels.length);
    stop.levels.forEach((level, index) => {
      const row = el('li', 'journey-row');
      row.style.setProperty('--stop-x', points[index].x + '%');
      row.dataset.side = index % 2 ? 'left' : 'right';
      const state = statuses.get(level.id)!;
      const button = el('button', 'journey-stop');
      button.type = 'button';
      button.dataset.state = state;
      button.disabled = state === 'locked';
      if (state === 'next') button.setAttribute('aria-current', 'step');
      const status = state === 'done' ? 'Đã qua' : state === 'next' ? 'Bến kế tiếp' : 'Chưa mở';
      button.setAttribute('aria-label', `Màn ${level.id} · ${level.name} · ${status}`);
      const marker = el('span', 'journey-marker', String(level.id));
      marker.setAttribute('aria-hidden', 'true');
      if (state === 'locked') marker.append(lockIcon());
      if (state === 'done') marker.append(el('i', 'journey-tick'));
      const name = el('span', 'journey-stop-name', level.name);
      if (state === 'next') name.append(el('small', 'journey-status', status));
      button.append(marker, name);
      if (!button.disabled) button.onclick = () => enter(level);
      row.append(button);
      route.append(row);
    });
    river.append(riverTrail(points), route);
    region.append(river, postcard);
    map.append(region);
  }
  return map;
}

export function focusJourney(container: HTMLElement, map: HTMLElement, { animate = false } = {}) {
  const target = map.querySelector<HTMLElement>('[aria-current=step]')
    ?? Array.from(map.querySelectorAll<HTMLElement>('[data-state=done]')).at(-1);
  if (!target) {
    container.scrollTop = container.scrollHeight;
    return;
  }
  const scrollPosition = (step: HTMLElement) => {
    const field = container.getBoundingClientRect();
    const spot = step.getBoundingClientRect();
    const section = step.closest('.journey-region')?.getBoundingClientRect();
    // Nếu cả chặng lọt màn hình thì ưu tiên thấy cả thẻ bến ở cuối dòng.
    if (section && section.height <= field.height) {
      return container.scrollTop + section.bottom - field.bottom;
    }
    return container.scrollTop + spot.top - field.top - (field.height - spot.height) * .65;
  };
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const steps = [...map.querySelectorAll<HTMLElement>('.journey-stop')];
    const previous = steps.slice(0, steps.indexOf(target)).reverse().find(step => step.dataset.state === 'done');
    if (previous) container.scrollTop = scrollPosition(previous);
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      target.setAttribute('data-arrived', '');
      container.scrollTo({ top: scrollPosition(target), behavior: 'smooth' });
    });
  } else container.scrollTop = scrollPosition(target);
}
