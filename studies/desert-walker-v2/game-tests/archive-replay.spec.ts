import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSave } from '../src/saves';

const storageKey = 'the-long-crossing.journeys.v1';
const gameUrl = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
const fixture = (name: string) =>
  parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));

for (const ending of ['contract', 'gardener', 'graft']) test(ending + ' replay respects earned endings and never writes to a fused journey', async ({ page }) => {
  const merged = fixture('91-Graft');
  const unfinished = fixture('89-Report');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.context().setOffline(true);
  await page.addInitScript(([key, saved]) => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' }));
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (this === localStorage && name === key) {
        const writes = Number(sessionStorage.getItem('archive-test-writes') ?? '0');
        set.call(sessionStorage, 'archive-test-writes', String(writes + 1));
      }
      return set.call(this, name, value);
    };
  }, [storageKey, JSON.stringify([merged, unfinished])]);
  await page.goto(gameUrl);
  await page.locator('#journey-archive').click();
  const journeys = page.locator('#archive-journey');
  await journeys.selectOption(unfinished.id);
  await page.locator('[data-archive-view="reports"]').click();
  await expect(page.locator('#archive-replay-contract')).toHaveCount(0);
  await expect(page.locator('#archive-replay-graft')).toHaveCount(0);

  await journeys.selectOption(merged.id);
  await page.locator('[data-archive-view="reports"]').click();
  await expect(page.locator('#archive-replay-graft')).toBeVisible();
  await page.locator('#archive-replay-' + ending).click();
  await expect(page.locator('#retrieval-film')).toHaveAttribute('data-ending', ending, { timeout: 90_000 });
  if (ending !== 'graft') await expect(page.locator('#walker')).not.toHaveAttribute('data-grafted', 'true');
  await page.locator('#skip-retrieval-film').click();
  await page.locator('#ending-skip-credits').click();
  await expect(page.locator('#ending-completion-progress')).toHaveText('3 of 3 endings discovered');
  await expect(page.locator('#ending-return-title')).toHaveCount(0);
  await page.getByRole('button', { name: 'Return to Journey Archive' }).click();
  await expect(journeys).toHaveValue(merged.id, { timeout: 60_000 });
  expect(await page.evaluate(() => sessionStorage.getItem('archive-test-writes'))).toBeNull();
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe(JSON.stringify([merged, unfinished]));
  expect(errors).toEqual([]);
});
