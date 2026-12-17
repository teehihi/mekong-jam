import type Phaser from 'phaser';
import { levels } from './levels.ts';
import { FRUITS } from './rules.ts';
import { mudKey } from './layout.ts';

export function loadArt(scene: Phaser.Scene) {
  const folder = import.meta.env.BASE_URL + 'assets/';
  const art = document.getElementById('embedded-art')?.textContent;
  const embedded: Record<string, string> = art ? JSON.parse(art) : {};
  // HTML ngoại tuyến lấy ảnh đã nhúng, bản web lấy ảnh cùng nguồn.
  const image = (key: string, path: string) => scene.load.image(key, embedded[path] ?? folder + path);
  image('market-bank', 'map/market-bank.webp');
  image('dock', 'map/dock-7.webp');
  image('palm', 'props/palm.svg');
  image('sedge', 'props/sedge.webp');
  for (const [code, name] of Object.entries(FRUITS)) image(code, 'boats/' + name + '.webp');

  // Chỉ tải những kiểu ghép cồn thật sự xuất hiện trong dữ liệu màn.
  const tiles = new Set<string>();
  for (const level of levels) {
    level.rows.forEach((row, r) => [...row].forEach((cell, c) => {
      if (cell === '#') tiles.add(mudKey(level, r, c));
    }));
  }
  for (const key of tiles) image(key, 'map/tiles/' + key + '.webp');
}

/** Khung gốc chung giữ tâm và khoảng xoay của tàu cũ. */
function drawHullColors(scene: Phaser.Scene) {
  for (const fruit of Object.keys(FRUITS)) {
    const body = scene.textures.createCanvas('boat-' + fruit, 152, 192)!;
    body.context.drawImage(scene.textures.get(fruit).getSourceImage() as HTMLImageElement, 0, 0);
    body.refresh();
  }
}

export type Face = 'open' | 'left' | 'right' | 'closed' | 'peek';

/** Một bộ mắt dùng chung cả bốn loại tàu. Tạo texture một lần. */
export function drawDetails(scene: Phaser.Scene) {
  drawHullColors(scene);
  const faces: Face[] = ['open', 'left', 'right', 'closed', 'peek'];
  for (const face of faces) {
    const texture = scene.textures.createCanvas(face, 80, 28)!;
    const g = texture.context;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(40 + side * 15, 14);
      const look = face === 'right' || face === 'peek' ? 3.5 : face === 'left' ? -3.5 : 0;
      g.strokeStyle = '#132939';
      g.fillStyle = '#132939';
      g.lineCap = 'round';
      g.beginPath();
      if (face === 'closed') {
        g.moveTo(-6, 2);
        g.quadraticCurveTo(0, -4, 6, 2);
        g.lineWidth = 3.7;
        g.stroke();
      } else {
        const sleepy = face === 'peek';
        g.ellipse(look, 0, 4.7, sleepy ? 3.4 : 7.2, 0, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = '#fff9dd';
        g.beginPath();
        g.arc(look - 1, sleepy ? -1.1 : -2.7, 1.35, 0, 2 * Math.PI);
        g.fill();
      }
      g.restore();
    }
    texture.refresh();
  }
  // Bóng sát vỏ và bóng mờ hơn dưới nước. Chỉ tạo lúc nạp game.
  const shade = scene.textures.createCanvas('hull-shadow', 200, 248)!;
  const hull = scene.textures.get('boat-B').getSourceImage() as HTMLCanvasElement;
  const s = shade.context;
  s.shadowColor = 'rgba(0,54,66,.78)';
  s.shadowOffsetY = 13;
  s.shadowOffsetX = 3;
  s.shadowBlur = 23;
  s.drawImage(hull, 24, 28);
  s.shadowBlur = 5;
  s.shadowOffsetY = 6;
  s.shadowOffsetX = 1;
  s.drawImage(hull, 24, 28);
  s.shadowColor = 'transparent';
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#00455a';
  s.fillRect(0, 0, shade.width, shade.height);
  const berthed = scene.textures.createCanvas('moored-shadow', 200, 248)!;
  berthed.context.drawImage(shade.canvas, 0, 0);
  berthed.refresh();

  // Bóng mềm theo tàu, tự rời mặt nước khi tàu đi, không lưu vệt ở ô cũ.
  s.globalCompositeOperation = 'destination-over';
  const pool = s.createRadialGradient(100, 134, 23, 100, 134, 99);
  pool.addColorStop(0, 'rgba(0,63,96,.69)');
  pool.addColorStop(.48, 'rgba(0,94,115,.34)');
  pool.addColorStop(1, 'rgba(0,126,141,0)');
  s.fillStyle = pool;
  s.fillRect(0, 0, shade.width, shade.height);
  shade.refresh();

  // Hai vệt bọt hở hai đầu để các tàu kề nhau không bị nối bởi vòng sáng.
  const wake = scene.textures.createCanvas('wake', 152, 192)!;
  const w = wake.context;
  for (const side of [-1, 1]) {
    w.save();
    w.translate(76, 0);
    w.scale(side * 1.15, 1);
    w.fillStyle = '#f3fffe';
    w.beginPath();
    w.moveTo(52, 91);
    w.bezierCurveTo(74, 118, 53, 152, 18, 172);
    w.bezierCurveTo(42, 150, 56, 129, 52, 91);
    w.fill();
    w.beginPath();
    w.ellipse(62, 137, 3, 6, .42, 0, 2 * Math.PI);
    w.fill();
    w.beginPath();
    w.ellipse(54, 152, 2, 2.8, 0, 0, 2 * Math.PI);
    w.fill();
    w.restore();
  }
  wake.refresh();

  // Ánh mật ong mềm khi một bộ ba tan đi. Chỉ cần một texture dùng chung.
  const flash = scene.textures.createCanvas('match-light', 122, 152)!;
  const light = flash.context;
  light.scale(1, 152 / 122);
  const halo = light.createRadialGradient(61, 61, 0, 61, 61, 61);
  halo.addColorStop(0, '#fffed5');
  halo.addColorStop(.36, '#fff5a9ef');
  halo.addColorStop(.62, '#ffc44496');
  halo.addColorStop(1, '#ffa22500');
  light.fillStyle = halo;
  light.fillRect(0, 0, 122, 122);
  flash.refresh();
}
