import { expect, test, type Page } from '@playwright/test';

const views = ['threeQuarter', 'profile', 'trail', 'bow', 'leg', 'periscope'] as const;

async function clock(page: Page) {
  await page.evaluate(() => {
    const frames = new Map<number, FrameRequestCallback>();
    let serial = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => { frames.set(++serial, callback); return serial; };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    document.addEventListener('advance-drone-clock', event => {
      now += Number((event as CustomEvent<number>).detail) * 1000;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return async (seconds: number, count = 1, stopPhase?: string) => {
    await page.evaluate(({ seconds, count, stopPhase }) => {
      const canvas = document.querySelector('#walker') as HTMLCanvasElement;
      const renderer = window.walkerGait!.renderer;
      const render = renderer.render;
      try {
        if (count > 1) renderer.render = () => {};
        for (let i = 0; i < count; i++) {
          document.dispatchEvent(new CustomEvent('advance-drone-clock', { detail: seconds }));
          if (stopPhase && canvas.dataset.dronePhase === stopPhase) break;
        }
      } finally {
        renderer.render = render;
      }
      if (count > 1) document.dispatchEvent(new CustomEvent('advance-drone-clock', { detail: .05 }));
    }, { seconds, count, stopPhase });
  };
}

test('The aft console launches the drone, selects views, and docks on low charge', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1152, height: 820 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?pilot&dunes&export');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  for (const view of views.slice(0, -1)) {
    await expect(page.locator(`[data-view="${view}"]`)).toBeHidden();
  }
  await expect(page.locator('#drone-tab')).toBeHidden();

  const advance = await clock(page);
  await page.locator('#walk-toggle').evaluate((button: HTMLButtonElement) => button.click());
  await page.locator('#stand').evaluate((button: HTMLButtonElement) => button.click());
  await expect(canvas).toHaveAttribute('data-autopilot', 'on');
  await advance(.25);
  await canvas.focus();
  await page.keyboard.down('w');
  try {
    await advance(.22, 23);
  } finally {
    await page.keyboard.up('w');
  }
  await expect(page.locator('#rear-monitor')).toBeVisible();
  await page.locator('#rear-monitor').click();
  await advance(.4);
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await page.locator('#drone-tab').click();
  const panel = page.locator('#drone-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toBeInViewport({ ratio: .99 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).toBeInViewport({ ratio: .99 });
  await page.setViewportSize({ width: 1152, height: 820 });
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');

  for (const view of views) {
    await panel.locator(`[data-drone-view="${view}"]`).click();
    await expect(canvas).toHaveAttribute('data-drone-preset', view);
    await advance(.38, 18);
    await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
    await expect(canvas).toHaveAttribute('data-camera', 'monitor');
    await expect(canvas).toHaveAttribute('data-autopilot', 'on');
  }

  const initialHeading = Number(await canvas.getAttribute('data-drone-heading'));
  const headings = await panel.locator('[data-drone-pan="1"]').evaluate((button: HTMLButtonElement) => {
    const canvas = document.querySelector('#walker') as HTMLCanvasElement;
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      renderer.render = () => {};
      return Array.from({ length: 24 }, () => {
        button.click();
        return Number(canvas.dataset.droneHeading);
      });
    } finally {
      renderer.render = render;
    }
  });
  expect(headings[0]).toBe((initialHeading + 15) % 360);
  expect(new Set(headings).size).toBeGreaterThan(19);
  expect(headings[23]).toBeCloseTo(initialHeading, 0);
  const zoom = panel.locator('#drone-zoom');
  const initialZoom = await zoom.textContent();
  await panel.locator('[data-drone-zoom="1"]').click();
  await expect(zoom).not.toHaveText(initialZoom!);

  await expect(panel.locator('#drone-expand')).toBeEnabled();
  await panel.locator('#drone-expand').evaluate((button: HTMLButtonElement) => button.click());
  await expect(canvas).toHaveAttribute('data-drone-expanded', 'true');
  await expect(panel).toBeVisible();
  const controls = panel.locator('#drone-controls-toggle');
  const presets = panel.locator('#drone-presets');
  await expect(presets).toBeHidden();
  await expect(panel.locator('#drone-recall')).toBeVisible();
  await expect(panel.locator('#drone-expand')).toHaveText('Return to monitor');
  await controls.evaluate((button: HTMLButtonElement) => button.click());
  await expect(controls).toHaveAttribute('aria-expanded', 'true');
  await expect(presets).toBeVisible();
  await controls.evaluate((button: HTMLButtonElement) => button.click());
  await expect(presets).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-drone-expanded', 'false');
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');

  // The flight clock drains independently of the simulated time of day.
  await advance(1, 240, 'returning');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'returning');
  await expect(panel.locator('#drone-status')).toHaveText('Low battery · Returning');
  await advance(.38, 18);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
  const reserve = Number(await canvas.getAttribute('data-drone-battery'));
  expect(reserve).toBeLessThan(100);
  await advance(1, 16);
  expect(Number(await canvas.getAttribute('data-drone-battery'))).toBeGreaterThan(reserve);
  await panel.locator('#drone-launch').click();
  await advance(.38, 18);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'drone');
  const droneTab = page.locator('#drone-tab');
  await droneTab.evaluate((button: HTMLButtonElement) => button.click());
  await expect(panel).toBeHidden();
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'returning');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'rear');
  await advance(1, 7);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');

  await droneTab.evaluate((button: HTMLButtonElement) => button.click());
  await expect(panel).toBeVisible();
  await panel.locator('#drone-launch').evaluate((button: HTMLButtonElement) => button.click());
  await advance(1, 7);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await page.locator('#leave-window').click();
  await advance(.25); // Course hold updates the monitor on the next drive frame.
  await expect(panel).toBeHidden();
  await advance(.38, 18);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'docked');
  await expect(canvas).toHaveAttribute('data-camera', 'deck');
  expect(errors).toEqual([]);
});
