import { AVATARS, type Avatar } from './home-profile.ts';
import { COLORS, colorCodes, colorOf, type Color, type Level } from './rules.ts';

const personalities: Record<Color, string> = {
  y: 'Dậy sớm nhất bến, chở đầy chuối mà vẫn thích lướt sóng.',
  g: 'Bụng tròn, điềm tĩnh. Chờ cả hội đủ mới chịu nhổ neo.',
  r: 'Thích len qua lạch nhỏ nhưng chẳng bao giờ quên nhường đường.',
  v: 'Ít nói, thích trốn dưới tán dừa. Thấy bạn là lén nháy mắt.',
  b: 'Thích rẽ sóng sớm khi sương còn phủ bến.',
  c: 'Chở dừa tươi đến đâu, cả bến mát đến đó.',
  p: 'Luôn dành múi bưởi ngọt nhất cho bạn đồng hành.',
  i: 'Đi thật êm để mãng cầu chín không bị dập.',
  n: 'Thích kết bè cùng bạn bè qua luồng hẹp.',
};

export type DiscoveredBoat = {
  avatar: Avatar;
  name: string;
  fruit: string;
  personality: string;
  unlockText: string;
  discovered: true;
  collectible: true;
};

type LockedBoat = {
  avatar: Avatar;
  name: '???';
  discovered: false;
  collectible: boolean;
};

export type FleetBoat = DiscoveredBoat | LockedBoat;

// ID hồ sơ cũ vẫn giữ nguyên. Mã màu chỉ dùng cho bản đồ và luật chơi.
export function fleetCatalog(levels: readonly Level[], seenLevels: ReadonlySet<number>): FleetBoat[] {
  const seen = new Set<Color>(['y']);
  for (const level of levels) {
    if (!seenLevels.has(level.id)) continue;
    for (const cell of level.rows.join('')) {
      const code = colorOf(cell);
      if (code) seen.add(code);
    }
  }
  return colorCodes.map((code): FleetBoat => {
    const { avatar, name } = COLORS[code];
    if (!seen.has(code)) return { avatar, name: '???', discovered: false, collectible: true };
    return {
      avatar, name, fruit: name, personality: personalities[code],
      unlockText: code === 'y' ? 'Đã có mặt ở bến từ đầu.' : 'Đã gặp ghe trong hành trình.',
      discovered: true, collectible: true,
    };
  });
}

// Các ảnh đại diện cũ vẫn dùng được kể cả khi chưa gặp ghe tương ứng.
export function profileAvatars(levels: readonly Level[], seen: ReadonlySet<number>, current: Avatar) {
  const unlocked = new Set(fleetCatalog(levels, seen).filter(b => b.discovered).map(b => b.avatar));
  return (Object.keys(AVATARS) as Avatar[]).filter(id => id === id.toUpperCase() || unlocked.has(id) || current === id);
}

export function newlyDiscoveredBoats(
  levels: readonly Level[], seenBefore: ReadonlySet<number>, seenAfter: ReadonlySet<number>,
): DiscoveredBoat[] {
  const known = new Set(fleetCatalog(levels, seenBefore).filter(b => b.discovered).map(b => b.avatar));
  return fleetCatalog(levels, seenAfter).filter((boat): boat is DiscoveredBoat =>
    boat.discovered && !known.has(boat.avatar));
}
