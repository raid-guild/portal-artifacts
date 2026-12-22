import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { sites } from '../src/chapter';
import { firstStorm, stormWarningSeconds } from '../src/condition';
import { WRECK } from '../src/discovery';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

const fixture = async () => parseSave(await readFile('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));

for (const [site, pose] of [
  ['Walker 17', { x: WRECK.x + 16, z: WRECK.z - 8, yaw: 0 }],
  ['White ridge', { x: sites.ridge.x + 14, z: sites.ridge.z, yaw: 0 }],
] as const) {
  test(`earned cruise waits until clear of ${site}`, async ({ page }, info) => {
    const slot = await fixture();
    slot.journey.pose = pose;
    slot.journey.throttle = .72;
    slot.journey.fieldLog!.cruiseSeconds = 60;
    const { canvas, tick, errors } = await load(page, 'cruise-departure', slot);
    const cruise = page.locator('#cruise-cancel');
    await expect(canvas).toHaveAttribute('data-cruise', 'ready');
    await page.keyboard.press('w');
    // A zero-length first frame and the following departure must keep the charge.
    await tick(0);
    await expect(cruise).not.toBeHidden();
    await tick(.5);
    await expect(canvas).toHaveAttribute('data-cruise', 'held');
    await expect(cruise).toContainText('Clearing site');
    await page.screenshot({ path: info.outputPath('clearance.jpg'), quality: 92 });
    for (let i = 0; i < 8; i++) {
      await tick(1, 8);
      if (await canvas.getAttribute('data-cruise') === 'active') break;
    }
    await expect(canvas).toHaveAttribute('data-cruise', 'active');
    await expect(cruise).toContainText(/4× cruise · (5\d|60)s/);
    await expect(canvas).toHaveAttribute('data-drive', 'walking');
    expect(errors).toEqual([]);
  });
}

test('a storm suspends charged cruise, then clear weather releases it', async ({ page }, info) => {
  const slot = await fixture();
  const log = slot.journey.fieldLog!;
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  log.journeySeconds = firstStorm + stormWarningSeconds + 1;
  log.condition!.lastStrike = 0;
  log.cruiseSeconds = 60;
  const { canvas, tick, errors } = await load(page, 'cruise-storm', slot);
  const charge = page.locator('#cruise-cancel');
  await expect(canvas).toHaveAttribute('data-cruise', 'held');
  await expect(charge).toContainText('Sandstorm');
  await page.screenshot({path: info.outputPath('sand-hold.jpg'),quality:92});
  await page.keyboard.press('r');
  await expect(page.locator('#resonance-strike')).toBeDisabled();
  await expect(page.locator('.resonance-help')).toContainText('Wait for the storm to ease');
  await page.keyboard.press('Escape');
  await page.keyboard.press('w');
  await tick(1, 12);
  await expect(canvas).toHaveAttribute('data-cruise', 'held');
  // Observe the transition itself. Time spent loading the scene can move
  // the storm forward before the test clock starts controlling frames.
  for (let elapsed = 0; elapsed < 53; elapsed++) {
    await tick(1);
    if (await canvas.getAttribute('data-cruise') === 'active') break;
  }
  await expect(canvas).toHaveAttribute('data-cruise', 'active');
  await expect(charge).toContainText(/4× cruise · (59|60)s/);
  const secondsAtRelease = Number((await charge.textContent())?.match(/(\d+)s/)?.[1]);
  await tick(1, 5);
  await expect(charge).toContainText(`4× cruise · ${secondsAtRelease - 5}s`);
  expect(errors).toEqual([]);
});

test('a throttle fault reports the limit and prevents cruise', async ({ page }, info) => {
  const slot = await fixture();
  const log = slot.journey.fieldLog!;
  slot.journey.throttle = .72;
  log.condition!.faults.push('throttle');
  log.cruiseSeconds = 60;
  const { canvas, errors } = await load(page, 'cruise-fault', slot);
  const charge = page.locator('#cruise-cancel');
  await expect(canvas).toHaveAttribute('data-throttle', '0.25');
  await expect(canvas).toHaveAttribute('data-cruise', 'blocked');
  await expect(charge).toBeHidden();
  await page.keyboard.press('h');
  await expect(charge).toContainText('Throttle fault');
  await expect(charge).toBeVisible();
  await page.keyboard.press('h');
  await page.screenshot({path: info.outputPath('throttle-warning.jpg'),quality:92});
  await page.keyboard.press('r');
  await expect(page.locator('#resonance-target')).toHaveValue('throttle');
  await expect(page.locator('#resonance-target option[value=harvest]')).toBeEnabled();
  await expect(page.locator('#resonance-target option[value=cruise]')).toHaveJSProperty('disabled', true);
  expect(errors).toEqual([]);
});

for (const [site, pose] of [
  ['Walker 17', { x: WRECK.x + 16, z: WRECK.z - 8, yaw: Math.PI }],
  ['White ridge', { x: sites.ridge.x + 14, z: sites.ridge.z, yaw: Math.PI }],
] as const) {
  test('4× engages immediately when heading away from ' + site, async ({ page }) => {
    const slot = await fixture();
    slot.journey.pose = pose;
    slot.journey.fieldLog!.cruiseSeconds = 60;
    const { canvas, tick } = await load(page, 'outbound', slot);
    await page.keyboard.press('w');
    await tick(1, 3);
    await expect(canvas).toHaveAttribute('data-cruise','active');
    await expect(page.locator('#cruise-cancel')).toContainText(/4× cruise · 5[7-9]s/);
  });
}
