import Phaser from 'phaser';
import { GAME_H, GAME_W } from './layout.ts';
import { RiverScene } from './scene.ts';
import { levels } from './levels.ts';
import { getOnlineLevels } from './level-feed.ts';
import './style.css';
import './harbour.css';
import './home-dock.css';
import './harbour-life.css';
import './journey.css';
import './finale.css';
import './progression-theme.css';
import './settings.css';
import './boosters.css';
import { opening, showProblem } from './intro.ts';
import { buttonFeedback, resetSounds, syncMusic, unlockSound } from './audio.ts';

// iOS cần một thao tác thật. Chạm Chơi cũng có thể mở khóa âm thanh.
for (const event of ['pointerdown', 'touchend', 'keydown', 'click']) {
  window.addEventListener(event, unlockSound, { passive: true, capture: true });
}

// Âm và rung chung cho nút chính, nút động và kích hoạt qua bàn phím.
document.addEventListener('click', buttonFeedback);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetSounds();
  syncMusic();
});

// Các màn bổ sung tải từ Studio; game vẫn có sẵn 40 màn kèm sẵn.
const LEVEL_FEED_URL = import.meta.env.VITE_LEVEL_FEED_URL ?? 'https://mekong-jam-level-studio.vercel.app/levels.json';

async function launch() {
  const [, online] = await Promise.all([
    opening(), getOnlineLevels(LEVEL_FEED_URL, levels),
  ]);
  // Chốt danh sách trước khi Phaser nạp tile và trước khi mở Hành trình.
  levels.push(...online);

  new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'game',
    width: GAME_W,
    height: GAME_H,
    transparent: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    input: { activePointers: 2 },
    scene: RiverScene,
    banner: false,
  });
}

void launch().catch(showProblem);
