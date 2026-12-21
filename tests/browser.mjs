import { currentBoard, fifthMove } from './replay-board.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { pathToFileURL } from 'node:url';
import { GAME_H, GAME_W, point } from '../src/layout.ts';
import { collect, start } from '../src/rules.ts';
import { solve } from '../src/solver.ts';
import { achievementCoins, readAchievementProgress } from '../src/achievements.ts';
const goldValue = data => Object.values(data.levelAwards ?? {}).reduce((sum, amount) => sum + amount, 0) + achievementCoins(readAchievementProgress(data.achievements));
const formatGold = n => new Intl.NumberFormat('vi-VN').format(n);
import { TIMING } from '../src/timing.ts';

const output = process.env.MJ_OUTPUT || 'tests/output';
const dist = process.env.MJ_DIST || 'dist';
const levels = readdirSync('levels').filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync('levels/' + f, 'utf8'))).sort((a, b) => a.id - b.id);
if (!existsSync(dist + '/index.html')) throw Error('Chạy npm run build trước');
mkdirSync(output, { recursive: true });
const offline = process.argv.includes('--offline');
const server = offline ? null : await preview({
  build: { outDir: dist },
  preview: { host: '127.0.0.1', port: 4186, open: false },
});
const url = offline ? pathToFileURL('offline/Mekong-Jam-Play.html').href : server.resolvedUrls.local[0];
const executablePath = process.env.CHROMIUM_PATH ||
  (existsSync('/usr/lib/chromium/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];

async function playOnPhone() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  await page.route('https://mekong-jam-level-studio.vercel.app/levels.json', route =>
    route.fulfill({ json: { version: 1, levels: [] } }));
  if (offline) await page.context().setOffline(true);
  page.on('request', request => {
    const href = request.url();
    if (href !== 'https://mekong-jam-level-studio.vercel.app/levels.json' && href.startsWith('http') && (offline || !href.startsWith(url))) errors.push(href);
  });
  page.setDefaultTimeout(12500);
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on('requestfailed', request => errors.push(request.url()));
  const shot = name => page.screenshot({ path: output + '/' + name + '.png' });
  const tap = selector => page.locator(selector).tap();
  const waitText = (selector, value) =>
    page.locator(selector).filter({ hasText: value }).waitFor({ state: 'visible' });
  const ready = status => page.locator('#finale[open][data-result="' + status + '"][data-ready=true]').waitFor();
  async function profile() {
    const current = await page.evaluate(() => JSON.parse(localStorage.getItem('mekong-jam.home.v1')));
    return { ...current, coins: goldValue(current) };
  }

  async function pick(level, index) {
    const box = await page.locator('#game canvas').boundingBox();
    const p = point(level, index);
    await page.touchscreen.tap(box.x + p.x * box.width / GAME_W, box.y + p.y * box.height / GAME_H);
  }

  async function choose(id) {
    await page.getByRole('button', { name: new RegExp('^Màn ' + id + ' ·') }).tap();
    await waitText('#level-name', 'Màn ' + id);
    await waitText('#dock-count', 'Bến 0/');
  }

  async function sequence(level, moves) {
    let state = start(level);
    const total = Object.keys(state.boats).length;
    for (const index of moves) {
      const move = collect(level, state, index);
      assert.ok(move.accepted);
      state = move.next;
      await pick(level, index);
      await waitText('#dock-count', `Bến ${state.dock.length}/${level.dockCapacity}`);
      const matched = total - Object.keys(state.boats).length - state.dock.length;
      await waitText('#goal', `${matched / 3}/${total / 3} bộ`);
    }
    return state.status;
  }

  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#play').waitFor();
    await shot('home');
    await tap('#home-settings');
    const sound = page.getByRole('slider', { name: 'Hiệu ứng âm thanh', exact: true });
    const music = page.getByRole('slider', { name: 'Nhạc nền', exact: true });
    const originalMusic = await music.inputValue();
    await sound.fill('0');
    assert.equal(await sound.inputValue(), '0');
    assert.equal(await music.inputValue(), originalMusic);
    await music.fill('200');
    assert.equal(await music.getAttribute('aria-valuetext'), '200%');
    await sound.fill('100');
    await music.fill('100');
    await tap('#close');
    await tap('#help');
    await waitText('#title', 'Cách chơi');
    await tap('#close');
    await tap('#choose');
    assert.equal(await page.locator('.journey-stop').count(), levels.length);
    await shot('picker');
    await tap('#close');
    await tap('#play');
    await waitText('#level-name', 'Màn 1');
    await pick(levels[0], 6);
    await pick(levels[0], 6);
    await page.waitForTimeout(340);
    await waitText('#dock-count', 'Bến 1/5');
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
    await waitText('#dock-count', 'Bến 0/5');
    const replay = await currentBoard(page, levels[0]);
    await sequence(replay, solve(replay).path.slice(0, 3));
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
    await page.waitForTimeout(700);
    await waitText('#goal', '0/2 bộ');
    await waitText('#dock-count', 'Bến 0/5');
    // Xoá chuyến còn đang chạy ở ván chưa kết thúc. Không để lịch hẹn cũ lọt sang ván mới.
    for (const i of solve(await currentBoard(page, levels[0])).path.slice(0,2)) await pick(levels[0], i);
    await tap('#play-settings');
    await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
    await page.waitForTimeout(TIMING.result + 525);
    await waitText('#dock-count', 'Bến 0/5');
    assert.equal(await page.locator('#modal').isVisible(), false);
    console.log('OK · âm thanh, trợ giúp, chọn màn, double tap và reset giữa chuyến');

    for (const [i, level] of levels.entries()) {
      if (i > 0) await tap('#finish-primary');
      await waitText('#level-name', 'Màn ' + level.id);
      await page.waitForTimeout(220);
      await shot('level-' + level.id);
      if (level.id === 2) {
        await pick(level, 6);
        assert.equal(await page.locator('#hint').count(), 0);
        await waitText('#dock-count', 'Bến 0/5');
        await shot('blocked');
      }
      if (level.id === 6) {
        await pick(level, 7);
        await page.waitForTimeout(600);
        await waitText('#dock-count', 'Bến 0/5');
        await pick(level, 6);
        await page.waitForTimeout(95);
        await shot('tear');
        await waitText('#dock-count', 'Bến 1/5');
        await shot('revealed');
        await pick(level, 7);
        await waitText('#dock-count', 'Bến 2/5');
        await tap('#play-settings');
        await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
        await page.locator('#cover-hint').waitFor();
        await waitText('#dock-count', 'Bến 0/5');
      }
      const board = await currentBoard(page, level);
      const { path } = solve(board);
      assert.equal(await sequence(board, path), 'won');
      assert.ok(await page.locator('#hud').evaluate(el => el.inert));
      await page.locator('#finale[open]').waitFor();
      assert.ok(await page.locator('#finish-primary').isDisabled());
      assert.equal((await profile()).completed.length, i + 1);
      if (i % 2) await tap('#finish-skip');
      await ready('win');
      assert.equal(await page.locator('#reward-number').textContent(), '+' + (await profile()).levelAwards[level.id]);
      assert.equal(await page.locator('#finish-primary span').textContent(),
        i === levels.length - 1 ? 'HÀNH TRÌNH' : 'NEXT LEVEL');
      assert.equal(await page.locator('#play-coins').textContent(), formatGold((await profile()).coins));
      assert.deepEqual((await profile()).completed, levels.slice(0, i + 1).map(l => l.id));
      assert.equal((await profile()).wins, i + 1);
      assert.ok((await profile()).coins >= 50 * (i + 1));
      console.log('OK · cảm ứng màn', level.id, path.length, 'lượt, xu', (await profile()).coins);
    }
    await shot('won');
    await tap('#finish-primary');
    await waitText('#title', 'Hành trình');
    assert.equal(await page.locator('.journey-stop[data-state=done]').count(), levels.length);
    await choose(5);
    const last = await currentBoard(page, levels.find(l => l.id === 5));
    // Ván thua vẫn có thể mở huy hiệu Trăm ghe về bến.
    const beforeLoss = await profile();
    const failure = fifthMove(last);
    await sequence(last, failure.slice(0,4));
    await page.waitForTimeout(560);
    await shot('last-slot');
    await pick(last, failure[4]);
    await ready('loss');
    await waitText('#finish-summary', 'Cả 5 chỗ đã kín');
    assert.ok(await page.locator('#finish-reward').isHidden());
    const failed = await profile();
    assert.deepEqual([failed.losses, failed.hearts, failed.completed], [1, 4, beforeLoss.completed]);
    assert.equal(await page.locator('#play-coins').textContent(), formatGold(failed.coins));
    await shot('lost');
    await tap('#finish-primary');
    await waitText('#dock-count', 'Bến 0/5');
    const retry = await currentBoard(page, last);
    await sequence(retry, fifthMove(retry, true));
    await page.waitForTimeout(700);
    await waitText('#dock-count', 'Bến 2/5');
    assert.equal(await page.locator('#finale').isVisible(), false);
    await shot('rescued');
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Chọn màn', exact: true }).tap();
    await choose(4);
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Về bến', exact: true }).tap();
    await waitText('#play', 'Màn 4');
    await tap('#play');
    await waitText('#level-name', 'Màn 4');
    console.log('OK · thua, chơi lại, cứu bến ở lượt 5, chuyển màn và về trang chủ');
    await tap('#play-settings');
    await page.getByRole('button', { name: 'Chọn màn', exact: true }).tap();
    await choose(1);
    const goldBeforeReplay = (await profile()).coins;
    const again = await currentBoard(page, levels[0]);
    await sequence(again, solve(again).path);
    await page.locator('#finale[open]').waitFor();
    // Tải lại ngay khi logo đang nảy, trước khi đồng xu xuất hiện.
    const gold = (await profile()).coins;
    assert.ok(gold >= goldBeforeReplay); // Huy hiệu mới có thể thưởng, nhưng không thưởng lại tiền màn.
    assert.ok(await page.locator('#finish-reward').isHidden());
    assert.equal((await profile()).coins, gold);
    await page.reload();
    await page.locator('#play').waitFor();
    await waitText('#home-coins', formatGold(gold));
    assert.equal((await profile()).wins, levels.length + 1);
    assert.equal((await profile()).coins, gold);
    assert.equal(await page.locator('#finale').isVisible(), false);
    console.log('OK · chơi lại không thưởng trùng, tải lại giữa hoạt ảnh không cộng trùng');
    assert.deepEqual(errors, []);
  } catch (error) {
    await shot('failed');
    console.error(await page.locator('body').innerText(), errors);
    throw error;
  }
}

try {
  console.log('Chromium', browser.version(), '390 × 844', offline ? 'offline' : 'HTTP');
  await playOnPhone();
} finally {
  await browser.close();
  server?.httpServer.close();
}
