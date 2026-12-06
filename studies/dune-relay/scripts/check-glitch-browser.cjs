const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const route = require('./fixtures/glitch-winning-route.json');
const base = process.env.DUNE_TEST_URL || 'http://127.0.0.1:3101/dune-relay/glitch/?playtest=1';
const keys = ['dune-relay-campaign-v5', 'dune-relay-playtest-v1', 'dune-relay-playtest-wallet-v1'];
async function tap(page, cell) {
  const box = await page.locator('canvas').boundingBox();
  assert(box);
  const scale = box.height / 540;
  await page.mouse.click(box.x + box.width / 2 + (330 + cell.col * 50 + 25 - 480) * scale, box.y + (45 + cell.row * 50 + 25) * scale);
}
async function move(page, from, to) {
  const previous = Number(await page.locator('canvas').getAttribute('data-glitch-turn'));
  await tap(page, from); await tap(page, to);
  await page.waitForFunction(previous => {
    const canvas = document.querySelector('canvas');
    return canvas && Number(canvas.dataset.glitchTurn) > previous;
  }, previous, { timeout: 60000 });
  await page.waitForTimeout(100);
}
(async () => {
  console.log('Launching Chrome');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  console.log('Chrome launched');
  try {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 667, height: 375 } : { width: 1180, height: 660 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
      const page = await context.newPage(), errors = [], cloud = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (request.url().includes('/leaderboard-api/')) cloud.push(request.url()); });
      await page.addInitScript(keys => { for (const key of keys) localStorage.setItem(key, 'glitch-sentinel'); }, keys);
      console.log(mobile ? 'Mobile navigating' : 'Desktop navigating');
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 });
      console.log('Page loaded');
      await page.getByRole('button', { name: 'Test 9.1 →' }).click({ timeout: 15000 });
      console.log('Intro started');
      await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
      console.log('Board ready');
      const canvasBounds = await page.locator('canvas').boundingBox();
      const navBounds = await page.locator('.glitch-nav').boundingBox();
      assert(canvasBounds && navBounds);
      const scale = canvasBounds.height / 540;
      const boardEdge = canvasBounds.x + canvasBounds.width / 2 + (330 - 480 - 12) * scale;
      assert(navBounds.x + navBounds.width <= boardEdge, 'prototype controls stay left of the board and countdown badges');
      assert.equal(await page.locator('canvas').getAttribute('data-glitch-remaining'), '8');
      assert.equal(await page.locator('canvas').getAttribute('data-glitch-countdown'), '3');
      await page.screenshot({ path: `/tmp/glitch-${mobile ? 'mobile-667x375' : 'desktop'}.png` });
      for (let index = 0; index < 3; index++) {
        await move(page, ...route[index]);
        console.log('Opening move', index + 1);
        if (index === 2) assert(Number(await page.locator('canvas').getAttribute('data-glitch-toggles')) >= 1);
      }
      await page.screenshot({ path: `/tmp/glitch-${mobile ? 'mobile-667x375' : 'desktop'}-toggle.png` });
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
      assert.equal(await page.locator('canvas').getAttribute('data-glitch-remaining'), '8');
      if (!mobile) {
        for (const [index, pair] of route.entries()) { await move(page, ...pair); console.log('Route move', index + 1); }
        await page.getByRole('heading', { name: 'Signal stabilized!' }).waitFor({ timeout: 60000 });
        assert.equal(await page.locator('canvas').getAttribute('data-glitch-remaining'), '0');
      }
      assert.deepEqual(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), keys), keys.map(() => 'glitch-sentinel'));
      assert.deepEqual(cloud, []); assert.deepEqual(errors, []);
      await context.close();
      console.log(`${mobile ? 'Mobile' : 'Desktop'} preview passed`);
    }
    const context = await browser.newContext(), page = await context.newPage();
    await page.goto(base.replace('?playtest=1', ''));
    await page.getByText('Countdown is available only in the local playtest preview.').waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
    await context.close();
    console.log('Glitch browser checks passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
