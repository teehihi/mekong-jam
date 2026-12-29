import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { solve } from '../src/solver.ts';
import { planMove } from '../src/plan-move.ts';
import { start } from '../src/rules.ts';
import { point, GAME_W, GAME_H } from '../src/layout.ts';
const server=await preview({preview:{host:'127.0.0.1',port:4497}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
const output=process.env.MJ_OUTPUT||'tests/output/challenge-aids';
fs.mkdirSync(output,{recursive:true});
try{
 for(const id of (process.env.MJ_LEVEL ? [Number(process.env.MJ_LEVEL)] : [24,26,28,30,32,40])){
  const level=JSON.parse(fs.readFileSync('levels/'+id+'.json'));
  const expanded={...level,dockCapacity:6};
  const path=solve(level).path;assert.ok(path);
  let state=start(level);
  for(const i of path){const planned=planMove(expanded,state,i);assert.ok(planned.accepted, 'Expanded path '+id+'/'+i);state=planned.move.next;}
  assert.equal(state.status,'won');
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/levels.json',route=>route.fulfill({json:{version:1,levels:[]}}));
  await page.addInitScript(last=>{const completed=Array.from({length:last},(_,i)=>i+1);localStorage.setItem('mekong-jam.home.v1',JSON.stringify({completed,seenLevels:completed,wins:last,hearts:5}));},id-1);
  await page.goto(server.resolvedUrls.local[0]);
  const tap=s=>page.locator(s).tap();
  const waitCount=s=>page.locator('#dock-count').filter({hasText:s}).waitFor();
  await tap('#play');await waitCount('Bến 0/5');
  await page.locator('#guide:enabled').waitFor();
  assert.ok(await page.locator('#rule-help').isVisible());
  assert.equal(await page.locator('#aids button:visible').count(),3);
  const bar=await page.locator('#aids').boundingBox();
  assert.ok(bar.y+bar.height<=844&&bar.y>=0);
  const cueBox=await page.locator('#river-cue').boundingBox(), badgeBox=await page.locator('#level-name').boundingBox();
  assert.ok(badgeBox.y+badgeBox.height<=cueBox.y+2,'Badge should not overlap challenge cue');
  await page.screenshot({path:output+'/level-'+id+'.png'});
  await tap('#guide');await page.locator('#guide[data-spent]').waitFor({timeout:20000});
  const pick=async i=>{const r=await page.locator('#game canvas').boundingBox();const q=point(level,i);await page.touchscreen.tap(r.x+q.x*r.width/GAME_W,r.y+q.y*r.height/GAME_H);};
  const initialCue=await page.locator('#river-cue').textContent();
  await pick(path[0]);await waitCount('Bến 1/5');
  if(id===26||id===40)assert.notEqual(await page.locator('#river-cue').textContent(),initialCue);
  await page.locator('#undo:enabled').waitFor();await tap('#undo');await waitCount('Bến 0/5');assert.equal(await page.locator('#river-cue').textContent(),initialCue);assert.ok(await page.locator('#undo[data-spent]').count());
  await page.locator('#extend:enabled').waitFor();await tap('#extend');await waitCount('Bến 0/6');assert.ok(await page.locator('#extend[data-spent]').count());
  await page.screenshot({path:output+'/extended-'+id+'.png'});
  for(const i of path)await pick(i);
  await page.locator('#finale[open][data-result=win][data-ready=true]').waitFor({timeout:90000});
  assert.deepEqual(errors,[]);console.log('PASS challenge boosters',id);await page.close();
 }
}finally{await browser.close();await server.close()}
