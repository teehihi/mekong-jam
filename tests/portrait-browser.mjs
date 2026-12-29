import { currentBoard } from './replay-board.mjs';
// Chạy trên bản web đã build. Home phải sạch ngay cả khi vòng vẽ Phaser đang ngủ.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
import { solve } from '../src/solver.ts';
import { achievementCoins, readAchievementProgress } from '../src/achievements.ts';
const goldValue = data => (data.levelAwards ? Object.values(data.levelAwards).reduce((sum, amount) => sum + amount, 0) : data.completed.length * 60) + achievementCoins(readAchievementProgress(data.achievements));
const formatGold = n => new Intl.NumberFormat('vi-VN').format(n);

const output = process.env.MJ_OUTPUT || 'tests/output/portrait';
mkdirSync(output, { recursive: true });
const level = n => JSON.parse(readFileSync('levels/0' + n + '.json', 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 4189, open: false } });

async function run(name, width, height, { saved = false, touch = false, reduce = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch,
    deviceScaleFactor: reduce ? 1 : 2, reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.setDefaultTimeout(18000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  const find = selector => page.locator(selector);
  const press = locator => touch ? locator.tap() : locator.click();
  const button = selector => press(find(selector));
  const wait = selector => find(selector).waitFor();
  const screen = title => page.screenshot({ path: output + '/' + name + '-' + title + '.png' });
  const stats = () => page.evaluate(() => JSON.parse(localStorage.getItem('mekong-jam.home.v1')));
  const select = n => press(page.getByRole('button', { name: new RegExp('^Màn ' + n + ' ·') }));
  const song = file => page.waitForFunction(file => {
    const player = document.querySelector('#background-music');
    return player.src.endsWith('/' + file + '.mp3') && !player.paused && player.currentTime > .03;
  }, file);

  async function opening() {
    if (touch && !reduce) await page.evaluate(() => {
      document.documentElement.style.setProperty('--cut-top', '59px');
      document.documentElement.style.setProperty('--cut-bottom', '34px');
    });
    await page.mouse.click(width / 2, 94);
    await wait('#play');
  }

  let boardBox, backdrop;
  async function launch(n, indices) {
    await find('#level-name').filter({ hasText: 'Màn ' + n }).waitFor();
    await song('gameplay');
    const r = await find('#game canvas').boundingBox();
    boardBox = r;
    backdrop = await find('#app').evaluate(app => {
      const { x, y, width, height } = app.getBoundingClientRect();
      const css = getComputedStyle(app, '::before');
      const [top, right, bottom, left] = ['top', 'right', 'bottom', 'left'].map(k => parseFloat(css[k]));
      return { x: x + left, y: y + top, width: width - left - right, height: height - top - bottom };
    });
    const board = await currentBoard(page, level(n));
    indices ??= solve(board).path;
    for (const i of indices) {
      const p = point(board, i);
      const x = r.x + p.x * r.width / GAME_W, y = r.y + p.y * r.height / GAME_H;
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await page.waitForTimeout(77);
    }
  }

  async function result(won = true) {
    await wait('#finale[open][data-result=' + (won ? 'win' : 'loss') + '][data-ready=true]');
    const box = s => find(s).boundingBox();
    const frame = await box('#app'), safe = await box('.finish-safe'), scene = await box('.finish-scenery');
    for (const key of ['x', 'y', 'width', 'height']) {
      assert.ok(Math.abs(frame[key] - safe[key]) < 1, name + ' · ' + key);
      assert.ok(Math.abs(backdrop[key] - scene[key]) < 1, name + ' · nền · ' + key);
      if (!touch) assert.ok(Math.abs(boardBox[key] - scene[key]) < 1.1, name + ' · canvas · ' + key);
    }
    assert.ok(scene.width <= frame.width + 1 && scene.height > scene.width);
    assert.equal(await find('#finish-level').isHidden(), won);
    if (won) {
      const coin = await box('.finish-coin svg');
      if (coin) assert.ok(Math.abs(coin.width - coin.height) < .5);
      const logo = await box('#brand-reveal');
      assert.ok(Math.abs(logo.width / logo.height - 1.5) < .005);
    }
    for (const id of ['#finish-home', '#finish-primary']) {
      assert.ok(await find(id).isEnabled());
      const btn = await box(id);
      assert.ok(btn.y >= frame.y && btn.y + btn.height <= frame.y + frame.height && btn.height >= 44);
    }
    assert.ok(await find('#background-music').evaluate(m => m.paused));
    return [safe.width, safe.height];
  }

  async function home(amount) {
    await button('#finish-home');
    await wait('#play');
    await song('harbour');
    assert.equal(await find('dialog[open]').count(), 0);
    assert.equal(await find('#mascot .hull').count(), 1);
    assert.ok(await find('#hud').isHidden() && await find('#game canvas').isHidden());
    const current = await stats();
    assert.equal(Object.values(current.levelAwards ?? (saved ? { legacy: 300 } : {})).reduce((a, b) => a + b, 0), amount);
    assert.equal(await find('#home-coins').textContent(), formatGold(goldValue(current)));
    const clean = await page.evaluate(() => [...document.querySelectorAll('#game canvas, #finale canvas')].map(c => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return false;
      return true;
    }));
    assert.deepEqual(clean, [true, true, true]);
    await find('#play').click({ trial: true });
  }

  try {
    await page.addInitScript(() => {
      window.cues = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (Math.abs(this.buffer?.duration - 3.76) < .04) {
          const [, offset = 0, length] = args;
          const duration = this.buffer.duration;
          const cutoff = length === undefined ? undefined : Math.round(1000 * (offset + length));
          window.cues.push([this.buffer.numberOfChannels, cutoff, performance.now() - offset * 1000, duration]);
        }
        return start.apply(this, args);
      };
    });
    if (saved) await page.addInitScript(() => {
      localStorage.setItem('mekong-jam.home.v1', JSON.stringify({ completed: [1, 2, 3, 4, 5], wins: 5, hearts: 5 }));
    });
    await page.goto(server.resolvedUrls.local[0]);
    await opening();
    await page.evaluate(() => {
      const goal = document.querySelector('#goal'), reward = document.querySelector('#reward-number');
      new MutationObserver(() => {
        if (/^(\d+)\/\1 bộ$/.test(goal.textContent)) window.landed ??= performance.now();
      }).observe(goal, { childList: true });
      new MutationObserver(() => {
        const awards = JSON.parse(localStorage.getItem('mekong-jam.home.v1') || '{}').levelAwards;
        if (awards?.[1] && reward.textContent === '+' + awards[1]) window.paid ??= performance.now();
      }).observe(reward, { childList: true });
    });
    await button('#play');
    await launch(1);
    const frame = await result();
    await screen('Victory');
    assert.equal(await find('#finish-reward').isHidden(), saved);
    if (!saved) assert.equal(await find('#reward-number').textContent(), '+' + (await stats()).levelAwards[1]);
    const { elapsed, cueStart, cues, cueDuration } = await page.evaluate(() => ({
      elapsed: Math.round(window.paid - window.landed),
      cueStart: Math.round(window.cues[0]?.[2] - window.landed),
      cueDuration: window.cues[0]?.[3],
      cues: window.cues.map(([channels, cutoff]) => [channels, cutoff]),
    }));
    assert.deepEqual(cues, reduce ? [] : [[1, undefined]]);
    if (!reduce) assert.ok(Math.abs(cueDuration - 3.76) < .04);
    if (!saved && !reduce) assert.ok(elapsed >= 3000 && elapsed < 4000, 'Cập bến đến đủ xu ' + elapsed + ' ms');
    const firstAward = saved ? 0 : (await stats()).levelAwards[1];
    await home(saved ? 300 : firstAward);
    await screen('Home');
    await button('#home-settings');
    await button('#close');
    await button('#play');
    if (saved) {
      await launch(2);
      await result();
      assert.ok(await find('#finish-reward').isHidden());
      await screen('Replay');
      await home(300);
      await screen('Replay-Home');
      await button('#play');
      await launch(3, [solve(level(3)).path[0]]);
      await find('#dock-count').filter({ hasText: 'Bến 1/5' }).waitFor();
      await button('#play-settings');
      await press(page.getByRole('button', { name: 'Chọn màn', exact: true }));
      await select(5);
      await launch(5, [30, 23, 16, 9, 2]);
      await result(false);
      await home(300);
      assert.equal((await stats()).hearts, 4);
      await screen('Defeat-Home');
    } else if (reduce) {
      await launch(2, [solve(level(2)).path[0]]);
    } else {
      await launch(2);
      await button('#finish-skip:enabled');
      await result();
      await home(firstAward + (await stats()).levelAwards[2]);
      await button('#play');
      await launch(3);
      await wait('#finale[open][data-ready=false]');
      await page.reload();
      await opening();
      assert.equal(await find('#home-coins').textContent(), formatGold(goldValue(await stats())));
      assert.deepEqual((await stats()).completed, [1, 2, 3]);
      assert.equal((await stats()).wins, 3);
    }
    console.log('OK', name, { width, height, frame, backdrop, cueStart: reduce ? 'quiet' : cueStart,
      paidMs: saved ? 'replay' : elapsed, saved, reduce });
    assert.deepEqual(errors, []);
  } catch (error) {
    await screen('error');
    throw error;
  } finally {
    await page.close();
  }
}

try {
  await run('Desktop', 1024, 560, { saved: true });
  await run('Phone', 393, 852, { touch: true });
  await run('Wide', 1440, 900);
  await run('Compact', 320, 568, { touch: true, reduce: true });
} finally {
  await browser.close();
  server.httpServer.close();
}
