import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Slot } from '../src/saves';
import { load } from './field-trial';

function approach() {
  const slot: Slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-17-Beyond-the-Ridge.json', 'utf8'));
  slot.journey.pose.x = -96;
  slot.journey.route = [{ x: 0, z: 0 }, { x: -96, z: -60 }];
  slot.journey.throttle = .75;
  slot.journey.fieldLog = {
    seen: true, recovered: false, notes: '',
    condition: { faults: [], goggles: 'worn', wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1 },
  };
  return slot;
}

test('first approach recalls a launched remote drone without a manual intervention', async ({ page }) => {
  const { canvas, tick, errors } = await load(page, 'drone-approach', approach());
  await page.keyboard.press('w');
  await page.click('#goggles-drone');
  await tick(1, 6);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(canvas).toHaveAttribute('data-drone-remote', 'true');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');

  await tick(54);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'returning');
  await expect(page.locator('#drone-panel')).toBeHidden();
  await expect(canvas).not.toHaveAttribute('data-drone-remote', 'true');
  await expect(canvas).toBeFocused();
  await expect(page.locator('#orders-message')).toContainText('Wait for the drone to return.');
  await expect(page.locator('#wreck-scene')).toBeHidden();

  await tick(6);
  await tick(.1, 3);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
  await expect(canvas).toHaveAttribute('data-wreck-scene', 'playing');
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site', 'wreck');
  await page.keyboard.press('Escape');
  await tick(.1, 3);
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  await expect(canvas).toHaveAttribute('data-wreck-scene', 'complete');
  await page.keyboard.press('w');
  await tick(2);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(page.locator('#wreck-scene')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the arrival waits for dock charging and for the pilot to get up from the bunk', async ({ page }) => {
  const slot = approach();
  slot.journey.battery = .28;
  const { canvas, tick, errors } = await load(page, 'bunk-approach', slot);
  await page.keyboard.press('w');
  await tick(1);
  await page.click('#stand');
  await tick(.45);
  await page.keyboard.down('w');
  await tick(.22, 21);
  await page.keyboard.up('w');
  await tick(.1);
  await page.click('#inspect');
  await page.getByRole('button', { name: 'Lie down on bunk' }).click();
  await tick(.5);
  await expect(canvas).toHaveAttribute('data-camera', 'bunk');
  await page.click('#goggles-drone');
  await tick(6);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');

  await tick(60);
  await tick(6);
  await tick(.2, 3);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
  await expect(canvas).toHaveAttribute('data-camera', 'bunk');
  await expect(page.locator('#orders-message')).toContainText('Wait for the drone to charge.');
  await tick(18);
  await expect(page.locator('#orders-message')).toContainText('Get up from the bunk.');
  await expect(page.locator('#wreck-scene')).toBeHidden();
  await page.getByRole('button', { name: 'Get up', exact: true }).click();
  await tick(.2, 3);
  await expect(canvas).toHaveAttribute('data-wreck-scene', 'playing');
  await page.keyboard.press('Escape');
  await tick(.2, 3);
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await expect(canvas).toHaveAttribute('data-wreck-scene', 'complete');
  await expect(page.locator('#orders-message')).not.toContainText('Get up from the bunk.');
  expect(errors).toEqual([]);
});
