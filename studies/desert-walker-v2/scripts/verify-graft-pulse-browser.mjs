import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const output = new URL('../dist-graft/Graft.html', import.meta.url);
const build = process.argv[2] ? pathToFileURL(process.argv[2]).href : output.href;
const browser = await chromium.launch({
  executablePath: process.env.GRAFT_CHROME || '/usr/bin/google-chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

async function withPage(options, scenario) {
  const context = await browser.newContext({ offline: true, deviceScaleFactor: 1, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  try {
    await scenario(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function openHeart(page, mode) {
  await page.goto(build + '?qa&view=heart&' + mode);
  await page.waitForFunction(() => window.graft?.measure().triangles > 0, null, { timeout: 60_000 });
  const stats = await page.evaluate(() => window.graft.measure());
  assert.equal(stats.view, 'heart');
  assert.equal(stats.stage, 'ready');
  assert.equal(stats.playing, false);
  assert.equal(stats.charge, 0);
  assert.equal(await page.locator('.graft-pips > i').count(), 12);
  assert.equal(await page.locator('.graft-pips').getAttribute('aria-valuemax'), '12');
}

try {
  await withPage({ viewport: { width: 1130, height: 710 } }, async page => {
    await openHeart(page, 'full');
    const focused = () => page.evaluate(() => document.activeElement.id);
    await page.getByRole('button', { name: 'Sound off' }).press('Enter');
    assert.equal(await focused(), 'graft-canvas');
    await page.getByRole('button', { name: 'Sound on' }).press('Space');
    assert.equal(await focused(), 'graft-canvas');
    await page.getByRole('button', { name: 'Sound off' }).click();
    assert.equal(await focused(), 'graft-canvas');
    await page.keyboard.press('Space');
    assert.equal(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Pause', exact: true }).press('Enter');
    assert.equal(await focused(), 'graft-canvas');
    await page.getByRole('button', { name: 'Play', exact: true }).press('Space');
    assert.equal(await focused(), 'graft-canvas');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const pausedAt = await page.evaluate(() => window.graft.measure().time);
    await page.waitForTimeout(170);
    assert.equal(await page.evaluate(() => window.graft.measure().time), pausedAt);
    const changed = await page.evaluate(() => {
      const g = window.graft;
      g.reset();
      const start = g.measure();
      const miss = g.strike();
      const detail = document.getElementById('graft-detail');
      const before = location.href;
      const hits = Array.from({ length: 6 }, () => {
        g.step(g.measure().nextBeatSeconds);
        const hit = g.strike();
        assertDetailLock();
        return [hit, g.strike(), g.measure().charge];
      });
      const contraction = g.measure();
      g.step(.38);
      const face = g.measure();
      g.step(.7);
      const release = g.measure();
      g.step(1.2);
      const frenzy = g.measure();
      assertDetailLock();
      g.step(7.3);
      const recovery = g.measure();
      g.step(1.8);
      const settled = g.measure();
      if (detail.getAttribute('aria-disabled') !== 'false' || location.href !== before) {
        throw new Error('Graphics detail did not unlock after Pulse settled');
      }
      return { start, miss, hits, contraction, face, release, frenzy, recovery, settled };

      function assertDetailLock() {
        if (detail.getAttribute('aria-disabled') !== 'true' || !detail.title.includes('pulse settles')) {
          throw new Error('Graphics detail needs a lock and an explanation during Pulse');
        }
        detail.click();
      }
    });
    assert.equal(changed.miss, 'miss');
    assert.deepEqual(changed.hits, [2, 4, 6, 8, 10, 12].map(i => ['perfect', 'ignored', i]));
    assert.equal(changed.contraction.stage, 'contraction');
    assert.equal(changed.contraction.view, 'heart');
    assert.equal(changed.contraction.perfectSync, true);
    assert.equal(changed.face.stage, 'face');
    assert.equal(changed.face.view, 'face');
    assert.equal(changed.release.stage, 'release');
    assert.equal(changed.release.view, 'gallop');
    assert.equal(changed.frenzy.stage, 'frenzy');
    assert.equal(changed.frenzy.surge, 1);
    assert.ok(changed.frenzy.effectiveSpeed > 5);
    assert.equal(changed.recovery.stage, 'recovery');
    assert.equal(changed.settled.stage, 'ready');
    assert.equal(changed.settled.charge, 0);
    await page.getByRole('button', { name: 'Replay', exact: true }).press('Enter');
    await page.waitForFunction(() => window.graft.measure().view === 'heart');
    assert.equal(await focused(), 'graft-canvas');
    assert.equal(await page.evaluate(() => window.graft.measure().charge), 0);
    await page.getByRole('button', { name: 'Eyes', exact: true }).click();
    await page.waitForFunction(() => window.graft.measure().view === 'face');
    await page.getByRole('button', { name: 'Heart', exact: true }).click();
    await page.waitForFunction(() => window.graft.measure().view === 'heart');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'graft-canvas');
    console.log('Desktop Pulse controls, twelve charges, camera cuts, speed, recovery and replay passed.');
  });

  await withPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async page => {
    await openHeart(page, 'low');
    const layout = await page.evaluate(() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      const pulse = bounds('#graft-pulse');
      const buttons = Array.from(document.querySelectorAll('#graft-controls button'));
      return {
        overlap: pulse.bottom > bounds('#graft-controls').top,
        offscreen: buttons.some(button => {
          const rect = button.getBoundingClientRect();
          return rect.left < 0 || rect.right > innerWidth || rect.bottom > innerHeight;
        }),
      };
    });
    assert.deepEqual(layout, { overlap: false, offscreen: false });
    await page.getByRole('button', { name: 'Match the heartbeat' }).tap();
    assert.equal(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    assert.equal(await page.getByRole('button', { name: 'Play', exact: true }).count(), 1);
    console.log('Touch Pulse, pause and visible portrait controls passed.');
  });
} finally {
  await browser.close();
}
