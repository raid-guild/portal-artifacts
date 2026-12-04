const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.DUNE_TEST_URL || 'http://127.0.0.1:3101/dune-relay/soundboard/?playtest=1';
const key = 'dune-relay-campaign-v5';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 844, height: 390 } : { width: 1220, height: 800 }, isMobile: mobile, hasTouch: mobile });
      const page = await context.newPage();
      const errors = [], writes = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (request.url().includes('/leaderboard-api/') && request.method() !== 'GET') writes.push(request.url()); });
      await page.addInitScript(key => { localStorage.setItem(key, 'soundboard-sentinel'); }, key);
      await page.goto(base);
      await page.getByRole('heading', { name: 'Soundboard', exact: true }).waitFor();
      await page.mouse.move(600, 180);
      await page.mouse.wheel(0, 850);
      await page.waitForFunction(() => document.querySelector('[data-testid="soundboard"]').scrollTop > 100);
      await page.mouse.wheel(0, -10000);
      await page.waitForFunction(() => document.querySelector('[data-testid="soundboard"]').scrollTop === 0);
      assert.equal(await page.getByRole('button', { name: 'Match clear' }).isDisabled(), true, 'sound locked until gesture');
      await page.getByRole('button', { name: 'Enable audio' }).click();
      await page.getByText('Audio ready', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Match clear' }).click();
      await page.getByRole('button', { name: /Cascade run/ }).click();
      await page.getByRole('button', { name: 'Prism · create → clear' }).click();
      await page.getByRole('button', { name: 'Stop sounds' }).click();
      assert.equal(await page.getByText('Audio ready · Select a sound').count(), 1, 'stop clears sequence');
      await page.getByRole('checkbox', { name: 'With music' }).check();
      await page.getByLabel('Chapter soundtrack').selectOption('river');
      await page.getByRole('checkbox', { name: 'With music' }).uncheck();
      assert.equal(await page.evaluate(key => localStorage.getItem(key), key), 'soundboard-sentinel');
      assert.deepEqual(writes, [], 'no cloud writes');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
      assert.equal(overflow, false, 'no horizontal overflow');
      await page.goto(base.replace('/soundboard/?playtest=1', '/?playtest=1'));
      assert.deepEqual(errors, []);
      await context.close();
      console.log(`${mobile ? 'Mobile' : 'Desktop'} soundboard passed`);
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base.replace('?playtest=1', ''));
    await page.getByRole('heading', { name: 'Soundboard unavailable' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Enable audio' }).count(), 0);
    await context.close();
    if (process.env.DUNE_PUBLIC_TEST_URL) {
      const publicPage = await browser.newPage();
      await publicPage.goto(process.env.DUNE_PUBLIC_TEST_URL);
      await publicPage.getByRole('heading', { name: 'Soundboard unavailable' }).waitFor();
      assert.equal(await publicPage.getByRole('button', { name: 'Enable audio' }).count(), 0);
      await publicPage.close();
    }
    console.log('Soundboard browser checks passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
