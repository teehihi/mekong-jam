import type Phaser from 'phaser';

// Vẽ một lần khi nạp game. Mặt bạt và hai mảnh rách dùng chung từng điểm ảnh.
export function drawTarp(scene: Phaser.Scene) {
  const cloth = scene.textures.createCanvas('tarp', 152, 192)!;
  const c = cloth.context;
  const shape = new Path2D('M21 56 Q22 32 33 27 Q40 19 54 20 Q75 9 97 19 Q121 18 128 44 L132 62 Q145 98 137 115 Q134 131 116 144 Q99 158 82 177 Q76 184 69 177 L35 147 Q17 134 15 119 Q8 109 15 86 Z');
  const light = c.createRadialGradient(58, 41, 3, 77, 68, 91);
  ['#7891be','#50689e','#354d84','#283664','#1d2544'].forEach((v,i) => light.addColorStop(i / 4,v));
  c.save();
  c.strokeStyle = '#121940';
  c.lineWidth = 5;
  c.stroke(shape);
  c.clip(shape);
  c.fillStyle = light;
  c.fill(shape);

  // Ánh sáng từ trái trên. Mỗi nếp có sống sáng và bóng hắt thuôn dần.
  function fold(path: string, x: number, y: number, dx: number, dy: number, colors: string[]) {
    const g = c.createLinearGradient(x, y, x + dx, y + dy);
    colors.forEach((color,i) => g.addColorStop(i / (colors.length - 1),color));
    c.fillStyle = g;
    c.fill(new Path2D(path));
  }
  const pleat = ['#c0ced383','#839fc250','#16254f89','#10154400'];
  fold('M17 85 Q28 32 41 27 Q25 76 42 118 Q24 106 17 85',17,67,21,-2,pleat);
  fold('M26 36 Q44 25 74 43 Q44 35 25 54Z',46,27,-4,20,pleat);
  fold('M62 18 Q85 18 111 47 L101 20Z',87,21,6,17,pleat);
  fold('M126 34 Q96 61 109 105 Q114 62 134 57Z',104,58,23,10,pleat);
  fold('M132 62 Q127 99 89 129 Q137 111 144 83Z',114,96,13,17,pleat);
  fold('M11 83 Q28 114 71 127 Q25 127 13 108Z',37,106,-7,18,pleat);
  fold('M11 110 Q28 130 68 139 L76 181Z',41,128,-8,21,pleat);
  fold('M76 182 Q90 140 135 116 L137 138Z',94,143,11,13,pleat);
  fold('M52 134 Q75 149 105 127 Q82 153 76 181Z',56,149,36,-4,
    ['#17236100','#556d9a','#2c406a','#14184700']);
  c.lineWidth = 1;
  for (let i = 0; i < 192; i += 3) {
    c.fillStyle = '#ceddff0b';
    c.fillRect(0,i,152,1);
    c.fillStyle = '#0d12420c';
    c.fillRect(i,0,1,192);
  }
  c.strokeStyle = '#bfc6c07c';
  c.lineWidth = 4;
  c.stroke(shape);
  // Bạc màu ở sống nếp và mép vải thường cọ vào mạn.
  c.lineCap = 'round';
  c.lineWidth = 2.5;
  c.strokeStyle = '#e7dfbf49';
  c.stroke(new Path2D('M26 65 Q27 47 36 34 M40 30 L46 28 M18 99 Q23 107 35 113 M59 142 L68 149 M110 118 Q122 109 128 99 M95 150 L105 141'));
  c.lineWidth = 1.8;
  c.setLineDash([5, 4, 3, 5, 6, 4, 4, 5]);
  c.strokeStyle = '#e7d9bcbf';
  c.stroke(new Path2D('M20 89 Q26 47 34 36 Q49 19 75 23 Q117 20 123 50 L132 91 M21 116 Q25 133 48 147 L76 172 Q126 130 131 115'));
  c.restore();

  // Nét in tròn, không phụ thuộc font trên máy người chơi.
  const ink = new Path2D('M49 61 C49 33 103 28 104 59 C105 78 84 80 84 90 Q84 95 78 95 L70 95 Q66 95 66 90 C66 71 85 71 85 60 C85 50 69 50 67 62 Q66 66 61 65 L53 65 Q49 65 49 61');
  ink.moveTo(85,110);
  ink.arc(75,110,10,0,2*Math.PI);
  c.shadowColor = '#11164b';
  c.shadowOffsetY = 2;
  c.shadowBlur = 4;
  c.fillStyle = '#ffedba';
  c.fill(ink);
  cloth.refresh();

  const tear = new Path2D('M73 0 L81 31 L74 40 L78 43 L68 63 L76 59 L71 76 L80 86 L74 103 L82 99 L77 118 L83 124 L72 148 L78 145 L74 164 L78 192');
  for (const side of [-1, 1]) {
    const piece = scene.textures.createCanvas('tarp' + side, 152, 192)!;
    const ctx = piece.context;
    const cut = new Path2D(tear);
    cut.lineTo(76 + side * 76, 192);
    cut.lineTo(76 + side * 76, 0);
    ctx.clip(cut);
    ctx.drawImage(cloth.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = '#b6bbc5';
    ctx.lineWidth = 3;
    ctx.stroke(tear);
    piece.refresh();
  }
}
