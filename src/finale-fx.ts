import { FINALE, phase } from './finale-timing.ts';

type Brush = CanvasRenderingContext2D;
const pi = Math.PI;
const colors = ['#ffdc3b', '#ff5c58', '#fff6b9', '#52f4d6', '#fa89d4', '#c7ff48'];
const fireworks: [number, number, number, string][] = [
  [72, 79, 0, '#ffda4d'], [638, 38, 60, '#ffd450'], [571, 390, 176, '#93fff4'],
  [95, 65, FINALE.paid - FINALE.burst + 180, '#ffdb6b'],
  [631, 114, FINALE.paid - FINALE.burst + 245, '#9cfff4'],
  [165, 2, 419, '#fff7ab'], [650, 143, 810, '#ffc685'], [52, 337, 1090, '#ffe655'],
];

function star(g: Brush, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.fillStyle = '#fffab4';
  g.beginPath();
  g.moveTo(0, -1.42);
  for (let i = 0; i < 4; i++) {
    g.quadraticCurveTo(.11, -.11, 1.42, 0);
    g.rotate(pi / 2);
  }
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(0, 0, .22, 0, pi * 2);
  g.fill();
  g.restore();
}

function firework(g: Brush, x: number, y: number, age: number, color: string) {
  const t = phase(age, 0, 745);
  if (age < 0 || t >= 1) return;
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.globalAlpha = (1 - t ** 2) * .95;
  const distance = 1 - (1 - t) ** 3;
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * pi * 2;
    const r = (i % 2 ? 121 : 81) + 10 * Math.cos(i * 3.4);
    const tail = Math.max(0, distance - .46 * (1 - t));
    const dx = Math.cos(angle) * r, dy = Math.sin(angle) * r;
    g.lineWidth = 1.5 + (1 - t) * 4;
    g.strokeStyle = i % 2 ? color : '#fff8dc';
    g.beginPath();
    g.moveTo(tail * dx, tail * dy + 48 * t ** 2);
    g.lineTo(distance * dx, distance * dy + 65 * t ** 2);
    g.stroke();
    if (i % 3 === 1) star(g, dx * distance, dy * distance + 65 * t ** 2, 7 * (1 - t));
  }
  star(g, 0, 0, 26 * (1 - t));
  g.restore();
}

// Các mảnh giấy có quỹ đạo cố định. Không tạo sprite, bộ hẹn giờ hay nguồn ngẫu nhiên mỗi khung.
function confetti(g: Brush, age: number, count = 84) {
  for (let i = 0; i < count; i++) {
    const t = (age - (i * 79 % 620)) / 1000;
    if (t < 0 || t > 2.66) continue;
    const side = i % 2 ? 1 : -1;
    const speed = 155 + (i * 181) % 485;
    const x = 360 + side * (404 - speed * (1 - Math.exp(-1.7 * t))) + Math.sin(5.1 * t + i) * 37;
    const y = 488 - (i * 113 % 318) - (505 + (i * 47 % 366)) * t + 475 * t * t;
    g.save();
    g.translate(x, y);
    g.rotate(i + t * (4.2 + i % 5));
    g.scale(.2 + .8 * Math.abs(Math.cos(i + t * 6.75)), 1);
    g.fillStyle = colors[(i + Math.floor(i / 7)) % colors.length];
    g.globalAlpha = Math.min(1, (2.66 - t) * 2.3);
    g.fillRect(-5, -8, 10, 17);
    g.fillStyle = '#ffffff88';
    g.fillRect(-5, -8, 3, 17);
    g.restore();
  }
}

function coins(g: Brush, image: HTMLImageElement, ms: number) {
  for (let i = 0; i < 7; i++) {
    const t = phase(ms, FINALE.count - 284 + i * 93, 357);
    if (t <= 0 || t >= 1) continue;
    const from = i % 2 ? 645 : 92;
    const dx = 288 - from;
    const y = 624 + i * 10 - 98 * Math.sin(pi * t);
    g.save();
    g.translate(from + dx * t, y + (814 - y) * t ** 2);
    g.rotate((t - .5) * 1.4);
    const scale = .52 + .52 * Math.sin(pi * t);
    g.scale(scale, scale);
    g.drawImage(image, 384, 0, 128, 128, -42, -42, 84, 84);
    g.restore();
  }
}

export function festivalFx(g: Brush, badges: HTMLImageElement, ms: number, earned: boolean) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.save();
  g.translate(0, (g.canvas.height - 720 * 1.69) / 2);
  const age = ms - FINALE.burst;
  if (age >= 0) {
    for (const [x, y, delay, color] of fireworks) firework(g, x, y, age - delay, color);
    // Giấy đã vượt qua hai mép màn hình ngay khi chữ M cuối chạm đích.
    confetti(g, age + 140);
    if (earned) {
      coins(g, badges, ms);
      if (ms > FINALE.paid) confetti(g, ms - FINALE.paid, 42);
    }
  }
  for (const [i, [x, y, radius]] of [
    [88, 175, 16], [589, 107, 18], [655, 322, 13], [94, 411, 12], [360, 77, 10],
    [152, 815, 13], [507, 764, 15], [563, 838, 13], [209, 743, 9], [444, 876, 9],
  ].entries()) {
    if (i > 4 && ms < FINALE.coin) continue;
    star(g, x, y, radius * (.52 + .54 * Math.sin(ms * .007 + i * 2) ** 2));
  }
  g.restore();
}
