const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const route = require('./fixtures/scarab-winning-route.json');
const openingRoutes = require('./fixtures/scarab-opening-routes.json');

const url = new URL(process.env.DUNE_TEST_URL ?? 'http://127.0.0.1:3411/scarab/?playtest=1');
const frameSelector = '[data-experiment="chapter-11-scarab-v1"]';
const results = process.env.DUNE_TEST_RESULTS_DIR ?? 'test-results';
const keys = ['dune-relay-campaign-v5', 'dune-relay-playtest-v1', 'dune-relay-playtest-wallet-v1',
  'dune-relay-campaign-stats-guest-v1', 'dune-relay-diagnostics-v1'];

async function start(page, { lesson = false, mobile = false } = {}) {
  await page.getByRole('button', { name: 'Start playtest →' }).click();
  if (lesson) {
    const tutorial = page.getByRole('dialog', { name: 'Sky Scarab lesson' });
    await tutorial.waitFor();
    assert.equal(await page.locator('canvas').count(), 0, 'lesson uses no moves or mounted board');
    await tutorial.getByRole('button', { name: 'Pause' }).click();
    assert.equal(await tutorial.getAttribute('data-paused'), 'true');
    await tutorial.getByRole('button', { name: 'Resume' }).click();
    for (let stage = 0; stage < 4; stage++) { await tutorial.getByRole('button', { name: /Next/ }).click(); }
    assert.equal(await tutorial.locator('[data-strike]').count(), 2);
    assert.equal(await tutorial.locator('.tutorial-scarab-flight').count(), mobile ? 0 : 2);
    await tutorial.getByRole('button', { name: mobile ? 'Skip lesson' : /Continue/ }).click();
  }
  await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
}

