import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { servePwa } from './pwa-fixture';

test.describe('installation controls', () => {
  test.use({ serviceWorkers: 'block' });

  test('the hosted title remembers an install offer received before the game loads', async ({ page }) => {
    const site = await servePwa();
    let releaseBundle: () => void = () => {};
    const loading = new Promise<void>(resolve => { releaseBundle = resolve; });
    try {
      await page.route('**/assets/*.js', async route => {
        await loading;
        await route.continue();
      });
      await page.goto(site.url, { waitUntil: 'commit' });
      await page.waitForSelector('body', { state: 'attached' });
      await expect(page.locator('#game-title')).toHaveCount(0);
      const captured = await page.evaluate(() => {
        const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: async () => { document.body.dataset.prompted = 'true'; },
          userChoice: Promise.resolve({ outcome: 'accepted' }),
        });
        return !window.dispatchEvent(offer);
      });
      expect(captured).toBe(true);
      releaseBundle();
      const install = page.getByRole('button', { name: 'Install Game' });
      await install.click();
      await expect(page.locator('body')).toHaveAttribute('data-prompted', 'true');
      await expect(install).toBeHidden();
    } finally {
      releaseBundle();
      site.close();
    }
  });

  test.describe('iPhone install directions', () => {
    test.use({ hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1' });

    test('shows the Home Screen steps and save transfer on short touch layouts', async ({ page }) => {
      const site = await servePwa();
      try {
        await page.goto(site.url);
        for (const [width, height] of [[390, 844], [844, 390]]) {
          await page.setViewportSize({ width, height });
          const install = page.getByRole('button', { name: 'Install Game' });
          await install.tap();
          const dialog = page.getByRole('dialog', { name: 'Install Game' });
          await expect(dialog.getByText(/tap Share, then Add to Home Screen/)).toBeInViewport();
          await expect(dialog.getByText(/export it from Journey Archive/)).toBeInViewport();
          await dialog.getByRole('button', { name: 'Back' }).tap();
          await expect(install).toBeFocused();
        }
      } finally {
        site.close();
      }
    });

    test('keeps installation controls out of the standalone download', async ({ page }) => {
      await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href);
      await expect(page.getByRole('button', { name: 'New Journey' })).toBeVisible();
      await expect(page.locator('#game-install, #game-update, #game-offline-status')).toHaveCount(0);
    });
  });

});

test('a waiting release reloads the title only when the player applies it', async ({ page }) => {
  const site = await servePwa();
  try {
    await page.goto(site.url);
    await expect(page.locator('#game-offline-status')).toHaveText('Available offline', { timeout: 45_000 });
    await page.evaluate(() => localStorage.setItem('test-journey', 'preserved'));
    site.state.revision = 2;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update().then(() => {}));
    const update = page.getByRole('button', { name: 'Apply Update' });
    const revision = page.locator('meta[name="test-release"]');
    await expect(update).toBeVisible({ timeout: 45_000 });
    await expect(revision).toHaveAttribute('content', '1');
    await update.click();
    await expect(revision).toHaveAttribute('content', '2');
    await expect(update).toBeHidden();
    await expect(page.locator('#game-offline-status')).toHaveText('Available offline', { timeout: 45_000 });
    expect(await page.evaluate(() => localStorage.getItem('test-journey'))).toBe('preserved');
  } finally {
    site.close();
  }
});

test('a release staged during an active crossing waits for the title', async ({ page }) => {
  const site = await servePwa();
  try {
    await page.goto(site.url);
    await expect(page.locator('#game-offline-status')).toHaveText('Available offline', { timeout: 45_000 });
    await page.click('#saved-journeys');
    await page.locator('#import-journey').setInputFiles(resolve('game-tests/fixtures/Walker-935-Circuits.json'));
    await page.click('[data-save-action=load]');
    const walker = page.locator('#walker');
    await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await page.keyboard.press('w');
    await expect(walker).toHaveAttribute('data-drive', 'walking');
    site.state.revision = 2;
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting), { timeout: 45_000 }).toBe(true);
    await expect(page.locator('#game-update')).toBeHidden();
    await expect(walker).toHaveAttribute('data-drive', 'walking');
    await expect(page.locator('meta[name="test-release"]')).toHaveAttribute('content', '1');
    await page.click('#game-menu');
    await page.click('#return-to-title');
    await expect(page.locator('#game-update')).toBeVisible();
    await page.click('#game-update');
    await expect(page.locator('meta[name="test-release"]')).toHaveAttribute('content', '2');
    await expect(page.locator('#continue-journey')).toBeVisible();
  } finally {
    site.close();
  }
});
