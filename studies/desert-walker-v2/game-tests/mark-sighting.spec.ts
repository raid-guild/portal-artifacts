import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { bearingTo, MAX_WAYPOINTS } from '../src/discovery';
import { parseSave, type Slot } from '../src/saves';
import { load } from './field-trial';

test.use({ hasTouch: true });

test('the periscope marks the ground under the reticle and keeps its bearing after reload', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-8-Crosswind.json', 'utf8'));
  const { journey } = slot;
  journey.pose.yaw = -.39;
  journey.fieldLog!.pins = Array.from({ length: MAX_WAYPOINTS - 1 }, (_, index) => ({
    id: index + 1, x: -2 - index, z: -5, name: `Survey ${index + 1}`, notes: '',
  }));
  const { canvas, errors } = await load(page, '8-Crosswind', slot);
  const mark = page.locator('#scope-mark');
  const status = page.locator('#scope-mark-status');
  await page.keyboard.press('p');
  for (let count = 0; count < 4; count++) await page.keyboard.press('ArrowUp');
  await expect(mark).toBeDisabled();
  await expect(status).toHaveText('Aim at the ground');
  await expect(page.locator('#scope-photo')).toBeEnabled();

  await page.tap('#scope-reset');
  for (let count = 0; count < 8; count++) await page.keyboard.press('ArrowLeft');
  await expect(mark).toBeEnabled();
  await expect(mark).toBeInViewport();
  const reading = Number(await canvas.getAttribute('data-scope-bearing'));
  await page.screenshot({ path: info.outputPath('scope-sighting.jpg'), quality: 94 });
  await mark.tap();
  const name = page.locator('#waypoint-name');
  await expect(canvas).toHaveAttribute('data-periscope', 'stowed');
  await expect(page.locator('#instrument-title')).toHaveText('Survey clipboard');
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Sighting');
  await name.fill('Red line past the ridge');
  await page.fill('#waypoint-notes', 'Look again in clear light.');
  await page.screenshot({ path: info.outputPath('scope-sighting-pin.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');

  const saved = await page.evaluate((id: string) => {
    const journeys: Slot[] = JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!);
    return journeys.find(entry => entry.id === id)!.journey;
  }, slot.id);
  const pin = saved.fieldLog!.pins!.at(-1)!;
  expect(pin).toMatchObject({ id: MAX_WAYPOINTS, name: 'Red line past the ridge', notes: 'Look again in clear light.' });
  expect(pin.wellId).toBeUndefined();
  expect(saved.fieldLog?.chapter?.visited).toEqual(journey.fieldLog?.chapter?.visited);
  expect(Math.hypot(pin.x - journey.pose.x, pin.z - journey.pose.z)).toBeGreaterThan(10);
  const bearing = bearingTo(journey.pose, pin);
  expect(Math.abs(((bearing - reading + 540) % 360) - 180)).toBeLessThan(8);
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-gyro-target', String(bearing).padStart(3, '0'), { timeout: 60000 });
  await page.keyboard.press('p');
  await expect(mark).toBeDisabled();
  await expect(status).toHaveText('Chart full · Remove a waypoint');
  expect(errors).toEqual([]);
});

test('the periscope cannot mark through a sandstorm', async ({ page }) => {
  const { canvas, refresh, errors } = await load(page, '752-Storm');
  await page.keyboard.press('p');
  await refresh(21);
  await expect(canvas).toHaveAttribute('data-storm-stage', 'peak');
  await expect(page.locator('#scope-mark')).toBeDisabled();
  await expect(page.locator('#scope-mark-status')).toHaveText('Ground obscured');
  expect(errors).toEqual([]);
});
