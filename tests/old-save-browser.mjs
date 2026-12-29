import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const server=await preview({build:{outDir:process.env.MJ_DIST || 'dist'},preview:{host:'127.0.0.1',port:4503}});
try {
  for (const [n,mode] of [[20,'offline'],[23,'empty'],[23,'new'],[20,'collision']]) {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const extra={id:41,name:'Chuyến sau',hint:'',dockCapacity:5,rows:['.yyy.','.....']};
    await page.route('**/levels.json',route=>mode==='offline'?route.abort():route.fulfill({
      json:{version:1,levels:mode==='new'?[extra]:mode==='collision'?[{...extra,id:24},extra]:[]}
    }));
    await page.addInitScript(last=>{
      const completed=Array.from({length:last},(_,i)=>i+1);
      localStorage.setItem('mekong-jam.home.v1',JSON.stringify({completed,seenLevels:completed,
        wins:last,hearts:5,levelAwards:{1:77}}));
    },n);
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('#choose').tap();
    assert.equal(await page.locator('.journey-stop').count(),mode==='new'?41:40);
    assert.equal(await page.locator('.journey-stop[data-state=done]').count(),n);
    await page.locator('.journey-stop[data-state=next]').tap();
    await page.locator('#level-name').filter({hasText:'Màn '+(n+1)}).waitFor();
    const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('mekong-jam.home.v1')));
    assert.deepEqual(save.completed,Array.from({length:n},(_,i)=>i+1));
    assert.equal(save.levelAwards[1],77);
    assert.equal(await page.locator('#stats').evaluate(e=>getComputedStyle(e).clipPath),'inset(50%)');
    console.log(n,mode,'OK');
    await page.close();
  }
} finally {await browser.close();server.httpServer.close()}
