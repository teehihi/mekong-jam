import { FINALE, letterTime, phase } from './finale-timing.ts';

type Brush = CanvasRenderingContext2D;

// Tách trực tiếp theo nét chữ nổi của logo 900 × 530. Tâm riêng để mỗi chữ có trục xoay khác nhau.
const letters: [number, number, number, string][] = [
  [192, 157, -1, 'M96 224Q99 152 144 83Q170 55 205 112Q252 37 280 74L282 96L277 190Q245 222 225 193Q204 225 182 198Q162 253 112 232Z'],
  [325, 131, .6, 'M277 183Q277 86 300 72Q322 59 368 58Q387 70 372 105L364 179Q356 192 328 192L293 197Q277 205 277 183Z'],
  [420, 126, -.65, 'M363 188L376 83Q386 37 429 62L428 75Q470 30 492 65L481 100L457 124L472 152Q482 193 422 189L383 207Q369 205 363 188Z'],
  [524, 130, .85, 'M464 141C458 74 529 30 564 67Q592 90 577 147Q560 198 505 198Q472 204 464 141Z'],
  [630, 139, -.75, 'M568 174L583 85Q605 41 642 95Q662 44 698 77L698 102L681 205Q652 210 623 192Q590 231 568 194Z'],
  [744, 157, .85, 'M680 157C678 65 757 51 793 92Q810 112 797 143Q839 200 789 240L745 226L712 249Q671 232 680 157Z'],
  [279, 301, -.9, 'M220 254Q215 222 258 206C333 177 372 195 366 253L327 367Q298 427 217 389Q178 367 191 319Q214 276 254 299L270 325Q284 311 284 271Q225 295 220 254Z'],
  [419, 297, .6, 'M330 374Q329 342 378 224Q411 162 467 207L495 250L514 365Q516 417 455 402L429 371L404 371Q361 439 330 389Z'],
  [596, 301, .95, 'M496 246Q508 177 551 196L594 244Q626 179 676 217Q699 237 684 365Q674 408 619 392L597 355L575 364Q567 412 512 391Z'],
];
const hull = 'M0 267L36 235L29 203L80 189L112 211L117 236L156 226Q173 223 177 244L224 265L237 289Q179 292 189 352Q199 389 244 398Q374 415 566 405L672 387L688 371L689 304Q706 247 756 229L752 250Q837 183 862 227L854 253L897 275V528H0Z';
const leaves = 'M185 72L185 0H699V67Q659 56 642 91Q605 38 580 80Q538 38 486 66Q461 35 428 73Q394 38 375 68Q349 48 283 76Q264 53 224 61Z';

// Cắt một lần theo biên từng chữ, sau đó chỉ vẽ những vùng nhỏ đang chuyển động.
function cut(art: HTMLImageElement, outline: string, x: number, y: number, w: number, h: number) {
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const g = layer.getContext('2d')!;
  g.translate(-x, -y);
  g.clip(new Path2D(outline));
  g.drawImage(art, 0, 0);
  return layer;
}

/** Phần gỗ bị chữ che trên ảnh gốc. Dựng lại khoang với vành sáng và vân ván cong. */
function deck() {
  const board = document.createElement('canvas');
  board.width = 640;
  board.height = 210;
  const g = board.getContext('2d')!;
  g.translate(-130, -208);
  const planks = g.createLinearGradient(0, 230, 0, 405);
  planks.addColorStop(0, '#77320b');
  planks.addColorStop(.27, '#c35a15');
  planks.addColorStop(.53, '#823509');
  planks.addColorStop(.58, '#622507');
  planks.addColorStop(.64, '#af500d');
  planks.addColorStop(1, '#552008');
  g.beginPath();
  g.moveTo(150, 277);
  g.quadraticCurveTo(450, 160, 750, 272);
  g.lineTo(688, 380);
  g.quadraticCurveTo(451, 445, 192, 376);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = '#713005';
  g.lineWidth = 19;
  g.stroke();
  g.strokeStyle = '#ffb44d';
  g.lineWidth = 12;
  g.stroke();
  g.strokeStyle = '#ffe694';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = planks;
  g.fill();
  g.clip();
  for (let i = 0; i < 11; i++) {
    const y = 283 + i * 15;
    g.strokeStyle = i % 3 ? '#ffbf801f' : '#48180685';
    g.lineWidth = i % 3 ? 2 : 4;
    g.beginPath();
    g.moveTo(157, y);
    g.quadraticCurveTo(451, y - 113, 751, y - 10);
    g.stroke();
  }
  const shade = g.createRadialGradient(450, 300, 22, 450, 300, 248);
  shade.addColorStop(.15, 'transparent');
  shade.addColorStop(1, '#3f0e00ae');
  g.fillStyle = shade;
  g.fillRect(133, 223, 635, 205);
  return board;
}

