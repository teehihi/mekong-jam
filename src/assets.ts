import type Phaser from 'phaser';
import { levels } from './levels.ts';
import { FRUITS } from './rules.ts';
import { mudKey } from './layout.ts';

export function loadArt(scene: Phaser.Scene) {
  const folder = import.meta.env.BASE_URL + 'assets/';
  const art = document.getElementById('embedded-art')?.textContent;
  const embedded: Record<string, string> = art ? JSON.parse(art) : {};
  const image = (key: string, path: string) => scene.load.image(key, embedded[path] ?? folder + path);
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

// Sơn dải mạn trùng với màu mui. Vẫn dùng đúng ảnh cabin và vùng alpha ban đầu.
function drawHullColors(scene: Phaser.Scene) {
  const rails = {
    B: ['#ffef38', '#ffb300'], W: ['#92ee28', '#34b530'],
    O: ['#ff8725', '#fa440c'], D: ['#ff57a7', '#ec0165'],
  };
  for (const [fruit, [sun, base]] of Object.entries(rails)) {
    const body = scene.textures.createCanvas('boat-' + fruit, 152, 192)!;
    const g = body.context;
    g.drawImage(scene.textures.get(fruit).getSourceImage() as HTMLImageElement, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    const paint = g.createLinearGradient(0, 60, 0, 156);
    paint.addColorStop(0, base);
    paint.addColorStop(.48, sun);
    paint.addColorStop(.94, base);
    g.globalAlpha = .76;
    g.lineWidth = 6.4;
    g.strokeStyle = paint;
    g.beginPath();
    g.moveTo(50, 52);
    g.bezierCurveTo(28, 84, 26, 115, 39, 131);
    g.quadraticCurveTo(53, 148, 76, 156);
    g.quadraticCurveTo(99, 148, 113, 131);
    g.bezierCurveTo(126, 115, 124, 84, 102, 52);
    g.stroke();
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
      g.translate(40 + side * 17, 13);
      g.rotate(-side * .24);
      g.strokeStyle = '#50250e';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      if (face === 'closed' || (face === 'peek' && side === -1)) {
        g.moveTo(-8, -2);
        g.quadraticCurveTo(0, 8, 8, -2);
        g.strokeStyle = '#fff5cb';
        g.lineWidth = 7;
        g.stroke();
        g.lineWidth = 4.5;
        g.strokeStyle = '#392014';
        g.stroke();
      } else {
        const look = face === 'right' ? 3 : face === 'left' ? -3 : 0;
        if (face === 'peek') g.scale(1, .58);
        g.ellipse(0, 0, 10.6, 8.7, 0, 0, 2 * Math.PI);
        g.fillStyle = '#fffff0';
        g.fill();
        g.lineWidth = 2.6;
        g.stroke();
        g.fillStyle = '#321715';
        g.beginPath();
        g.arc(look, 0, 5.7, 0, 2 * Math.PI);
        g.fill();
        g.beginPath();
        g.arc(look - 1.5, -2.4, 2, 0, 2 * Math.PI);
        g.fillStyle = 'white';
        g.fill();
      }
      g.restore();
    }
    texture.refresh();
  }
  // Bóng sát vỏ và bóng mờ hơn dưới nước. Chỉ tạo lúc nạp game.
  const shade = scene.textures.createCanvas('hull-shadow', 200, 248)!;
  const hull = scene.textures.get('B').getSourceImage() as HTMLImageElement;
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
    w.scale(side, 1);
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

  const ring = scene.textures.createCanvas('ripple', 134, 64)!;
  const g = ring.context;
  g.strokeStyle = '#ebffff';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(67, 32, 64, 28, 0, 0, 2 * Math.PI);
  g.stroke();
  ring.refresh();
}
