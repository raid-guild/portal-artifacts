import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 808 } });
test('holding the mobile walk arrow moves without selecting its text or opening a menu', async ({page}, info) => {
  const { canvas, tick, click, errors } = await load(page, '752-Repairs');
  await click('stand');
  await tick(.4);
  const forward = page.getByRole('button', { name: 'Walk forward' });
  await expect(forward).toBeVisible();
  const checks = await page.locator('#deck-pad button, #steering button').evaluateAll(buttons =>
    buttons.map(button => getComputedStyle(button).userSelect === 'none' &&
      !button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
  expect(checks).toEqual(Array(6).fill(true));
  const pos = () => canvas.getAttribute('data-deck-x');
  const before = await pos();
  const box = (await forward.boundingBox())!;
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await tick(.2, 5);
  await page.waitForTimeout(800); // Cross Android's long-press threshold while the finger stays down.
  await tick(.2);
  await page.screenshot({path: info.outputPath('mobile-held.jpg'),quality: 94});
  await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  await tick(.2);
  const stop = await pos();
  expect(stop).not.toBe(before);
  await tick(.2, 4);
  expect(await pos()).toBe(stop);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
  expect(errors).toEqual([]);
});

for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`touch opens nearby actions with a hold and Inspect with a tap at ${size.width}×${size.height}`, async ({ page }, info) => {
    await page.setViewportSize(size);
    const { errors } = await load(page, '7-Wells');
    const inspect = page.getByRole('button', { name: 'Inspect', exact: true });
    const wheel = page.getByRole('menu', { name: 'Nearby actions' });
    const dialog = page.locator('#instrument');
    await expect(inspect.getByText('Hold for wheel')).toBeVisible();
    const box = (await inspect.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    const session = await page.context().newCDPSession(page);
    const start = () => session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    const end = () => session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await start();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...point, y: point.y + 24 }],
    });
    await page.waitForTimeout(600);
    await expect(wheel).toBeHidden();
    await end();
    await expect(dialog).toBeHidden();

    await start();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [point, { x: point.x - 75, y: point.y + 70, id: 2 }],
    });
    await page.waitForTimeout(600);
    await expect(wheel).toBeHidden();
    await end();

    await start();
    await expect(wheel).toBeVisible();
    await end();
    await expect(dialog).toBeHidden();
    await expect(inspect).toHaveAttribute('aria-expanded', 'true');
    await expect(wheel).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('touch-wheel.jpg'), quality: 94 });
    await wheel.getByRole('menuitem', { name: 'Close', exact: true }).tap();
    await expect(wheel).toBeHidden();
    await expect(inspect).toBeFocused();
    await inspect.tap();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Pilot station')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
