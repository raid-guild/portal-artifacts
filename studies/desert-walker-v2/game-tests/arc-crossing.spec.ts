import { ripe } from '../src/harvest';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { bearingTo } from '../src/discovery';
import { parseSave } from '../src/saves';
import { harvestBed, load } from './field-trial';

test('a harvested wild colony survives a portable crossing with its handwritten pin and gyro bearing', async ({ page }, info) => {
  const fixture = '8-Seeded-Wells';
  const original = parseSave(await readFile('game-tests/fixtures/Walker-' + fixture + '.json', 'utf8'));
  const { canvas, click, tick, errors } = await load(page, fixture);
  await harvestBed(page, tick, 'red');
  await page.keyboard.press('r');
  await page.click('#mark-harvest-well');
  const name = 'Below the split ridge';
  const note = 'Stain unchanged after the first cut.';
  await page.fill('#waypoint-name', name);
  await page.fill('#waypoint-notes', note);
  await click('put-down');
  await tick(.2);
  await page.click('#game-menu');
  const download = page.waitForEvent('download');
  await page.click('#export-current-journey');
  const saved = parseSave(await readFile(await (await download).path(), 'utf8'));
  const log = saved.journey.fieldLog!;
  expect(log.chapter?.layout).toEqual(original.journey.fieldLog!.chapter!.layout);
  const pin = log.pins!.find(entry => entry.name === name)!;
  expect(pin.notes).toBe(note);
  expect(pin.wellId).toBe('flower5');
  expect(log.chapter?.harvests?.[pin.wellId!]?.count).toBe(1);
  expect(log.samples).toEqual(original.journey.fieldLog!.samples);
  const bearing = String(bearingTo(saved.journey.pose, pin)).padStart(3,'0');
  // Import the download into an empty save list so Continue cannot mask a bad export.
  await page.evaluate(() => localStorage.removeItem('the-long-crossing.journeys.v1'));
  await page.goto('about:blank');
  await load(page, 'imported-well', saved);
  await expect(canvas).toHaveAttribute('data-gyro-target', bearing);
  await page.keyboard.press('j');
  await expect(page.locator('#waypoint-name')).toHaveValue(name);
  await expect(page.locator('#waypoint-notes')).toHaveValue(note);
  await expect(page.locator('#instrument')).toContainText('Red vat');
  await page.screenshot({path: info.outputPath('wild-colony-pin.jpg'), quality: 92});
  expect(errors).toEqual([]);
});

test('a new contract keeps the same basin on Continue without exposing hidden beds', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href);
  await page.click('#new-journey');
  await page.fill('#journey-name', 'A basin of our own');
  await page.click('#start-journey');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-camera','monitor', {timeout:60000});
  const log = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0].journey.fieldLog);
  const initial = await log();
  expect(initial.chapter.layout).toMatchObject({ version: 1, seed: expect.any(Number) });
  expect(initial.chapter.visited).toEqual([]);
  expect(initial.waypoint).toBe('oasis');
  await page.click('#leave-window');
  await page.click('#game-menu');
  await page.click('#return-to-title');
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true', { timeout:60000 });
  await page.keyboard.press('j');
  await expect(page.locator('#instrument')).not.toContainText(/flower[56]|worm[34]|Worm bed|Blood blossoms/);
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  expect((await log()).chapter.layout).toEqual(initial.chapter.layout);
  expect(errors).toEqual([]);
});

