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
  preview: { host: '127.0.0.1', port: 4196, open: false },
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
  // Chạm Chơi ngay khi mở sảnh đổi src trên cùng thẻ audio.
  // Chỉ cho phép hủy đúng bản nhạc sảnh khi nhạc màn chơi đã tải được.
  let cancelledIntro = false;
  page.on('requestfailed', request => {
    if (request.url().endsWith('/assets/music/harbour.mp3') &&
        request.failure()?.errorText === 'net::ERR_ABORTED') cancelledIntro = true;
    else errors.push(request.url());
  });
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
    await page.addInitScript(() => {
      const completed=Array.from({length:20},(_,i)=>i+1);
      localStorage.setItem('mekong-jam.home.v1', JSON.stringify({completed,seenLevels:completed,wins:20,hearts:5}));
    });
    await page.goto(url, { waitUntil: 'networkidle' });
    await tap('#play');
    for(const [i,level] of levels.entries()){
      if(i<20)continue; if(i>22) break;
      if(i>20) await tap('#finish-primary');
      await waitText('#level-name', 'Màn ' + level.id);
      await page.waitForTimeout(220);
      await shot('level-' + level.id);
      if (level.id === 21) {
        if (cancelledIntro) {
          await page.waitForFunction(() => {
            const audio = document.querySelector('#background-music');
            return audio.currentSrc.endsWith('/assets/music/gameplay.mp3') &&
              audio.readyState >= 2 && audio.currentTime > 0 && !audio.error;
          });
        }
        await sequence(level,[28,23,18,13]);
        await page.locator('#stats.warn').waitFor({ state: 'attached' });
        await shot('warning');
        await pick(level,8);
        await ready('loss');
        await waitText('#finish-summary','Cả 5 chỗ đã kín');
        await shot('lost');
        await tap('#finish-primary');
        await waitText('#dock-count','Bến 0/5');
        assert.equal((await profile()).hearts,4);
      }
      const { path } = solve(level);
      assert.equal(await sequence(level, path), 'won');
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
