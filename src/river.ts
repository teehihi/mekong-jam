import { nightMarket, shadeBanks } from './night.ts';
import type Phaser from 'phaser';
import { drawIslands } from './islands.ts';
import { DOCK, GAME_H, GAME_W, PIER_POSTS, postX, dockPoint, grid } from './layout.ts';
import type { Level } from './rules.ts';

type Brush = CanvasRenderingContext2D;
type Art = (key: string) => HTMLImageElement;

function shadow(g: Brush, color: string, blur: number, drop: number) {
  g.shadowColor = color;
  g.shadowBlur = blur;
  g.shadowOffsetY = drop;
}

// Bóng cây ven bờ chỉ nằm dưới lớp quân. Không biến lá thành vật cản.
function drawBanks(g: Brush, level: Level, image: Art) {
  for (const right of [false, true]) {
    g.save();
    if (right) {
      g.translate(GAME_W, 0);
      g.scale(-1, 1);
    }
    const open = level.rows.every(row => row[right ? row.length - 1 : 0] === '.');
    const span = open ? 212 : 130;
    const shade = g.createLinearGradient(0, 0, span, 0);
    shade.addColorStop(0, 'rgba(0,99,113,.37)');
    shade.addColorStop(.45, 'rgba(0,139,142,.11)');
    shade.addColorStop(1, 'rgba(0,160,161,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, span, DOCK.y + 70);
    shadow(g, 'rgba(0,76,70,.52)', 12, 18);
    const leaves = right ? [[open ? 292 : 322, .92, -.34], [open ? 744 : 919, 1, .16]]
      : [[open ? 343 : 321, .98, .12], [open ? 878 : 976, 1.13, -.26]];
    const { top, rows, stepY } = grid(level);
    for (const [y, factor, angle] of leaves) {
      const row = Math.min(rows - 1, Math.max(0, Math.floor((y - top) / stepY)));
      if (level.rows[row].at(right ? -1 : 0) === '#') continue;
      const w = span * factor;
      g.save();
      g.translate(-w * .41, y);
      g.rotate(angle);
      g.drawImage(image('palm'), 0, -w * .44, w, w * .75);
      g.restore();
    }
    g.restore();
  }
  // Làm mờ dần hai đầu bóng cây, tránh tạo vệt cắt ngang mái chợ trên màn dài.
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, 0, 0, GAME_H);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(.22, 'black');
  fade.addColorStop(.75, 'black');
  fade.addColorStop(.91, 'transparent');
  g.fillStyle = fade;
  g.fillRect(0, 0, GAME_W, GAME_H);
  g.restore();
}

// Hạ tương phản của gợn nước ở luồng chính, giữ nguyên hai bờ.
function drawCurrent(g: Brush) {
  const water = g.createRadialGradient(360, 611, 70, 360, 611, 440);
  water.addColorStop(0, 'rgba(8,197,207,.86)');
  water.addColorStop(.52, 'rgba(7,204,208,.80)');
  water.addColorStop(.78, 'rgba(8,207,208,.53)');
  water.addColorStop(1, 'rgba(13,210,208,0)');
  g.fillStyle = water;
  g.fillRect(0, 160, GAME_W, 900);
}

