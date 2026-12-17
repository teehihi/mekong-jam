import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Phaser phát hành sẵn bản bỏ Matter. Game chỉ dùng bộ vẽ Canvas 2D.
  resolve: {
    alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser-arcade-physics.min.js' }],
  },
});
