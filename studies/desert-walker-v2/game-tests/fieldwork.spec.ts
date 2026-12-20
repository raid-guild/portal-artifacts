import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chapterFor, sites } from '../src/chapter';
import { collectHarvest, growth, harvestRemaining, ripe, vatTotals } from '../src/harvest';
import { parseSave, type Slot } from '../src/saves';
import { clock, harvestBed, openHarvest, strikeHarvest } from './field-trial';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';
const key = 'the-long-crossing.journeys.v1';
const fixture = async () => parseSave(await readFile('game-tests/fixtures/Walker-75-Field-Trial.json', 'utf8'));

test('wells regrow on independent journey clocks and leave specimen jars intact', async () => {
  const slot = await fixture();
  const log = slot.journey.fieldLog!;
  log.samples = ['flower', 'glass', 'worm'];
  log.journeySeconds = 0;
  expect(collectHarvest(log, 'ridge')).toBe(false);
  chapterFor(log).harvester = true;
  expect(collectHarvest(log, 'ridge')).toBe(true);
  expect(collectHarvest(log, 'ridge')).toBe(false);
  expect(growth(log, 'ridge')).toBe(0);
  log.journeySeconds = 300;
  expect(collectHarvest(log, 'hollow')).toBe(true);
  expect(vatTotals(log)).toEqual({ flower: 1, worm: 1 });

  // A different hour and weather on reload have no effect on active journey time.
  slot.journey.hour = 22;
  slot.journey.storm = .8;
  const restored = parseSave(JSON.stringify(slot)).journey.fieldLog!;
  expect(harvestRemaining(restored, 'ridge')).toBe(900);
  expect(harvestRemaining(restored, 'hollow')).toBe(1200);
  for (const [seconds, fraction] of [[300, 0], [900, 1/6], [1140, 5/6]]) {
    restored.journeySeconds = seconds;
    expect(growth(restored, 'ridge')).toBeCloseTo(fraction);
  }
  restored.journeySeconds = 1199;
  expect(growth(restored, 'ridge')).toBeGreaterThan(.99);
  expect(collectHarvest(restored, 'ridge')).toBe(false);
  restored.journeySeconds = 1200;
  expect(ripe(restored, 'ridge')).toBe(true);
  expect(ripe(restored, 'hollow')).toBe(false);
  expect(harvestRemaining(restored, 'hollow')).toBe(300);
  restored.journeySeconds = 1500;
  expect(ripe(restored, 'hollow')).toBe(true);
  expect(collectHarvest(restored, 'ridge')).toBe(true);
  expect(collectHarvest(restored, 'hollow')).toBe(true);
  expect(vatTotals(restored)).toEqual({ flower: 2, worm: 2 });
  expect(restored.samples).toEqual(['flower', 'glass', 'worm']);
});

test('working vats accept another load after a large saved harvest', async () => {
  const slot = await fixture();
  const log = slot.journey.fieldLog!;
  log.journeySeconds = 3000;
  chapterFor(log).harvester = true;
  log.chapter!.harvests = { ridge: { at: 12, count: 5_000_000 }, worm1: { at: 13, count: 500_000 } };
  const loaded = parseSave(JSON.stringify(slot)).journey.fieldLog!;
  expect(collectHarvest(loaded, 'ridge')).toBe(true);
  expect(collectHarvest(loaded, 'worm1')).toBe(true);
  expect(vatTotals(loaded)).toEqual({ flower: 5_000_001, worm: 500_001 });
});

test('Resonance saves one load and a well pin with a grounded drone', async ({ page }, info) => {
  test.setTimeout(130_000);
  const slot = await fixture();
  slot.journey.pose = { x: sites.ridge.x + 12, z: sites.ridge.z, yaw: 0 };
  slot.journey.stable = false;
  slot.journey.battery = 1;
  const log = slot.journey.fieldLog!;
  log.journeySeconds = 90;
  const chapter = chapterFor(log);
  chapter.harvester = true;
  log.condition = { faults: ['drone'], goggles: 'worn', wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1 };
  await page.goto(url);
  await page.evaluate(({ key, slot }) => localStorage.setItem(key, JSON.stringify([slot])), { key, slot });
  await page.reload();
  await page.click('#continue-journey');
  const walker = page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const tick = await clock(page);
  const click = (id: string) => page.locator('#' + id).evaluate((b: HTMLButtonElement) => b.click());
  const savedLog = async () => (await page.evaluate(
    key => JSON.parse(localStorage.getItem(key)!)[0] as Slot, key,
  )).journey.fieldLog!;
  async function save() {
    await click('game-menu');
    await click('save-journey');
    const log = await savedLog();
    await click('resume-journey');
    return log;
  }

  const unit = await openHarvest(page);
  await strikeHarvest(page, tick, 1);
  await expect(unit).toHaveAttribute('data-charge', '2');
  await page.keyboard.press('Escape');
  await expect(unit).toBeHidden();
  expect(vatTotals(await save())).toEqual({ flower: 0, worm: 0 });

  await harvestBed(page, tick, 'red');
  await expect(walker).toHaveAttribute('data-drone-phase', 'docked');
  await page.screenshot({ path: info.outputPath('flower-harvest.jpg'), quality: 94 });
  await page.keyboard.press('r');
  const regrowing = page.locator('#resonance-target option[value="harvest"]');
  await expect(regrowing).toHaveJSProperty('disabled', true);
  await expect(regrowing).toContainText(/regrowing/i);
  await click('mark-harvest-well');
  await expect(page.locator('#waypoint-name')).toHaveValue('White ridge');
  await click('put-down');
  const after = await save();
  expect(after.chapter?.harvests?.ridge?.count).toBe(1);
  expect(after.pins?.some(pin => pin.wellId === 'ridge')).toBe(true);
  expect(after.samples).toEqual(log.samples);
  expect(vatTotals(after)).toEqual({ flower: 1, worm: 0 });
  expect(after.condition?.faults).toEqual(['drone']);
});