// Phao trên mặt nước, được che tự nhiên khi tàu đậu vào đúng tâm ô.
function drawBerth(g: Brush, slot: number, slots: number) {
  const { x, y } = dockPoint(slot, slots);
  g.save();
  g.translate(x, y);
  g.lineWidth = 2.6;
  for (const [width, height, opacity] of [[31, 11, .6], [23, 8, .77]]) {
    g.beginPath();
    g.ellipse(0, 4, width, height, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(197,253,246,' + opacity + ')';
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
  g.fillStyle = '#e67543';
  g.fill();
  g.beginPath();
  g.ellipse(0, -5, 8, 5, 0, 0, Math.PI * 2);
  g.fillStyle = '#fff6dc';
  g.fill();
  g.beginPath();
  g.arc(0, -9, 3, 0, Math.PI * 2);
  g.fillStyle = '#f08738';
  g.fill();
  g.restore();
}

/** Cầu và kè chỉ là nền. Cạnh dưới không cắt vào luồng ngoài lưới. */
function drawMarket(g: Brush, level: Level, image: Art) {
  const header = image('market-bank');
  const height = Math.min(231, grid(level).top - 12);
  g.save();
  g.drawImage(header, 0, 0, GAME_W, height);
  const sky = g.createLinearGradient(0, 0, 0, 22);
  sky.addColorStop(0, '#48c7ed');
  sky.addColorStop(1, 'rgba(72,199,237,0)');
  g.fillStyle = sky;
  g.fillRect(0, 0, GAME_W, 22);
  const fade = g.createLinearGradient(0, height - 11, 0, height);
  fade.addColorStop(0, 'rgba(4,170,190,0)');
  fade.addColorStop(1, '#09aebe');
  g.fillStyle = fade;
  g.fillRect(0, height - 11, GAME_W, 11);
  g.restore();
}

function drawPier(g: Brush, image: Art, slots: number) {
  const posts = slots === DOCK.slots ? PIER_POSTS : [...PIER_POSTS, PIER_POSTS[0]];
  const { y } = DOCK;
  const reflection = g.createLinearGradient(0, y - 143, 0, y + 80);
  reflection.addColorStop(0, 'rgba(0,145,159,0)');
  reflection.addColorStop(1, 'rgba(0,113,128,.48)');
  g.fillStyle = reflection;
  g.fillRect(0, y - 143, GAME_W, 223);
  g.save();
  for (let i = 0; i < slots; i++) drawBerth(g, i, slots);
  const dock = image('dock');
  // Chỉ giữ đầu cọc ở sát dầm. Ghe có thể quay trong ô và dồn ngang sau khi ghép.
  const foot = y + DOCK.foot;
  const scale = .57;
  g.strokeStyle = 'rgba(202,255,249,.61)';
  g.lineWidth = 2.5;
  for (const [index, post] of posts.entries()) {
    const px = postX(index, slots);
    g.beginPath();
    g.ellipse(px, foot - 10, 16, 5, 0, -.8, 3.5);
    g.stroke();
    shadow(g, 'rgba(0,55,59,.82)', 8, 5);
    g.drawImage(dock, post - 33, 34, 66, 56, px - 33 * scale, foot - 55 * scale, 66 * scale, 56 * scale);
  }
  // Tách dầm ngang và chân cọc để không còn dấu hai ô thừa trong ảnh gốc.
  shadow(g, 'rgba(51,41,26,.66)', 8, 7);
  for (let slot = 0; slot < slots; slot++) {
    const from = postX(slot, slots), span = postX(slot + 1, slots) - from;
    g.drawImage(dock, 83, 225, 67, 93, from, foot, span + 1, 76);
  }
  for (const [index, post] of posts.entries()) {
    g.drawImage(dock, post - 34, 225, 68, 93, postX(index, slots) - 25, foot, 50, 76);
  }
  g.restore();
}

export function drawTerrain(scene: Phaser.Scene, level: Level) {
  // Tái sử dụng hai lớp nước và bờ khi đổi màn. Không tính lại bóng mỗi khung.
  const key = 'river';
  const layer = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas(key, GAME_W, GAME_H)!;
  const image: Art = name => scene.textures.get(name).getSourceImage() as HTMLImageElement;
  const g = layer.context;
  g.clearRect(0, 0, GAME_W, GAME_H);
  drawCurrent(g);
  drawBanks(g, level, image);
  drawMarket(g, level, image);
  if (nightMarket(level.id)) {
    const dusk = g.createLinearGradient(0, 0, 0, 1200);
    dusk.addColorStop(0, "#31154ec9");
    dusk.addColorStop(.22, "#58438ebb");
    dusk.addColorStop(.58, "#003b75b0");
    dusk.addColorStop(1, "#192556d9");
    g.fillStyle = dusk;
    g.fillRect(0, 0, GAME_W, GAME_H);
  }
  drawPier(g, image, level.dockCapacity);
  layer.refresh();
  scene.add.image(0, 0, key).setOrigin(0).setDepth(1);

  // Gợn nước và vệt đuôi được vẽ ở giữa hai lớp, luôn khuất sau cồn.
  const land = scene.textures.exists('banks') ? scene.textures.get('banks') as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas('banks', GAME_W, GAME_H)!;
  land.context.clearRect(0, 0, GAME_W, GAME_H);
  drawIslands(land.context, level, image);
  if (nightMarket(level.id)) shadeBanks(land.context);
  land.refresh();
  scene.add.image(0, 0, 'banks').setOrigin(0).setDepth(5);
}
