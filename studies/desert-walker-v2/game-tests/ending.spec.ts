import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { load } from './field-trial';
import { contractState } from '../src/research';
import { parseSave } from '../src/saves';

const record = (name:string) => parseSave(readFileSync('game-tests/fixtures/Walker-'+name+'.json','utf8'));
const current = async (page:Page) => parseSave(await page.evaluate(() =>
  JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));

test('an intake log alone can support a completed contract, without granting it on old saves',()=>{
  const entry=record('89-Report');
  const log=entry.journey.fieldLog!;
  expect(log.samples).toEqual([]);
  expect(log.contractFulfilled).toBeFalsy();
  log.contractFulfilled=true;
  expect(parseSave(JSON.stringify(entry)).journey.fieldLog?.contractFulfilled).toBe(true);
  const outside=record('88-Sirocco');
  outside.journey.fieldLog!.contractFulfilled=true;
  expect(()=>parseSave(JSON.stringify(outside))).toThrow();
});

test('Tyrell orders follow the published retrofit and the Graft regardless of earlier authorization', () => {
  const direct = record('89-Report').journey.fieldLog!;
  expect(contractState(direct)).toBe('active');
  const beforeBroadcast = record('90-Second');
  const approved = beforeBroadcast.journey.fieldLog!;
  expect(contractState(approved)).toBe('authorized');
  approved.chapter!.culture!.gardenerFrom = 0;
  const afterBroadcast = parseSave(JSON.stringify(beforeBroadcast));
  expect(contractState(afterBroadcast.journey.fieldLog!)).toBe('suspended');
  expect(afterBroadcast.journey.fieldLog?.contractFulfilled).toBe(true);
  const independent = record('90-Gardener').journey.fieldLog!;
  expect(contractState(independent)).toBe('suspended');
  expect(independent.contractFulfilled).toBeFalsy();
  expect(contractState(record('91-Graft').journey.fieldLog!)).toBe('quarantine');
});

async function orders(page:Page, flight:Awaited<ReturnType<typeof load>>, touch=false) {
  const {click,tick}=flight;
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22,25);
  await page.keyboard.up('w');
  await click('rear-monitor');
  await tick(.4);
  if(touch) await page.touchscreen.tap(184,550);
  else await click('rear-objectives');
  await tick(.12);
  await expect(page.locator('#rear-transmit-report')).toBeVisible();
}

test.describe('touch',()=>{
test.use({hasTouch:true});
test('direct crossing · cancel, recover from failed storage, skip, empty album and title stamp',async({page},info)=>{
  test.setTimeout(210000);
  await page.setViewportSize({width:390,height:844});
  await page.context().setOffline(true);
  await page.addInitScript(()=>localStorage.setItem('walker:game-settings:v1',JSON.stringify({sound:false,quality:'low'})));
  const flight=await load(page,'89-Report');
  const {click,canvas,tick,errors}=flight;
  const shot=(name:string)=>page.screenshot({path:info.outputPath(name+'.jpg'),quality:93,timeout:60000});
  await orders(page,flight,true);
  await shot('orders-phone');
  await page.touchscreen.tap(110,480);
  await expect(page.locator('#retrieval-confirm-dialog')).toBeVisible();
  await click('cancel-retrieval');
  expect((await current(page)).journey.fieldLog?.contractFulfilled).toBeFalsy();
  await click('rear-transmit-report');
  await page.evaluate(()=>{
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='the-long-crossing.journeys.v1') throw new DOMException('Full','QuotaExceededError');
      return save.call(this,k,v);
    };
    Reflect.set(window,'restoreStorage',()=>{Storage.prototype.setItem=save;});
  });
  await click('confirm-retrieval');
  await tick(.12);
  await expect(canvas).not.toHaveAttribute('data-retrieval','film');
  expect((await current(page)).journey.fieldLog?.contractFulfilled).toBeFalsy();
  await page.evaluate(()=>Reflect.get(window,'restoreStorage')());
  if(!await page.locator('#retrieval-confirm-dialog').isVisible()) await click('rear-transmit-report');
  await click('confirm-retrieval');
  await tick(1.6);
  await expect(canvas).toHaveAttribute('data-retrieval','film');
  expect((await current(page)).journey.fieldLog?.contractFulfilled).toBe(true);
  await shot('retrieval-phone');
  await click('skip-retrieval-film');
  await tick(.2);
  const credits=page.locator('#ending-credits');
  await expect(credits).toBeVisible();
  await shot('empty-album');
  await click('ending-skip-credits');
  await expect(credits).toHaveAttribute('data-stage','complete');
  await shot('completion-phone');
  await expect(page.locator('#ending-continue')).toBeInViewport();
  await page.locator('#ending-return-title').click();
  await expect(page.locator('#title-ending-stamp')).toBeVisible({timeout:60000});
  await shot('title-stamp');
  expect(errors).toEqual([]);
});

});

