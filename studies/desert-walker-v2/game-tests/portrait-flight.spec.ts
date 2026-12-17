import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test('portrait reduced-motion survey holds on the pilot and returns to the cockpit',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  const {canvas,tick,errors}=await load(page,'17-Beyond-the-Ridge');
  await page.keyboard.press('w');
  await tick(70);
  await tick(.2);
  await expect(canvas).toHaveAttribute('data-wreck-scene','playing');
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-shot','pilot');
  await tick(2);
  await page.screenshot({path:info.outputPath('portrait-flight.jpg'),quality:95});
  await tick(4);
  await expect(canvas).toHaveAttribute('data-wreck-scene','complete');
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  expect(errors).toEqual([]);
});
