import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Slot } from '../src/saves';
import { clock } from './field-trial';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export';
const storage = 'the-long-crossing.journeys.v1';

async function arrivalSlot() {
  const slot: Slot = JSON.parse(await readFile('game-tests/fixtures/Walker-17-Beyond-the-Ridge.json', 'utf8'));
  slot.journey.pose.x = -111;
  slot.journey.throttle = 1;
  slot.journey.fieldLog = { seen: true, recovered: false, notes: '', journeySeconds: 453 };
  return slot;
}

async function continueJourney(page: Page) {
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  return clock(page);
}

test('a sandstorm defers Walker 17 through save and reload, then launches once', async ({ page }, info) => {
  const slot = await arrivalSlot();
  await page.goto(url);
  await page.evaluate(({ storage, slot }) => localStorage.setItem(storage, JSON.stringify([slot])), { storage, slot });
  await page.reload();
  let advance = await continueJourney(page);
  const canvas = page.locator('#walker');
  const wait = page.locator('#orders-message');
  const scene = page.locator('#wreck-scene');
  await expect(canvas).toHaveAttribute('data-storm-stage', 'peak');
  await page.keyboard.press('w');
  await advance(.5, 15);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(scene).toBeHidden();
  await expect(wait).toContainText('Wait for the sand to clear');
  await page.screenshot({ path: info.outputPath('storm-arrival.jpg'), quality: 92 });
  await page.click('#game-menu');
  await page.click('#save-journey');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)[0] as Slot, storage);
  expect(saved.journey.fieldLog?.wreckSurveyPending).toBe(true);
  expect(saved.journey.fieldLog?.approachShown).toBeUndefined();

  await page.reload();
  advance = await continueJourney(page);
  await expect(wait).toContainText('Wait for the sand to clear');
  await page.keyboard.press('t');
  await expect(page.locator('#instrument')).toBeVisible();
  await advance(90);
  // Reduced-motion browsers may be waiting on an idle timer instead of an animation frame.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(canvas).toHaveAttribute('data-storm-stage', 'clear');
  await expect(scene).toBeHidden();
  await page.keyboard.press('Escape');
  await advance(.1, 3);
  await expect(scene).toBeVisible();
  await expect(scene).toHaveAttribute('data-site', 'wreck');
  await expect(wait).not.toContainText('Wait for the sand to clear');
  await page.keyboard.press('Escape');
  await advance(.4, 3);
  await expect(scene).toBeHidden();
  await page.click('#game-menu');
  await page.click('#save-journey');
  const completed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)[0] as Slot, storage);
  expect(completed.journey.fieldLog?.approachShown).toBe(true);
  expect(completed.journey.fieldLog?.wreckSurveyPending).toBeUndefined();
});

test('a grounded drone leaves the survey pending until Resonance repairs it', async ({ page }) => {
  const slot = await arrivalSlot();
  slot.journey.fieldLog = {
    seen: true, recovered: false, notes: '', wreckSurveyPending: true,
    condition: { faults: ['drone'], goggles: 'missing', wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1 },
  };
  slot.journey.pose.x = -112;
  await page.goto(url);
  await page.evaluate(({ storage, slot }) => localStorage.setItem(storage, JSON.stringify([slot])), { storage, slot });
  await page.reload();
  const advance = await continueJourney(page);
  await expect(page.locator('#orders-message')).toContainText('Repair the drone with Resonance');
  await page.keyboard.press('r');
  await page.selectOption('#resonance-target', 'drone');
  await page.check('#resonance-assist');
  await page.locator('#resonance-strike').focus();
  for (let i = 0; i < 3; i++) {
    if (i) await advance(.725);
    await advance(.725);
    await page.keyboard.press('Space');
  }
  await advance(1);
  await expect(page.locator('#walker')).toHaveAttribute('data-faults', '');
  await advance(.1, 3);
  await expect(page.locator('#wreck-scene')).toBeVisible();
});

test('legacy gear recovery leaves explicit uncollected goggles alone', async () => {
  const { parseSave } = await import('../src/saves');
  const slot = await arrivalSlot();
  slot.journey.fieldLog!.recovered = true;
  expect(parseSave(JSON.stringify(slot)).journey.fieldLog?.condition?.goggles).toBe('broken');
  slot.journey.fieldLog!.condition = { faults: [], goggles: 'missing', wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1 };
  expect(parseSave(JSON.stringify(slot)).journey.fieldLog?.condition?.goggles).toBe('missing');
});
