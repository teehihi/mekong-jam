import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { pathToFileURL } from 'node:url';
import { GAME_H, GAME_W, point } from '../src/layout.ts';
import { collect, start } from '../src/rules.ts';
import { achievementCoins, readAchievementProgress } from '../src/achievements.ts';
const goldValue = data => Object.values(data.levelAwards ?? {}).reduce((sum, amount) => sum + amount, 0) + achievementCoins(readAchievementProgress(data.achievements));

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
  page.on('requestfailed', request => {
    // Changing music tracks cancels a prior HTMLMediaElement request in Chromium.
    if (/\/assets\/music\/[^/]+\.mp3$/.test(request.url()) && request.failure()?.errorText === 'net::ERR_ABORTED') return;
    errors.push(request.url() + ' ' + request.failure()?.errorText);
  });
  async function counts(...expected) {
    const badges = await page.locator('#aids button').evaluateAll(buttons =>
      buttons.map(b => JSON.parse(getComputedStyle(b, '::before').content)));
    assert.deepEqual(badges, expected);
    assert.equal(await page.locator('#aids [data-spent]:enabled').count(), 0);
  }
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
  const enabled = id=>page.locator('#'+id+':enabled').waitFor();
  const stable = async()=>{await page.waitForTimeout(800)};
  const restart=async()=>{
    await tap('#play-settings');
    await page.getByRole('button',{name:'Chơi lại',exact:true}).tap();
    await waitText('#dock-count','Bến 0/5');
    await enabled('guide');
  };
  try {
    await page.goto(url);
    await tap('#play');
    await enabled('guide');
    await counts('1','1','1');
    await shot('fresh');
    for (const [width,height] of [[320,568],[390,950],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(950);
      const canvas = await page.locator('#game canvas').boundingBox();
      const bar = await page.locator('#aids').boundingBox();
      const offset = bar.y - (canvas.y + canvas.height / 2 + canvas.width * .811);
      assert.ok(offset >= 27 && offset <= 45, 'Rail offset ' + offset + ' at height ' + height);
      assert.ok(bar.y + bar.height <= height - 8);
      assert.ok(Math.abs(bar.x + bar.width / 2 - width / 2) < 1);
      const buttons = page.locator('#aids button');
      assert.equal(await buttons.count(), 3);
      for (const button of await buttons.all()) {
        const box = await button.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
        assert.equal((await button.innerText()).trim(), '');
        assert.ok(await button.getAttribute('aria-label'));
      }
      const boxes = await Promise.all((await buttons.all()).map(button => button.boundingBox()));
      const step = boxes[1].x - boxes[0].x;
      assert.ok(Math.abs(step - (boxes[2].x - boxes[1].x)) < 1);
      assert.ok(step > boxes[0].width + 20);
      await shot('phone-' + width + '-' + height);
    }
    await sequence(levels[0],[6,7,8]);
    await enabled('undo');
    const gold=(await profile()).coins;
    await tap('#undo');
    await waitText('#dock-count','Bến 2/5');
    await waitText('#goal','0/2 bộ');
    assert.ok(await page.locator('#undo').isDisabled());
    await shot('undone');
    await pick(levels[0],8);
    await waitText('#goal','1/2 bộ');
    assert.equal((await profile()).coins,gold);
    await restart();
    await tap('#guide');
    await page.locator('#guide[data-spent]').waitFor();
    await counts('1','+','1');
    await shot('guide');
    await page.evaluate(()=>localStorage.setItem('mekong-jam.home.v1',JSON.stringify({completed:[1,2,3,4,5]})));
    await page.reload();
    await tap('#choose');
    await choose(6);
    const l=levels[5];
    await pick(l,6);
    await enabled('undo');
    const balance = (await profile()).coins;
    await counts('1','1','1');
    await shot('reveal');
    await page.locator('#aids').screenshot({path:output+'/icons.png'});
    await tap('#undo');
    await waitText('#dock-count','Bến 0/5');
    await stable();
    await counts('+','1','1');
    const undoBox = await page.locator('#undo').boundingBox();
    await page.touchscreen.tap(undoBox.x + undoBox.width - 4, undoBox.y + 7);
    assert.equal((await profile()).coins, balance);
    await shot('recover');
    await pick(l,7);
    await stable();
    await waitText('#dock-count','Bến 0/5');
    await sequence(l,[6,3,4,1]);
    await enabled('extend');
    await tap('#extend');
    await waitText('#dock-count','Bến 4/6');
    await pick(l,2);
    await waitText('#dock-count','Bến 5/6');
    await stable();
    await counts('+','1','+');
    assert.equal((await profile()).coins, balance);
    await shot('expanded');
    await page.setViewportSize({width:320,height:568});
    await page.waitForTimeout(950);
    await shot('expanded-320');
    await page.setViewportSize({width:390,height:844});
    await page.waitForTimeout(950);
    assert.ok(await page.locator('#extend').isDisabled());
    await pick(l,5);
    await ready('loss');
    await waitText('#finish-summary','Cả 6 chỗ');
    await tap('#finish-primary');
    await waitText('#dock-count','Bến 0/5');
    await enabled('extend');
    await counts('1','1','1');
    await shot('reset-counts');
    await tap('#guide');
    await page.locator('#guide[data-spent]').waitFor();
    await shot('variant');
    assert.deepEqual(errors,[]);
    console.log('PASS');
  } finally {await browser.close();await server?.close()}
}
await playOnPhone()
