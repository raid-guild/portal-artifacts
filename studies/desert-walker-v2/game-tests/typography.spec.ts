import { expect, test, type Locator, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import type { Slot } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
const storage = 'the-long-crossing.journeys.v1';

async function waitForFonts(page: Page) {
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('750 42px "Venture Beyond"', 'The Long Crossing'),
      document.fonts.load('400 14px Ubuntu', 'Journey'),
      document.fonts.load('700 14px Ubuntu', 'Journey'),
      document.fonts.load('400 14px "Ubuntu Mono"', '22:45'),
      document.fonts.load('700 14px "Ubuntu Mono"', 'Continue Journey'),
    ]);
    await document.fonts.ready;
    return faces.every(face => face.length > 0 && face.every(font => font.status === 'loaded'));
  });
  expect(loaded).toBe(true);
}

async function checkTitle(page: Page, light: string) {
  const title = page.locator('#game-title');
  await expect(title).toHaveAttribute('data-light', light);
  const heading = page.locator('#game-title-heading');
  await expect(heading).toHaveCSS('font-family', /Venture Beyond/);
  await expect(heading).toHaveCSS('font-stretch', '125%');
  await expect(heading).toBeInViewport({ratio: 1});
  await expect(page.locator('#game-credits')).toBeInViewport({ratio: 1});
  const overflow = await title.evaluate(element => {
    const heading = element.querySelector('h1')!;
    const content = document.createRange();
    content.selectNodeContents(heading);
    return Math.max(element.scrollWidth - element.clientWidth,
      content.getBoundingClientRect().right - element.getBoundingClientRect().right);
  });
  expect(overflow).toBeLessThan(1);
}

async function checkDialog(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('font-family', /Ubuntu,/);
  await expect(dialog.locator('h2')).toHaveCSS('font-family', /Venture Beyond/);
  await expect(dialog.getByRole('button', { name: 'Back', exact: true }))
    .toHaveCSS('font-family', /Ubuntu Mono/);
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
}

test('RaidGuild typography fits title and settings at all three viewport sizes', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await waitForFonts(page);
  await checkTitle(page, 'day');
  await page.screenshot({ path: info.outputPath('title-day-desktop.jpg'), quality: 94 });
  await page.click('#game-settings');
  await checkDialog(page.locator('#game-dialog'));
  await page.screenshot({ path: info.outputPath('settings-desktop.jpg'), quality: 94 });
  await page.click('#game-back');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkTitle(page, 'day');
  await page.screenshot({ path: info.outputPath('title-day-portrait.jpg'), quality: 94 });
  await page.setViewportSize({ width: 1440, height: 900 });

  const slot: Slot = JSON.parse(await readFile('game-tests/fixtures/Walker-17-Approach.json', 'utf8'));
  slot.name = 'Night crossing';
  slot.journey.hour = 22.75;
  await page.evaluate(({ storage, slot }) => localStorage.setItem(storage, JSON.stringify([slot])), { storage, slot });
  await page.reload();
  await waitForFonts(page);
  await checkTitle(page, 'night');
  await page.screenshot({ path: info.outputPath('title-night-desktop.jpg'), quality: 94 });

  for (const [label, width, height] of [['portrait', 390, 844], ['short-landscape', 844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await checkTitle(page, 'night');
    await page.screenshot({ path: info.outputPath('title-night-' + label + '.jpg'), quality: 94 });
    await page.click('#game-settings');
    await checkDialog(page.locator('#game-dialog'));
    await page.screenshot({ path: info.outputPath('settings-' + label + '.jpg'), quality: 94 });
    await page.click('#game-back');
  }
});
