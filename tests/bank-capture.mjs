import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
mkdirSync('tests/output', { recursive: true });
const level = JSON.parse(readFileSync('levels/05.json','utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
try {
  for (const viewport of [{width:390,height:844},{width:375,height:667}]) {
    const page = await browser.newPage({viewport, hasTouch:true,isMobile:true,deviceScaleFactor:2});
    await page.context().setOffline(true);
    await page.addInitScript(() => {
      if (!localStorage.getItem('mekong-jam.home.v1')) {
        localStorage.setItem('mekong-jam.home.v1', JSON.stringify({ completed: [1, 2, 3, 4] }));
      }
    });
    const errors=[];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(process.cwd()+'/offline/Mekong-Jam-Play.html').href);
    await page.locator('#choose').tap();
    await page.getByRole('button',{name:/^Màn 5 ·/}).tap();
    await page.locator('#level-name').filter({hasText:'Màn 5'}).waitFor();
    const canvas = page.locator('#game canvas');
    const bounds = await canvas.boundingBox();
    const tapBoat = async index => {
      const p=point(level,index);
      await page.touchscreen.tap(bounds.x+p.x*bounds.width/GAME_W,bounds.y+p.y*bounds.height/GAME_H);
    };
    for (const [n,index] of [30,23].entries()) {
      await tapBoat(index);
      await page.locator('#dock-count').filter({hasText:'Bến '+(n+1)+'/5'}).waitFor();
    }
    await page.waitForTimeout(1050);
    if (viewport.width===390) await page.screenshot({path:'tests/output/Mekong-Jam-Cho-Noi-Man-5.png'});
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Chơi lại', exact: true }).tap();
    await page.locator('#dock-count').filter({hasText:'Bến 0/5'}).waitFor();
    assert.deepEqual(errors, []);
    console.log('Offline screenshot, two taps and retry OK at', viewport.width, viewport.height);
    await page.close();
  }
} finally {await browser.close()}
