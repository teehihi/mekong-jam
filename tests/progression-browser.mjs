import { currentBoard } from './replay-board.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
import { journeyStops } from '../src/journey.ts';
import { solve } from '../src/solver.ts';
import { achievementCoins, readAchievementProgress } from '../src/achievements.ts';

const output = process.env.MJ_OUTPUT || 'tests/output/progression';
mkdirSync(output, { recursive: true });
const recording = process.env.MJ_RECORD === '1';
if (recording) mkdirSync(output + '/frames', { recursive: true });
const server = await preview({ build: {outDir:process.env.MJ_DIST || 'dist'}, preview: { host: '127.0.0.1', port: 4377 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
const levels = readdirSync('levels').filter(file => file.endsWith('.json'))
  .map(file => JSON.parse(readFileSync('levels/' + file, 'utf8'))).sort((a, b) => a.id - b.id);
const saveKey = 'mekong-jam.home.v1';
const currency = n => new Intl.NumberFormat('vi-VN').format(n);
let frameNumber = 0;

async function run(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
    deviceScaleFactor: width === 390 ? 2 : 1, reducedMotion: width === 390 ? 'no-preference' : 'reduce' });
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  const query = s => page.locator(s);
  const press = s => query(s).tap();
  const stat = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  const image = label => page.screenshot({ path: output + '/' + label + '.png' });
  const show = async (s, title) => {
    await press(s);
    await query('#title').filter({ hasText: title }).waitFor();
  };
  let clip;
  const toHome = async () => {
    await press('#finish-home');
    await query('#play').waitFor();
    if (clip) await clip;
  };
  async function captureNotice(kind) {
    if (!recording || width !== 390) return;
    await query('.progress-notice[data-kind="' + kind + '"]').waitFor();
    const box = await query('#app').boundingBox();
    for (let i = 0; i < 15; i++) {
      const number = String(frameNumber++).padStart(3, '0');
      await page.screenshot({ path: output + '/frames/' + number + '.jpg', type: 'jpeg', quality: 88, clip: box, scale: 'css' });
      await page.waitForTimeout(65);
    }
  }
  async function win(level) {
    await query('#dock-count').filter({ hasText: 'Bến 0/5' }).waitFor();
    const box = await query('#game canvas').boundingBox();
    for (const i of solve(await currentBoard(page, level)).path) {
      const p = point(level, i);
      await page.touchscreen.tap(box.x + p.x * box.width / GAME_W, box.y + p.y * box.height / GAME_H);
      await page.waitForTimeout(93);
    }
    await query('#finale[open][data-result=win][data-ready=true]').waitFor();
  }
  try {
    await page.goto(server.resolvedUrls.local[0]);
    const main = query('#play');
    await main.waitFor();
    assert.equal(await main.textContent(), 'Màn 1');
    await show('#choose', 'Hành trình');
    assert.equal(await query('.journey-stop[data-state=locked]').count(), levels.length - 1);
    assert.equal(await query('.journey-region[data-locked=true]').count(), journeyStops(levels).length - 1);
    if (width === 390) await image('01-Hanh-trinh');
    await press('#close');
    await show('#fleet', 'Đội ghe');
    assert.equal(await query('.fleet-card[data-locked=true] .fleet-label').count(), 8);
    assert.deepEqual(new Set(await query('.fleet-card[data-locked=true] .fleet-label').allTextContents()), new Set(['???']));
    await press('#close');
    await press('#play');
    await win(levels[0]);
    assert.equal(await query('#reward-number').textContent(), '+' + (await stat()).levelAwards[1]);
    assert.equal((await stat()).achievements.docked, 6);
    clip = captureNotice('achievement');
    await toHome();
    const first = await stat();
    assert.ok(first.achievements.paid.includes('first-win'));
    assert.equal(await query('#home-coins').textContent(),
      currency(first.levelAwards[1] + achievementCoins(readAchievementProgress(first.achievements))));
    assert.equal(await query('#achievements[data-new]').count(), 1);
    assert.equal(await query('#fleet[data-new]').count(), 1);
    if (width === 390) await image('05-Trang-chu');
    await show('#achievements', 'Thành tích');
    const cards = query('.achievement-grid button');
    assert.equal(await cards.count(), 9);
    assert.equal(await query('.achievement-legendary').count() + await query('[data-rarity=legendary]').count() > 0, true);
    if (width === 390) await image('02-Tu-huy-hieu');
    await cards.first().tap();
    await query('.achievement-sheet-title').filter({ hasText: 'Khởi đầu thuận lợi' }).waitFor();
    assert.equal(await query('#achievements[data-new]').count(), 0);
    await press('#close');
    await show('#fleet', 'Đội ghe');
    assert.equal(await query('.fleet-card').count(), 9);
    assert.equal(await query('.fleet-card[data-locked=true]').count(), 7);
    const lockedNames = await query('.fleet-card[data-locked=true] .fleet-label').allTextContents();
    assert.deepEqual(new Set(lockedNames), new Set(['???']));
    if (width === 390) await image('03-Doi-ghe');
    await page.getByRole('button', { name: /^Chuối,/ }).tap();
    await query('#fleet-detail-heading').filter({ hasText: 'Chuối' }).waitFor();
    if (width === 390) await image('04-Chi-tiet-ghe');
    await page.getByRole('button', { name: 'Dùng làm avatar' }).tap();
    assert.equal((await stat()).avatar, 'B');
    await press('#close');
    await show('#choose', 'Hành trình');
    assert.equal(await query('.journey-stop[data-state=next]').getAttribute('aria-label').then(x => x?.startsWith('Màn 2')), true);
    await page.getByRole('button', { name: /^Màn 1 ·/ }).tap();
    await win(levels[0]);
    assert.ok(await query('#finish-reward').isHidden());
    await press('#finish-home');
    await query('#play').waitFor();
    const replay = await stat();
    assert.equal(replay.completed.length, 1);
    assert.equal(replay.wins, 2);
    assert.equal(replay.achievements.docked, 12);
    assert.deepEqual(replay.achievements.paid, first.achievements.paid);
    const totalBeforeReload = await query('#home-coins').textContent();
    await page.reload();
    await query('#play').waitFor();
    assert.equal(await query('#home-coins').textContent(), totalBeforeReload);
    assert.equal((await stat()).avatar, 'B');
    assert.deepEqual(errors, []);
    console.log('PASS progression', width + '×' + height, replay.achievements.paid, replay.achievements.docked);
  } finally { await page.close(); }
}

try {
  await run(390, 844);
  await run(320, 568);
  if (recording) {
    // Cố ý dùng hồ sơ đã qua màn 1 để quay đúng thông báo ghe mới khi lần đầu ghé màn 2.
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    try {
      await page.addInitScript(key => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
          completed: [1], seenLevels: [1], wins: 1, hearts: 5, avatar: 'B',
          achievements: { paid: ['first-win'], seen: ['first-win'], docked: 6 },
        }));
      }, saveKey);
      await page.goto(server.resolvedUrls.local[0]);
      await page.locator('#play').tap();
      await page.locator('#play-settings').tap();
      await page.getByRole('button', { name: 'Về bến', exact: true }).tap();
      await page.locator('.progress-notice[data-kind=boat]').waitFor();
      for (let i = 0; i < 15; i++) {
        await page.screenshot({ path: output + '/frames/' + String(frameNumber++).padStart(3, '0') + '.jpg', type: 'jpeg', quality: 88 });
        await page.waitForTimeout(65);
      }
      assert.ok(await page.locator('#fleet[data-new]').count());
      console.log('PASS queued new-boat notice');
    } finally { await page.close(); }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