test('resting on the bunk clears exposure and leaves other repairs pending', async ({ page }) => {
  const slot = await fixture();
  slot.journey.fieldLog!.journeySeconds = 112;
  slot.journey.fieldLog!.condition = {
    faults: ['health', 'scope'], goggles: 'stored', wear: 0, exposure: 1, stormRisk: 0, lastStrike: -1,
  };
  await page.goto(url);
  await page.evaluate(({ key, slot }) => localStorage.setItem(key, JSON.stringify([slot])), { key, slot });
  await page.reload();
  await page.click('#continue-journey');
  const walker = page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const tick = await clock(page);
  await page.click('#stand');
  await tick(.45);
  await page.keyboard.down('w');
  await tick(.22, 21);
  await page.keyboard.up('w');
  await tick(.1);
  await page.click('#inspect');
  await page.getByRole('button', { name: 'Lie down on bunk' }).click();
  await tick(.5);
  await expect(walker).toHaveAttribute('data-camera', 'bunk');
  await page.keyboard.press('g');
  await expect(page.locator('#survey-goggles')).toBeVisible();
  await expect(page.locator('#goggles-photo')).toBeVisible();
  await expect(page.locator('#goggles-systems')).toHaveAccessibleName('Status · 2 faults');
  await page.click('#goggles-repair-health');
  await expect(page.locator('#resonance-target')).toHaveValue('health');
  await page.click('#put-down');
  await page.click('#bunk-recovery');
  await page.click('#bunk-resonance');
  await expect(page.locator('#resonance-target')).toHaveValue('health');
  await page.click('#put-down');
  await page.click('#bunk-recovery');
  await page.click('#bunk-rest');
  // The parked cabin schedules RAF through the real ambience timer. Flush
  // that frame without injecting a resize or another input to wake the game.
  async function waitForIdle(label: string) {
    await expect.poll(async () => {
      await tick(0);
      return page.locator('#fieldwork-status').textContent();
    }).toContain(label);
  }
  await tick(15);
  await waitForIdle('20 s');
  await expect(walker).toHaveAttribute('data-health-exposure', '100');
  await tick(21);
  await waitForIdle('Exposure cleared');
  await tick(1);
  await expect.poll(async () => {
    await tick(0);
    return walker.getAttribute('data-health-exposure');
  }).toBe('0');
  await expect(walker).toHaveAttribute('data-faults', 'scope');
});


test('a healthy pilot can use the bunk handset, HUD drone and Resonance under course hold', async ({ page }, info) => {
  const slot = await fixture();
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  slot.journey.throttle = .29;
  slot.journey.fieldLog!.journeySeconds = 30;
  slot.journey.fieldLog!.condition = {
    faults: [], goggles: 'worn', wear: 0, exposure: 0, stormRisk: 0, lastStrike: -1,
  };
  await page.goto(url);
  await page.evaluate(({ key, slot }) => localStorage.setItem(key, JSON.stringify([slot])), { key, slot });
  await page.reload();
  await page.click('#continue-journey');
  const walker = page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  const tick = await clock(page);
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
  await expect(walker).toHaveAttribute('data-camera', 'bunk');
  await expect(walker).toHaveAttribute('data-drive', 'walking');

  await page.screenshot({path: info.outputPath('bunk-hud.jpg'), quality: 94});
  await expect(page.locator('#goggles-photo')).toBeVisible();
  await page.click('#bunk-recovery');
  await expect(page.locator('#resonance-target')).toHaveValue('cruise');
  await expect(page.locator('#bunk-rest')).toBeHidden();
  await page.click('#put-down');
  await page.keyboard.press('r');
  await expect(page.locator('#resonance-unit')).toBeVisible();
  await page.click('#put-down');
  await page.click('#goggles-drone');
  await tick(1);
  await expect(walker).toHaveAttribute('data-drone-remote', 'true');
  await page.click('#close-drone-remote');
  await expect(page.locator('#survey-goggles')).toBeVisible();
  await expect(walker).toHaveAttribute('data-camera', 'bunk');
  await expect(walker).toHaveAttribute('data-drive', 'walking');
});