test('photographed crossing · watch the film and roll then continue the same journey',async({page},info)=>{
  test.setTimeout(270000);
  await page.setViewportSize({width:960,height:630});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.context().setOffline(true);
  await page.addInitScript(()=>localStorage.setItem('walker:game-settings:v1',JSON.stringify({sound:true,volume:.5,quality:'medium'})));
  const flight=await load(page,'88-Research');
  const {click,tick,canvas,errors}=flight;
  const shot=(name:string)=>page.screenshot({path:info.outputPath(name+'.jpg'),quality:95,timeout:60000});
  const original=await current(page);
  await page.keyboard.press('p');
  await tick(.2,8);
  await expect(canvas).toHaveAttribute('data-periscope','active');
  await click('scope-photo');
  await expect(page.locator('#scope-photo-status')).toContainText('Photo saved',{timeout:30000});
  await page.keyboard.press('p');
  await tick(.2,8);
  await page.keyboard.press('j');
  await click('photo-journal');
  await expect(page.locator('#photo-frame img')).toBeVisible();
  const caption='The afternoon we found water';
  await page.locator('#photo-caption').fill(caption);
  await page.keyboard.press('Escape');
  await tick(.1);
  await orders(page,flight);
  await click('rear-transmit-report');
  await shot('transmit');
  await page.keyboard.press('Escape');
  await expect(page.locator('#retrieval-confirm-dialog')).toHaveCount(0);
  await expect(canvas).toHaveAttribute('data-camera','monitor');
  await click('rear-transmit-report');
  await click('confirm-retrieval');
  await expect(canvas).toHaveAttribute('data-retrieval','film');
  let last=0;
  for(const [name,seconds] of [['signal',3.2],['boarding',10.5],['ascent',15],['basin',20],['orbit',27.8]] as const){
    await tick(seconds-last);
    last=seconds;
    await shot(name);
  }
  await tick(4);
  const credits=page.locator('#ending-credits');
  await expect(credits).toBeVisible();
  await tick(.5);
  await expect(page.locator('#ending-photo-caption')).toContainText(caption);
  await expect(page.locator('#ending-photo')).toBeVisible();
  await shot('journey-credits');
  await tick(1,45);
  await expect(credits).toHaveAttribute('data-stage','complete');
  await shot('fulfilled');
  await page.keyboard.press('Escape');
  await expect(credits).toBeVisible();
  await click('ending-continue');
  await tick(.4,2);
  await expect(credits).toBeHidden();
  await expect(canvas).toHaveAttribute('data-camera','monitor');
  expect(await canvas.evaluate(c=>c.hasAttribute('inert'))).toBe(false);
  const slot=await current(page);
  expect(slot.id).toBe(original.id);
  expect(slot.journey.fieldLog?.contractFulfilled).toBe(true);
  expect(slot.journey.fieldLog?.samples).toEqual(original.journey.fieldLog?.samples);
  await expect(page.locator('#rear-objectives')).toHaveAccessibleDescription(/Retrieval authorized.*Awaiting your request/);
  await expect(page.locator('#rear-transmit-report')).toHaveText('Review retrieval authorization');
  await click('rear-transmit-report');
  await click('confirm-retrieval');
  await expect(canvas).toHaveAttribute('data-retrieval','film');
  await page.keyboard.press('Escape');
  await expect(credits).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(credits).toHaveAttribute('data-stage','complete');
  await click('ending-continue');
  await tick(.4,2);
  await click('leave-window');
  await tick(.5,2);
  await page.keyboard.down('s');
  await tick(.22,28);
  await page.keyboard.up('s');
  await click('sit');
  await tick(.5,2);
  await page.keyboard.press('w');
  await tick(.5,180);
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await expect(canvas).toHaveAttribute('data-arrived','false');
  expect((await current(page)).journey.fieldLog?.contractFulfilled).toBe(true);
  expect(errors).toEqual([]);
});
