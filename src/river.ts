import type Phaser from 'phaser';
import { drawIslands } from './islands.ts';
import { DOCK, GAME_H, GAME_W, dockPoint } from './layout.ts';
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
    for (const [y, factor, angle] of leaves) {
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

// Dấu neo nằm dưới thân tàu, tự được che khi vị trí đó có tàu.
function drawBerth(g: Brush, slot: number) {
  const { x, y } = dockPoint(slot);
  g.save();
  g.translate(x, y);
  const inlet = g.createLinearGradient(0, -62, 0, 64);
  inlet.addColorStop(0, 'rgba(0,146,170,.66)');
  inlet.addColorStop(.42, 'rgba(0,139,157,.8)');
  inlet.addColorStop(1, 'rgba(0,96,129,.73)');
  g.beginPath();
  g.roundRect(-34, -59, 68, 118, 17);
  g.fillStyle = inlet;
  g.fill();
  g.strokeStyle = 'rgba(134,255,244,.76)';
  g.lineWidth = 3;
  g.stroke();
  g.scale(.9, .9);
  g.beginPath();
  g.arc(0, -14, 5.2, 0, Math.PI * 2);
  g.moveTo(0, -8);
  g.lineTo(0, 16);
  g.moveTo(-9, -3);
  g.lineTo(9, -3);
  g.moveTo(-15, 4);
  g.bezierCurveTo(-12, 20, 12, 20, 15, 4);
  g.lineCap = 'round';
  g.lineWidth = 4.4;
  g.strokeStyle = '#9aeee4';
  g.stroke();
  g.restore();
}

function drawPier(g: Brush, image: Art) {
  const { x, y, width } = DOCK;
  const reflection = g.createLinearGradient(0, y - 143, 0, y + 80);
  reflection.addColorStop(0, 'rgba(0,145,159,0)');
  reflection.addColorStop(1, 'rgba(0,113,128,.48)');
  g.fillStyle = reflection;
  g.fillRect(0, y - 143, GAME_W, 223);
  g.save();
  for (let i = 0; i < 7; i++) drawBerth(g, i);
  const dock = image('dock');
  // Giữ nguyên dầm ngang. Thu đều các cọc riêng để chừa lối vào bến.
  const unit = width / dock.width;
  const foot = y + 62;
  const scale = unit * .86;
  g.strokeStyle = 'rgba(202,255,249,.61)';
  g.lineWidth = 2.5;
  for (const post of [50, 182, 302, 420, 538, 654, 773, 904]) {
    const px = x + (post - dock.width / 2) * unit;
    g.beginPath();
    g.ellipse(px, foot - 116 * scale, 19, 6, 0, -.8, 3.5);
    g.stroke();
    shadow(g, 'rgba(0,55,59,.82)', 8, 5);
    g.drawImage(dock, post - 33, 0, 66, 226, px - 33 * scale, foot - 225 * scale, 66 * scale, 226 * scale);
  }
  shadow(g, 'rgba(51,41,26,.66)', 8, 7);
  g.drawImage(dock, 0, 225, dock.width, dock.height - 225, x - width / 2, foot, width, (dock.height - 225) * unit);
  g.restore();
}

export function drawTerrain(scene: Phaser.Scene, level: Level) {
  // Tái sử dụng đúng một lớp phẳng khi đổi màn. Không tính lại bóng mỗi khung.
  const key = 'river';
  const layer = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas(key, GAME_W, GAME_H)!;
  const image: Art = name => scene.textures.get(name).getSourceImage() as HTMLImageElement;
  const g = layer.context;
  g.clearRect(0, 0, GAME_W, GAME_H);
  drawCurrent(g);
  drawBanks(g, level, image);
  drawIslands(g, level, image);
  drawPier(g, image);
  layer.refresh();
  scene.add.image(0, 0, key).setOrigin(0).setDepth(1);

  for (let i = level.dockCapacity; i < 7; i++) {
    const p = dockPoint(i);
    scene.add.rectangle(p.x, p.y, 64, 80, 0x0b5062, .66).setDepth(5);
    scene.add.text(p.x, p.y, '×', { fontSize: '46px', color: '#ffffec' }).setOrigin(.5).setDepth(6);
  }
}
