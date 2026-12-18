import test from 'node:test';
import assert from 'node:assert/strict';
import { duckMusic, selectMusic, syncMusic, setMusicVolume, setSfxVolume, unlockSound } from '../src/audio.ts';

test('Sảnh và màn chơi dùng chung một trình phát, chờ tương tác và không ngắt nhạc khi chơi lại', t => {
  const calls = [];
  const player = {
    paused: true, src: '',
    pause() { this.paused = true; },
    play() { this.paused = false; calls.push(this.src); return Promise.resolve(); },
  };
  const assets = { 'music/harbour.mp3': 'home', 'music/gameplay.mp3': 'board' };
  Object.assign(globalThis, {
    window: {},
    document: {
      hidden: false,
      querySelector: id => id === '#background-music' ? player : null,
      getElementById: () => ({ textContent: JSON.stringify(assets) }),
    },
  });
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  selectMusic('harbour');
  unlockSound({ isTrusted: false });
  assert.deepEqual(calls, []);
  const tap = { isTrusted: true };
  unlockSound(tap);
  selectMusic('gameplay');
  selectMusic('gameplay');
  assert.deepEqual(calls, ['home', 'board']);
  setSfxVolume(0, tap);
  assert.equal(player.paused, false);
  setSfxVolume(100, tap);
  setMusicVolume(0, tap);
  assert.equal(player.paused, true);
  setMusicVolume(100, tap);
  assert.equal(player.paused, false);
  duckMusic(.5);
  assert.equal(player.volume, .25);
  duckMusic(1);
  assert.equal(player.paused, true);
  unlockSound(tap);
  assert.equal(player.paused, true);
  selectMusic('gameplay');
  assert.equal(player.volume, 1);
  assert.equal(player.paused, false);
  document.hidden = true;
  syncMusic();
  assert.equal(player.paused, true);
  document.hidden = false;
  selectMusic('harbour');
  assert.equal(player.src, 'home');
  assert.equal(player.paused, false);
});
