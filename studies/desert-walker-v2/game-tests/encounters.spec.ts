import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { clock } from './field-trial';
import type { Slot } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';
const key = 'the-long-crossing.journeys.v1';
const canvasSelector = '#walker';

async function fixture(name: string): Promise<Slot> {
  return JSON.parse(await readFile('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));
}

async function open(page: Page, slot: Slot) {
  await page.goto(url);
  await page.evaluate(({ key, slot }) => localStorage.setItem(key, JSON.stringify([slot])), { key, slot });
  await page.reload();
  return continueJourney(page);
}

async function continueJourney(page: Page) {
  await page.click('#continue-journey');
  await expect(page.locator(canvasSelector)).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  return clock(page);
}

test('a full-speed worm approach parks once and permits rear monitor replay', async ({ page }, info) => {
  test.setTimeout(260_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const slot = await fixture('754-Worm-Approach');
  let advance = await open(page, slot);
  const canvas = page.locator(canvasSelector);
  const scene = page.locator('#wreck-scene');
  const click = (id: string) => page.locator('#' + id).evaluate((button: HTMLButtonElement) => button.click());
  await page.keyboard.press('w');
  await advance(10);
  await expect(canvas).toHaveAttribute('data-cruise', 'active');
  await advance(75);
  await advance(.2, 3);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(scene).toBeVisible();
  await expect(scene).toHaveAttribute('data-site', 'worms');
  await advance(15);
  await expect(scene).toHaveAttribute('data-shot', 'worms');
  // The trial holds performance.now still, so use the native clock to time warm frames.
  const costs = await canvas.evaluate(el => {
    const now = () => Performance.prototype.now.call(performance);
    return Array.from({ length: 4 }, () => {
      const start = now();
      window.dispatchEvent(new CustomEvent('land-advance', { detail: .016 }));
      return { ...JSON.parse(el.getAttribute('data-frame-metrics')!), renderMs: now() - start };
    });
  });
  console.log('worm survey', costs);
  for (const sample of costs) {
    expect(sample.drawCalls).toBeLessThanOrEqual(400);
    expect(sample.triangles).toBeLessThanOrEqual(690000);
    expect(sample.estimatedSceneTextureBytes).toBeLessThanOrEqual(34000000);
  }
  await page.screenshot({ path: info.outputPath('worms-flyby.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await click('stand');
  await advance(.25);
  await page.keyboard.down('w');
  await advance(.22, 23);
  await page.keyboard.up('w');
  await advance(.1);
  await click('rear-monitor');
  await advance(.5);
  await click('drone-tab');
  await expect(page.locator('#drone-survey')).toHaveText('Survey worm bed');
  await click('drone-survey');
  await expect(scene).toBeVisible();
  await expect(scene).toHaveAttribute('data-site', 'worms');
  await page.keyboard.press('Escape');
  await click('game-menu');
  await click('save-journey');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)[0] as Slot, key);
  expect(saved.journey.fieldLog?.wormsShown).toBe(true);

  await page.reload();
  advance = await continueJourney(page);
  await page.keyboard.press('w');
  await advance(52);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(scene).toBeHidden();
});

test('a grounded blossom approach survives reload and launches once after the storm', async ({ page }, info) => {
  const slot = await fixture('First-Bloom');
  slot.journey.pose = { x: -230, z: -102, yaw: 0 };
  slot.journey.fieldLog = { seen: true, recovered: true, notes: '', approachShown: true, journeySeconds: 453 };
  let advance = await open(page, slot);
  const wait = page.locator('#orders-message');
  const scene = page.locator('#wreck-scene');
  await page.keyboard.press('w');
  await advance(.5, 20);
  await page.setViewportSize({width:1150,height:820});
  await expect(page.locator(canvasSelector)).toHaveCSS("width","1150px");
  await page.screenshot({path:info.outputPath('storm-waiting.jpg'), quality:93});
  await expect(wait).toContainText(/Blood blossoms.*sand to clear/);
  await expect(scene).toBeHidden();
  await page.click('#game-menu');
  await page.click('#save-journey');

  await page.reload();
  advance = await continueJourney(page);
  await expect(wait).toContainText(/Blood blossoms.*sand to clear/);
  await page.keyboard.press('t');
  await expect(page.locator('#instrument')).toBeVisible();
  await advance(90);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator(canvasSelector)).toHaveAttribute('data-storm-stage', 'clear');
  await expect(scene).toBeHidden();
  await page.keyboard.press('Escape');
  await advance(.1, 3);
  await expect(scene).toHaveAttribute('data-site', 'flowers');
  await expect(scene).toBeVisible();
  await page.keyboard.press('Escape');
  await advance(.1, 3);
  await expect(scene).toBeHidden();
});

test('the Walker 17 clue is visible through the departure periscope while the wreck remains hidden', async ({ page }, info) => {
  const slot = await fixture('17-Beyond-the-Ridge');
  slot.journey.pose = { x: 0, z: 0, yaw: -24 * Math.PI / 180 };
  slot.journey.fieldLog = { seen: false, recovered: false, notes: '', journeySeconds: 10 };
  await open(page, slot);
  await page.keyboard.press('p');
  const canvas = page.locator(canvasSelector);
  await expect(canvas).toHaveAttribute('data-periscope', 'active');
  await expect(canvas).toHaveAttribute('data-scope-bearing', '024');
  const scene = async (visible: boolean) => page.evaluate(visible => {
    const basin = window.walkerModel!.parent!.getObjectByName('Basin coordinates')!;
    const wreck = basin.getObjectByName('Buried survey walker')!;
    const plume = basin.getObjectByName('Walker 17 smoke plume')!;
    plume.visible = visible;
    return [wreck.visible, plume.parent === basin];
  }, visible);
  expect(await scene(true)).toEqual([false, true]);
  const full = await page.screenshot({ path: info.outputPath('departure-smoke.png') });
  await scene(false);
  await page.click('#scope-reset');
  const hidden = await page.screenshot();
  const withSmoke = PNG.sync.read(full);
  const withoutSmoke = PNG.sync.read(hidden);
  let changed = 0;
  for (let y = withSmoke.height >> 2; y < withSmoke.height * .56; y++) {
    for (let x = withSmoke.width * .375 | 0; x < withSmoke.width * .625; x++) {
      const index = (y * withSmoke.width + x) * 4;
      if (Math.abs(withSmoke.data[index] - withoutSmoke.data[index]) > 3) changed++;
    }
  }
  expect(changed).toBeGreaterThan(30);
});
