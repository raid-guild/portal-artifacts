const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.DUNE_TEST_URL || 'http://127.0.0.1:3101/dune-relay/?playtest=1';

async function inspectClose(page, label) {
  const button = page.getByRole('button', { name: label, exact: true });
  const bounds = await button.boundingBox();
  assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, `${label} has a 44px target`);
  const visible = await button.evaluate(element => {
    const box = element.getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    return box.top >= 0 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && element.contains(document.elementFromPoint(cx, cy));
  });
  assert.ok(visible, `${label} stays in viewport and unobscured`);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 900, height: 700 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(url);
      await page.getByRole('button', { name: /Enter the oasis/ }).click();
      const opener = page.getByRole('button', { name: 'Settings' });
      await opener.click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await dialog.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Close settings');
      await inspectClose(page, 'Close settings');
      const scroll = page.locator('.settings-scroll');
      const initial = await scroll.evaluate(element => element.scrollTop);
      const box = await scroll.boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, 1000);
      await page.waitForTimeout(100);
      const after = await scroll.evaluate(element => element.scrollTop);
      assert.ok(after > initial, `Settings scrolls with a real wheel at ${viewport.width}×${viewport.height}`);
      await inspectClose(page, 'Close settings');
      await page.keyboard.press('Escape');
      assert.equal(await dialog.count(), 0, 'Escape closes Settings');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Settings');
      assert.equal(await opener.evaluate(element => document.activeElement === element), true, 'focus returns to Settings opener');
      await opener.click();
      await page.getByRole('button', { name: /How to play/ }).click();
      await page.getByRole('dialog', { name: 'How to play' }).waitFor();
      await inspectClose(page, 'Close lesson library');
      const library = page.locator('.tutorial-library-list');
      const libraryBox = await library.boundingBox();
      assert.ok(libraryBox);
      await page.mouse.move(libraryBox.x + libraryBox.width / 2, libraryBox.y + libraryBox.height / 2);
      await page.mouse.wheel(0, 700);
      await inspectClose(page, 'Close lesson library');
      await page.getByRole('button', { name: 'Close lesson library' }).click();
      await inspectClose(page, 'Close settings');
      await page.getByRole('button', { name: 'Close settings' }).click();
      assert.deepEqual(errors, [], 'no browser errors');
      await context.close();
    }
    console.log('Settings and lesson library close controls remain visible and clickable after real scrolling in three viewport sizes.');
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
