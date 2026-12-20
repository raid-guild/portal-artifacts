import { test, expect, type Page } from '@playwright/test';
import { load } from './field-trial';

const saved = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0].journey.fieldLog);

for (const portrait of [false, true]) test('First culture ' + (portrait ? 'portrait still' : 'desktop emergence'), async ({page}, info) => {
  if (portrait) await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion: portrait ? 'reduce' : 'no-preference'});
  const { canvas, tick, click, errors } = await load(page, '8-Lab');
  const shot = (name:string) => page.screenshot({path:info.outputPath((portrait?'phone-':'')+name+'.jpg'),quality:94});
  const choose = async (name:string) => {
    await click('inspect');
    await page.getByRole('button',{name,exact:true}).click();
    await tick(.48);
  };
  if (portrait) { await page.keyboard.press('w'); await tick(.2,9); }
  await click('stand');
  await tick(.4,2);
  await page.keyboard.down('w');
  await tick(.22,11);
  await page.keyboard.up('w');
  await tick(.1);
  await choose('Culture bench');
  await expect(canvas).toHaveAttribute('data-camera','culture');
  await shot('bench');
  const metrics = JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  console.log('bench',page.viewportSize(),metrics);
  expect(metrics.estimatedTextureBytes).toBeLessThanOrEqual(24_000_000);
  expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
  const target = async (name:string) => {
    const point = await page.evaluate(name => {
      const camera = window.walkerGait!.camera;
      const part = window.walkerModel!.getObjectByName('Culture '+name)!;
      const pos = part.getWorldPosition(camera.position.clone()).project(camera);
      const rect = document.querySelector('#walker')!.getBoundingClientRect();
      return [rect.left + (1+pos.x)*rect.width/2, rect.top+(1-pos.y)*rect.height/2];
    },name);
    await page.mouse.click(point[0],point[1]);
    await tick(.55,2);
  };
  if (portrait) {
    await choose('Observe worm dish');
    await choose('Observe blossom dish');
  } else {
    await target('flower dish');
    expect((await saved(page)).chapter.culture).toEqual({flower:true});
    await target('worm dish');
  }
  await shot('observations');
  if (portrait) await choose('Calibrate culture');
  else await target('calibration switch');
  const unit = page.locator('#resonance-unit');
  await expect(unit).toHaveAttribute('data-target','culture');
  await page.keyboard.press('Escape');
  expect((await saved(page)).chapter.culture.shoot).toBeUndefined();
  await click('inspect');
  await page.getByRole('button',{name:'Calibrate culture',exact:true}).click();
  await page.locator('#resonance-assist').check();
  await page.locator('#resonance-strike').focus();
  for(let i=0;i<3;i++){
    await tick(.725,i ? 2 : 1);
    await page.keyboard.press('Space');
  }
  await expect(unit).toHaveAttribute('data-state','charged');
  await tick(.1);
  await tick(.9);
  await expect(canvas).toHaveAttribute('data-culture-scene',portrait?'still':'playing');
  const log=await saved(page);
  expect(log.chapter.culture.shoot).toBe(true);
  expect(log.samples).toEqual(expect.arrayContaining(['worm','flower']));
  await tick(.3);
  if(!portrait){
    await shot('sand');
    await expect(page.locator('#game-menu')).toBeHidden();
    await click('game-menu');
    await expect(page.locator('#resume-journey')).toBeVisible();
    await tick(12);
    await click('resume-journey');
    await tick(.05);
    await expect(canvas).toHaveAttribute('data-culture-scene','playing');
    await tick(.35,10);
    await shot('stem');
    await tick(.3,11);
  }
  await shot('leaves');
  if (portrait) await expect(canvas).toHaveAttribute('data-drive','walking');
  if(portrait) await page.keyboard.press('Escape');
  else await tick(.4,6);
  await expect(canvas).toHaveAttribute('data-culture-scene','complete');
  await choose('Find harvester at Pump House Six');
  await expect(unit).toHaveCount(0);
  expect((await saved(page)).chapter.culture.armed).toBeUndefined();
  await click('leave-window');
  await tick(.5);
  await expect(canvas).toHaveAttribute('data-camera','deck');
  if (!portrait) {
    await page.click('#game-menu');
    await page.click('#return-to-title');
    await page.click('#continue-journey');
    await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
    await expect(canvas).not.toHaveAttribute('data-culture-scene',/playing|still/);
    expect(await page.evaluate(()=>window.walkerModel!.getObjectByName('First green shoot')!.visible)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('Field trial grows on new tracks, survives Continue and leaves the clipboard intact',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {canvas,tick,click,errors}=await load(page,'8-Green-Trail');
  const blades=()=>page.evaluate(()=>{
    const trail = window.walkerModel!.parent!.getObjectByName('First culture · tread seedlings');
    return trail?.visible ? (trail as import('three').Mesh).geometry.drawRange.count : 0;
  });
  expect(await blades()).toBe(0);
  await page.keyboard.press('j');
  await page.click('#survey-research');
  await expect(page.locator('#culture-log #combined-culture')).toHaveAttribute('data-growth','true');
  await page.screenshot({path:info.outputPath('log.jpg')});
  await page.keyboard.press('Escape');
  await page.keyboard.press('w');
  await tick(.2,45);
  await expect(canvas).toHaveAttribute('data-drive','walking');
  expect(await blades()).toBeGreaterThan(0);
  await click('goggles-drone');
  await tick(.2);
  await click('drone-launch');
  await tick(.2,26);
  await page.getByRole('button',{name:'Controls',exact:true}).click();
  await page.locator('[data-drone-view="trail"]').click();
  await tick(.2,22);
  await page.getByRole('button',{name:'Hide controls',exact:true}).click();
  await tick(.2);
  await page.screenshot({path:info.outputPath('trail.jpg'),quality:95});
  await page.keyboard.press('Escape');
  await tick(.2,25);
  await page.click('#game-menu');
  const before=await blades();
  expect(before).toBeGreaterThan(0);
  await page.click('#return-to-title');
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const culture = (await saved(page)).chapter.culture;
  expect(culture.pairsUsed).toBe(1);
  const contacts = culture.trail;
  expect(contacts.length).toBeGreaterThan(0);
  expect(contacts.length).toBeLessThanOrEqual(24);
  expect(await blades()).toBe(before);
  await expect(canvas).not.toHaveAttribute('data-culture-scene',/playing|still/);
  expect(errors).toEqual([]);
});

test('Propagation is a separate, cancelable circuit. A parked Walker spends no loads', async ({page},info)=>{
  const {canvas,tick,click,errors} = await load(page,'8-Propagation');
  const unit=page.locator('#resonance-unit');
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22,11);
  await page.keyboard.up('w');
  await tick(.1);
  const choose=async(name:string)=>{
    await click('inspect');
    await page.getByRole('button',{name,exact:true}).click();
  };
  await choose('Culture bench');
  await tick(.5);
  await expect(page.locator('#culture-note')).toHaveText('Propagation ready');
  await page.screenshot({timeout:60000,path:info.outputPath('ready.jpg'),quality:94});
  await choose('Propagation');
  await expect(unit).toHaveAttribute('data-target','propagation');
  await expect(page.locator('#resonance-target')).toBeDisabled();
  await page.keyboard.press('Escape');
  expect((await saved(page)).chapter.culture.armed).toBeUndefined();
  await choose('Propagation');
  await page.locator('#resonance-assist').check();
  await page.locator('#resonance-strike').focus();
  await page.screenshot({timeout:60000,path:info.outputPath('circuit.jpg'),quality:94});
  for(let i=0;i<3;i++){
    await tick(.725,i?2:1);
    await page.keyboard.press('Space');
  }
  await expect(unit).toHaveAttribute('data-state','charged');
  await tick(.1);
  await tick(.9);
  await expect(unit).toHaveCount(0);
  await expect(canvas).not.toHaveAttribute('data-culture-scene',/playing|still/);
  const log=await saved(page);
  expect(log.chapter.culture.armed).toBe(true);
  expect(log.chapter.culture.pairsUsed).toBeUndefined();
  await expect(page.locator('#culture-note')).toHaveText('Propagation armed');
  await choose('Stop propagation');
  await expect(page.locator('#culture-note')).toHaveText('Propagation ready');
  expect((await saved(page)).chapter.culture.armed).toBeUndefined();
  await click('leave-window');
  await tick(.5);
  await page.keyboard.press('j');
  await page.click('#survey-research');
  await expect(page.locator('#propagation-vats')).toContainText('Red 1 · Black 1');
  await page.screenshot({timeout:60000,path:info.outputPath('armed-log.jpg'),quality:94});
  expect(errors).toEqual([]);
});

test('A legacy partial charge completes its original batch and warns when the vats are empty', async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  const {tick,errors}=await load(page,'8-Half-Charge');
  const check=async(status:string)=>{
    await page.keyboard.press('j');
    await page.click('#survey-research');
    await expect(page.locator('#propagation-vats')).toContainText('Red 0 · Black 0');
    await expect(page.locator('#propagation-status')).toContainText(status);
  };
  await check('12 steps left');
  await page.screenshot({timeout:60000,path:info.outputPath('phone-log.jpg'),quality:94});
  await page.keyboard.press('Escape');
  await page.keyboard.press('w');
  const notice = page.locator('#fieldwork-status[data-propagation="paused"]');
  for (let i = 0; i < 20 && !await notice.isVisible(); i++) await tick(.2, 8);
  await expect(notice).toContainText('Propagation paused · Harvest one load for each vat');
  await check('Harvest one load for each vat');
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  const culture=(await saved(page)).chapter.culture;
  expect(culture.trail).toHaveLength(24);
  expect(culture.remaining).toBeUndefined();
  expect(culture.pairsUsed).toBe(1);
  expect(errors).toEqual([]);
});
