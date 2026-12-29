// Install the disposable page fixture as explained in fixtures/reversible-relay-canvas.tsx.
// Run the dev preview with NEXT_PUBLIC_DUNE_PLAYTEST=1.
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const url = process.env.DUNE_REVERSIBLE_URL || 'http://127.0.0.1:3196/reversible-relay-check/';
const screenshots = process.env.DUNE_REVERSIBLE_SCREENSHOTS;

async function fixture(browser, viewport, scenario, reducedMotion, exercise) {
  const mobile = viewport.width < 1000;
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, reducedMotion, serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${url}?playtest=1&scenario=${scenario}`);
    const canvas = page.locator('canvas[data-play-ready="true"]');
    try { await canvas.waitFor({ timeout: 30000 }); }
    catch (error) {
      console.error('Fixture startup', errors, await page.locator('body').innerText(),
        await page.locator('canvas,output').evaluateAll(elements => elements.map(element => ({ ...element.dataset }))));
      if (screenshots) {
        mkdirSync(screenshots, { recursive: true });
        await page.screenshot({ path: join(screenshots, `startup-${scenario}.png`) });
      }
      throw error;
    }
    let turn = 0;
    const hit = async (n, double = false) => {
      const box = await canvas.boundingBox();
      const zoom = box.height / 540;
      const x = box.x + box.width / 2 + (355 + (n % 10 - 1) * 50 - 480) * zoom;
      const y = box.y + (70 + (Math.floor(n / 10) - 1) * 50) * zoom;
      if (mobile) {
        await page.touchscreen.tap(x, y);
        if (double) await page.touchscreen.tap(x, y);
      } else if (double) await page.mouse.dblclick(x, y);
      else await page.mouse.click(x, y);
      await canvas.and(page.locator(`[data-completed-turn="${++turn}"]`)).waitFor({ timeout: 20000 });
    };
    const state = page.getByTestId('fixture-state');
    const expect = async (physical, requested, pending) => {
      assert.equal(await canvas.getAttribute('data-relay-open'), physical);
      assert.equal(await canvas.getAttribute('data-relay-requested'), requested);
      assert.equal(await canvas.getAttribute('data-relay-pending'), pending);
    };
    const capture = async phase => {
      if (!screenshots) return;
      mkdirSync(screenshots, { recursive: true });
      await page.screenshot({ path: join(screenshots, `${scenario}-${phase}-${viewport.width}x${viewport.height}.png`),
        style: 'nextjs-portal { display: none; }' });
    };
    await exercise({ page, canvas, state, hit, expect, capture });
    assert.equal(await state.getAttribute('data-failure'), '');
    assert.deepEqual(errors, []);
    console.log(`Reversible relay ${scenario} passed at ${viewport.width}×${viewport.height} (${reducedMotion})`);
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-webgl'],
  });
  try {
    for (const [viewport, reducedMotion] of [[{ width: 1180, height: 660 }, 'no-preference'], [{ width: 667, height: 375 }, 'reduce']]) {
      await fixture(browser, viewport, 'symbol', reducedMotion, async ({ hit, expect, capture, state }) => {
        await hit(12);
        await hit(19);
        await expect('01', '01', '00');
        await hit(34);
        await expect('11', '11', '00');
        const occupant = await state.getAttribute('data-occupant');
        assert(occupant);
        await capture('open');
        await hit(34);
        await expect('11', '01', '10');
        assert.equal(await state.getAttribute('data-occupant'), occupant);
        await capture('pending');
        await hit(65);
        await expect('01', '01', '00');
        assert.equal(await state.getAttribute('data-occupant'), '');
        await capture('closed');
        await hit(34);
        await expect('11', '11', '00');
        await capture('reopened');
      });
    }

    const mobile = { width: 844, height: 390 };
    await fixture(browser, mobile, 'cargo', 'no-preference', async ({ hit, expect, capture, state }) => {
      const occupant = await state.getAttribute('data-occupant');
      assert.equal(await state.getAttribute('data-kind'), 'crate');
      await hit(34);
      await expect('1', '0', '1');
      assert.equal(await state.getAttribute('data-occupant'), occupant);
      await capture('pending');
      await hit(75);
      await expect('0', '0', '0');
      assert.equal(await state.getAttribute('data-cargo-below'), 'crate');
      assert.equal(await state.getAttribute('data-close-step'), 'fall');
      await capture('closed-after-fall');
    });

    await fixture(browser, mobile, 'delivery', 'reduce', async ({ hit, expect, capture, state }) => {
      assert.equal(await state.getAttribute('data-kind'), 'crate');
      await hit(34);
      await expect('0', '0', '0');
      assert.equal(await state.getAttribute('data-occupant'), '');
      assert.equal(await state.getAttribute('data-close-step'), 'deliver');
      await capture('closed-after-delivery');
    });

    await fixture(browser, mobile, 'power', 'reduce', async ({ page, hit, expect, capture, state }) => {
      await hit(34);
      await hit(34);
      await expect('1', '0', '1');
      assert.equal(await state.getAttribute('data-special'), 'row');
      await capture('pending');
      await page.getByRole('button', { name: 'Use power' }).tap();
      await hit(65, true);
      await expect('0', '0', '0');
    });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