test('an unmarked blossom is a first discovery and leaves a clear route out', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { canvas, tick, click, errors } = await load(page, '8-Seeded-Approach');
  const scene = page.locator('#wreck-scene');
  await page.keyboard.press('w');
  await tick(75);
  await tick(.2, 3);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(scene).toHaveAttribute('data-site', 'flowers');
  await expect(scene).toBeVisible();
  await tick(8.25);
  await expect(scene).toHaveAttribute('data-shot', 'flyby');
  await page.screenshot({ path: info.outputPath('wild-bloom-establishing.jpg'), quality: 94 });
  await tick(3.25);
  await expect(scene).toHaveAttribute('data-shot', 'flyby');
  await page.screenshot({ path: info.outputPath('wild-bloom-mid-pass.jpg'), quality: 94 });
  await tick(5.55);
  await expect(scene).toHaveAttribute('data-shot', 'flowers');
  await expect(scene).toBeVisible();
  await page.screenshot({ path: info.outputPath('first-wild-bloom.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await expect(scene).toBeHidden();
  await click('game-menu');
  await click('save-journey');
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0].journey.fieldLog);
  expect(log.flowersShown).toBe(true);
  expect(log.chapter.surveyed).toContain('flower5');
  expect(log.chapter.surveyed).not.toContain('ridge');
  await page.keyboard.press('Escape');
  await page.keyboard.press('w');
  await tick(1, 7);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(scene).toBeHidden();
  expect(errors).toEqual([]);
});

for (const [fixture, kind, well] of [['8-Black-Sand','worms','worm3'], ['8-Far-Bloom','flowers','flower6']] as const) {
  test('survey an unmarked colony on a different route · ' + fixture, async ({ page }, info) => {
    const { canvas, tick, click, errors } = await load(page, fixture);
    await page.keyboard.press('w');
    await tick(75);
    await tick(.2, 3);
    await expect(canvas).toHaveAttribute('data-drive', 'parked');
    await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site', kind);
    await page.screenshot({ path: info.outputPath(fixture + '.jpg'), quality: 94 });
    await tick(6);
    await expect(page.locator('#wreck-scene')).toBeHidden();
    await click('game-menu');
    await click('save-journey');
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0].journey.fieldLog);
    expect(log.chapter.surveyed).toContain(well);
    expect(log.chapter.papers).toEqual(['pump']);
    expect(errors).toEqual([]);
  });
}

test('ordinary walking regrows a harvested bed and the pause menu freezes the clock', async ({ page }) => {
  const slot = parseSave(await readFile('game-tests/fixtures/Walker-8-Seeded-Wells.json', 'utf8'));
  const start = slot.journey.fieldLog!;
  start.journeySeconds = 1160;
  start.chapter!.harvests = { flower5: { at: 0, count: 1 } };
  slot.journey.pose.yaw = Math.PI;
  const { canvas, tick, click, errors } = await load(page, 'regrowth', slot);
  const capture = async () => {
    await click('game-menu');
    const download = page.waitForEvent('download');
    await click('export-current-journey');
    return parseSave(await readFile(await (await download).path(), 'utf8')).journey.fieldLog!;
  };
  const before = await capture();
  expect(before.journeySeconds!).toBeLessThan(1200);
  expect(ripe(before, 'flower5')).toBe(false);
  await tick(300);
  await click('resume-journey');
  await page.keyboard.press('w');
  await tick(1, 10);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  const moving = await capture();
  expect(moving.journeySeconds! - before.journeySeconds!).toBeCloseTo(10, 1);
  await click('resume-journey');
  await tick(1, 31);
  const after = await capture();
  expect(after.journeySeconds! - before.journeySeconds!).toBeCloseTo(41, 1);
  expect(after.chapter!.harvests!.flower5).toEqual({ at: 0, count: 1 });
  expect(ripe(after, 'flower5')).toBe(true);
  expect(errors).toEqual([]);
});

for (const [fixture, vat] of [['8-Seeded-Wells','red'],['8-Black-Sand','black']] as const) {
  test('transfer a load to the ' + vat + ' vat from the collector checkpoint', async ({page}, info) => {
    const {canvas, tick, errors} = await load(page, fixture);
    if (vat === 'black') {
      await page.keyboard.press('w');
      await tick(75);
      await tick(.2, 3);
      await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site', 'worms');
      await tick(6);
    }
    await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
    await harvestBed(page, tick, vat);
    await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
    await page.screenshot({path:info.outputPath(vat+'.jpg')});
    expect(errors).toEqual([]);
  });
}
