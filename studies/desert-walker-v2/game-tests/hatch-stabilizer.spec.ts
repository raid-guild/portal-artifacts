import { boardPilotSeat } from './embark';
import { expect, test } from '@playwright/test';
import { clock } from './field-trial';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('the hatch stabilizer works from the aisle and keeps the open hatch interlock', async ({ page }, info) => {
  await page.setViewportSize({ width: 970, height: 730 });
  await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export');
  await page.click('#new-journey');
  await page.fill('#journey-name', 'Hatch stabilizer');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const tick = await clock(page);

  await page.locator('#stand').click();
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22, 11);
  await page.keyboard.up('w');
  await tick(.1);

  const point = (name: string) => page.evaluate(name => {
    const { camera, renderer } = window.walkerGait!;
    const model = window.walkerModel!;
    const button = model.getObjectByName(name)!;
    const location = button.getWorldPosition(camera.position.clone());
    camera.lookAt(location);
    renderer.render(model.parent!, camera);
    const rect = document.querySelector('#walker')!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, name);
  const clickButton = async (name: string, prompt: string) => {
    const target = await point(name);
    await page.mouse.move(target.x + 1, target.y);
    await page.mouse.move(target.x, target.y);
    await expect(page.locator('#object-tag')).toHaveText(prompt);
    await page.mouse.click(target.x, target.y);
  };
  const stabilizer = 'Hatch stabilizer pushbutton';
  const hatch = 'Side hatch pushbutton';
  await expect(canvas).toHaveAttribute('data-stable', 'false');
  await clickButton(stabilizer, 'Stabilize');
  await expect(canvas).toHaveAttribute('data-stable', 'true');
  await page.screenshot({ path: info.outputPath('hatch-stabilizer.jpg'), quality: 92 });
  await clickButton(hatch, 'Open side hatch');
  await tick(5);
  await expect(canvas).toHaveAttribute('data-hatch', 'open');

  await clickButton(stabilizer, 'Close the side hatch to release stabilizers');
  await expect(canvas).toHaveAttribute('data-stable', 'true');
  await expect(page.locator('#switch-warning')).toContainText('Close the side hatch to release stabilizers');
  await clickButton(hatch, 'Close side hatch');
  await tick(5);
  await expect(canvas).toHaveAttribute('data-hatch', 'closed');
  await clickButton(stabilizer, 'Release stabilizers');
  await expect(canvas).toHaveAttribute('data-stable', 'false');
});
