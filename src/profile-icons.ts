// Tọa độ sáu biểu tượng trong ảnh 4 cột × 2 hàng.
const badgePosition = {
  flag: '0% 0%', cup: '33.333% 0%', anchor: '66.667% 0%', coin: '100% 0%',
  heart: '0% 100%', portrait: '33.333% 100%',
} as const;

export function profileIcon(kind: keyof typeof badgePosition) {
  const icon = document.createElement('span');
  icon.className = 'profile-stat-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.style.backgroundPosition = badgePosition[kind];
  return icon;
}
