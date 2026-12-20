import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { sites } from '../src/chapter';
import { load } from './field-trial';

test('the airborne camera holds its aim through a full Walker stride', async ({ page }, info) => {
  const { canvas, click, tick, errors } = await load(page, '7-Wells');
  await page.keyboard.press('w');
  await tick(1);
  await click('goggles-drone');
  await tick(7);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  const motion = await page.evaluate(() => {
    const model = window.walkerModel!;
    const drone = window.walkerDrone!;
    const { sample } = window.walkerGait!;
    const eye = drone.camera.position.clone();
    const aim = drone.camera.quaternion.clone();
    const hull = model.quaternion.clone();
    let lensShift = 0;
    let lensRock = 0;
    let hullRock = 0;
    for (let i = 1; i <= 20; i++) {
      const state = sample(1 + i * .13, false, Infinity, 0, .7);
      drone.update(performance.now() + i * 130, drone.camera.aspect, state.pose.yaw, false);
      lensShift = Math.max(lensShift, eye.distanceTo(drone.camera.position));
      lensRock = Math.max(lensRock, aim.angleTo(drone.camera.quaternion));
      hullRock = Math.max(hullRock, hull.angleTo(model.quaternion));
    }
    return { lensShift, lensRock, hullRock };
  });
  expect(motion.hullRock).toBeGreaterThan(.01);
  expect(motion.lensShift).toBeLessThan(.01);
  expect(motion.lensRock).toBeLessThan(.002);
  await page.screenshot({ path: info.outputPath('stabilized-flight.jpg'), quality: 94 });

  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(page.getByRole('img', { name: /Survey map showing the route/ })).toBeVisible();
  await expect(page.locator('.chart-details')).toContainText('Heading');
  await page.screenshot({ path: info.outputPath('survey-chart.jpg'), quality: 94 });
  expect(errors).toEqual([]);
});

for (const [lighting, hour] of [['day', 12], ['night', 23]] as const) {
  test(`the elevated drone feed resolves Black Hollow sand by ${lighting}`, async ({ page }, info) => {
    const slot = JSON.parse(await readFile('game-tests/fixtures/Walker-7-Hollow.json', 'utf8'));
    slot.journey.pose = { x: sites.hollow.x + 132, z: sites.hollow.z, yaw: 0 };
    slot.journey.hour = hour;
    slot.journey.flow = false;
    const { canvas, click, tick, errors } = await load(page, 'Hollow-optics', slot);
    await click('stand');
    await tick(.4);
    await page.keyboard.down('w');
    await tick(.22, 25);
    await page.keyboard.up('w');
    await tick(.1);
    await click('rear-monitor');
    await tick(.4);
    await expect(canvas).toHaveAttribute('data-camera', 'monitor');
    await click('drone-tab');

    // Inspect the fog used by the actual renders and sample the sand around
    // the target. A blank fog plane has near-identical pixels in this band.
    await page.evaluate(() => {
      const { renderer } = window.walkerGait!;
      const { camera } = window.walkerDrone!;
      const render = renderer.render.bind(renderer);
      renderer.render = (scene, view) => {
        render(scene, view);
        const buffer = renderer.domElement.dataset;
        const fog = 'fog' in scene ? scene.fog as { far: number } : null;
        if (!fog) return;
        if (view !== camera) {
          buffer.testCabinFog = String(fog.far);
          return;
        }
        const target = renderer.getRenderTarget();
        buffer[target ? 'testMonitorFog' : 'testExpandedFog'] = String(fog.far);
        if (target) return;
        const gl = renderer.getContext();
        const samples = new Set<string>();
        const pixel = new Uint8Array(4);
        for (const yf of [.20, .25, .30, .35, .40, .45]) {
          for (const xf of [.39, .43, .47, .51, .55, .59]) {
            gl.readPixels(Math.round(gl.drawingBufferWidth * xf), Math.round(gl.drawingBufferHeight * yf),
              1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            samples.add(pixel.slice(0, 3).join(','));
          }
        }
        buffer.testSandColors = String(samples.size);
      };
    });
    await page.locator('[data-drone-view="periscope"]').evaluate((button: HTMLButtonElement) => button.click());
    await tick(7);
    await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
    await expect(canvas).toHaveAttribute('data-test-monitor-fog', '320');
    await expect(canvas).toHaveAttribute('data-test-cabin-fog', '104');
    await click('drone-expand');
    await tick(.15);
    for (let i = 0; i < 8; i++) {
      await page.locator('[data-drone-zoom="1"]').evaluate((button: HTMLButtonElement) => button.click());
    }
    await expect(canvas).toHaveAttribute('data-test-expanded-fog', '320');
    expect(Number(await canvas.getAttribute('data-test-sand-colors'))).toBeGreaterThan(5);
    await page.screenshot({ path: info.outputPath(`black-hollow-${lighting}.jpg`), quality: 94 });
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveAttribute('data-drone-expanded', 'false');
    await expect(canvas).toHaveAttribute('data-test-cabin-fog', '104');
    expect(errors).toEqual([]);
  });
}
