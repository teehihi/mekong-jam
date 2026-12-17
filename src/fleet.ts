import { AVATARS, type Avatar } from './home-profile.ts';
import { FRUITS, type Fruit, type Level } from './rules.ts';

const personalities: Record<Fruit, string> = {
  B: 'Dậy sớm nhất bến, chở đầy chuối mà vẫn thích lướt sóng.',
  W: 'Bụng tròn, điềm tĩnh. Chờ cả hội đủ mới chịu nhổ neo.',
  D: 'Thích len qua lạch nhỏ nhưng chẳng bao giờ quên nhường đường.',
  M: 'Ít nói, thích trốn dưới tán dừa. Thấy bạn là lén nháy mắt.',
};

export type DiscoveredBoat = {
  avatar: Fruit;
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

function playable(avatar: Avatar): avatar is Fruit {
  return Object.hasOwn(FRUITS, avatar);
}

// Chỉ mở ghe đã xuất hiện. Avatar dự trữ không phải ghe chơi được.
export function fleetCatalog(levels: readonly Level[], seenLevels: ReadonlySet<number>): FleetBoat[] {
  const seen = new Set<Fruit>(['B']); // Ghe Chuối đã xuất hiện ở sảnh.
  for (const level of levels) {
    if (!seenLevels.has(level.id)) continue;
    for (const row of level.rows) {
      for (const cell of row) {
        if (Object.hasOwn(FRUITS, cell)) seen.add(cell as Fruit);
      }
    }
  }

  const avatars = new Set([...Object.keys(FRUITS), ...Object.keys(AVATARS)] as Avatar[]);
  return [...avatars].map((avatar): FleetBoat => {
    if (!playable(avatar) || !seen.has(avatar)) {
      return { avatar, name: '???', discovered: false, collectible: playable(avatar) };
    }
    const name = AVATARS[avatar];
    return {
      avatar, name, fruit: name, personality: personalities[avatar],
      unlockText: avatar === 'B' ? 'Đã có mặt ở bến từ đầu.' : 'Đã gặp ghe trong hành trình.',
      discovered: true, collectible: true,
    };
  });
}

export function newlyDiscoveredBoats(
  levels: readonly Level[], seenBefore: ReadonlySet<number>, seenAfter: ReadonlySet<number>,
): DiscoveredBoat[] {
  const known = new Set(fleetCatalog(levels, seenBefore).filter(b => b.discovered).map(b => b.avatar));
  return fleetCatalog(levels, seenAfter).filter((boat): boat is DiscoveredBoat =>
    boat.discovered && !known.has(boat.avatar));
}
