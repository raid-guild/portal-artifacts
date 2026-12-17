import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test('rear monitor and goggles share live fault status and repair links', async ({ page }, info) => {
  const { canvas, tick, click, errors } = await load(page, '752-Repairs');
  const hud = page.locator('#goggles-systems');
  const rear = page.locator('#rear-status');
  const systems = page.locator('#system-status');
  await click('goggles-equip');
  await expect(hud).toHaveAccessibleName('Status · 3 faults');
  await hud.click();
  await expect(systems.getByRole('button', { name: /Repair throttle.*Engine cover/ })).toBeVisible();
  await expect(systems.getByRole('button', { name: /Repair periscope.*Forward grate/ })).toBeVisible();
  await expect(systems.getByRole('button', { name: /Repair drone.*Aft grate/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('hud-system-status.jpg'), quality: 94, timeout: 60000 });
  await page.keyboard.press('Escape');

  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22, 25);
  await page.keyboard.up('w');
  await tick(.1);
  await click('rear-monitor');
  await tick(.4);
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await expect(rear).toHaveAccessibleName('Status · 3 faults');
  await expect(rear).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(rear).toHaveCSS('animation-name', 'system-alert');
  // Enabling motion also starts the title-to-cabin fade. Capture the panel after it clears.
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('main')!, '::after').opacity)).toBe('0');
  await page.screenshot({ path: info.outputPath('rear-status-alert.jpg'), quality: 94, timeout: 60000 });

  await click('drone-tab');
  await rear.click();
  await page.keyboard.press('Escape');
  await expect(systems).toHaveCount(0);
  await expect(page.locator('#drone-panel')).toBeVisible();
  await rear.click();
  await systems.getByRole('button', { name: /Repair drone/ }).click();
  await expect(page.locator('#resonance-target')).toHaveValue('drone');
  await expect(page.locator('#resonance-unit')).toHaveAttribute('data-state', 'charging');
  await expect(page.getByRole('button', { name: 'Engage', exact: true })).toHaveCount(0);
  await page.check('#resonance-assist');
  await page.locator('#resonance-strike').focus();
  for (let strike = 0; strike < 3; strike++) {
    if (strike > 0) await tick(.725);
    await tick(.725);
    await page.keyboard.press('Space');
  }
  await tick(1);
  await expect(rear).toHaveAccessibleName('Status · 2 faults');
  await rear.click();
  await expect(systems.getByRole('button', { name: /Repair drone/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
