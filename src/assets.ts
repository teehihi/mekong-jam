import { drawTarp } from './tarp.ts';
import type Phaser from 'phaser';
import { levels } from './levels.ts';
import { COLORS, colorCodes, type Color } from './rules.ts';
import { BLINK_STEPS, drawFace, drawLid, FACE_H, FACE_W, FACES, LID_POSES } from './boat-face.ts';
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
  for (const code of colorCodes) image(code, 'boats/' + COLORS[code].asset + '.webp');

  // Chỉ tải những kiểu ghép cồn thật sự xuất hiện trong dữ liệu màn.
  const tiles = new Set<string>();
  for (const level of levels) {
    level.rows.forEach((row, r) => [...row].forEach((cell, c) => {
      if (cell === '#') tiles.add(mudKey(level, r, c));
    }));
  }
  for (const key of tiles) image(key, 'map/tiles/' + key + '.webp');
}

// Ô lấy sáng theo màu thân để vẫn nhận ra loại ghe khi nhắm mắt.
const roofY: Record<Color, number> = { y: 62, r: 60, g: 57, v: 60, b: 67, c: 67, p: 67, i: 67, n: 67 };
function mixRoofColor(hex: string, target: number, weight: number) {
  const rgb = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(channel * (1 - weight) + target * weight);
  });
  return `rgb(${rgb.join(',')})`;
}

function drawSkylight(ctx: CanvasRenderingContext2D, y: number, hull: string) {
  ctx.save();
  ctx.translate(76, y);
  const pane = (scale: number, fill: string) => {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(13, -5);
    ctx.quadraticCurveTo(15, -5, 16, -2);
    ctx.lineTo(18, 3);
    ctx.quadraticCurveTo(18, 5, 15, 5);
    ctx.lineTo(-15, 5);
    ctx.quadraticCurveTo(-18, 5, -18, 3);
    ctx.lineTo(-16, -2);
    ctx.quadraticCurveTo(-15, -5, -13, -5);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  };
  pane(1.12, mixRoofColor(hull, 0, .47));
  pane(.88, mixRoofColor(hull, 0, .17));
  ctx.beginPath();
  ctx.moveTo(-11, -3);
  ctx.lineTo(4, -3);
  ctx.lineTo(-3, 1);
  ctx.lineTo(-13, 1);
  ctx.fillStyle = mixRoofColor(hull, 255, .53);
  ctx.fill();
  ctx.restore();
}

/** Khung gốc chung giữ tâm và khoảng xoay của tàu cũ. */
function drawHullColors(scene: Phaser.Scene) {
  for (const color of colorCodes) {
    const body = scene.textures.createCanvas('boat-' + color, 152, 192)!;
    body.context.drawImage(scene.textures.get(color).getSourceImage() as HTMLImageElement, 0, 0, 152, 192);
    drawSkylight(body.context, roofY[color], COLORS[color].hull);
    body.refresh();
  }
}

/** Mặt được vẽ lúc tải, không cấp phát texture khi ghe chớp. */
export function drawDetails(scene: Phaser.Scene) {
  drawHullColors(scene);
  drawTarp(scene);
  for (const color of colorCodes) {
    for (const face of FACES) {
      const texture = scene.textures.createCanvas(color + '-' + face, FACE_W, FACE_H)!;
      drawFace(texture.context, color, face);
      texture.refresh();
    }
    const lids = scene.textures.createCanvas(color + '-lid', FACE_W,
      FACE_H * (BLINK_STEPS + 1) * LID_POSES.length)!;
    let index = 0;
    for (const lean of LID_POSES) {
      for (let step = 0; step <= BLINK_STEPS; step++) {
        const y = FACE_H * index;
        const ctx = lids.context;
        ctx.save();
        ctx.translate(0, y);
        drawLid(ctx, color, step / BLINK_STEPS, lean);
        ctx.restore();
        lids.add(String(index++), 0, 0, y, FACE_W, FACE_H);
      }
    }
    lids.refresh();
  }
  // Bóng sát vỏ và bóng mờ hơn dưới nước. Chỉ tạo lúc nạp game.
  const shade = scene.textures.createCanvas('hull-shadow', 200, 248)!;
  const hull = scene.textures.get('boat-y').getSourceImage() as HTMLCanvasElement;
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