function blink(ctx: Brush, t: number) {
  if (t <= 0) return;
  // Hai mắt sơn ở mũi ghe khép thành nụ cười rồi mở lại.
  for (const [x, y, roll] of [[75, 347, .62], [137, 372, -.32]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(roll);
    ctx.scale(1, t);
    ctx.fillStyle = '#d98727';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#63290c';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.quadraticCurveTo(0, -13, 14, 2);
    ctx.stroke();
    ctx.restore();
  }
}

export class BrandReveal {
  private readonly art = document.querySelector<HTMLImageElement>('#brand-art')!;
  private readonly hull = cut(this.art, hull, 0, 188, 900, 342);
  private readonly deck = deck();
  private readonly leaves = cut(this.art, leaves, 178, 0, 530, 96);
  private readonly glyphs = letters.map(([x, y, tilt, mask]) => ({
    x, y, tilt, layer: cut(this.art, mask, x - 110, y - 121, 220, 242),
  }));

  draw(ctx: Brush, ms: number) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const entry = phase(ms, FINALE.boat, 360);
    const cheer = Math.sin(Math.PI * (1 - phase(ms, FINALE.burst, 336)) ** 2);
    const scale = 1 - (1 - entry) ** 3 * Math.cos(6.7 * entry) + .045 * cheer;
    const squash = Math.sin(entry * Math.PI * 2) * .11 + .04 * cheer;
    ctx.save();
    ctx.translate(540, 460 + 170 * (1 - entry) ** 3 - 24 * cheer);
    ctx.rotate(-.16 * (1 - entry) ** 2 + .022 * cheer);
    ctx.scale(scale * (1 - squash), scale * (1 + squash));
    ctx.translate(-450, -345);
    // Hết chuyển động từng chữ, dùng ảnh gốc để giữ nguyên cả bóng tiếp xúc giữa các mép chữ.
    if (ms >= FINALE.burst) ctx.drawImage(this.art, 0, 0);
    else this.assemble(ctx, ms);
    blink(ctx, Math.sin(Math.PI * phase(ms, 165, 135)) + Math.sin(Math.PI * phase(ms, FINALE.burst + 104, 155)));
    ctx.restore();
  }

  private assemble(ctx: Brush, ms: number) {
    ctx.drawImage(this.deck, 130, 208);
    const back = phase(ms, 165, 155);
    if (back > 0) {
      ctx.save();
      ctx.translate(0, 115 * (1 - back) ** 2);
      ctx.globalAlpha = back;
      const wood = ctx.createLinearGradient(0, 82, 0, 405);
      wood.addColorStop(0, '#bc5816');
      wood.addColorStop(.24, '#6f2605');
      wood.addColorStop(.48, '#9a3706');
      wood.addColorStop(.76, '#5e1603');
      wood.addColorStop(1, '#431302');
      ctx.fillStyle = wood;
      ctx.beginPath();
      ctx.moveTo(134, 270);
      ctx.bezierCurveTo(144, 29, 739, -23, 767, 289);
      ctx.lineTo(676, 300);
      ctx.lineTo(680, 378);
      ctx.quadraticCurveTo(454, 445, 192, 375);
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (let i = 0; i < 9; i++) {
        ctx.lineWidth = i % 2 ? 2 : 5;
        ctx.strokeStyle = i % 2 ? '#ffc76516' : '#43130266';
        ctx.beginPath();
        ctx.moveTo(120, 174 + 35 * i);
        ctx.quadraticCurveTo(390, 70 + i * 29, 792, 134 + 36 * i);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#315509';
      ctx.beginPath();
      ctx.moveTo(240, 51);
      ctx.bezierCurveTo(316, 14, 379, 38, 436, 76);
      ctx.lineTo(468, 74);
      ctx.bezierCurveTo(526, 26, 614, 31, 653, 46);
      ctx.quadraticCurveTo(552, 58, 512, 99);
      ctx.quadraticCurveTo(384, 105, 240, 51);
      ctx.fill();
      ctx.drawImage(this.leaves, 178, 0);
      ctx.restore();
    }
    ctx.drawImage(this.hull, 0, 188);
    for (const [i, item] of this.glyphs.entries()) {
      // Chữ đến đúng vị trí ở nhịp gõ. Chữ cuối nhập vào cú nảy chung của logo.
      const hit = letterTime(i);
      const t = phase(ms, hit - FINALE.letterLead, FINALE.letterLead);
      if (!t) continue;
      const lift = (1 - t) ** 2;
      const rebound = phase(ms, hit, 128);
      const bounce = Math.sin(Math.PI * rebound) * (1 - rebound) * phase(FINALE.burst - ms, 0, 55);
      const pop = Math.sin(t * Math.PI / 2) + .19 * bounce;
      ctx.save();
      ctx.translate(item.x + 55 * item.tilt * lift, item.y + (i < 6 ? -150 : 118) * lift);
      ctx.rotate(item.tilt * .37 * lift);
      ctx.scale(pop, pop * (1 + .18 * Math.sin(t * Math.PI * 2) * (1 - t)));
      ctx.drawImage(item.layer, -110, -121);
      ctx.restore();
    }
  }
}
