import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
const level = JSON.parse(readFileSync('levels/05.json','utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
try {
  const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
  await page.context().setOffline(true);
    await page.addInitScript(() => {
      if (!localStorage.getItem('mekong-jam.home.v1')) {
        localStorage.setItem('mekong-jam.home.v1', JSON.stringify({ completed: [1, 2, 3, 4] }));
      }
    });
  await page.addInitScript(() => {
    window.played = [];
    window.haptic = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played.push(this.buffer?.duration);
      return original.apply(this, args);
    };
    Object.defineProperty(navigator,'vibrate',{writable:true,configurable:true,value: ms => {window.haptic.push(ms);return true;}});
  });
  const errors=[];
  page.setDefaultTimeout(12500);
  page.on('pageerror', e=>{errors.push(e.message); console.error(e)});
  await page.goto(pathToFileURL(process.cwd()+'/offline/Mekong-Jam-Play.html').href);
  async function choose() {
    await page.locator('#play-settings').tap();
    await page.getByRole('button', { name: 'Chọn màn', exact: true }).tap();
    await page.getByRole('button',{name:/^Màn 5 ·/}).tap();
    await page.waitForFunction(()=>document.querySelector('#dock-count').textContent==='Bến 0/5');
  }
  await page.locator('#choose').tap();
  await page.getByRole('button',{name:/^Màn 5 ·/}).tap();
  const box=await page.locator('#game canvas').boundingBox();
  async function tap(i) {
    const p=point(level,i);
    await page.touchscreen.tap(box.x+p.x*box.width/GAME_W,box.y+p.y*box.height/GAME_H);
  }
  const dock = n => page.waitForFunction(count=>document.querySelector('#dock-count').textContent==='Bến '+count+'/5',n);
  await page.waitForTimeout(240);
  const t0=performance.now();
  await tap(30); await dock(1);
  const t1=Math.round(performance.now()-t0);
  for(const [j,i] of [23,16,9].entries()){ await tap(i); await dock(j+2); }
  await tap(22); await dock(2);
  await page.waitForFunction(()=>window.haptic.length===1);
  const sound = await page.evaluate(()=>window.played.filter(Boolean));
  assert.ok(sound.some(s=>s>=.22&&s<.24),'has dock sample');
  assert.ok(sound.some(s=>s>=.38&&s<.40),'has two-note match sample');
  assert.ok(sound.length>=8,'sample playback');
  await choose();
  for(const [j,i] of [30,23,16,9,2].entries()){ await tap(i); await dock(j+1); }
  await page.locator('#finale[open][data-result=loss][data-ready=true]').waitFor();
  await page.locator('#finish-primary').tap();
  await dock(0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({firstTapToDockMs:t1,sampledCues:sound.length,rescueAndLoss:true,retry:true,hapticsHook:true}));
} finally { await browser.close(); }
