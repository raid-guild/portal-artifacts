import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { transpile, ModuleKind, ScriptTarget } from 'typescript';

test('Auto ignores idle frames and adapts to sustained slow and fast movement', async ({ page }) => {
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
    function sample(fps: number, seconds: number, moving: boolean) {
      for (let i = 0; i < fps * seconds; ++i) controller.frame(now += 1000 / fps, moving);
      return scale;
    }
    const idle = sample(5, 12, false);
    const dip = sample(15, 1, true);
    const slow = sample(15, 25, true);
    const shadows = canvas.dataset.shadowSize;
    const steady = sample(35, 8, true);
    const fast = sample(60, 25, true);
    controller.apply({ quality: 'medium', fps: false });
    const fixed = sample(10, 20, true);
    return { idle, dip, slow, shadows, steady, fast, fixed };
  });
  expect(result).toEqual({ idle: 1, dip: 1, slow: .65, shadows: '512', steady: .65, fast: 1, fixed: 1 });
});
