import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test('Wild beds signals each passing anomaly once without stopping the crossing', async ({page},info) => {
  await page.setViewportSize({width:390,height:844});
  const { canvas, tick, click, errors } = await load(page, '84-Wilds');
  const cue = page.locator('#fieldwork-status');
  await tick(.25);
  await expect(cue).toBeHidden();
  await page.keyboard.press('w');
  const advanceTo = async (id:string) => {
    for(let i=0; i<25 && await cue.getAttribute('data-anomaly') !== id; i++) {
      await tick(12);
    }
    await expect(cue).toHaveAttribute('data-anomaly', id);
    await expect(cue).toBeVisible();
    await expect(cue).toContainText(/Anomaly detected.*\d{3}°.*\d+ m/);
    await expect(canvas).toHaveAttribute('data-drive','walking');
  };
  await advanceTo('flower7');
  await expect(page.locator('#survey-goggles #fieldwork-status')).toBeVisible();
  await expect(cue).toContainText('Blood blossoms');
  await page.screenshot({path:info.outputPath('wild-beds-phone.jpg')});
  await tick(10);
  await expect(cue).toBeHidden();
  await tick(10);
  await expect(cue).toBeHidden();
  await click('goggles-store');
  await advanceTo('worm5');
  await expect(page.locator('#fieldwork-actions #fieldwork-status')).toBeVisible();
  await expect(cue).toContainText(/worm/i);
  expect(errors).toEqual([]);
});
