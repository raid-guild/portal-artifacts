import { expect, test, type Page } from '@playwright/test';
import { load } from './field-trial';
import { parseSave } from '../src/saves';
import type { FrameMetrics } from '../src/measure';

const action = 'Spend the afternoon fishing';
const fishingUrl = 'https://artifacts.raidguild.org/the-long-afternoon/';
const storageKey = 'the-long-crossing.journeys.v1';

async function saveRecords(page: Page) {
  const records = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), storageKey);
  return records.map((record: unknown) => parseSave(JSON.stringify(record))) as ReturnType<typeof parseSave>[];
}

async function reachShore(page: Page) {
  await page.addInitScript(() => localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' })));
  const flight = await load(page, '7-Landfall');
  const { canvas, click, tick } = flight;
  const walk = async (key: string, steps: number) => {
    await page.keyboard.down(key);
    try { await tick(.2, steps + 1); }
    finally { await page.keyboard.up(key); }
    await tick(.1);
  };

  await page.keyboard.press('w');
  await tick(54);
  await tick(.15, 3);
  await page.keyboard.press('Escape');
  await tick(.25);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await click('stabilize');
  await click('stand');
  await tick(.45);
  await walk('w', 12);
  await click('hatch-toggle');
  await tick(5);
  await click('descend');
  await tick(4);
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  await page.keyboard.press('i');
  await expect(page.getByRole('button', { name: action })).toHaveCount(0);
  await page.locator('#put-down').click();
  await walk('d', 22);
  await walk('w', 9);
  return flight;
}

async function faceRod(page: Page) {
  return page.evaluate(() => {
    const { camera, renderer } = window.walkerGait!;
    const scene = window.walkerModel!.parent!;
    const rod = scene.getObjectByName('Sirocco fishing rod');
    if (!rod) throw new Error('The Sirocco fishing rod was not mounted.');
    const grip = rod.getWorldPosition(camera.position.clone());
    const distance = grip.distanceTo(camera.position);
    camera.lookAt(grip);
    renderer.render(scene, camera);
    const position = grip.project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (position.x + 1) * rect.width / 2,
      y: rect.top + (1 - position.y) * rect.height / 2,
      distance,
    };
  });
}

