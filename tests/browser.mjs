import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { pathToFileURL } from 'node:url';
import { GAME_H, GAME_W, point } from '../src/layout.ts';
import { collect, start } from '../src/rules.ts';
import { solve } from '../src/solver.ts';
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
  if (offline) await page.context().setOffline(true);
  page.on('request', request => {
    const href = request.url();
    if (href.startsWith('http') && (offline || !href.startsWith(url))) errors.push(href);
  });
  page.setDefaultTimeout(12500);
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on('requestfailed', request => errors.push(request.url()));
  const shot = name => page.screenshot({ path: output + '/' + name + '.png' });
  const tap = selector => page.locator(selector).tap();
  const waitText = (selector, value) =>
    page.locator(selector).filter({ hasText: value }).waitFor({ state: 'visible' });
  const action = name => page.locator('#actions button').filter({ hasText: name }).tap();

  async function pick(level, index) {
    const box = await page.locator('canvas').boundingBox();
    const p = point(level, index);
    await page.touchscreen.tap(box.x + p.x * box.width / GAME_W, box.y + p.y * box.height / GAME_H);
  }

  async function choose(id) {
    await page.locator('.level-entry').filter({ hasText: new RegExp('^' + id + ' ·') }).tap();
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
    await tap('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-label'), 'Bật âm thanh');
    await tap('#sound');
    await tap('#help');
    await waitText('#title', 'Cách chơi');
    await tap('#close');
    await tap('#choose');
    assert.equal(await page.locator('.level-entry').count(), levels.length);
    await shot('picker');
    await tap('#close');
    await tap('#play');
    await waitText('#level-name', 'Màn 1');
    await pick(levels[0], 6);
    await pick(levels[0], 6);
    await page.waitForTimeout(340);
    await waitText('#dock-count', 'Bến 1/7');
    await tap('#retry');
    await waitText('#dock-count', 'Bến 0/7');
    await sequence(levels[0], [6, 7, 8]);
    await tap('#retry');
    await page.waitForTimeout(700);
    await waitText('#goal', '0/2 bộ');
    await waitText('#dock-count', 'Bến 0/7');
    // Làm mới sau khi tàu cuối vừa tới, trước khi bảng thắng hiện lên.
    await sequence(levels[0], solve(levels[0]).path);
    await page.waitForTimeout(TIMING.sail + 40);
    await tap('#retry');
    await page.waitForTimeout(TIMING.sail + TIMING.result + 250);
    await waitText('#goal', '0/2 bộ');
    await waitText('#dock-count', 'Bến 0/7');
    assert.equal(await page.locator('#modal').isVisible(), false);
    console.log('OK · âm thanh, trợ giúp, chọn màn, double tap và reset trước khi hiện kết quả');

    for (const [i, level] of levels.entries()) {
      if (i > 0) await action('Màn tiếp theo');
      await waitText('#level-name', 'Màn ' + level.id);
      await page.waitForTimeout(220);
      await shot('level-' + level.id);
      if (level.id === 2) {
        await pick(level, 6);
        assert.equal(await page.locator('#hint').count(), 0);
        await waitText('#dock-count', 'Bến 0/7');
        await shot('blocked');
      }
      const { path } = solve(level);
      assert.equal(await sequence(level, path), 'won');
      await waitText('#title', 'Thông bến!');
      console.log('OK · thắng bằng cảm ứng màn', level.id, 'sau', path.length, 'lượt');
    }
    await shot('won');
    await action('Chọn màn');
    await choose(5);
    const last = levels.find(l => l.id === 5);
    const prefix = [30, 23, 16, 9, 2, 3];
    await sequence(last, prefix);
    await page.waitForTimeout(560);
    await shot('last-slot');
    await pick(last, 36);
    await waitText('#title', 'Bến đã đầy!');
    await shot('lost');
    await action('Chơi lại');
    await waitText('#dock-count', 'Bến 0/7');
    await sequence(last, [...prefix, 33]);
    await page.waitForTimeout(700);
    await waitText('#dock-count', 'Bến 4/7');
    assert.equal(await page.locator('#modal').isVisible(), false);
    await shot('rescued');
    await tap('#level');
    await choose(4);
    await tap('#home-button');
    await waitText('#play', 'Chơi màn 4');
    await tap('#play');
    await waitText('#level-name', 'Màn 4');
    console.log('OK · thua, chơi lại, cứu bến ở lượt 7, chuyển màn và về trang chủ');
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
