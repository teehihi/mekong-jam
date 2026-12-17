import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
mkdirSync('tests/output',{recursive:true});
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({ viewport:{width,height:900}, hasTouch:true });
    await page.context().setOffline(true);
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^http/.test(r.url())) errors.push(r.url()); });
    page.on('dialog', d => d.accept());
    const tap = selector => page.locator(selector).tap();
    const tile = i => '[data-index="'+i+'"]';
    const tool = c => '[data-tool="'+c+'"]';
    const current = async () => JSON.parse(await page.innerText('#json'));
    async function download() {
      const [d] = await Promise.all([page.waitForEvent('download'),tap('#save')]);
      assert.equal(d.suggestedFilename(),'06.json');
      const path = await d.path();
      assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),await current());
      return path;
    }
    await page.goto(pathToFileURL('dist-checker/index.html').href);
    await page.getByText(/Tối thiểu 24 lượt/).waitFor();
    await tap('#tabDraw');
    assert.equal(await page.locator('#palette img').count(),9);
    assert.ok(await page.locator('#palette img, #logo').evaluateAll(imgs => imgs.every(i=>i.naturalWidth)));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const [i,code] of [...'ygrvbcpin'].entries()) {
      await tap(tool(code));
      await tap(tile(i));
    }
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'tests/output/editor-'+width+'.png',fullPage:true});
    assert.ok(await page.isDisabled('#save'));
    await tap('#fresh');
    await page.fill('#title','Màn kiểm thử');
    await page.fill('#tip','Gom ba ghe xanh.');
    await page.selectOption('#district','junction');
    await page.selectOption('#height','4');
    await page.selectOption('#width','6');
    await tap(tool('b'));
    await tap(tile(1));
    await tap('#undo');
    assert.equal((await current()).rows[0],'......');
    await page.locator('#canvas').scrollIntoViewIfNeeded();
    const a = await page.locator(tile(1)).boundingBox(), b = await page.locator(tile(3)).boundingBox();
    await page.mouse.move(a.x+10,a.y+10);
    await page.mouse.down();
    await page.mouse.move(b.x+10,b.y+10,{steps:6});
    await page.mouse.up();
    const data = await current();
    assert.deepEqual(data.rows,['.bbb..','......','......','......']);
    await tap('#verify');
    await page.getByText(/Tối thiểu 3 lượt/).waitFor();
    await tap('#next');
    await tap('#tabDraw');
    await tap('#tabCheck');
    assert.equal(await page.innerText('#step'),'Bước 1 / 3');
    await tap('#tabDraw');
    const path = await download();
    await tap('#tabCheck');
    await page.setInputFiles('#file',path);
    await page.getByText('Màn 6 · Màn kiểm thử').waitFor();
    await tap('#edit');
    assert.deepEqual(await current(), data);
    await tap('#tabCheck');
    const legacy = {...data, rows:['.ByB..','......','......','......'],barriers:[[[1,1],[1,2]]]};
    await page.setInputFiles('#file',{name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
    await page.locator('#board .right').waitFor();
    await tap('#edit');
    assert.ok(await page.isDisabled('#width'));
    assert.deepEqual(await current(),{...legacy,rows:['.yyy..',...data.rows.slice(1)]});
    await tap(tool('#'));
    await tap(tile(7));
    assert.equal((await current()).rows[1],'......');
    await download();
    assert.deepEqual(errors,[]);
    console.log('PASS editor',width);
    await page.close();
  }
} finally { await browser.close(); }
