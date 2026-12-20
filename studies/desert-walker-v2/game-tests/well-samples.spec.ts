import { expect, test } from '@playwright/test';
import { harvestBed, load } from './field-trial';
import { parseSave } from '../src/saves';
import { ripe, vatTotals } from '../src/harvest';

test('Black Sand still has a jar specimen after Resonance fills the black vat', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { canvas, click, tick, errors } = await load(page, '8-Black-Sand');
  await page.keyboard.press('w');
  await tick(75);
  await tick(.2, 3);
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site', 'worms');
  await tick(6);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');

  const result = await harvestBed(page, tick, 'black');
  await expect(result).toContainText('Inspect specimen');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
  await expect(page.locator('#inspect-sample')).toBeHidden();
  expect(await page.evaluate(() => window.walkerModel!.getObjectByName('Black dune worm specimen jar')?.visible)).toBe(false);

  await click('stabilize');
  await click('stand');
  await tick(.45);
  await page.keyboard.down('w');
  await tick(.2, 13);
  await page.keyboard.up('w');
  await tick(.1);
  await click('hatch-toggle');
  await tick(5);
  await click('descend');
  await tick(4);
  await expect(canvas).toHaveAttribute('data-camera', 'outside');

  // Aim at the actual seeded bed in the scene, then walk toward it.
  const drag = await page.evaluate(() => {
    const { camera, renderer } = window.walkerGait!;
    const basin = window.walkerModel!.parent!.getObjectByName('Basin coordinates')!;
    const well = basin.children.find(group => group.name === 'Worm bed' &&
      group.position.x === -329 && group.position.z === -132)!;
    const point = well.getWorldPosition(camera.position.clone()).sub(camera.position);
    const forward = camera.getWorldDirection(point.clone());
    const delta = Math.atan2(point.x, point.z) - Math.atan2(forward.x, forward.z);
    const pixels = -Math.atan2(Math.sin(delta), Math.cos(delta)) / .004;
    const { left, top, width, height } = renderer.domElement.getBoundingClientRect();
    return { from: left + width / 2 - pixels / 2, to: left + width / 2 + pixels / 2, y: top + height * .45 };
  });
  await page.mouse.move(drag.from, drag.y);
  await page.mouse.down();
  await page.mouse.move(drag.to, drag.y);
  await page.mouse.up();
  await page.keyboard.down('w');
  await tick(.18, 24);
  await page.keyboard.up('w');
  await tick(.1);

  const specimen = page.locator('#inspect-sample');
  await expect(specimen).toBeVisible();
  await page.screenshot({ path: info.outputPath('harvested-stain-specimen.jpg'), quality: 94 });
  await specimen.click();
  await expect(page.locator('#instrument-title')).toHaveText('Black dune worm');
  await page.click('#take-sample');
  await expect(specimen).toBeHidden();
  await expect(page.locator('#sample-feedback')).toContainText('secured in the specimen cabinet');
  await click('game-menu');
  await click('save-journey');
  const log = parseSave(await page.evaluate(() => JSON.stringify(
    JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0]
  ))).journey.fieldLog!;
  expect(log.samples?.filter(sample => sample === 'worm')).toEqual(['worm']);
  expect(vatTotals(log)).toEqual({ flower: 0, worm: 1 });
  expect(ripe(log, 'worm3')).toBe(false);

  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect.poll(() => page.evaluate(
    () => window.walkerModel!.getObjectByName('Black dune worm specimen jar')?.visible
  )).toBe(true);
  expect(errors).toEqual([]);
});
