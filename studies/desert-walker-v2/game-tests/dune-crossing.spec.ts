import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { load } from './field-trial';

test('crossing the first far dune keeps both axles on a gradual slope', async ({page},info) => {
  const slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-7-Wells.json','utf8'));
  const z = -179;
  const seam = 1.6 * Math.sin(z * .17) + .65 * Math.sin(z * .39) - 374;
  slot.journey.pose = { x: seam + 5, z, yaw: 0 };
  slot.journey.route = [{ x: 0, z: 0 }, { x: seam + 5, z }];
  const {canvas,tick,click,errors} = await load(page,'Dune',slot);
  await page.keyboard.press('w');
  await tick(1);
  await click('goggles-drone');
  await tick(7);
  await expect(canvas).toHaveAttribute('data-drone-phase','survey');
  const grades: number[] = [];
  for (const [index,dt] of [6,9,9].entries()) {
    await tick(dt);
    grades.push(Math.abs(Number(await canvas.getAttribute('data-grade'))));
    await page.screenshot({path:info.outputPath('dune-'+index+'.jpg'),quality:94});
  }
  console.log('axle gradients',grades);
  expect(Number(await canvas.getAttribute('data-world-x'))/1.5).toBeLessThan(seam);
  expect(Math.max(...grades)).toBeLessThan(.45);
  expect(errors).toEqual([]);
});
