import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sites } from '../src/chapter';
import { approachGap, oasisX, oasisZ, parkClearance, shorePoint } from '../src/shore';
import { load } from './field-trial';

type Measurement = {
  view: string;
  motion: string;
  pose: { x: number; z: number; yaw: number };
  meters: number;
  extension: number;
  charge: number;
  perfectSync: boolean;
  nextBeatSeconds: number;
  stage: string;
};

function measure(page: Page): Promise<Measurement> {
  return page.evaluate(() => Reflect.get(window, 'walkerGraft').measure());
}

async function loadWithGraftClock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ quality: 'low', sound: false }));
    const nativeFrame = window.requestAnimationFrame.bind(window);
    Reflect.set(window, 'waitForGraftFrame', () => new Promise<void>(resolve => {
      nativeFrame(() => nativeFrame(() => resolve()));
    }));
  });
  const session = await load(page, '91-Graft');
  // Let the callback queued on Chromium's clock move the live loop onto
  // field-trial's controlled frame scheduler before stepping simulation time.
  await page.evaluate(() => Reflect.get(window, 'waitForGraftFrame')());
  await session.tick(.01);
  return session;
}

test('the fused Walker travels, steers, extends Witness, and recovers from Frenzy', async ({ page }) => {
  const { canvas, tick, click, errors } = await loadWithGraftClock(page);
  await expect(canvas).toHaveAttribute('data-grafted', 'true');
  await expect(page.locator('#inspect')).toBeHidden();
  await expect(page.locator('#fieldwork-actions')).toBeHidden();
  await expect(page.locator('#field-warning')).toBeHidden();
  await expect(page.locator('#game-menu')).toBeVisible();
  const atStart = await measure(page);
  await click('graft-gallop');
  await tick(.09, 20);
  const straight = await measure(page);
  expect(straight.meters - atStart.meters).toBeGreaterThan(.8);
  // The old cabin receives no keystrokes. Steering belongs to the fused hull.
  await page.keyboard.down('a');
  await tick(.09, 8);
  await page.keyboard.up('a');
  expect((await measure(page)).pose.yaw).not.toBeCloseTo(straight.pose.yaw, 2);
  await click('graft-rest');
  const parked = await measure(page);
  await tick(.09, 9);
  expect((await measure(page)).pose).toEqual(parked.pose);
  await click('graft-witness');
  await tick(.09, 5);
  const opening = await measure(page);
  expect(opening.extension).toBeGreaterThan(0);
  expect(opening.extension).toBeLessThan(1);
  await expect(canvas).toHaveAttribute('data-witness', 'unfurling');
  await tick(.09, 22);
  await expect(canvas).toHaveAttribute('data-camera', 'graft-witness');
  const before = await canvas.getAttribute('data-graft-bearing');
  await page.keyboard.press('ArrowRight');
  await tick(.05);
  const turning = (Number(await canvas.getAttribute('data-graft-bearing')) - Number(before) + 360) % 360;
  expect(turning).toBeGreaterThanOrEqual(5);
  expect(turning).toBeLessThanOrEqual(6);
  await click('graft-witness');
  await tick(.09, 18);
  await expect(canvas).toHaveAttribute('data-witness', 'folded');
  await page.locator('#graft-heart').click();
  await expect(canvas).toBeFocused();
  await tick(.04);
  await expect(canvas).toHaveAttribute('data-camera', 'graft-heart');

  // Keep WebGL captures sparse and step the same clock through each rhythm window.
  for (let beat = 1; beat <= 6; beat++) {
    const timing = (await measure(page)).nextBeatSeconds;
    const advances = Math.ceil(timing / .08);
    await tick(timing / advances, advances);
    await page.keyboard.press('Space');
    expect((await measure(page)).charge).toBe(beat * 2);
  }
  expect((await measure(page)).stage).toBe('contraction');
  expect((await measure(page)).perfectSync).toBe(true);
  await tick(.01); // Paint the contraction and its feedback on the controlled clock.
  await expect(page.locator('#graft-beat-help')).toHaveText('Perfect Sync');
  await tick(.05, 8);
  await expect(canvas).toHaveAttribute('data-camera', 'graft-eyes');
  await tick(.09, 21);
  await expect(canvas).toHaveAttribute('data-graft-pulse', 'frenzy');
  expect(Number(await canvas.getAttribute('data-graft-speed'))).toBeGreaterThan(4.6);
  await tick(.09, 109);
  expect((await measure(page)).stage).toBe('ready');
  if (await canvas.getAttribute('data-camera') !== 'graft-heart') await click('graft-heart');
  const hiddenTravel = await page.evaluate(() => {
    const graft = Reflect.get(window, 'walkerGraft');
    graft.step(.01);
    const basin = window.walkerModel!.parent!.getObjectByName('Basin coordinates')!;
    const before = basin.position.toArray();
    const meters = graft.measure().meters as number;
    graft.step(.7);
    return { before, hidden: basin.position.toArray(), meters: graft.measure().meters - meters };
  });
  expect(hiddenTravel.meters).toBeGreaterThan(.5);
  expect(hiddenTravel.hidden).toEqual(hiddenTravel.before);
  await click('graft-tracking');
  await tick(.05);
  const revealed = await page.evaluate(() =>
    window.walkerModel!.parent!.getObjectByName('Basin coordinates')!.position.toArray());
  expect(revealed).not.toEqual(hiddenTravel.before);
  await click('graft-rest');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Journey paused', { exact: true })).toBeVisible();
  const frozen = await measure(page);
  await tick(.09, 10);
  expect((await measure(page)).pose).toEqual(frozen.pose);
  expect(errors).toEqual([]);
});

