import { expect, test } from '@playwright/test';

type Point = [number, number, number];

test('The standing pilot can use the radio and clock, then click the chair to sit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 980, height: 712 });
  await page.goto('/?pilot&dunes&export');
  const canvas = page.locator('#walker');
  const panel = page.locator('#instrument');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await page.locator('#stand').click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');

  // Frame each physical control with the standing camera. Clicks and drags
  // still pass through the same canvas pointer handlers as gameplay.
  const aim = (target: Point | string) => page.evaluate(target => {
    const model = window.walkerModel!;
    const camera = window.walkerGait!.camera;
    const point = camera.position.clone();
    if (typeof target === 'string') model.getObjectByName(target)!.getWorldPosition(point);
    else model.localToWorld(point.set(...target));
    camera.lookAt(point);
    camera.updateMatrixWorld();
    const { left, top, width, height } = document.querySelector('#walker')!.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  }, target);
  const rotation = () => page.evaluate(() => window.walkerGait!.camera.quaternion.toArray());
  const knobRotation = () => page.evaluate(() =>
    window.walkerModel!.getObjectByName('Radio volume knob')!.quaternion.toArray());

  async function dragDial(target: string) {
    const { x, y } = await aim(target);
    const before = await rotation();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 50, y);
    await page.mouse.up();
    expect(await rotation()).toEqual(before);
    await expect(panel).toBeHidden();
  }

  async function tap(target: Point | string) {
    const { x, y } = await aim(target);
    await page.mouse.click(x, y);
  }

  const volume = await knobRotation();
  await dragDial('Radio volume knob');
  expect(await knobRotation()).not.toEqual(volume);

  await tap('Radio volume knob');
  await expect(panel.locator('h2')).toHaveText('Radio');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-camera', 'deck');

  const hour = Number(await canvas.getAttribute('data-hour'));
  await dragDial('Clock face');
  expect(Number(await canvas.getAttribute('data-hour'))).toBeCloseTo(hour + 5, 1);

  await tap('Clock face');
  await expect(panel.locator('h2')).toHaveText('Clock & weather');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-camera', 'deck');

  await page.locator('#inspect').click();
  for (const name of ['Sit down', 'Clock', 'Radio']) {
    await expect(panel.getByRole('button', { name, exact: true })).toHaveCount(1);
  }
  await page.keyboard.press('Escape');

  await tap([-2.51, 3.445, .413]);
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');

  await page.locator('#stand').click();
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => Number(await canvas.getAttribute('data-deck-x'))).toBeGreaterThan(-1.5);
  } finally {
    await page.keyboard.up('w');
  }
  await page.locator('#inspect').click();
  for (const name of ['Sit down', 'Clock', 'Radio']) {
    await expect(panel.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
