import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1220, height: 860 } });
const errors = [];
page.setDefaultTimeout(4000);
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('request', r => { if (r.url().startsWith('http')) errors.push(r.url()); });
await page.context().setOffline(true);
const status = text => page.locator('#status').filter({ hasText: text }).waitFor();
const level = rows => JSON.stringify({ name: 'Thử', id: 6, hint: '', rows, dockCapacity: 5 });
async function upload(text) {
  await page.setInputFiles('#file', { name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}
try {
  mkdirSync('tests/output', { recursive: true });
  await page.goto(pathToFileURL('dist-checker/index.html').href);
  await status('Giải được');
  assert.match(await page.innerText('#detail'), /24 lượt/);
  assert.equal(await page.locator('#path button').count(), 24);
  assert.ok(await page.locator('#board img, #dock img').evaluateAll(images => images.length === 24 && images.every(i => i.naturalWidth > 0)));
  await page.screenshot({ path: 'tests/output/checker.png' });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#next');
  assert.equal(await page.locator('#board img').count(), 23);
  await page.screenshot({ path: 'tests/output/mobile.png', fullPage: true });
  await page.click('#back');
  assert.equal(await page.locator('#board img').count(), 24);
  await page.locator('#path button').last().click();
  assert.equal(await page.locator('#board img, #dock img').count(), 0);
  await page.selectOption('#sample','1');
  await page.getByText(/Tối thiểu 6 lượt/).waitFor();
  await upload(level(['BBB.']));
  await page.getByText(/Tối thiểu 3 lượt/).waitFor();
  await upload('{');
  await status('Dữ liệu không hợp lệ');
  assert.equal(await page.locator('#path button').count(), 0);
  await upload(level(['BWDBWDB','######W','######D','######.']));
  await status('Vô nghiệm');
  await page.evaluate(text => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([text], 'drop.json'));
    document.dispatchEvent(new DragEvent('drop',{dataTransfer}));
  }, level(['BBB.']));
  await status('Giải được');
  await page.fill('#limit','1');
  await page.click('#run');
  await status('Hết ngân sách');
  await page.fill('#limit','100');
  await page.click('#run');
  await status('Giải được');
  assert.deepEqual(errors, []);
  console.log('PASS offline, 24, mobile, replay, sample, upload, invalid, impossible, drop, capped, retry');
} finally {
  console.log(errors.map(s => s.slice(0,200)));
  await browser.close();
}
