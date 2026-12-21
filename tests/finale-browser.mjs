import { currentBoard, fifthMove } from './replay-board.mjs';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { GAME_W, GAME_H, point } from '../src/layout.ts';
import { solve } from '../src/solver.ts';
import { achievementCoins, readAchievementProgress } from '../src/achievements.ts';
const goldValue = data => Object.values(data.levelAwards ?? {}).reduce((sum, amount) => sum + amount, 0) + achievementCoins(readAchievementProgress(data.achievements));
const formatGold = n => new Intl.NumberFormat('vi-VN').format(n);

const build = pathToFileURL(process.cwd() + '/offline/Mekong-Jam-Play.html').href;
const load = n => JSON.parse(readFileSync('levels/0' + n + '.json', 'utf8'));
const first = load(1), last = load(5);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
const output = process.env.MJ_OUTPUT || 'tests/output';
mkdirSync(output, { recursive: true });

async function play(viewport, reduced) {
  const page = await browser.newPage({
    viewport, isMobile: true, hasTouch: true, deviceScaleFactor: reduced ? 1 : 3,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  try {
    page.setDefaultTimeout(16000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.context().setOffline(true);
    await page.addInitScript(() => {
      window.sounds = [];
      window.musicRamps = [];
      const ramp = AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime = function (value, when, rate) {
        window.musicRamps.push(value);
        return ramp.call(this, value, when, rate);
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.sounds.push(this.buffer?.duration);
        return start.apply(this, args);
      };
    });
    const go = selector => page.locator(selector).tap();
    const waitFor = selector => page.locator(selector).waitFor();
    const ready = result => waitFor('#finale[open][data-result=' + result + '][data-ready=true]');
    const snapshot = name => page.screenshot({ path: output + '/' + name + '.png' });
    const wallet = () => page.evaluate(() => JSON.parse(localStorage.getItem('mekong-jam.home.v1')));
    async function choose(n) {
      await go('#choose');
      await page.getByRole('button', { name: new RegExp('^Màn ' + n + ' ·') }).tap();
      await waitFor('#hud:not([hidden])');
    }
    async function tapRun(level, indices) {
      const r = await page.locator('#game canvas').boundingBox();
      for (const index of indices) {
        const p = point(level, index);
        await page.touchscreen.tap(r.x + p.x * r.width / GAME_W, r.y + p.y * r.height / GAME_H);
        await page.waitForTimeout(73);
      }
    }
    const safe = reduced ? [0, 0] : [59, 34];
    async function checkSafeArea() {
      assert.ok(await page.locator('#finish-level').isHidden());
      for (const id of ['#finish-home', '#finish-primary', '.finish-ribbon']) {
        const box = await page.locator(id).boundingBox();
        assert.ok(box.y >= safe[0] && box.y + box.height <= viewport.height - safe[1], id + ' safe area');
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, id + ' horizontal clearance');
        if (id === '#finish-home' || id === '#finish-primary') assert.ok(box.height >= 44);
      }
    }
    async function open() {
      await page.evaluate(([top, bottom]) => {
        document.documentElement.style.setProperty('--cut-top', top + 'px');
        document.documentElement.style.setProperty('--cut-bottom', bottom + 'px');
      }, safe);
      await page.mouse.click(150, 108);
      await waitFor('#play');
    }
    await page.goto(build);
    await open();
    if (reduced) {
      await go('#home-settings');
      await page.getByRole('switch', { name: 'Âm thanh' }).tap();
      await go('#close');
      await page.evaluate(() => { window.sounds.length = 0; });
    } else {
      await page.waitForTimeout(465);
      await snapshot('Mekong-Jam-Home');
    }
    await go('#play');
    const winning = solve(first).path;
    await tapRun(first, [winning[0], ...winning, winning.at(-1)]);
    await ready('win');
    await checkSafeArea();
    assert.equal((await wallet()).wins, 1);
    assert.deepEqual((await wallet()).completed, [1]);
    assert.equal(await page.locator('#reward-number').textContent(), '+' + (await wallet()).levelAwards[1]);
    const sounds = await page.evaluate(() => window.sounds);
    if (reduced) {
      assert.deepEqual(sounds, []);
      assert.ok(await page.locator('#finish-skip').isHidden());
      await snapshot('compact');
    } else {
      assert.equal(sounds.filter(length => Math.abs(length - 3.76) < .03).length, 1);
      const ramps = await page.evaluate(() => window.musicRamps);
      assert.ok(ramps.some(gain => gain > 0 && gain < 1));
      assert.equal(ramps.at(-1), 0);
      await snapshot('Mekong-Jam-Victory');
    }
    assert.ok(await page.locator('#background-music').evaluate(media => media.paused));
    await go('#finish-home');
    await waitFor('#play');
    const firstProfile = await wallet();
    assert.equal(await page.locator('#home-coins').textContent(), formatGold(goldValue(firstProfile)));
    assert.equal(await page.locator('#mascot .hull').count(), 1);
    // Fixture thua màn cuối: mở tạm các bến tiếp theo, không bỏ khóa ở bản người chơi.
    await page.evaluate(p => localStorage.setItem('mekong-jam.home.v1',
      JSON.stringify({ ...p, completed: [1, 2, 3, 4] })), firstProfile);
    await page.reload();
    await open();
    await choose(5);
    const prefix = [30, 23, 16, 9];
    await tapRun(last, [...prefix, 22, 2]);
    await page.waitForFunction(() => document.querySelector('#goal').textContent === '1/8 bộ' &&
      document.querySelector('#dock-count').textContent === 'Bến 3/5');
    assert.ok(await page.locator('#finale').isHidden());
    await go('#play-settings');
    await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
    const retry = await currentBoard(page, last);
    await tapRun(retry, fifthMove(retry));
    await ready('loss');
    await checkSafeArea();
    assert.deepEqual([(await wallet()).losses, (await wallet()).hearts], [1, 4]);
    assert.ok(await page.locator('#festival-fx').isHidden());
    if (!reduced) await snapshot('Mekong-Jam-Defeat');
    await go('#finish-home');
    await waitFor('#play');
    assert.equal(await page.locator('#mascot .hull').count(), 1);
    await go('#mascot');
    assert.ok(await page.locator('#mascot.sulking').count());
    assert.equal(await page.locator('#home-hearts').textContent(), '4');
    if (!reduced) {
      await page.evaluate(p => localStorage.setItem('mekong-jam.home.v1', JSON.stringify(p)), firstProfile);
      await page.reload();
      await open();
      await choose(2);
      await tapRun(load(2), solve(load(2)).path);
      await waitFor('#finale[open][data-ready=false]');
      await page.reload();
      await open();
      assert.equal(await page.locator('#home-coins').textContent(), formatGold(goldValue(await wallet())));
      assert.equal((await wallet()).wins, 2);
      assert.deepEqual((await wallet()).completed, [1, 2]);
    }
    assert.deepEqual(errors, []);
    console.log('OK ·', viewport, 'insets', safe, { muted: reduced, reduced, burst: true, home: true });
  } finally {
    await page.close();
  }
}

try {
  await play({ width: 393, height: 852 }, false);
  await play({ width: 320, height: 568 }, true);
} finally {
  await browser.close();
}
