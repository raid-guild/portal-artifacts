import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

const crossing = () => parseSave(readFileSync('game-tests/fixtures/Walker-84-Crossing.json', 'utf8'));
const position = (page: Page) => page.evaluate(() => {
  const walker = window.walkerModel!.parent!.getObjectByName('Automatic X19')!;
  return { x: walker.position.x, z: walker.position.z, visible: walker.visible };
});

test('an unmarked crossing parks once, frames the empty cab and keeps travelling after reload', async ({page}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const first = await load(page, '84-Crossing');
  const scene = page.locator('#wreck-scene');
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.jpg'), quality: 94 });
  await first.tick(.1);
  await shot('horizon');
  const start = await position(page);
  expect(start.visible).toBe(true);
  await page.keyboard.press('w');
  for (let i = 0; i < 18 && !(await scene.isVisible()); i++) await first.tick(.5, 3);
  await expect(scene).toHaveAttribute('data-site', 'roamer');
  await expect(first.canvas).toHaveAttribute('data-drive', 'parked');
  await first.tick(8);
  await shot('crossing');
  await first.tick(6);
  await expect(scene).toHaveAttribute('data-shot', 'roamer');
  await shot('seat');
  const end = await position(page);
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(5);
  await page.keyboard.press('Escape');
  await first.tick(.25);
  await expect(first.canvas).toHaveAttribute('data-camera','cockpit');
  await first.click('game-menu');
  await first.click('save-journey');
  const saved = parseSave(await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));
  expect(saved.journey.fieldLog!.roamerSurveyed).toBe(true);
  expect(saved.journey.fieldLog!.chapter!.surveyed).toEqual(crossing().journey.fieldLog!.chapter!.surveyed);
  await page.evaluate(() => localStorage.clear());
  const second = await load(page, 'restored', saved);
  const restored = await position(page);
  expect(Math.hypot(end.x - restored.x, end.z - restored.z)).toBeLessThan(3);
  await page.keyboard.press('w');
  await second.tick(.5, 10);
  await expect(second.canvas).toHaveAttribute('data-drive','walking');
  await expect(scene).toBeHidden();
  expect([...first.errors, ...second.errors]).toEqual([]);
});

test('a damaged drone lets the contact pass without holding the drive', async ({page}) => {
  const slot = crossing();
  slot.journey.fieldLog!.condition!.faults.push('drone');
  const {canvas, tick, errors} = await load(page, 'blocked', slot);
  await page.keyboard.press('w');
  await tick(1, 20);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(page.locator('#wreck-scene')).toBeHidden();
  expect(await canvas.getAttribute('data-survey-hold')).toBeNull();
  expect(errors).toEqual([]);
});

test('the phone survey holds a still frame and returns to the pilot', async ({page}, info) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {tick,canvas,errors} = await load(page, '84-Crossing');
  const scene = page.locator('#wreck-scene');
  await page.keyboard.press('w');
  for (let i=0; i<24 && !(await scene.isVisible()); i++) await tick(1);
  await expect(scene).toHaveAttribute('data-site','roamer');
  await page.screenshot({path:info.outputPath('phone.jpg'),quality:94});
  await tick(6);
  await expect(scene).toBeHidden();
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  expect(errors).toEqual([]);
});

test('crossing checkpoint is a regular approach and survey history is validated', () => {
  const slot = crossing();
  const log = slot.journey.fieldLog!;
  expect(log.roamerSurveyed).toBeUndefined();
  expect(log.waypoint).toBe('off');
  expect(log.chapter?.layout?.seed).toBeDefined();
  expect(log.chapter?.papers).toContain('archive');
  expect(log.chapter?.papers).not.toContain('relay');
  expect(slot.journey.route.at(-1)).toMatchObject({x:slot.journey.pose.x, z:slot.journey.pose.z});
  Object.assign(log, {roamerSurveyed: 'false'});
  expect(() => parseSave(JSON.stringify(slot))).toThrow();
});
