import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { transpile, ModuleKind, ScriptTarget } from 'typescript';

test('Auto adapts to sustained slow frames using the active view’s frame limit', async ({ page }) => {
  // Exercise the controller with deterministic frame times independent of GPU speed.
  const source = readFileSync('src/quality.ts', 'utf8');
  await page.addScriptTag({ type: 'module', content: transpile(source +
    '\nwindow.makeQuality = createQuality;', { module: ModuleKind.ESNext, target: ScriptTarget.ES2022 }) });
  const result = await page.evaluate(() => {
    let scale = 1;
    const canvas = document.body.appendChild(document.createElement('canvas'));
    const create = (window as unknown as {makeQuality: typeof import('../src/quality').createQuality}).makeQuality;
    const controller = create({
      getPixelRatio: () => scale,
      setPixelRatio: (next: number) => { scale = next; },
      capabilities: { maxTextureSize: 2048 },
    } as Parameters<typeof create>[0], { traverse() {} } as unknown as Parameters<typeof create>[1], canvas);
    controller.apply({ quality: 'auto', fps: true });
    let now = performance.now();
    function sample(fps: number, seconds: number, moving: boolean, cap: 0 | 10 | 18 = 0) {
      for (let i = 0; i < fps * seconds; ++i) controller.frame(now += 1000 / fps, moving, cap);
      return scale;
    }
    const idle = sample(5, 12, false);
    // Frame scheduling can turn an 18 FPS cap into a steady 15 FPS on 60 Hz.
    const drone = sample(15, 12, false, 18);
    const droneMeter = document.getElementById('walker-fps')!.textContent;
    controller.reset();
    sample(9, 2, false, 18);
    const switched = sample(6, 1, false, 10);
    const monitor = sample(10, 12, false, 10);
    const monitorMeter = document.getElementById('walker-fps')!.textContent;
    const dip = sample(15, 1, true);
    const slow = sample(15, 25, true);
    const shadows = canvas.dataset.shadowSize;
    const steady = sample(35, 8, true);
    const fast = sample(60, 25, true);
    const slowDrone = sample(10, 25, false, 18);
    const cappedDrone = sample(18, 12, false, 18);
    sample(60, 25, true);
    const slowMonitor = sample(6, 25, false, 10);
    controller.apply({ quality: 'medium', fps: false });
    const fixed = sample(10, 20, true);
    return { idle, drone, droneMeter, switched, monitor, monitorMeter, dip, slow, shadows, steady, fast,
      slowDrone, cappedDrone, slowMonitor, fixed };
  });
  expect(result).toEqual({
    idle: 1, drone: 1, droneMeter: '15 FPS · Drone cap', switched: 1, monitor: 1, monitorMeter: '10 FPS · Drone cap',
    dip: 1, slow: .65, shadows: '512', steady: .65, fast: 1, slowDrone: .65, cappedDrone: .65, slowMonitor: .65, fixed: 1,
  });
});
