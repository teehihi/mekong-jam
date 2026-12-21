import type Phaser from 'phaser';

// Cắt hai mảnh từ cùng một hình, giữ đường rách khớp nhau khi chưa mở.
export function drawTarp(scene: Phaser.Scene) {
  const hull = new Path2D('M76 13 Q124 13 129 43 L139 88 Q145 126 117 148 L76 182 L35 148 Q7 126 13 88 L23 43 Q28 13 76 13 Z');
  const tear = new Path2D('M76 0 L82 35 L70 48 L80 57 L69 80 L83 75 L74 100 L81 109 L71 127 L83 123 L73 146 L80 156 L76 192');
  for (const side of [-1, 1]) {
    const texture = scene.textures.createCanvas('tarp' + side, 152, 192)!;
    const c = texture.context;
    const cut = new Path2D(tear);
    cut.lineTo(76 + side * 76, 192);
    cut.lineTo(76 + side * 76, 0);
    c.clip(cut);
    c.lineJoin = 'round';
    c.lineWidth = 9;
    c.strokeStyle = '#13163d';
    c.stroke(hull);
    const cloth = c.createLinearGradient(12, 0, 140, 0);
    for (const [i, color] of ['#202253','#404a97','#576bc0','#414d9e','#191c51'].entries())
      cloth.addColorStop(i / 4, color);
    c.fillStyle = cloth;
    c.fill(hull);
    c.clip(hull);
    c.lineWidth = 6;
    c.strokeStyle = '#94adf1';
    c.stroke(hull);
    c.fillStyle = '#16194788';
    c.fill(new Path2D('M10 113 Q76 164 142 113 L76 195 Z M17 66 L50 78 L19 57 Z M136 83 L109 97 L136 91 Z M32 25 L54 53 L45 19 Z'));
    c.lineWidth = 3;
    c.setLineDash([6, 5]);
    c.strokeStyle = '#b3c3ff';
    c.stroke(new Path2D('M25 105 Q76 145 127 105 M34 39 Q76 14 118 39 M76 139 L76 170'));
    c.setLineDash([]);
    c.font = '900 98px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#181d54';
    c.fillText('?', 76, 116);
    c.fillStyle = '#fff1b8';
    c.fillText('?', 76, 111);
    texture.refresh();
  }
}
