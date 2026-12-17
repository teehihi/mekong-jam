import type { Level } from './rules.ts';

const districts = {
  orchard: { name: 'Bến Vườn', caption: 'Qua vườn chuối và rặng dừa', art: 'orchard' },
  market: { name: 'Chợ Nổi', caption: 'Ghé phiên chợ buổi sớm', art: 'market' },
  junction: { name: 'Ngã Ba Mekong', caption: 'Theo dòng nước ra ngã ba sông', art: 'junction' },
} as const;

type DistrictId = keyof typeof districts;
export type JourneyLevel = Level & { district?: DistrictId };
// Một chặng chỉ có thể chơi khi đã có màn JSON gắn vào vùng đó.
export function journeyStops(levels: readonly JourneyLevel[]) {
  const ids = Object.keys(districts) as DistrictId[];
  return ids.map((id, index) => ({
    id,
    chapter: index + 1,
    district: districts[id],
    levels: levels.filter(level => {
      const key = level.district;
      return (key && Object.hasOwn(districts, key) ? key : 'orchard') === id;
    }),
  }));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, content?: string) {
  const node = document.createElement(tag);
  node.className = name;
  if (content) node.textContent = content;
  return node;
}

export function makeJourney(levels: JourneyLevel[], completed: ReadonlySet<number>, enter: (level: Level) => void) {
  const next = levels.find(level => !completed.has(level.id));
  const atlas = document.querySelector<HTMLImageElement>('#journey-atlas')!;
  const map = el('div', 'journey-map');
  map.setAttribute('aria-label', 'Các bến trên hành trình');
  for (const stop of journeyStops(levels)) {
    const region = el('section', 'journey-region');
    const locked = stop.levels.length === 0;
    region.dataset.locked = String(locked);
    const postcard = el('header', 'journey-postcard');
    const art = el('div', 'journey-postcard-art');
    art.dataset.art = stop.district.art;
    art.setAttribute('aria-hidden', 'true');
    const image = el('img', 'journey-postcard-image');
    image.src = atlas.currentSrc || atlas.src;
    image.alt = '';
    art.append(image);
    const chapter = el('span', 'journey-chapter', 'Chặng ' + stop.chapter);
    const title = el('h3', 'journey-region-name', stop.district.name);
    const caption = el('p', 'journey-region-caption', stop.district.caption);
    postcard.append(art, chapter, title, caption);
    if (locked) {
      const lock = el('span', 'journey-lock', 'Chưa mở');
      const icon = el('i', 'journey-lock-icon');
      icon.setAttribute('aria-hidden', 'true');
      lock.prepend(icon);
      postcard.append(lock);
      region.append(postcard);
      map.append(region);
      continue;
    }
    const route = el('ol', 'journey-route');
    for (const level of stop.levels) {
      const row = el('li', 'journey-row');
      const isDone = completed.has(level.id);
      const isNext = level === next;
      const button = el('button', 'journey-stop');
      button.type = 'button';
      button.dataset.state = isDone ? 'done' : isNext ? 'next' : 'ready';
      if (isNext) button.setAttribute('aria-current', 'step');
      button.setAttribute('aria-label', `Màn ${level.id} · ${level.name}${isDone ? ' · Đã qua' : ''}`);
      const marker = el('span', 'journey-marker', String(level.id));
      marker.setAttribute('aria-hidden', 'true');
      const name = el('span', 'journey-stop-name', level.name);
      const status = el('small', 'journey-status', isDone ? 'Đã qua' : isNext ? 'Bến kế tiếp' : undefined);
      name.append(status);
      button.append(marker, name);
      button.onclick = () => enter(level);
      row.append(button);
      route.append(row);
    }
    region.append(postcard, route);
    map.append(region);
  }
  return map;
}
