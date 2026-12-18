import test from 'node:test';
import assert from 'node:assert/strict';
import { duckMusic, play, resetSounds, selectMusic, syncMusic, toggleMusic, toggleSound, unlockSound } from '../src/audio.ts';

test('iOS: pop và tắt hiệu ứng không ngắt nhạc nền chung đường phát', () => {
  const calls = [];
  const plugin = Object.fromEntries(['warm', 'play', 'stopAll', 'setMusic'].map(key =>
    [key, options => { calls.push([key, options]); return Promise.resolve(); }]));
  globalThis.window = {
    Capacitor: {
      getPlatform: () => 'ios', isPluginAvailable: name => name === 'MekongSfx',
      Plugins: { MekongSfx: plugin },
    },
  };
  globalThis.document = { hidden: false };
  const tap = { isTrusted: true };
  selectMusic('harbour');
  unlockSound(tap);
  const start = calls.length;
  play('button');
  play('tap');
  resetSounds();
  toggleSound(tap);
  assert.deepEqual(calls.slice(start).map(([key]) => key), ['play', 'play', 'stopAll', 'stopAll']);
  assert.deepEqual(calls.filter(([key]) => key === 'setMusic').at(-1)[1],
    { name: 'harbour', playing: true, volume: 1 });
  toggleMusic(tap);
  assert.equal(calls.at(-1)[1].playing, false);
  toggleMusic(tap);
  assert.equal(calls.at(-1)[1].playing, true);
  selectMusic('gameplay');
  duckMusic(.5);
  assert.deepEqual(calls.at(-1)[1], { name: 'gameplay', playing: true, volume: .25 });
  document.hidden = true;
  syncMusic();
  assert.equal(calls.at(-1)[1].playing, false);
});
