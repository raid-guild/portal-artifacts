import { expect, test } from '@playwright/test';

test('Both floor grates slide independently and close from inside the aisle', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 980, height: 712 });
  await page.goto('/?pilot&dunes&export');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await expect(canvas).toHaveAttribute('data-front-grate', 'closed');
  await expect(canvas).toHaveAttribute('data-aft-grate', 'closed');
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (!this.loop && this.buffer) {
        const positions = ['Forward floor grate', 'Aft floor grate']
          .map(name => window.walkerModel!.getObjectByName(name)!.position.x);
        const events = JSON.parse(document.body.dataset.grateAudio || '[]');
        events.push({ duration: this.buffer.duration, positions });
        document.body.dataset.grateAudio = JSON.stringify(events);
      }
      return start.apply(this, args);
    };
    const frames = new Map<number, FrameRequestCallback>();
    let serial = 0;
    let now = performance.now();
    window.requestAnimationFrame = callback => { frames.set(++serial, callback); return serial; };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    document.addEventListener('advance-aisle', () => {
      now += 230;
      const current = [...frames.values()];
      frames.clear();
      current.forEach(callback => callback(now));
    });
  });

  async function walk(frames: number) {
    await page.keyboard.down('w');
    try {
      await page.evaluate(frames => {
        const renderer = window.walkerGait!.renderer;
        const render = renderer.render;
        try {
          renderer.render = () => {};
          for (let i = 0; i < frames; i++) document.dispatchEvent(new Event('advance-aisle'));
        } finally {
          renderer.render = render;
        }
      }, frames);
    } finally {
      await page.keyboard.up('w');
    }
    await page.evaluate(() => document.dispatchEvent(new Event('advance-aisle')));
  }

  async function tapFloor(x: number) {
    const [px, py] = await page.evaluate(x => {
      const camera = window.walkerGait!.camera;
      camera.updateMatrixWorld();
      const point = window.walkerModel!.localToWorld(camera.position.clone().set(x, 2.675, .04)).project(camera);
      const rect = document.querySelector('#walker')!.getBoundingClientRect();
      return [rect.left + rect.width * (1 + point.x) / 2, rect.top + rect.height * (1 - point.y) / 2];
    }, x);
    await page.mouse.click(px, py);
  }

  const positions = () => page.evaluate(() => ['Forward floor grate', 'Aft floor grate']
    .map(name => window.walkerModel!.getObjectByName(name)!.position.x));

  await page.locator('#stand').click();
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  await walk(5);
  const bounds = (await canvas.boundingBox())!;
  const lookX = bounds.x + bounds.width / 2;
  const lookY = bounds.y + bounds.height * .78;
  await page.mouse.move(lookX, lookY);
  await page.mouse.down();
  await page.mouse.move(lookX, lookY - 179);
  await page.mouse.up();

  const cues = () => page.evaluate(() => JSON.parse(document.body.dataset.grateAudio || '[]'));
  await tapFloor(-.63);
  await expect(canvas).toHaveAttribute('data-front-grate', 'open');
  await expect(canvas).toHaveAttribute('data-aft-grate', 'closed');
  expect((await positions())[0]).toBeCloseTo(-1.18);

  // Click the opening again to close it, then reopen through the Inspect list.
  await tapFloor(-.63);
  await expect(canvas).toHaveAttribute('data-front-grate', 'closed');
  expect(await cues()).toHaveLength(0);
  await page.locator('#sound').click();
  await expect(canvas).toHaveAttribute('data-audio-state', 'running');
  expect(await cues()).toHaveLength(0);
  await page.locator('#inspect').click();
  await page.getByRole('button', { name: 'Open forward floor grate', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-front-grate', 'open');

  await walk(7);
  await tapFloor(.84);
  await expect(canvas).toHaveAttribute('data-front-grate', 'open');
  await expect(canvas).toHaveAttribute('data-aft-grate', 'open');
  expect((await positions())[1]).toBeCloseTo(1.52);

  // The moved lid is still clickable.
  await tapFloor(1.52);
  await expect(canvas).toHaveAttribute('data-aft-grate', 'closed');
  await expect(canvas).toHaveAttribute('data-front-grate', 'open');
  await page.locator('#inspect').click();
  const closeForward = page.getByRole('button', { name: 'Close forward floor grate', exact: true });
  await expect(closeForward).toHaveCount(1);
  await closeForward.click();
  await expect(canvas).toHaveAttribute('data-front-grate', 'closed');
  expect(await positions()).toEqual([-.63, .84]);
  const sounds = await cues();
  expect(sounds).toHaveLength(4);
  expect(sounds[0].duration).toEqual(sounds[1].duration);
  expect(sounds[2].duration).toEqual(sounds[3].duration);
  expect(sounds[0].duration).not.toEqual(sounds[2].duration);
  expect(sounds[2].positions[1]).toBeCloseTo(.84);
  expect(sounds[3].positions[0]).toBeCloseTo(-.63);

  // With motion enabled, reverse a close before it can strike the stop.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await tapFloor(.84);
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) document.dispatchEvent(new Event('advance-aisle'));
  });
  await tapFloor(.84);
  const middle = (await positions())[1];
  expect(middle).toBeGreaterThan(.84);
  expect(middle).toBeLessThan(1.52);
  await tapFloor(.84);
  const reversed = await cues();
  expect(reversed).toHaveLength(6);
  expect(reversed.slice(4).map((cue: { duration: number }) => cue.duration))
    .toEqual([sounds[0].duration, sounds[0].duration]);
  expect(errors).toEqual([]);
});
