import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { PNG } from 'pngjs';
import type { FrameMetrics } from '../src/measure';
import { aftWalkLimit } from '../src/deck-nav';

declare global {
  interface Window {
    renderWalkerFrame(): void;
  }
}

const originalUrl = 'http://127.0.0.1:4374/';
const mobileViewport = { width: 390, height: 844 };
const studyBudgets = {
  glbBytes: 10_000_000,
  drawCalls: 400,
  triangles: 690_000,
  estimatedTextureBytes: 24_000_000,
  estimatedSceneTextureBytes: 34_000_000,
};

async function loadWalker(page: Page, url: string) {
  const errors: string[] = [];
  const start = Date.now();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const assetResponse = page.waitForResponse((response) => (
    ['fetch', 'xhr'].includes(response.request().resourceType()) && /walker[.]glb(?:[?#]|$)/.test(response.url())
  ));
  await page.goto(url);
  const asset = await assetResponse;
  expect(asset.ok(), `GLB download returned HTTP ${asset.status()}`).toBe(true);
  const body = await asset.body();
  expect(body.subarray(0, 4).toString('ascii')).toBe('glTF');
  return { bytes: body.length, start, errors };
}

async function report(page: Page, canvas: Locator, run: Awaited<ReturnType<typeof loadWalker>>, info: TestInfo) {
  const renderer = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2') ?? element.getContext('webgl');
    if (!gl) return null;
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(extension?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  });
  expect(renderer).toBeTruthy();
  await info.attach('render observations', {
    body: JSON.stringify({
      chromium: page.context().browser()?.version(),
      viewport: page.viewportSize(),
      renderer,
      glbBytes: run.bytes,
      loadAndChecksMs: Date.now() - run.start,
      pageErrors: run.errors,
    }, null, 2),
    contentType: 'application/json',
  });
  expect(run.errors).toEqual([]);
}

function averageColorDifference(first: Buffer, second: Buffer) {
  const a = PNG.sync.read(first);
  const b = PNG.sync.read(second);
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  let total = 0;
  let samples = 0;
  for (let offset = 0; offset < a.data.length; offset += 20) {
    for (let channel = 0; channel < 3; channel++) {
      total += Math.abs(a.data[offset + channel] - b.data[offset + channel]);
      samples++;
    }
  }
  return total / samples;
}

async function expectVisibleScene(canvas: Locator) {
  const png = PNG.sync.read(await canvas.screenshot());
  const colors = new Set<number>();
  for (let offset = 0; offset < png.data.length; offset += 52) {
    const [red, green, blue] = png.data.subarray(offset, offset + 3);
    colors.add((red >> 4) * 256 + (green >> 4) * 16 + (blue >> 4));
  }
  expect(colors.size, 'A rendered scene should contain varied colors').toBeGreaterThan(16);
}

async function prepareOriginal(page: Page) {
  await page.addInitScript(() => {
    // The original scene scatters props and particles during load.
    let seed = 309468;
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Advance the original render loop from the test with fixed frame increments.
    const pending = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    let simulationTime = 0;
    Object.defineProperty(performance, 'now', { value: () => simulationTime });
    window.requestAnimationFrame = (callback) => {
      pending.set(++frameId, callback);
      return frameId;
    };
    window.cancelAnimationFrame = (id) => { pending.delete(id); };
    Object.assign(window, {
      renderWalkerFrame() {
        simulationTime += 1000 / 60;
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(simulationTime);
      },
    });
  });

  const run = await loadWalker(page, originalUrl);
  await expect(page.locator('#loading')).toHaveClass(/\bis-complete\b/);
  await expect(page.locator('#scene-error')).toBeHidden();
  await expect(page.locator('#motion-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#walk-toggle')).toHaveAttribute('aria-pressed', 'false');
  await drawOriginal(page);
  const canvas = page.locator('#scene');
  await expectVisibleScene(canvas);
  return { run, canvas };
}

async function drawOriginal(page: Page) {
  await page.evaluate(() => window.renderWalkerFrame());
}

async function setRange(page: Page, id: string, value: number) {
  const range = page.locator(`#${id}`);
  // Drive the native range input that backs the dials and their mobile dialog.
  await range.evaluate((element: HTMLInputElement, next) => {
    element.value = String(next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await drawOriginal(page);
}

test('V2 model study loads, orbits, selects a preset and resets', async ({ page }, info) => {
  const run = await loadWalker(page, '/');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(page.getByRole('status')).toBeHidden();
  await expectVisibleScene(canvas);
  await expect(page).toHaveScreenshot('v2-model-study.png');
  const initial = await canvas.screenshot();
  const view = await canvas.boundingBox();
  expect(view).toBeTruthy();
  await page.mouse.move(view!.x + view!.width * 0.48, view!.y + view!.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(view!.x + view!.width * 0.62, view!.y + view!.height * 0.46, { steps: 3 });
  await page.mouse.up();
  expect(averageColorDifference(initial, await canvas.screenshot())).toBeGreaterThan(2);
  const profile = page.getByRole('button', { name: 'Profile' });
  await profile.click();
  await expect(profile).toHaveAttribute('aria-pressed', 'true');
  expect(averageColorDifference(initial, await canvas.screenshot())).toBeGreaterThan(2);
  for (const [name, snapshot] of [
    ['Bow', 'v2-bow.png'],
    ['Leg assembly', 'v2-leg.png'],
  ]) {
    const preset = page.getByRole('button', { name, exact: true });
    await preset.click();
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    expect(averageColorDifference(initial, await canvas.screenshot())).toBeGreaterThan(2);
    await expect(page).toHaveScreenshot(snapshot);
  }
  const stride = page.getByRole('slider', { name: 'Front leg stride' });
  await expect(stride).toBeVisible();
  const stance = await canvas.screenshot();
  await stride.fill('50');
  expect(averageColorDifference(stance, await canvas.screenshot())).toBeGreaterThan(0.25);
  await expect(page).toHaveScreenshot('v2-leg-raised.png');

  const cockpit = page.getByRole('button', { name: 'Cockpit' });
  await cockpit.click();
  await expect(cockpit).toHaveAttribute('aria-pressed', 'true');
  await expect(stride).toBeHidden();
  await expectVisibleScene(canvas);
  await expect(page).toHaveScreenshot('v2-cockpit.png');
  const centered = await canvas.screenshot();
  await canvas.press('ArrowRight');
  await canvas.press('ArrowRight');
  expect(averageColorDifference(centered, await canvas.screenshot())).toBeGreaterThan(0.5);

  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(page.getByRole('button', { name: 'Three-quarter' })).toHaveAttribute('aria-pressed', 'true');
  expect(averageColorDifference(initial, await canvas.screenshot())).toBeLessThan(0.2);
  await report(page, canvas, run, info);
});

test('V2 walks the deck, looks through all six portholes and returns to the seat', async ({ page }, info) => {
  await page.setViewportSize({ width: 900, height: 690 });
  const run = await loadWalker(page, '/');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Cockpit' }).click();
  await page.getByRole('button', { name: 'Stand up' }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await expect(page.getByRole('button', { name: 'Sit down' })).toBeVisible();
  await expect(canvas).toHaveAttribute('data-deck-eye', '4.040');
  await expectVisibleScene(canvas);
  await expect(page).toHaveScreenshot('v2-deck.png');

  const position = async (axis: 'x' | 'z') => Number(await canvas.getAttribute('data-deck-' + axis));
  async function walkTo(key: 'w' | 's', target: number) {
    await page.keyboard.down(key);
    try {
      const coordinate = expect.poll(() => position('x'), {
        timeout: key === 's' ? 45_000 : 22_000,
        intervals: [50, 100, 250],
      });
      if (key === 'w') await coordinate.toBeGreaterThanOrEqual(target);
      else await coordinate.toBeLessThan(target);
    } finally {
      await page.keyboard.up(key);
    }
  }

  const port = page.getByRole('button', { name: 'Look out port', exact: true });
  const starboard = page.getByRole('button', { name: 'Look out starboard', exact: true });
  const back = page.getByRole('button', { name: 'Step back' });
  for (const [number, stationX] of [[1, -1.30], [2, .25], [3, 1.58]]) {
    await walkTo('w', stationX);
    await expect(canvas).toHaveAttribute('data-deck-eye', '3.740');
    await expect(port).toBeVisible();
    if (number === 1) await canvas.press('ArrowRight');
    const before = number === 1 ? await canvas.screenshot() : null;
    await port.click();
    await expect(canvas).toHaveAttribute('data-porthole', number + '-port');
    if (before) {
      await expectVisibleScene(canvas);
      await expect(page).toHaveScreenshot('v2-deck-port.png');
      expect(averageColorDifference(before, await canvas.screenshot())).toBeGreaterThan(1);
    }
    if (before) await back.press('Enter');
    else await back.click();
    await expect(canvas).toHaveAttribute('data-camera', 'deck');
    if (before) {
      expect(averageColorDifference(before, await canvas.screenshot())).toBeLessThan(.3);
      await canvas.press('ArrowLeft');
    }
    await starboard.click();
    await expect(canvas).toHaveAttribute('data-porthole', number + '-starboard');
    if (number === 2) {
      await expectVisibleScene(canvas);
      await expect(page).toHaveScreenshot('v2-deck-starboard.png');
    }
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveAttribute('data-camera', 'deck');
    if (number === 2) {
      await walkTo('w', .63);
      await page.keyboard.down('d');
      try {
        await expect.poll(() => position('z')).toBeGreaterThan(.17);
        await page.evaluate(() => new Promise<void>((resolve) => {
          let remaining = 9;
          function afterFrame() {
            if (--remaining) requestAnimationFrame(afterFrame);
            else resolve();
          }
          requestAnimationFrame(afterFrame);
        }));
        expect(await position('z')).toBeLessThan(.23);
      } finally {
        await page.keyboard.up('d');
      }
    }
  }

  await walkTo('w', aftWalkLimit);
  expect(await position('x')).toBe(aftWalkLimit);
  await walkTo('s', -2.10);
  await page.getByRole('button', { name: 'Sit down' }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  await expect(page.getByRole('button', { name: 'Stand up' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'threeQuarter');
  await report(page, canvas, run, info);
});

test('V2 deploys the side stairs and changes the rear monitor feed', async ({ page }, info) => {
  await page.setViewportSize({ width: 860, height: 620 });
  const run = await loadWalker(page, '/');
  const canvas = page.locator('#walker');
  const hatch = page.locator('#hatch-toggle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(hatch).toBeHidden();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(hatch).toHaveText('Open side hatch');
  await expect(hatch).toBeDisabled();
  await expect(page.locator('#interlock')).toHaveText('Stabilize to unlock the hatch.');
  await page.locator('#stabilize').click();
  await expect(canvas).toHaveAttribute('data-stable', 'true');
  await expect(hatch).toBeEnabled();
  const closedProfile = await canvas.screenshot();
  await hatch.click();
  await expect(canvas).toHaveAttribute('data-hatch', 'open');
  await expect(page.locator('#stabilize')).toBeDisabled();
  expect(averageColorDifference(closedProfile, await canvas.screenshot())).toBeGreaterThan(1);
  await info.attach('Deployed side stairs', { body: await canvas.screenshot(), contentType: 'image/png' });

  await page.getByRole('button', { name: 'Cockpit', exact: true }).click();
  await page.getByRole('button', { name: 'Stand up' }).click();
  await expect(hatch).toBeHidden();
  await expect(canvas).toHaveAttribute('data-hatch', 'open');

  async function walkForwardTo(x: number) {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction((threshold) => {
        const position = Number(document.querySelector<HTMLCanvasElement>('#walker')?.dataset.deckX);
        if (position < threshold) return false;
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
        return true;
      }, x);
    } finally {
      await page.keyboard.up('w');
    }
  }

  await walkForwardTo(-.56);
  await expect(hatch).toHaveText('Close side hatch');
  await hatch.click();
  await expect(canvas).toHaveAttribute('data-hatch', 'closed');
  await hatch.click();
  await expect(canvas).toHaveAttribute('data-camera', 'hatch');
  await expect(canvas).toHaveAttribute('data-hatch', 'open');
  await info.attach('Inside the side hatch', { body: await canvas.screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-camera', 'deck');

  await walkForwardTo(1.42);
  await page.getByRole('button', { name: 'Rear monitor', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  const color = await canvas.screenshot();
  await info.attach('Rear color feed', { body: color, contentType: 'image/png' });
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-rear-mode', 'night');
  const night = await canvas.screenshot();
  expect(averageColorDifference(color, night)).toBeGreaterThan(1);
  await info.attach('Rear night feed', { body: night, contentType: 'image/png' });
  await page.getByRole('button', { name: 'Color', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  expect(averageColorDifference(color, await canvas.screenshot())).toBeLessThan(.3);
  await page.getByRole('button', { name: 'Step back', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await report(page, canvas, run, info);
});

test('V2 descends, walks beneath the Walker and boards again', async ({ page }, info) => {
  await page.setViewportSize({ width: 760, height: 610 });
  const run = await loadWalker(page, '/?measure');
  const canvas = page.locator('#walker');
  const hatch = page.locator('#hatch-toggle');
  const locateStairs = page.locator('#find-stairs');
  const board = page.locator('#board');
  const profile = page.getByRole('button', { name: 'Profile', exact: true });
  const reset = page.getByRole('button', { name: 'Reset view', exact: true });
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Cockpit', exact: true }).click();

  const lights = page.locator('#cabin-lights');
  await lights.click();
  await expect(lights).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toHaveAttribute('data-cabin-lights', 'off');
  await lights.click();
  await expect(canvas).toHaveAttribute('data-cabin-lights', 'on');
  const sound = page.locator('#sound');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-sound', 'on');
  await sound.click();
  await expect(canvas).toHaveAttribute('data-sound', 'off');

  await page.locator('#stabilize').click();
  await page.getByRole('button', { name: 'Stand up' }).click();
  await walkTo('w', 'x', -.54);
  await hatch.click();
  await expect(canvas).toHaveAttribute('data-hatch', 'open');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#descend').click();
  await expect(canvas).toHaveAttribute('data-camera', 'stairs');
  await expect(profile).toBeDisabled();
  await expect(reset).toBeDisabled();
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(hatch).toBeHidden();
  await expect(profile).toBeDisabled();
  await expect(reset).toBeDisabled();
  // A forced click still cannot change the view while the operator is outside.
  await reset.dispatchEvent('click');
  await expect(canvas).toHaveAttribute('data-camera', 'outside');
  await expect(canvas).toHaveAttribute('data-hatch', 'open');
  await expect(board).toBeVisible();
  await info.attach('From the stair foot', { body: await canvas.screenshot(), contentType: 'image/png' });

  // Pass the starboard edge of the stairs before walking under the hull.
  await walkTo('a', 'x', .55);
  await walkTo('w', 'z', -.1);
  await expect(board).toBeHidden();
  await expect(locateStairs).toBeVisible();
  await info.attach('Under the Walker', { body: await canvas.screenshot(), contentType: 'image/png' });
  const outdoorMetrics = JSON.parse(await canvas.getAttribute('data-frame-metrics') ?? '{}') as FrameMetrics;
  for (const key of ['drawCalls', 'triangles', 'estimatedSceneTextureBytes'] as const) {
    expect(outdoorMetrics[key], key).toBeGreaterThan(0);
    expect(outdoorMetrics[key], key).toBeLessThanOrEqual(studyBudgets[key]);
  }
  await info.attach('Outdoor render metrics', {
    body: JSON.stringify(outdoorMetrics, null, 2), contentType: 'application/json',
  });

  await walkTo('s', 'z', -3.30, false);
  await walkTo('d', 'x', -.23, false);
  await locateStairs.click();
  await expect(board).toBeVisible();
  await board.click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await expect(profile).toBeEnabled();
  await expect(reset).toBeEnabled();
  await expect(hatch).toHaveText('Close side hatch');
  await hatch.click();
  await expect(canvas).toHaveAttribute('data-hatch', 'closed');
  await page.locator('#stabilize').click();
  await expect(canvas).toHaveAttribute('data-stable', 'false');
  await expect(hatch).toBeDisabled();
  await report(page, canvas, run, info);

  async function walkTo(key: string, coordinate: 'x' | 'z', target: number, increasing = true) {
    await canvas.focus();
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(({ key, coordinate, target, increasing }) => {
        const walker = document.querySelector<HTMLCanvasElement>('#walker');
        const position = Number(coordinate === 'x' ? walker?.dataset.deckX : walker?.dataset.deckZ);
        if (!Number.isFinite(position) || (increasing ? position < target : position > target)) return false;
        window.dispatchEvent(new KeyboardEvent('keyup', { key }));
        return true;
      }, { key, coordinate, target, increasing }, { timeout: 25_000 });
    } finally {
      await page.keyboard.up(key);
    }
  }
});

test('V2 walks across camera changes and parks before allowing access', async ({ page }, info) => {
  await page.setViewportSize({ width: 790, height: 650 });
  const run = await loadWalker(page, '/?measure&export');
  const canvas = page.locator('#walker');
  const walk = page.locator('#walk-toggle');
  const stabilize = page.locator('#stabilize');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await stabilize.click();
  await expect(walk).toBeDisabled();
  await page.locator('#hatch-toggle').click();
  await expect(walk).toBeDisabled();
  await page.locator('#hatch-toggle').click();
  await stabilize.click();
  await expect(walk).toBeEnabled();

  await walk.click();
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(stabilize).toBeDisabled();
  await expect(page.locator('#hatch-toggle')).toBeDisabled();
  await expect(walk).toHaveText('Park');
  await page.waitForFunction(() => Number(document.querySelector<HTMLCanvasElement>('#walker')?.dataset.travel) > .22);
  const walkingMetrics = JSON.parse(await canvas.getAttribute('data-frame-metrics') ?? '{}') as FrameMetrics;
  for (const key of ['drawCalls', 'triangles', 'estimatedSceneTextureBytes'] as const) {
    expect(walkingMetrics[key], key).toBeGreaterThan(0);
    expect(walkingMetrics[key], key).toBeLessThanOrEqual(studyBudgets[key]);
  }
  await info.attach('Walking render metrics', {
    body: JSON.stringify(walkingMetrics, null, 2), contentType: 'application/json',
  });
  await page.getByRole('button', { name: 'Cockpit', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(page.locator('#stand')).toBeDisabled();
  await walk.click();
  await expect(canvas).toHaveAttribute('data-drive', 'parking');
  await expect(page.locator('#stand')).toBeDisabled();
  await expect(canvas).toHaveAttribute('data-drive', 'parked', { timeout: 20_000 });
  const parkedTravel = await canvas.getAttribute('data-travel');
  await expect(page.locator('#stand')).toBeEnabled();
  await expect(stabilize).toBeEnabled();
  await page.locator('#stand').click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await expect(canvas).toHaveAttribute('data-travel', parkedTravel!);
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  const impactSamples = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
    const gait = window.walkerGait!;
    const stopAt = 5.45;
    // Sample the first two landings and the closer-spaced recovery placements.
    return [1.71, 2.91, 7.86, 8.82].map((time) => {
      const state = gait.sample(time, true, stopAt);
      const metrics = JSON.parse(canvas.dataset.frameMetrics!) as FrameMetrics;
      return { time, contacts: state.contacts.length, ...metrics };
    });
  });
  expect(impactSamples.some(({ contacts }) => contacts > 1)).toBe(true);
  for (const sample of impactSamples) {
    expect(sample.contacts, 'Foot contact at ' + sample.time + 's').toBeGreaterThan(0);
    for (const key of ['drawCalls', 'triangles', 'estimatedSceneTextureBytes'] as const) {
      expect(sample[key], key + ' at ' + sample.time + 's').toBeGreaterThan(0);
      expect(sample[key], key + ' at ' + sample.time + 's').toBeLessThanOrEqual(studyBudgets[key]);
    }
  }
  await info.attach('Landing and recovery render metrics', {
    body: JSON.stringify(impactSamples, null, 2), contentType: 'application/json',
  });
  await report(page, canvas, run, info);
});

test('V2 pilot steers, releases the controls and keeps its bearing after parking', async ({ page }, info) => {
  test.setTimeout(160_000);
  await page.setViewportSize({ width: 790, height: 650 });
  const run = await loadWalker(page, '/?pilot&measure');
  const canvas = page.locator('#walker');
  const left = page.getByRole('button', { name: 'Steer left' });
  const right = page.getByRole('button', { name: 'Steer right' });
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  await expect(left).toBeHidden();
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(page.locator('#drive-readout')).toBeVisible();
  const turningMetrics: Array<FrameMetrics & { direction: string }> = [];
  await page.keyboard.down('a');
  try {
    await expect(left).toHaveAttribute('aria-pressed', 'true');
    await waitForSteering('heading', 4, true);
    await measureTurn('left');
  } finally {
    await page.keyboard.up('a');
  }
  await expect(left).toHaveAttribute('aria-pressed', 'false');
  await waitForSteering('steer', .04, false);
  const initialBearing = Number(await canvas.getAttribute('data-heading'));
  expect(Number(await canvas.getAttribute('data-world-z'))).toBeGreaterThan(0);

  // Use the real pointer lifecycle, including cancellation on a touch device.
  const session = await page.context().newCDPSession(page);
  const box = await right.boundingBox();
  expect(box).toBeTruthy();
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }],
    });
    await expect(right).toHaveAttribute('aria-pressed', 'true');
    await waitForSteering('heading', initialBearing - 3, false);
    await measureTurn('right');
  } finally {
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  }
  await expect(right).toHaveAttribute('aria-pressed', 'false');
  await waitForSteering('steer', -.05, true);

  await page.keyboard.down('d');
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('s');
  await page.keyboard.up('d');
  await expect(canvas).toHaveAttribute('data-drive', 'parking');
  await expect(left).toBeHidden();
  await expect(page.locator('#stand')).toBeDisabled();
  await expect(canvas).toHaveAttribute('data-drive', 'parked', { timeout: 20_000 });
  const parkedHeading = await canvas.getAttribute('data-heading');
  const parkedX = Number(await canvas.getAttribute('data-world-x'));
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-heading', parkedHeading!);
  await page.getByRole('button', { name: 'Cockpit', exact: true }).click();
  await expect(page.locator('#stand')).toBeEnabled();
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await waitForSteering('worldX', parkedX - .08, false);
  await expect(canvas).toHaveAttribute('data-heading', parkedHeading!);
  await info.attach('Turning render metrics', {
    body: JSON.stringify(turningMetrics, null, 2), contentType: 'application/json',
  });
  await report(page, canvas, run, info);

  async function measureTurn(direction: string) {
    const metrics = JSON.parse(await canvas.getAttribute('data-frame-metrics') ?? '{}') as FrameMetrics;
    for (const key of ['drawCalls', 'triangles', 'estimatedSceneTextureBytes'] as const) {
      expect(metrics[key], direction + ' turn ' + key).toBeGreaterThan(0);
      expect(metrics[key], direction + ' turn ' + key).toBeLessThanOrEqual(studyBudgets[key]);
    }
    turningMetrics.push({ direction, ...metrics });
  }

  async function waitForSteering(key: 'heading' | 'steer' | 'worldX', value: number, increasing: boolean) {
    await page.waitForFunction(({ key, value, increasing }) => {
      const current = Number(document.querySelector<HTMLCanvasElement>('#walker')?.dataset[key]);
      return increasing ? current > value : current < value;
    }, { key, value, increasing }, { timeout: 20_000 });
  }
});

test('V2 static scene complexity across camera presets', async ({ page }, info) => {
  const run = await loadWalker(page, '/?measure');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  const loadToReadyMs = Number(await canvas.getAttribute('data-load-to-ready-ms'));
  const samples: Array<FrameMetrics & { view: string }> = [];

  // Cycle the presets once to warm pipelines, then sample rendered frames.
  const cameraViews = ['Profile', 'Bow', 'Leg assembly', 'Cockpit', 'Three-quarter'];
  const measurePreset = (view: string) => page.getByRole('button', { name: view, exact: true }).evaluate((element) => {
    (element as HTMLButtonElement).click();
    return document.querySelector<HTMLCanvasElement>('#walker')?.dataset.frameMetrics;
  });
  for (const view of cameraViews) await measurePreset(view);
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const view of cameraViews) {
      const json = await measurePreset(view);
      expect(json).toBeTruthy();
      samples.push({ view, ...JSON.parse(json!) as FrameMetrics });
    }
  }

  await measurePreset('Cockpit');
  const deckMetrics = await measurePreset('Stand up');
  expect(deckMetrics).toBeTruthy();
  samples.push({ view: 'Deck', ...JSON.parse(deckMetrics!) as FrameMetrics });

  const observed = {
    glbBytes: run.bytes,
    drawCalls: Math.max(...samples.map((sample) => sample.drawCalls)),
    triangles: Math.max(...samples.map((sample) => sample.triangles)),
    estimatedTextureBytes: Math.max(...samples.map((sample) => sample.estimatedTextureBytes)),
    estimatedSceneTextureBytes: Math.max(...samples.map((sample) => sample.estimatedSceneTextureBytes)),
  };
  const cpuRenderMs = samples.map((sample) => sample.cpuRenderMs).sort((a, b) => a - b);
  const middle = Math.floor(cpuRenderMs.length / 2);
  const timings = {
    loadToReadyMs,
    medianCpuRenderMs: cpuRenderMs.length % 2 ? cpuRenderMs[middle] : (cpuRenderMs[middle - 1] + cpuRenderMs[middle]) / 2,
    maxCpuRenderMs: cpuRenderMs.at(-1),
  };
  const measurements = { observed, budgets: studyBudgets, timings, samples };
  await info.attach('static complexity and timing samples', {
    body: JSON.stringify(measurements, null, 2),
    contentType: 'application/json',
  });
  for (const metric of Object.keys(studyBudgets) as Array<keyof typeof studyBudgets>) {
    expect(observed[metric], metric).toBeGreaterThan(0);
    expect(observed[metric], metric).toBeLessThanOrEqual(studyBudgets[metric]);
  }
  await report(page, canvas, run, info);
});

test('original desktop exterior, cockpit, sunset and sandstorm', async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  const { run, canvas } = await prepareOriginal(page);
  await expect(page).toHaveScreenshot('original-exterior.png');
  const exterior = await canvas.screenshot();
  const camera = page.locator('#camera-toggle');
  await camera.click();
  await drawOriginal(page);
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  expect(averageColorDifference(exterior, await canvas.screenshot())).toBeGreaterThan(8);
  await expect(page).toHaveScreenshot('original-cockpit.png');
  await camera.click();
  await drawOriginal(page);
  await expect(camera).toHaveAttribute('aria-pressed', 'false');
  expect(averageColorDifference(exterior, await canvas.screenshot())).toBeLessThan(0.5);

  await setRange(page, 'day-time', 18);
  const sunset = await canvas.screenshot();
  expect(averageColorDifference(exterior, sunset)).toBeGreaterThan(8);
  await expect(page).toHaveScreenshot('original-sunset.png');

  await setRange(page, 'day-time', 15);
  await setRange(page, 'sandstorm', 90);
  expect(averageColorDifference(exterior, await canvas.screenshot())).toBeGreaterThan(8);
  await expect(page).toHaveScreenshot('original-sandstorm.png');
  await report(page, canvas, run, info);
});

test.describe('mobile rendering', () => {
  test.use({ viewport: mobileViewport, isMobile: true, hasTouch: true });

  test('original mobile exterior', async ({ page }, info) => {
    const { run, canvas } = await prepareOriginal(page);
    await expect(page.getByRole('button', { name: 'Walk forward' })).toBeVisible();
    await expect(page).toHaveScreenshot('original-mobile.png');
    await report(page, canvas, run, info);
  });

  test('V2 mobile viewport and touch-accessible presets', async ({ page }, info) => {
    const run = await loadWalker(page, '/');
    const canvas = page.locator('#walker');
    await expect(canvas).toHaveAttribute('data-ready', 'true');
    await expectVisibleScene(canvas);
    await expect(page).toHaveScreenshot('v2-mobile.png');
    const exterior = await canvas.screenshot();
    const leg = page.getByRole('button', { name: 'Leg assembly' });
    await leg.tap();
    await expect(leg).toHaveAttribute('aria-pressed', 'true');
    expect(averageColorDifference(exterior, await canvas.screenshot())).toBeGreaterThan(2);
    await expect(page).toHaveScreenshot('v2-mobile-leg.png');
    const cockpit = page.getByRole('button', { name: 'Cockpit' });
    await cockpit.tap();
    await expect(cockpit).toHaveAttribute('aria-pressed', 'true');
    await expectVisibleScene(canvas);
    await expect(page).toHaveScreenshot('v2-mobile-cockpit.png');

    const centered = await canvas.screenshot();
    const bounds = await canvas.boundingBox();
    expect(bounds).toBeTruthy();
    const touchscreen = await page.context().newCDPSession(page);
    const startX = bounds!.x + bounds!.width * 0.38;
    const touchY = bounds!.y + bounds!.height * 0.64;
    await touchscreen.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: startX, y: touchY }],
    });
    for (const fraction of [0.08, 0.16, 0.24]) {
      await touchscreen.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: startX + bounds!.width * fraction, y: touchY }],
      });
    }
    await touchscreen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touchscreen.detach();
    await expect(cockpit).toHaveAttribute('aria-pressed', 'true');
    expect(averageColorDifference(centered, await canvas.screenshot())).toBeGreaterThan(1);
    await expect(page).toHaveScreenshot('v2-mobile-radio.png');
    await page.getByRole('button', { name: 'Reset view' }).tap();
    await expect(page.getByRole('button', { name: 'Three-quarter' })).toHaveAttribute('aria-pressed', 'true');
    expect(averageColorDifference(exterior, await canvas.screenshot())).toBeLessThan(0.2);
    await report(page, canvas, run, info);
  });

  test('V2 mobile standing, walking and porthole use', async ({ page }, info) => {
    const run = await loadWalker(page, '/');
    const canvas = page.locator('#walker');
    await expect(canvas).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Cockpit' }).tap();
    await page.getByRole('button', { name: 'Stand up' }).tap();
    await expect(page).toHaveScreenshot('v2-mobile-deck.png');
    const forward = page.getByRole('button', { name: 'Walk forward' });
    const button = await forward.boundingBox();
    expect(button).toBeTruthy();
    const porthole = page.getByRole('button', { name: 'Look out starboard', exact: true });
    const touchscreen = await page.context().newCDPSession(page);
    await touchscreen.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: button!.x + button!.width / 2, y: button!.y + button!.height / 2 }],
    });
    try {
      await expect(porthole).toBeVisible({ timeout: 16_000 });
    } finally {
      await touchscreen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touchscreen.detach();
    }
    await porthole.tap();
    await expect(canvas).toHaveAttribute('data-porthole', '1-starboard');
    await expectVisibleScene(canvas);
    await expect(page).toHaveScreenshot('v2-mobile-porthole.png');
    await page.getByRole('button', { name: 'Step back' }).tap();
    await expect(canvas).toHaveAttribute('data-camera', 'deck');
    await report(page, canvas, run, info);
  });
});
