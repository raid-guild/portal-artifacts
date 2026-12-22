import { expect, test } from '@playwright/test';
import { load } from './field-trial';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';

test('an approaching front grounds flight, jams the scope and clears while parked',async({page},info)=>{
  const {canvas,refresh,errors}=await load(page,'752-Storm');
  await expect(canvas).toHaveAttribute('data-storm-stage','warning');
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope','active');
  await refresh(21);
  await expect(canvas).toHaveAttribute('data-storm-stage','peak');
  await expect(canvas).toHaveAttribute('data-drone-lock',/grounded/);
  await refresh(23);
  await expect(canvas).toHaveAttribute('data-faults','scope');
  await expect(canvas).toHaveAttribute('data-periscope','stowed');
  await page.keyboard.press('p');
  await expect(page.locator('#switch-warning')).toContainText('Periscope jammed');
  console.log('front',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('front.jpg'),quality:93,timeout:60000});
  await refresh(68);
  await expect(canvas).toHaveAttribute('data-storm-stage','clear');
  await expect(canvas).toHaveAttribute('data-drone-lock','');
  await expect(canvas).toHaveAttribute('data-faults','scope');
  expect(errors).toEqual([]);
});

test('drive governor persists across throttle inputs after overheating',async({page},info)=>{
  const {canvas,tick,errors}=await load(page,'752-Wear');
  await page.keyboard.press('w');
  await tick(12);
  await expect(canvas).toHaveAttribute('data-faults','throttle');
  await expect(canvas).toHaveAttribute('data-throttle','0.25');
  await page.keyboard.press('e');
  await expect(canvas).toHaveAttribute('data-throttle','0.25');
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await page.click('#field-warning');
  await expect(page.locator('#resonance-target')).toHaveValue('throttle');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-faults','throttle');
  expect(errors).toEqual([]);
});

test('storm damage locks both monitor and drive, with individual tasks',async({page},info)=>{
  const {canvas,tick,click,errors}=await load(page,'752-Repairs');
  await expect(canvas).toHaveAttribute('data-throttle','0.25');
  await page.keyboard.press('r');
  for(const id of ['throttle','drone','scope']) await expect(page.locator('#resonance-target option[value='+id+']')).toHaveCount(1);
  console.log('repair',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('repair.jpg'),quality:93,timeout:60000});
  await page.keyboard.press('Escape');
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');await tick(.22,25);await page.keyboard.up('w');await tick(.1);
  await click('rear-monitor');await tick(.4);await click('drone-tab');
  await expect(page.locator('#drone-launch')).toBeDisabled();
  await expect(page.locator('[data-drone-view]').first()).toBeDisabled();
  await expect(canvas).toHaveAttribute('data-drone-phase','docked');
  expect(errors).toEqual([]);
});

test('walking beyond the Walker into dense dust injures the pilot on a clear day', async ({ page }) => {
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-752-Storm.json', 'utf8'));
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  slot.journey.fieldLog!.journeySeconds = 0;
  const { canvas, tick, click, refresh, errors } = await load(page, 'outside-dust', slot);
  if (await canvas.getAttribute('data-stable') !== 'true') await click('stabilize');
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22, 11);
  await page.keyboard.up('w');
  await tick(.1);
  await click('hatch-toggle');
  await tick(5);
  await click('descend');
  await tick(4);
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  await expect(canvas).toHaveAttribute('data-health-exposure', '0');
  await page.keyboard.down('s');
  await tick(.22, 65);
  await page.keyboard.up('s');
  await expect.poll(async () => Number(await canvas.getAttribute('data-dust'))).toBeGreaterThan(.95);
  await expect(canvas).toHaveAttribute('data-storm-stage', 'clear');
  await refresh(11);
  await expect(canvas).toHaveAttribute('data-faults', 'health');
  await expect(page.locator('#exposure-edge')).toBeVisible();
  expect(errors).toEqual([]);
});

test('black sand injures on foot and the red edge follows the pilot home',async({page},info)=>{
  const {canvas,tick,click,refresh,errors}=await load(page,'752-Worms');
  await click('stand');await tick(.4);
  await page.keyboard.down('w');await tick(.22,11);await page.keyboard.up('w');await tick(.1);
  await click('hatch-toggle');await tick(5);await click('descend');await tick(4);
  await expect(canvas).toHaveAttribute('data-camera','outside');
  await page.mouse.move(900,320);await page.mouse.down();await page.mouse.move(115,190);await page.mouse.up();
  await tick(.1);
  console.log('worms',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('worms.jpg'),quality:94,timeout:60000});
  await page.keyboard.down('w');await tick(.19,10);await page.keyboard.up('w');await tick(.1);
  await expect(canvas).toHaveAttribute('data-on-worms','true');
  await refresh(4);
  await expect(canvas).toHaveAttribute('data-faults',/health/);
  await expect(page.locator('#exposure-edge')).toBeVisible();
  console.log('injury',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('injury.jpg'),quality:94,timeout:60000});
  await page.keyboard.down('s');await tick(.19,14);await page.keyboard.up('s');await tick(.1);
  await expect(canvas).toHaveAttribute('data-on-worms','false');
  await click('board');await tick(5);
  await expect(canvas).toHaveAttribute('data-camera','deck');
  await expect(page.locator('#exposure-edge')).toBeVisible();
  expect(errors).toEqual([]);
});

test('plume is visible on the Walker 17 bearing',async({page},info)=>{
  const {canvas,errors}=await load(page,'17-Beyond-the-Ridge');
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope','active');
  console.log('smoke',await canvas.getAttribute('data-frame-metrics'));
  await page.screenshot({path:info.outputPath('smoke.jpg'),quality:94,timeout:60000});
  expect(errors).toEqual([]);
});

test('a mobile pilot can recall from the HUD and take shelter during a front',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  const {canvas,tick,click,refresh,errors}=await load(page,'752-Storm');
  await click('stabilize');
  await expect(canvas).toHaveAttribute('data-stable','true');
  await page.click('#goggles-equip');
  await expect(canvas).toHaveAttribute('data-goggles','worn');
  await page.screenshot({path:info.outputPath('pilot-mobile.jpg'),quality:94,timeout:60000});
  await page.locator('#goggles-drone').click();
  await tick(4);
  await expect(canvas).toHaveAttribute('data-drone-remote','true');
  await page.screenshot({path:info.outputPath('remote-mobile.jpg'),quality:94,timeout:60000});
  await refresh(19);
  await expect(canvas).not.toHaveAttribute('data-drone-remote','true');
  await expect(canvas).toHaveAttribute('data-drone-lock',/grounded/);
  await refresh(27);
  await expect(canvas).toHaveAttribute('data-drone-phase','docked');
  await expect(canvas).toHaveAttribute('data-faults','');
  await page.screenshot({path:info.outputPath('storm-mobile.jpg'),quality:94,timeout:60000});
  expect(errors).toEqual([]);
});
