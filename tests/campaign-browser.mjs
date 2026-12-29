// Chạy từ nút Chơi tới màn cuối, kiểm tra cả kẹt luồng và dữ liệu lưu.
import { chromium } from 'playwright';
import { preview } from 'vite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { solve } from '../src/solver.ts';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
const levels = fs.readdirSync('levels').filter(f=>f.endsWith('.json')).sort()
  .map(f=>JSON.parse(fs.readFileSync('levels/'+f)));
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
const server = await preview({build:{outDir:process.env.MJ_DIST || 'dist'},preview:{host:'127.0.0.1',port:4438}});
const errors=[];
try {
  const page = await browser.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.route('**/levels.json',route=>route.fulfill({json:{version:1,levels:[]}}));
  await page.goto(server.resolvedUrls.local[0]);
  const tap = selector=>page.locator(selector).tap();
  const ready = status=>page.locator('#finale[open][data-result='+status+'][data-ready=true]').waitFor({timeout:90000});
  const save = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('mekong-jam.home.v1')));
  await tap('#play');
  for (const l of levels) {
    await page.locator('#level-name').filter({hasText:new RegExp('^Màn '+l.id+'$')}).waitFor();
    const box=await page.locator('#game canvas').boundingBox();
    const pick=async i=>{
      const p=point(l,i);
      await page.touchscreen.tap(box.x+p.x*box.width/GAME_W,box.y+p.y*box.height/GAME_H);
    };
    if(l.id===24){
      await tap('#rule-help');
      assert.match(await page.locator('#description').textContent(),/Khóa màu/);
      await tap('#close');
      await pick(17);
      assert.equal(await page.locator('#dock-count').textContent(),'Bến 0/5');
    }
    if(l.id===39){
      await pick(43); await pick(51);
      await ready('loss');
      assert.match(await page.locator('#finish-summary').textContent(),/Không còn ghe/);
      assert.equal((await save()).completed.length,38);
      await tap('#finish-primary');
      await page.locator('#dock-count').filter({hasText:'Bến 0/5'}).waitFor();
    }
    for (const i of solve(l).path) await pick(i);
    await ready('win');
    assert.deepEqual((await save()).completed,levels.slice(0,l.id).map(l=>l.id));
    assert.deepEqual(errors,[]);
    console.log('OK',l.id,l.name);
    await tap('#finish-primary');
  }
  await page.locator('.journey-stop[data-state=done]').first().waitFor();
  assert.equal(await page.locator('.journey-stop[data-state=done]').count(),levels.length);
} finally { await browser.close(); server.httpServer.close(); }
