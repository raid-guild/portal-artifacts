import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test('the nearby actions wheel works by mouse and keyboard and uses the existing instruments', async ({ page }, info) => {
  const { canvas, errors } = await load(page, '7-Wells');
  const menu = page.getByRole('menu', { name: 'Nearby actions' });
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const { x, y, width, height } = bounds!;
  await page.mouse.click(x + width * .47, y + height * .24, { button: 'right' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Clock', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('nearby-actions.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  const more = menu.getByRole('menuitem', { name: /^More actions, page 1 of / });
  await more.click();
  await expect(menu.getByRole('menuitem', { name: /^More actions, page 2 of / })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('ArrowRight');
  await expect(menu.getByRole('menuitem').nth(1)).toBeFocused();
  await menu.getByRole('menuitem', { name: 'Clock', exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(page.locator('#instrument')).toBeVisible();
  expect(errors).toEqual([]);
});

test('optional mouse capture falls back on denial, then releases on Escape or when opening a physical instrument', async ({ page }) => {
  const { canvas, errors } = await load(page, '7-Wells');
  const menu = page.getByRole('menu', { name: 'Nearby actions' });
  await canvas.focus();
  await page.keyboard.press('Shift+F10');
  await menu.getByRole('menuitem', { name: 'Enable click-to-look' }).click();
  await expect(page.locator('#look-note')).toContainText('Click empty space');
  // Headless Chromium grants native pointer lock inconsistently. Exercise both
  // browser callbacks without depending on the host window manager.
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
    let lock: Element | null = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => lock });
    document.exitPointerLock = () => { lock = null; document.dispatchEvent(new Event('pointerlockchange')); };
    canvas.requestPointerLock = () => {
      if (!canvas.dataset.testPermitLock) return Promise.reject(new Error('Denied by browser'));
      lock = canvas;
      document.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    };
  });
  const { x, y, width, height } = (await canvas.boundingBox())!;
  const empty = () => page.mouse.click(x + width * .47, y + height * .24);
  await empty();
  await expect(page.locator('#look-note')).toContainText('Drag to look');
  await expect(page.locator('#look-reticle')).toBeHidden();
  await canvas.evaluate(node => { (node as HTMLCanvasElement).dataset.testPermitLock = 'true'; });
  await empty();
  await expect(page.locator('#look-reticle')).toBeVisible();
  const moved = await canvas.evaluate(node => {
    const camera = window.walkerGait!.camera;
    const view = camera.quaternion.clone();
    node.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: 50, movementY: 25 }));
    return view.angleTo(camera.quaternion);
  });
  expect(moved).toBeGreaterThan(.05);
  await page.keyboard.press('Escape');
  await expect(page.locator('#look-reticle')).toBeHidden();
  await expect(page.locator('#game-dialog')).toBeHidden();
  await empty();
  await expect(page.locator('#look-reticle')).toBeVisible();
  await canvas.evaluate(() => {
    const camera = window.walkerGait!.camera;
    const clock = window.walkerModel!.getObjectByName('Clock face')!;
    camera.lookAt(clock.getWorldPosition(camera.position.clone()));
    camera.updateMatrixWorld();
  });
  await page.mouse.click(x + width * .47, y + height * .24);
  await expect(page.locator('#look-reticle')).toBeHidden();
  await expect(page.locator('#instrument')).toBeVisible();
  expect(errors).toEqual([]);
});