test('Gallop turns away from the lake and clears the Sirocco berth', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ quality: 'low', sound: false }));
  });
  const slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  const shore = shorePoint(.24, parkClearance + .2);
  const start = { x: sites.oasis.x + shore.x, z: sites.oasis.z + shore.z, yaw: -.24 };
  Object.assign(slot.journey, { pose: start, arrived: true });
  const { click, errors } = await load(page, '91-Graft-Shore', slot);
  await click('graft-gallop');
  const gaps = await page.evaluate(({ sitesX, sitesZ, fallbackX, fallbackZ }) => {
    const graft = Reflect.get(window, 'walkerGraft');
    const poses = [];
    for (let sample = 0; sample < 12; sample++) {
      graft.step(.5);
      const { x, z } = graft.measure().pose;
      poses.push([x - sitesX + fallbackX, z - sitesZ + fallbackZ]);
    }
    return poses;
  }, { sitesX: sites.oasis.x, sitesZ: sites.oasis.z, fallbackX: oasisX, fallbackZ: oasisZ });
  for (const [x, z] of gaps) expect(approachGap(x, z)).toBeGreaterThan(-.005);
  const end = await measure(page);
  expect(Math.hypot(end.pose.x - start.x, end.pose.z - start.z)).toBeGreaterThan(4);
  expect(end.meters).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test.describe('Graft touch controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the Heart is easy to tap and the Clipboard pauses free play', async ({ page }, info) => {
    const { canvas, tick, errors } = await loadWithGraftClock(page);
    await page.locator('#graft-heart').tap();
    await tick(.06, 3);
    await expect(canvas).toHaveAttribute('data-camera', 'graft-heart');
    const button = page.locator('#graft-strike');
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await expect(button).toBeVisible();
      const rect = (await button.boundingBox())!;
      expect(rect.width).toBeGreaterThanOrEqual(240);
      expect(rect.height).toBeGreaterThanOrEqual(72);
      expect(rect.y).toBeGreaterThan(0);
      expect(rect.y + rect.height).toBeLessThan(height);
      await page.screenshot({ path: info.outputPath('heart-' + width + '.jpg'), quality: 90 });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const advance = async (seconds: number) => {
      const frames = Math.max(1, Math.ceil(seconds / .08));
      await tick(seconds / frames, frames);
    };
    await advance((await measure(page)).nextBeatSeconds);
    await advance((await measure(page)).nextBeatSeconds - .175);
    await expect(button).toHaveAttribute('data-on-beat', '');
    await button.tap();
    expect((await measure(page)).charge).toBe(1);
    await advance((await measure(page)).nextBeatSeconds);
    await advance((await measure(page)).nextBeatSeconds + .175);
    await canvas.tap({ position: { x: 180, y: 250 } });
    expect((await measure(page)).charge).toBe(2);

    await page.locator('#graft-tracking').tap();
    await tick(.05);
    await expect(button).toBeHidden();
    await page.locator('#graft-walk').tap();
    await tick(.09, 8);
    await page.locator('#graft-clipboard').tap();
    await expect(page.getByRole('heading', { name: 'Survey clipboard' })).toBeVisible();
    await expect(page.locator('#clipboard canvas')).toBeVisible();
    const atOpen = await measure(page);
    await tick(.09, 8);
    expect((await measure(page)).pose).toEqual(atOpen.pose);
    await page.locator('#field-notes').fill('Seen from Graft');
    await page.locator('#photo-journal').tap();
    await expect(page.getByRole('heading', { name: 'Photos', exact: true })).toBeVisible();
    await page.locator('#photo-back').tap();
    await expect(page.locator('#field-notes')).toHaveValue('Seen from Graft');
    await page.locator('#put-down').tap();
    await tick(.09, 8);
    expect((await measure(page)).meters).toBeGreaterThan(atOpen.meters);
    await expect(page.locator('#inspect')).toBeHidden();
    expect(errors).toEqual([]);
  });
});
