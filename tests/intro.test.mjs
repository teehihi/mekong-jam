import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Giữ loading tới khi atlas Hành trình giải mã xong', async () => {
  let finishAtlas;
  const pendingAtlas = new Promise(resolve => { finishAtlas = resolve; });
  const nodes = new Map();
  for (const id of ['app', 'hero', 'brand-art', 'dawn', 'loading-art', 'journey-atlas', 'load-percent', 'loading', 'mascot']) {
    nodes.set(id, {
      hidden: false,
      decode: () => id === 'journey-atlas' ? pendingAtlas : Promise.resolve(),
      style: { setProperty() {} },
      addEventListener() {},
    });
  }
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  globalThis.document = {
    getElementById: id => nodes.get(id),
    querySelector: () => ({ setAttribute() {} }),
  };
  try {
    const { artReady } = await import('../src/intro.ts');
    const ready = artReady();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(nodes.get('loading').hidden, false);
    assert.notEqual(nodes.get('load-percent').textContent, '100%');
    finishAtlas();
    await ready;
    assert.equal(nodes.get('loading').hidden, true);
    assert.equal(nodes.get('load-percent').textContent, '100%');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});
