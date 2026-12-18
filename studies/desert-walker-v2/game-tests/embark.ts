import { expect, type Page } from '@playwright/test';

export async function walkToPilotSeat(page: Page) {
  const seat = page.locator('#sit');
  await page.keyboard.down('w');
  try {
    await expect(seat).toBeVisible({ timeout: 45000 });
  } finally {
    await page.keyboard.up('w');
  }
  await seat.click();
  await expect(page.locator('#walker')).toHaveAttribute('data-camera', 'cockpit');
}

export async function boardPilotSeat(page: Page) {
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  if (await page.locator('#skip-landing-intro').isVisible()) await page.click('#skip-landing-intro');
  await page.click('#leave-window');
  await walkToPilotSeat(page);
}
