import Phaser from 'phaser';
import { GAME_H, GAME_W } from './layout.ts';
import { RiverScene } from './scene.ts';
import './style.css';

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