async function measureWarmRodFrames(page: Page) {
  const samples = await page.locator('#walker').evaluate(canvas => {
    const { info } = window.walkerGait!.renderer;
    // The parked scene redraws on foregrounding. Use that real render path
    // with the camera still aimed at the rod.
    const redraw = () => document.dispatchEvent(new Event('visibilitychange'));
    for (let warmup = 0; warmup < 3; warmup++) redraw();
    return Array.from({ length: 10 }, () => {
      const previousFrame = info.render.frame;
      redraw();
      return {
        ...JSON.parse(canvas.dataset.frameMetrics!) as FrameMetrics,
        rendered: info.render.frame > previousFrame,
        geometries: info.memory.geometries,
      };
    });
  });
  for (const sample of samples) {
    expect(sample.rendered).toBe(true);
    expect(sample.drawCalls).toBeGreaterThan(0);
    expect(sample.drawCalls).toBeLessThanOrEqual(400);
    expect(sample.triangles).toBeGreaterThan(0);
    expect(sample.triangles).toBeLessThanOrEqual(690_000);
    expect(sample.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
    expect(sample.geometries).toBe(samples[0].geometries);
  }
  console.log('Sirocco rod warm frames', {
    frames: samples.length,
    drawCalls: Math.max(...samples.map(sample => sample.drawCalls)),
    triangles: Math.max(...samples.map(sample => sample.triangles)),
    estimatedSceneTextureBytes: Math.max(...samples.map(sample => sample.estimatedSceneTextureBytes)),
    geometries: samples[0].geometries,
  });
}

async function returnState(page: Page) {
  return page.locator('#walker').evaluate(canvas => {
    const { camera, deckX, deckZ, worldX, worldZ, drive } = canvas.dataset;
    return { camera, deckX, deckZ, worldX, worldZ, drive };
  });
}

test('at Sirocco the rod is clickable and saves the same parked journey before opening fishing', async ({ page, context }, info) => {
  const { canvas, errors } = await reachShore(page);
  const point = await faceRod(page);
  expect(point.distance, JSON.stringify(await returnState(page))).toBeLessThan(4.5);
  await measureWarmRodFrames(page);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('#object-tag')).toHaveText(action);
  await page.screenshot({ path: info.outputPath('fishing-rod-shore.jpg'), quality: 94 });
  await page.mouse.click(point.x, point.y);
  const panel = page.locator('#instrument');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Your Walker will be here when you return.');

  const allSlots = await saveRecords(page);
  const mainSlot = allSlots.find(record => !record.checkpointFor)!;
  const before = await returnState(page);
  const link = panel.getByRole('link', { name: 'Open The Long Afternoon' });
  await expect(link).toHaveAttribute('href', fishingUrl);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
  await expect(link).toHaveAttribute('rel', /\bnoreferrer\b/);
  expect(await link.evaluate(anchor => anchor.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, button: 2,
  })))).toBe(false);
  await page.evaluate(({ key, id }) => {
    // Capture storage after the link handler and before the browser follows it.
    window.addEventListener('click', event => {
      if (!(event.target as HTMLElement).closest('#open-the-long-afternoon')) return;
      const saves = JSON.parse(localStorage.getItem(key)!);
      Reflect.set(window, 'fishingSaveAtClick', saves.find((save: { id: string }) => save.id === id));
    });
  }, { key: storageKey, id: mainSlot.id });
  await context.route(fishingUrl, route => route.fulfill({
    contentType: 'text/html', body: '<title>The Long Afternoon</title>',
  }));
  const opened = context.waitForEvent('page');
  await link.click();
  const fishing = await opened;
  await fishing.waitForURL(fishingUrl);
  await expect(fishing).toHaveTitle('The Long Afternoon');
  expect(await fishing.evaluate(() => ({ opener: window.opener, referrer: document.referrer })))
    .toEqual({ opener: null, referrer: '' });
  const saved = parseSave(await page.evaluate(() => JSON.stringify(Reflect.get(window, 'fishingSaveAtClick'))));
  expect(saved.id).toBe(mainSlot.id);
  expect(saved.savedAt).toBeGreaterThan(mainSlot.savedAt);
  expect(saved.journey.arrived).toBe(true);
  expect(saved.journey.stable).toBe(true);
  expect(saved.journey.fieldLog?.samples).toEqual(mainSlot.journey.fieldLog?.samples);
  expect(saved.journey.fieldLog?.chapter?.papers).toEqual(mainSlot.journey.fieldLog?.chapter?.papers);
  expect(saved.journey.fieldLog?.contractFulfilled).toBeFalsy();
  expect((await saveRecords(page)).map(record => record.id).sort())
    .toEqual(allSlots.map(record => record.id).sort());
  await fishing.close();
  await page.bringToFront();
  if (await panel.isVisible()) await page.locator('#put-down').click();
  expect(await returnState(page)).toEqual(before);
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  expect(errors).toEqual([]);
});

test.describe('touch portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Inspect can reach fishing and the link stays put if offline or storage is full', async ({ page, context }, info) => {
    const { errors } = await reachShore(page);
    await page.getByRole('button', { name: 'Inspect', exact: true }).tap();
    await page.getByRole('button', { name: action }).tap();
    const panel = page.locator('#instrument');
    const link = panel.getByRole('link', { name: 'Open The Long Afternoon' });
    const status = panel.locator('#fishing-rod-status');
    await expect(link).toBeInViewport();
    await page.screenshot({ path: info.outputPath('fishing-rod-portrait.jpg'), quality: 94 });

    // A genuine offline browser event is unreliable for file:// fixtures.
    // Override only the browser's connectivity reading during this click.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    });
    await link.tap();
    await expect(status).toContainText(/offline|reconnect/i);
    await expect(status).toBeInViewport();
    await page.screenshot({ path: info.outputPath('fishing-rod-offline.jpg'), quality: 94 });
    expect(context.pages()).toEqual([page]);

    const original = await saveRecords(page);
    await page.evaluate(key => {
      Reflect.deleteProperty(navigator, 'onLine');
      const originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException('Full', 'QuotaExceededError');
        originalSet.call(this, name, value);
      };
    }, storageKey);
    await link.tap();
    await expect(status).toContainText(/save/i);
    expect(context.pages()).toEqual([page]);
    expect(await saveRecords(page)).toEqual(original);
    expect(errors).toEqual([]);
  });
});
