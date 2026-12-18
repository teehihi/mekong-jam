import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, buttonFeedback, setSfxVolume, unlockSound } from '../src/audio.ts';

test('Nút phát một tiếng pop, không phát trên canvas, nút khóa hoặc khi tắt âm', async t => {
  const played = [], cues = [];
  const embedded = Object.fromEntries(
    ['entry', 'startingSound', 'launch', 'wake', 'blocked', 'dock', 'match', 'won', 'festival', 'festival-replay', 'lost', 'achievement-unlock', 'boat-unlock']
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
    async decodeAudioData(data) { return { name: new TextDecoder().decode(data), duration: 3.76 }; }
    createGain() {
      return { connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } };
    }
    createBufferSource() {
      return {
        connect(gain) { return gain; },
        disconnect() {},
        start(when, offset, length) {
          played.push(this.buffer.name);
          cues.push({ when, offset, length });
          this.onended();
        },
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
  buttonFeedback(event({}));
  buttonFeedback(event(new Button(true)));
  buttonFeedback(event(new Button(), false));
  await new Promise(setImmediate);
  assert.deepEqual(played, []);
  buttonFeedback(click);
  buttonFeedback(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry']);
  setSfxVolume(0, click);
  buttonFeedback(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry']);
  setSfxVolume(100, click);
  buttonFeedback(click);
  await new Promise(setImmediate);
  assert.deepEqual(played, ['entry', 'entry']);

  await t.test('Khung đầu chậm 210 ms vẫn khớp bản nhạc chơi lại, không cắt đuôi', async sub => {
    let now = 1200;
    sub.mock.method(performance, 'now', () => now);
    play('festivalReplay');
    now += 210;
    await new Promise(setImmediate);
    assert.equal(played.at(-1), 'festival-replay');
    const { offset, length } = cues.at(-1);
    assert.equal(offset, .21);
    assert.equal(length, undefined);
  });
});