async function move(page, pair, expectedTurns, mobile, last = false) {
  const box = await page.locator('canvas').boundingBox();
  assert(box);
  const scale = box.height / 540;
  for (const [row, col] of pair) {
    const x = box.x + box.width / 2 + (330 + col * 50 + 25 - 480) * scale;
    const y = box.y + (45 + row * 50 + 25) * scale;
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  await page.locator(`${frameSelector}[data-turns="${expectedTurns}"]`).waitFor({ timeout: 60000 });
  if (!last) {
    await page.locator(`canvas[data-completed-turn="${expectedTurns}"]`).waitFor({ timeout: 60000 });
  }
}

async function checkGate(page, target) {
  await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.getByText('Scarab is available only in the local playtest preview.').waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
}

(async () => {
  const args = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (process.env.DUNE_SCARAB_CANVAS === '1') args.push('--disable-3d-apis', '--renderer-process-limit=1');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE ?? '/usr/bin/google-chrome',
    args,
  });
  try {
    if (process.env.DUNE_SCARAB_EXPECT_DISABLED === '1') {
      const page = await browser.newPage();
      await checkGate(page, url);
      console.log('Scarab build gate passed with the query present and the build flag off.');
      return;
    }
    fs.mkdirSync(results, { recursive: true });
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        viewport: mobile ? { width: 780, height: 360 } : { width: 1180, height: 660 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: mobile ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      const errors = [], requests = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        if (new URL(request.url()).origin !== url.origin || new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
      });
      await page.addInitScript(keys => {
        sessionStorage.clear();
        for (const key of keys) localStorage.setItem(key, 'scarab-sentinel');
      }, keys);
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
      const picker = page.getByRole('dialog', { name: 'Scarab playtest' });
      const result = page.getByRole('dialog', { name: 'Scarab result' });
      await picker.getByRole('heading', { name: 'Winged Signal' }).waitFor();
      assert.equal(await picker.getByRole('button', { name: '11.1 Winged Signal' }).getAttribute('aria-pressed'), 'true');
      await picker.getByRole('button', { name: 'Watch Scarab lesson' }).click();
      await page.getByRole('dialog', { name: 'Sky Scarab lesson' }).waitFor();
      await page.keyboard.press('Escape');
      await picker.getByRole('button', { name: 'Watch Scarab lesson' }).waitFor();
      await start(page, { lesson: true, mobile });
      const frame = page.locator(frameSelector);
      assert.equal(await frame.getAttribute('data-reduced-motion'), String(mobile));
      const board = await page.locator('canvas').boundingBox();
      const nav = await page.getByRole('navigation', { name: 'Scarab playtest' }).boundingBox();
      assert(board && nav);
      assert(nav.x + nav.width <= board.x + board.width / 2 - 162 * board.height / 540);
      await move(page, route[0], 1, mobile);
      assert.equal(await frame.getAttribute('data-created'), '1');
      assert.equal(await frame.getAttribute('data-activated'), '0');
      assert.equal(await frame.getAttribute('data-water'), '23');
      await page.screenshot({ path: path.join(results, mobile ? 'scarab-mobile.png' : 'scarab-desktop.png') });
      if (mobile) await page.setViewportSize({ width: 667, height: 375 });
      await move(page, route[1], 2, mobile);
      assert.equal(await frame.getAttribute('data-activated'), '1');
      assert.equal(await frame.getAttribute('data-hits'), '2');
      assert.equal(await frame.getAttribute('data-current-advances'), '2');
      for (let index = 2; index < route.length; index++) await move(page, route[index], index + 1, mobile, index === route.length - 1);
      await page.getByRole('heading', { name: 'Delivery complete' }).waitFor();
      assert.equal(await frame.getAttribute('data-water'), '0');
      assert.equal(await frame.getAttribute('data-crates'), '0');
      assert.equal(await frame.getAttribute('data-current-advances'), String(route.length));
      await result.getByText('The first signal is through.').waitFor();
      if (mobile) {
        await result.getByRole('button', { name: 'Retry →' }).click();
        await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
        assert.equal(await frame.getAttribute('data-turns'), '0');
        assert.equal(await frame.getAttribute('data-hits'), '0');
        assert.equal(await frame.getAttribute('data-water'), '26');
        assert.equal(await frame.getAttribute('data-crates'), '1');
        assert.equal(await frame.getAttribute('data-attempts'), '2');
        assert.equal(await page.getByRole('dialog', { name: 'Sky Scarab lesson' }).count(), 0);
        await page.getByRole('navigation', { name: 'Scarab playtest' }).getByRole('button', { name: 'Choose board' }).click();
        await picker.getByRole('button', { name: '11.3 The Brass Array' }).click();
      } else {
        await result.getByRole('button', { name: 'Next board →' }).click();
        await picker.getByRole('heading', { name: 'Twin Dispatches' }).waitFor();
        await picker.getByText('Collect 30 water and deliver 2 crates in 24 moves.').waitFor();
        await start(page);
        assert.equal(await frame.getAttribute('data-board'), '11.2');
        assert.equal(await frame.getAttribute('data-attempts'), '1');
        assert.equal(await page.locator('canvas').getAttribute('data-current-cells'), '12');
        const dispatchRoute = openingRoutes.find(entry => entry.board === '11.2' && entry.scenario === 'right cargo');
        const pairs = dispatchRoute.swaps.split(' ').map(swap => swap.split('-').map(pair => [...pair].map(Number)));
        for (const [index, pair] of pairs.entries()) await move(page, pair, index + 1, mobile, index === pairs.length - 1);
        await result.getByRole('heading', { name: 'Dispatches delivered' }).waitFor();
        assert.equal(await frame.getAttribute('data-crates-delivered'), '2');
        assert.equal(await frame.getAttribute('data-crates'), '0');
        await result.getByRole('button', { name: 'Next board →' }).click();
      }

      await picker.getByRole('heading', { name: 'The Brass Array' }).waitFor();
      await picker.getByText('Collect 36 water and break 4 salt blocks in 25 moves.').waitFor();
      await start(page);
      assert.equal(await frame.getAttribute('data-board'), '11.3');
      assert.equal(await frame.getAttribute('data-attempts'), '1');
      assert.equal(await frame.getAttribute('data-water'), '36');
      assert.equal(await frame.getAttribute('data-salt'), '4');
      assert.equal(await page.locator('canvas').getAttribute('data-current-active-routes'), 'west');
      await move(page, [[1, 2], [1, 3]], 1, mobile);
      assert.equal(await frame.getAttribute('data-created'), '1');
      await page.getByRole('navigation', { name: 'Scarab playtest' }).getByRole('button', { name: 'Retry', exact: true }).click();
      await page.locator('canvas[data-play-ready="true"]').waitFor({ timeout: 60000 });
      assert.equal(await frame.getAttribute('data-board'), '11.3');
      assert.equal(await frame.getAttribute('data-attempts'), '2');
      assert.equal(await frame.getAttribute('data-turns'), '0');
      assert.equal(await frame.getAttribute('data-salt'), '4');
      assert.deepEqual(await page.evaluate(() => Object.entries(localStorage).sort()), keys.map(key => [key, 'scarab-sentinel']).sort());
      assert.deepEqual(await page.evaluate(() => Object.entries(sessionStorage)), []);
      assert.deepEqual(requests, []);
      assert.deepEqual(errors, []);
      await context.close();
      console.log(`Scarab ${mobile ? 'mobile landscape with reduced motion' : 'desktop with animation'} passed the opening win, board selection, retry and storage isolation.`);
    }
    const page = await browser.newPage();
    for (const query of ['', '?playtest=0']) {
      const gated = new URL(url);
      gated.search = query;
      await checkGate(page, gated);
    }
    console.log('Scarab query gate passed for missing and wrong query values.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
