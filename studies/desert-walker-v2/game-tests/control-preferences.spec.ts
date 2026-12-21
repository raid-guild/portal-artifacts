import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { load } from './field-trial';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;

async function bind(page: Page, action: string, key: string) {
  const binding = page.locator('#bind-' + action);
  await binding.click();
  await page.keyboard.press(key);
  return binding;
}

test('controls persist, reject conflicts, and restore defaults', async ({ page }, info) => {
  await page.goto(url);
  await page.click('#game-settings');
  await page.click('#settings-controls');
  const settings = page.locator('#game-dialog');
  await expect(settings).toHaveAttribute('data-page', 'controls');
  await expect(await bind(page, 'w', 's')).toHaveText('Press a key');
  await expect(page.locator('#game-binding-status')).toContainText('S already controls');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#game-binding-status')).toContainText('Navigation keys are reserved');
  await page.keyboard.press('Escape');
  await expect(settings).toBeVisible();
  await expect(page.locator('#bind-w')).toHaveText('W');
  await expect(await bind(page, 'w', 'z')).toHaveText('Z');
  await page.locator('#look-sensitivity').press('End');
  await page.check('#look-invert-y');
  await page.check('#look-capture');
  await expect(page.locator('#look-sensitivity')).toHaveValue('200');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#look-sensitivity').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('controls-landscape.jpg'), quality: 94 });
  await page.click('#game-back');
  await expect(settings).toHaveAttribute('data-page', 'settings');
  await page.reload();
  await page.click('#game-settings');
  await page.click('#settings-controls');
  await expect(page.locator('#look-sensitivity')).toHaveValue('200');
  await expect(page.locator('#look-invert-y')).toBeChecked();
  await expect(page.locator('#look-capture')).toBeChecked();
  await expect(page.locator('#bind-w')).toHaveText('Z');
  await page.click('#reset-controls');
  await expect(page.locator('#look-sensitivity')).toHaveValue('100');
  await expect(page.locator('#look-invert-y')).not.toBeChecked();
  await expect(page.locator('#look-capture')).not.toBeChecked();
  await expect(page.locator('#bind-w')).toHaveText('W');
});

test('changes from the pause menu affect the cockpit immediately', async ({ page }) => {
  const { canvas, tick, click, errors } = await load(page, '7-Wells');
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  await page.click('#game-menu');
  await page.click('#game-controls');
  await bind(page, 'w', 'z');
  await bind(page, 'd', '8');
  await bind(page, 'j', 'k');
  await bind(page, 'p', 'f');
  await page.locator('#look-sensitivity').press('End');
  await page.check('#look-invert-y');
  await page.click('#game-back');
  await page.click('#resume-journey');

  const pitch = () => page.evaluate(() => {
    const camera = window.walkerGait!.camera;
    return camera.getWorldDirection(camera.position.clone()).y;
  });
  const before = await pitch();
  await page.keyboard.press('ArrowUp');
  expect(await pitch()).toBeLessThan(before - .05);
  await page.keyboard.press('f');
  await expect(canvas).toHaveAttribute('data-periscope', 'active');
  await page.keyboard.press('f');
  await expect(canvas).toHaveAttribute('data-periscope', 'stowed');

  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await click('stabilize');
  await page.keyboard.press('z');
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(page.locator('#switch-warning')).toHaveText('Release stabilizers to walk');
  await click('stabilize');
  await expect(page.locator('#switch-warning')).toBeEmpty();
  await page.keyboard.press('z');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  const heading = () => canvas.evaluate(node => Number((node as HTMLCanvasElement).dataset.heading));
  // Let the engine start and the first foot leave the ground before measuring yaw.
  await tick(.1, 32);
  const straight = await heading();
  await page.keyboard.down('8');
  await expect(page.locator('#turn-right')).toHaveAttribute('aria-pressed', 'true');
  try {
    await tick(.1, 36);
    await canvas.evaluate(node => node.dispatchEvent(new KeyboardEvent('keyup', {
      code: 'Digit8', key: '*', shiftKey: true, bubbles: true,
    })));
    await expect(page.locator('#turn-right')).toHaveAttribute('aria-pressed', 'false');
  } finally {
    await page.keyboard.up('8');
  }
  const turned = await heading();
  expect(Math.abs(turned - straight)).toBeGreaterThan(1);
  // The steering mechanism damps back to center after key-up.
  await tick(.1, 65);
  const settled = await heading();
  await tick(.1, 12);
  expect(await heading()).toBeCloseTo(settled, 2);
  await page.keyboard.press('s');

  await page.keyboard.press('k');
  const note = page.locator('#field-notes');
  await expect(note).toBeVisible();
  await note.focus();
  await page.keyboard.type('kzxf');
  await expect(note).toHaveValue('kzxf');
  await expect(canvas).toHaveAttribute('data-periscope', 'stowed');
  expect(errors).toEqual([]);
});

test('controls work for the session when preference storage fails', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'walker:controls:v1' || key === 'the-long-crossing.click-to-look') throw new Error('Unavailable');
      set.call(this, key, value);
    };
  });
  await page.goto(url);
  await page.click('#game-settings');
  await page.click('#settings-controls');
  await expect(await bind(page, 'w', 'z')).toHaveText('Z');
  await page.check('#look-invert-y');
  await page.click('#game-back');
  await page.click('#settings-controls');
  await expect(page.locator('#bind-w')).toHaveText('Z');
  await expect(page.locator('#look-invert-y')).toBeChecked();
});


test('Graft uses the configured walk, steer, gallop and park keys', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ quality: 'low', sound: false }));
    localStorage.setItem('walker:controls:v1', JSON.stringify({ bindings: { w: 'z', a: 'x', g: 'c', s: 'v' } }));
    const nativeFrame = window.requestAnimationFrame.bind(window);
    Reflect.set(window, 'waitForGraftFrame', () => new Promise<void>(resolve => {
      nativeFrame(() => nativeFrame(() => resolve()));
    }));
  });
  const { canvas, tick, click, errors } = await load(page, '91-Graft');
  await page.evaluate(() => Reflect.get(window, 'waitForGraftFrame')());
  await tick(.01);
  await expect(canvas).toHaveAttribute('data-grafted', 'true');
  const measure = () => page.evaluate(() => Reflect.get(window, 'walkerGraft').measure() as {
    motion: string; pose: { x: number; z: number; yaw: number };
  });
  await click('graft-rest');
  await page.keyboard.press('g');
  expect((await measure()).motion).toBe('rest');
  await page.keyboard.press('z');
  expect((await measure()).motion).toBe('walk');
  const before = (await measure()).pose.yaw;
  await page.keyboard.down('x');
  try { await tick(.09, 8); } finally { await page.keyboard.up('x'); }
  expect((await measure()).pose.yaw).not.toBeCloseTo(before, 2);
  await page.keyboard.press('c');
  expect((await measure()).motion).toBe('gallop');
  await page.keyboard.press('v');
  expect((await measure()).motion).toBe('rest');
  expect(errors).toEqual([]);
});
