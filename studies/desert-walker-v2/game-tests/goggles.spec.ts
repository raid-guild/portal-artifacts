import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Slot } from '../src/saves';

const game = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';
const storage = 'the-long-crossing.journeys.v1';

async function loadOldJourney(page: Page) {
  const slot: Slot = JSON.parse(await readFile('game-tests/fixtures/Walker-75-Field-Trial.json', 'utf8'));
  slot.journey.fieldLog!.journeySeconds=120;
  await page.goto(game);
  await page.evaluate(({ key, slot }) => localStorage.setItem(key, JSON.stringify([slot])), { key: storage, slot });
  await page.reload();
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
}

async function frameClock(page: Page) {
  await page.evaluate(() => {
    let frameId = 0;
    let now = performance.now();
    const pending = new Map<number, FrameRequestCallback>();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      pending.set(++frameId, callback);
      return frameId;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); };
    window.addEventListener('goggles-frame', event => {
      now += (event as CustomEvent<number>).detail;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return (milliseconds: number) => page.evaluate(milliseconds => {
    window.dispatchEvent(new CustomEvent('goggles-frame', { detail: milliseconds }));
  }, milliseconds);
}

test('surveyor goggles calibrate, persist, and share the working drone and photo journal', async ({ page }, info) => {
  test.setTimeout(250_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await loadOldJourney(page);
  const walker = page.locator('#walker');
  const unit = page.locator('#resonance-unit');
  const tick = await frameClock(page);
  await expect(walker).toHaveAttribute('data-goggles', 'broken');
  await expect(page.locator('#goggles-equip')).toHaveText('Calibrate goggles');
  await page.click('#goggles-equip');
  await expect(page.locator('#resonance-target')).toHaveValue('goggles');
  await page.keyboard.press('Escape');
  await expect(walker).toHaveAttribute('data-goggles', 'broken');
  await page.keyboard.press('g');
  await page.locator('#resonance-assist').check();
  await page.locator('#resonance-strike').focus();
  await tick(725);
  await page.keyboard.press('Space');
  for (let i = 0; i < 2; i++) {
    await tick(725);
    await tick(725);
    await page.keyboard.press('Space');
  }
  await expect(unit).toHaveAttribute('data-state', 'charged');
  await tick(950);
  await expect(unit).toHaveCount(0);
  await expect(walker).toHaveAttribute('data-goggles', 'stored');
  await page.keyboard.press('g');
  await expect(walker).toHaveAttribute('data-goggles', 'worn');
  await expect(page.locator('#goggles-bearing')).toHaveText(/\d{3}°\s+\/\s+TARGET \d{3}°/);
  await expect(page.locator('#goggles-photo')).toBeHidden();
  await page.click('#goggles-drone');
  await expect(walker).toHaveAttribute('data-drone-remote', 'true');
  await expect(walker).toHaveAttribute('data-drone-expanded', 'true');
  await expect(page.locator('#close-drone-remote')).toBeVisible();
  await page.screenshot({path:info.outputPath('remote.jpg'),quality:94,timeout:60000});
  await tick(5000);
  await expect(walker).toHaveAttribute('data-drone-phase', 'survey');
  await page.screenshot({path:info.outputPath('remote-flight.jpg'),quality:94,timeout:60000});
  console.log('remote',await walker.getAttribute('data-frame-metrics'));
  await page.keyboard.press('Escape');
  await expect(walker).not.toHaveAttribute('data-drone-remote', 'true');
  await expect(walker).toHaveAttribute('data-camera', 'cockpit');
  await expect(walker).toHaveAttribute('data-drone-phase', 'returning');

  await page.locator('#stand').evaluate((button: HTMLButtonElement) => button.click());
  await tick(450);
  await expect(walker).toHaveAttribute('data-camera', 'deck');
  await expect(page.locator('#goggles-photo')).toBeVisible();
  await page.click('#goggles-photo');
  await expect(page.locator('#goggles-photo-status')).toContainText('Photo saved', {timeout:60000});
  await page.screenshot({ path: info.outputPath('survey-goggles.jpg'), quality: 94, timeout: 60_000 });
  await page.keyboard.press('j');
  await page.click('#photo-journal');
  await expect(page.locator('#photo-frame figcaption')).toContainText('Survey goggles');
  await page.keyboard.press('Escape');
  await page.click('#goggles-store');
  await expect(walker).toHaveAttribute('data-goggles', 'stored');
  await expect(page.locator('#survey-goggles')).toBeHidden();
  await page.click('#game-menu');
  await page.click('#save-journey');
  await page.reload();
  await page.click('#continue-journey');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(walker).toHaveAttribute('data-goggles', 'stored');
});
