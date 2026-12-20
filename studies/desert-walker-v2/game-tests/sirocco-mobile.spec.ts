import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';
import { load } from './field-trial';
import { reportReady, gardenerReady, graftReady } from '../src/research';

test('short approaches restore distinct journeys with honest research records', () => {
  for (const name of ['Sirocco', 'Research']) {
    const slot = parseSave(readFileSync('game-tests/fixtures/Walker-88-' + name + '.json', 'utf8'));
    expect(parseSave(JSON.stringify(slot))).toEqual(slot);
    const log = slot.journey.fieldLog!;
    expect(reportReady(log)).toBe(name === 'Research');
    expect(gardenerReady(log)).toBe(false);
    expect(graftReady(log)).toBe(false);
    if (name === 'Sirocco') expect(log.samples).toEqual([]);
  }
});

test('portrait fieldwork at Sirocco keeps the bench comparison on the same journey', async ({page}, info) => {
  await page.context().setOffline(true);
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {click,tick,canvas,errors} = await load(page,'88-Research');
  const current = async () => parseSave(await page.evaluate(() =>
    JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));
  const original = await current();
  const choose = async (name:string) => {
    await click('inspect');
    await page.getByRole('button',{name,exact:true}).click();
    await tick(.48);
  };
  await click('stand');
  await tick(.4,2);
  await page.keyboard.down('w');
  await tick(.22,11);
  await page.keyboard.up('w');
  await tick(.1);
  await choose('Culture bench');
  await expect(canvas).toHaveAttribute('data-camera','culture');
  await page.screenshot({timeout:60000, path:info.outputPath('phone-bench.jpg'),quality:94});
  await choose('Compare Sirocco water');
  await tick(.5,4);
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  const saved = await current();
  expect(saved.id).toBe(original.id);
  expect(saved.journey.fieldLog?.samples).toEqual(original.journey.fieldLog?.samples);
  expect(gardenerReady(saved.journey.fieldLog!)).toBe(true);
  expect(graftReady(saved.journey.fieldLog!)).toBe(true);
  await page.keyboard.press('Escape');
  await tick(.5,2);
  await page.keyboard.press('j');
  await page.locator('#survey-research').click({timeout:6000});
  const log = page.locator('#culture-log');
  await expect(log).toContainText(/Sirocco|intake/i);
  await log.locator('#graft-research').evaluate(el => el.scrollIntoView({block:'end'}));
  await page.screenshot({timeout:60000, path:info.outputPath('phone-evidence.jpg'),quality:94});
  expect(await log.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('the direct approach reveals the airship and intake without granting evidence',async({page},info)=>{
  await page.context().setOffline(true);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {canvas,tick,errors} = await load(page,'88-Sirocco');
  await page.keyboard.press('w');
  await tick(35);
  await tick(.15,3);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  const scene=page.locator('#wreck-scene');
  await expect(scene).toHaveAttribute('data-site','oasis');
  await tick(13.2);
  await page.screenshot({timeout:60000, path:info.outputPath('gondola.jpg'),quality:94});
  await tick(3.5);
  await page.screenshot({timeout:60000, path:info.outputPath('intake.jpg'),quality:94});
  await page.keyboard.press('Escape');
  await tick(.4);
  await page.keyboard.press('j');
  await page.locator('#survey-contract').click({timeout:5000});
  await expect(page.locator('#instrument')).not.toContainText(/Field report ready|Graft/i);
  expect(errors).toEqual([]);
});
