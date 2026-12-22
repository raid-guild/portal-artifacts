import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function mockWakeLock(page: Page) {
  await page.addInitScript(() => {
    const state = { requests: 0, releases: 0, held: 0, defer: false, deny: false };
    let settle: (() => void) | undefined;
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    Object.defineProperty(navigator, 'wakeLock', { value: {
      request(type: string) {
        if (type !== 'screen') throw new Error('Expected a screen wake lock');
        state.requests++;
        if (state.deny) return Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
        return new Promise(resolve => {
          function grant() {
            state.held++;
            const lock = { released: false, async release() {
              lock.released = true;
              state.releases++;
              state.held--;
            } };
            resolve(lock);
          }
          if (state.defer) settle = grant;
          else grant();
        });
      },
    } });
    Reflect.set(window, 'wakeTest', { state, settle: () => settle?.(), visibility(value: boolean) {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    } });
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' }));
  });
  return () => page.evaluate(() => {
    const { requests, releases, held } = Reflect.get(window, 'wakeTest').state;
    return { requests, releases, held };
  });
}

test('visible travel and course hold keep the screen awake until interrupted', async ({ page }) => {
  const stats = await mockWakeLock(page);
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  slot.journey.fieldLog!.cruiseSeconds = 60;
  const { canvas, click, tick, errors } = await load(page, 'awake', slot);
  await expect.poll(stats).toEqual({ requests: 0, releases: 0, held: 0 });
  await click('walk-toggle');
  await tick(.35, 3);
  await expect(canvas).toHaveAttribute('data-cruise', 'active');
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 1 });

  await click('stand');
  await tick(.4, 3);
  await expect(canvas).toHaveAttribute('data-autopilot', 'on');
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 1 });

  await click('game-menu');
  await expect.poll(stats).toEqual({ requests: 1, releases: 1, held: 0 });
  await click('resume-journey');
  await expect.poll(stats).toEqual({ requests: 2, releases: 1, held: 1 });

  const visibility = (hidden: boolean) => page.evaluate(value => Reflect.get(window, 'wakeTest').visibility(value), hidden);
  await visibility(true);
  await expect.poll(stats).toEqual({ requests: 2, releases: 2, held: 0 });
  await visibility(false);
  await expect.poll(stats).toEqual({ requests: 3, releases: 2, held: 1 });

  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await expect.poll(stats).toEqual({ requests: 3, releases: 3, held: 0 });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect.poll(stats).toEqual({ requests: 4, releases: 3, held: 1 });
  expect(errors).toEqual([]);
});

test('the game releases a late grant after parking and tolerates OS denial', async ({ page }) => {
  const stats = await mockWakeLock(page);
  const { canvas, click, tick, errors } = await load(page, '7-Wells');
  await page.evaluate(() => { Reflect.get(window, 'wakeTest').state.defer = true; });
  await click('walk-toggle');
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 0 });
  await click('walk-toggle');
  await tick(1, 5);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await page.evaluate(() => {
    const mock = Reflect.get(window, 'wakeTest');
    mock.state.deny = true;
    mock.settle();
  });
  await expect.poll(stats).toEqual({ requests: 1, releases: 1, held: 0 });
  await click('walk-toggle');
  await tick(.1, 4);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect.poll(stats).toEqual({ requests: 2, releases: 1, held: 0 });
  expect(errors).toEqual([]);
});

test('the lock releases at automatic landfall', async ({ page }) => {
  const stats = await mockWakeLock(page);
  const { canvas, click, tick, errors } = await load(page, '7-Landfall');
  await click('walk-toggle');
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 1 });
  await tick(54);
  await tick(.15, 4);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await expect.poll(stats).toEqual({ requests: 1, releases: 1, held: 0 });
  expect(errors).toEqual([]);
});

test('Graft walk and gallop share one screen lock that Park releases', async ({ page }) => {
  const stats = await mockWakeLock(page);
  const { canvas, click, tick, errors } = await load(page, '91-Graft');
  await expect.poll(stats).toEqual({ requests: 0, releases: 0, held: 0 });
  await click('graft-walk');
  await tick(.2, 2);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 1 });
  await click('graft-gallop');
  await tick(.2, 2);
  await expect.poll(stats).toEqual({ requests: 1, releases: 0, held: 1 });
  await click('graft-rest');
  await tick(.2, 2);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect.poll(stats).toEqual({ requests: 1, releases: 1, held: 0 });
  expect(errors).toEqual([]);
});
