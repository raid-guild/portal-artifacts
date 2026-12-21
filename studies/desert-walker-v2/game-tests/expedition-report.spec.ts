import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSave } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;

test('earned expedition reports use the selected journey and download offline', async ({ page }, info) => {
  const merged = parseSave(await readFile('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  const original = parseSave(await readFile('game-tests/fixtures/Walker-89-Report.json', 'utf8'));
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 1180, height: 770 });
  await page.goto(url);
  await page.evaluate(slots => localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify(slots)), [merged, original]);
  await page.reload();

  await expect(page.locator('#game-title')).toHaveAttribute('data-expedition', 'graft');
  await expect(page.locator('#game-title')).toHaveAttribute('data-light', /^(day|twilight|night)$/);
  await page.click('#journey-archive');
  await page.selectOption('#archive-journey', original.id);
  await page.click('[data-archive-view="reports"]');
  await expect(page.locator('#archive-report-graft')).toHaveCount(0);
  await expect(page.locator('#archive-report-contract')).toHaveCount(0);

  await page.selectOption('#archive-journey', merged.id);
  const report = page.locator('article.expedition-report');
  const titles = [
    ['contract', 'Contract Fulfilled', 'APPROVED'],
    ['gardener', 'The Gardener', 'PUBLIC DOMAIN'],
    ['graft', 'Project Graft', 'QUARANTINED'],
  ] as const;
  for (const [id, title, stamp] of titles) {
    await page.click('#archive-report-' + id);
    await expect(report).toHaveAttribute('data-report-ending', id);
    await expect(report.getByRole('heading', { name: title })).toBeVisible();
    await expect(report.locator('.expedition-stamp')).toHaveText(stamp);
    await expect(report.locator('.expedition-trace')).toHaveAttribute('d', /^M.*L/);
    await expect(report.locator('.expedition-progress')).toHaveText('3 of 3 endings discovered');
    await expect(report.locator('.expedition-readings dd').last()).toHaveText('0');
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const clipped = await report.evaluate(element => element.scrollWidth > element.clientWidth + 1);
  expect(clipped).toBe(false);
  const downloadButton = report.getByRole('button', { name: 'Download report' });
  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  expect(download.suggestedFilename()).toBe('the-long-crossing-graft-expedition-report.png');
  const path = info.outputPath('project-graft-expedition-report.png');
  await download.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(bytes.readUInt32BE(16)).toBe(1440);
  expect(bytes.readUInt32BE(20)).toBeGreaterThan(850);
  expect(bytes.length).toBeGreaterThan(100_000);
});

test('the open report and later exports pick up photographs after a slow album read', async ({ page }) => {
  const fixture = parseSave(await readFile('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  await page.context().setOffline(true);
  await page.goto(url);
  await page.evaluate(async slot => {
    localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify([slot]));
    const canvas = document.createElement('canvas');
    canvas.width = 150;
    canvas.height = 200;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#6c3543';
    pen.fillRect(0, 0, 150, 200);
    const image = await new Promise<Blob>((done, fail) => canvas.toBlob(blob =>
      blob ? done(blob) : fail(new Error('Could not create test photograph')), 'image/jpeg'));
    await new Promise<void>((done, fail) => {
      const request = indexedDB.open('the-long-crossing.photos', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('photos', { keyPath: ['slot', 'id'] });
        store.createIndex('slot', 'slot');
      };
      request.onerror = () => fail(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('photos', 'readwrite');
        tx.oncomplete = () => { db.close(); done(); };
        tx.onabort = () => fail(tx.error);
        tx.objectStore('photos').put({
          basinVersion: 2, slot: slot.id, id: 'slow-record', image, takenAt: 1,
          hour: 13, bearing: 0, x: 0, z: 0, source: 'graft', caption: 'A photograph through the Witness',
        });
      };
    });
  }, fixture);
  await page.addInitScript(() => {
    const finish = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')!;
    let waiting: (() => void) | undefined;
    let released = false;
    Reflect.set(window, 'releaseDelayedAlbumForTest', () => { released = true; waiting?.(); });
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      ...finish,
      set(this: IDBTransaction, callback: EventListener | null) {
        if (this.db.name !== 'the-long-crossing.photos' || this.mode !== 'readonly' || !callback) {
          finish.set!.call(this, callback);
          return;
        }
        finish.set!.call(this, (event: Event) => {
          const fire = () => callback.call(this, event);
          if (released) fire();
          else waiting = fire;
        });
      },
    });
  });
  await page.reload();
  await page.click('#journey-archive');
  await page.click('[data-archive-view="reports"]');
  await page.click('#archive-report-graft');
  const report = page.locator('.expedition-report');
  await expect(report).toHaveAttribute('data-album', 'loading');
  const exportReport = async () => {
    const download = page.waitForEvent('download');
    await report.getByRole('button', { name: 'Download report' }).click();
    const bytes = await readFile(await (await download).path());
    return bytes.readUInt32BE(20);
  };
  const fallbackHeight = await exportReport();
  await expect(report.getByRole('status')).toHaveText('Report image ready. Photographs are still loading.');
  await page.evaluate(() => Reflect.get(window, 'releaseDelayedAlbumForTest')());
  await expect(report).toHaveAttribute('data-album', 'photos');
  await expect(report.getByText('A photograph through the Witness')).toBeVisible();
  await expect(report.locator('.expedition-readings dd').last()).toHaveText('1');
  expect(await exportReport()).toBeGreaterThan(fallbackHeight);
});
