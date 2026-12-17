import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playButtonPop, toggleSound, unlockSound } from '../src/audio.ts';

test('Nút phát một tiếng pop, không phát trên canvas, nút khóa hoặc khi tắt âm', async t => {
  const played = [];
  const embedded = Object.fromEntries(
    ['entry', 'startingSound', 'launch', 'wake', 'blocked', 'dock', 'match', 'won', 'festival', 'lost']
      .map(name => ['sfx/' + name + '.mp3', 'data:audio/mpeg;base64,' + btoa(name)]),
  );
  class Button {
    constructor(disabled = false) { this.disabled = disabled; }
    matches() { return this.disabled; }
  }
  class Audio {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    resume() { this.state = 'running'; return Promise.resolve(); }
    async decodeAudioData(data) { return new TextDecoder().decode(data); }
    createGain() { return { connect() {}, disconnect() {}, gain: {} }; }
    createBufferSource() {
      return {
        connect(gain) { return gain; },
        disconnect() {},
        start() { played.push(this.buffer); this.onended(); },
      };
    }
  }
  t.mock.method(globalThis, 'fetch', async url => {
    const content = atob(url.split(',')[1]);
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(content).buffer };
  });
  Object.assign(globalThis, {
    window: { AudioContext: Audio },
    AudioContext: Audio,
    HTMLButtonElement: Button,
    document: { getElementById: () => ({ textContent: JSON.stringify(embedded) }) },
  });
  t.after(() => {
    for (const key of ['window', 'AudioContext', 'HTMLButtonElement', 'document']) delete globalThis[key];
  });
  const event = (node, isTrusted = true) => ({ isTrusted, composedPath: () => [{}, node] });
  const click = event(new Button());
  unlockSound(click);
  playButtonPop(event({}));
  playButtonPop(event(new Button(true)));
  playButtonPop(event(new Button(), false));
  await new Promise(setImmediate);
  assert.deepEqual(played, []);
  playButtonPop(click);
  playButtonPop(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry']);
  toggleSound(click);
  playButtonPop(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry']);
  toggleSound(click);
  playButtonPop(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry', 'entry']);
});
