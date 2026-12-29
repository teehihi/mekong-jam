import type Phaser from 'phaser';

export const nightMarket = (id: number) => id >= 21 && id <= 23;

// Vẽ một lần cho mỗi màu, dùng chung cho cả dây đèn.
function lantern(scene: Phaser.Scene, gold: boolean) {
  const key = gold ? 'amber-light' : 'coral-light';
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 160, 160)!;
  const g = texture.context;
  g.translate(80,80);
  const halo = g.createRadialGradient(0,0,12,0,0,78);
  halo.addColorStop(0,'#ffcf58bb');
  halo.addColorStop(1,'#ff813000');
  g.fillStyle=halo;
  g.fillRect(-80,-80,160,160);
  g.fillStyle='#642040';
  g.fillRect(-2,-39,4,21);
  g.fillStyle='#ffb634';
  g.fillRect(-2,21,4,19);
  g.fillRect(-4,34,8,10);
  const glow=g.createRadialGradient(-4,3,2,0,0,26);
  glow.addColorStop(0,'#fffac2');
  glow.addColorStop(.62,gold?'#ffbc31':'#ff6343');
  glow.addColorStop(1,gold?'#d55518':'#bc174d');
  for(const width of [23,15,6]){
    g.beginPath();
    g.ellipse(0,0,width,24,0,0,Math.PI*2);
    g.fillStyle=glow;
    g.fill();
    g.strokeStyle=width===23?'#862248':'#ffe49099';
    g.lineWidth=width===23?3:1.5;
    g.stroke();
  }
  for(const y of [-26,21]){
    g.fillStyle='#74213a';
    g.fillRect(-10,y,20,6);
    g.fillStyle='#ffdb6b';
    g.fillRect(-8,y+1,16,2);
  }
  texture.refresh();
  return key;
}

export function lightMarket(scene: Phaser.Scene, still: boolean) {
  fireflies(scene, still);
  const wire=scene.add.graphics().setDepth(6);
  wire.lineStyle(4,0x461c45);
  wire.beginPath();
  for(let x=0;x<=720;x+=6){
    const y=66+46*Math.sin(Math.PI*x/720);
    if(x) wire.lineTo(x,y); else wire.moveTo(x,y);
  }
  wire.strokePath();
  for(let i=0;i<9;i++){
    const x=32+i*82, y=66+46*Math.sin(Math.PI*x/720);
    const lamp=scene.add.image(x,y,lantern(scene,i%2===1)).setDepth(6).setOrigin(.5,41/160);
    if(!still) scene.tweens.add({targets:lamp,angle:{from:-7,to:7},duration:1450+i*47,
      delay:i*117,ease:'Sine.inOut',yoyo:true,repeat:-1});
    for(let j=0;j<6;j++){
      const glint=scene.add.ellipse(x+9*Math.sin(i+j*4),202+j*25+i%3*13,
        13+8*Math.cos(j),3,0xffda89,.46-j*.055).setDepth(2);
      if(!still) scene.tweens.add({targets:glint,x:glint.x+10,alpha:.06,
        duration:720+((i*57+j*117)%600),ease:'Sine.inOut',yoyo:true,repeat:-1});
    }
  }
}

// Giữ nguyên alpha ở mép cồn và các khoảng nước giữa bờ.
export function shadeBanks(g: CanvasRenderingContext2D) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const shade = g.createLinearGradient(0,130,0,950);
  shade.addColorStop(0,'#80345078');
  shade.addColorStop(.25,'#11336399');
  shade.addColorStop(1,'#0e2858ba');
  g.fillStyle = shade;
  g.fillRect(0,0,720,1280);
  for (let i=0; i<9; i++) {
    const x = 32+i*82;
    const glow = g.createRadialGradient(x,154,4,x,154,98);
    glow.addColorStop(0,'#ffb038bb');
    glow.addColorStop(1,'#ff9a1700');
    g.fillStyle = glow;
    g.fillRect(x-98,56,196,196);
  }
  g.restore();
}

export function fireflies(scene: Phaser.Scene, still: boolean) {
  const key = 'firefly';
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key,48,48)!;
    const g = texture.context;
    const light = g.createRadialGradient(24,24,1,24,24,24);
    light.addColorStop(0,'#fffcc9');
    light.addColorStop(.10,'#ffef6c');
    light.addColorStop(.18,'#ffe15f80');
    light.addColorStop(1,'#ffca3200');
    g.fillStyle = light;
    g.fillRect(0,0,48,48);
    texture.refresh();
  }
  for(let i=0;i<26;i++){
    const edge = 18+(i*43)%70;
    const dot = scene.add.image(i%2 ? edge : 720-edge,240+(i*139)%668,key)
      .setScale(.55+(i%4)*.16).setDepth(6).setAlpha(.8);
    if(!still) scene.tweens.add({targets:dot,alpha:.09,y:dot.y-24,x:dot.x+10,
      ease:'Sine.inOut',duration:1250+i*53,yoyo:true,repeat:-1,delay:(i*419)%1700});
  }
}
