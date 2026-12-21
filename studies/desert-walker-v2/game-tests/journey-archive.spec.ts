import { expect, test, type Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MAX_ARCHIVE_BYTES, parseArchive } from '../src/archive-transfer';
import { walker17Log, walker17Reverse } from '../src/field-evidence';

const storageKey = 'the-long-crossing.journeys.v1';
const asset = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
const savedSlot = JSON.parse(readFileSync('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
const otherSlot = JSON.parse(readFileSync('game-tests/fixtures/Walker-89-Report.json', 'utf8'));

async function storeJPEG(page: Page, slot: string, fullRoll = false) {
  return page.evaluate(async ({ slot, caption, fullRoll }) => {
    const chart = document.createElement('canvas');
    chart.width = 48;
    chart.height = 64;
    const pen = chart.getContext('2d')!;
    pen.fillStyle = '#664648';
    pen.fillRect(0, 0, chart.width, chart.height);
    const image = await new Promise<Blob>(resolve => chart.toBlob(value => resolve(value!), 'image/jpeg', .8));
    let dense: Blob | undefined;
    if (fullRoll) {
      chart.width = 1400;
      chart.height = 1000;
      const pixels = pen.createImageData(chart.width, chart.height);
      let sequence = 17723;
      for (let index = 0; index < pixels.data.length; index += 4) {
        sequence = (Math.imul(sequence, 1664525) + 1013904223) | 0;
        pixels.data[index] = sequence & 255;
        pixels.data[index + 1] = (sequence >>> 8) & 255;
        pixels.data[index + 2] = (sequence >>> 16) & 255;
        pixels.data[index + 3] = 255;
      }
      pen.putImageData(pixels, 0, 0);
      dense = await new Promise<Blob>(resolve => chart.toBlob(value => resolve(value!), 'image/jpeg', .94));
    }
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('the-long-crossing.photos', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('photos', { keyPath: ['slot', 'id'] }).createIndex('slot', 'slot');
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('photos', 'readwrite');
        const store = tx.objectStore('photos');
        for (let index = 0; index < (dense ? 36 : 1); index++) {
          store.add({
            slot, id: 'field-capture-' + index, takenAt: Date.UTC(2026, 0, 1) + index, hour: 4.5,
            caption: index ? 'Desert frame ' + index : caption, image: index ? dense : image,
            source: 'graft', basinVersion: 2, bearing: 31, x: -420, z: 18,
          });
        }
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
    return { smallBytes: image.size, denseBytes: dense?.size ?? 0 };
  }, { slot, caption: 'Violet dust outside Lab 7', fullRoll });
}

test('archive transfers the selected album as a separate offline journey', async ({ page }) => {
  await page.context().setOffline(true);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(asset);
  await page.evaluate(({ storageKey, savedSlot, otherSlot }) => {
    localStorage.setItem(storageKey, JSON.stringify([
      { ...savedSlot, name: 'After the Graft', savedAt: 20 },
      { ...otherSlot, name: 'Shore survey', savedAt: 10 },
    ]));
  }, { storageKey, savedSlot, otherSlot });
  const { smallBytes } = await storeJPEG(page, savedSlot.id);
  await page.reload();
  await page.locator('#journey-archive').click();
  const heading = page.getByRole('heading', { name: 'Journey Archive' });
  await expect(heading).toBeVisible();
  const select = page.locator('#archive-journey');
  await select.selectOption(savedSlot.id);
  await page.locator('[data-archive-view="records"]').click();
  const pilotPage = page.locator('.archive-record').filter({ hasText: 'Walker 17 · Pilot’s last log' });
  await pilotPage.locator('summary').click();
  await expect(pilotPage.locator('p')).toHaveText([...walker17Log, walker17Reverse]);
  await page.locator('[data-archive-view="reports"]').click();
  await page.getByRole('button', { name: 'Lab 7 · Dr. Mara Venn' }).click();
  await expect(page.locator('.archive-recording')).toContainText('The agricultural cultures were stable.');
  await page.locator('[data-archive-view="photos"]').click();
  await expect(page.locator('.archive-gallery figcaption')).toContainText('Violet dust outside Lab 7');
  await expect(page.locator('.archive-gallery img')).toHaveJSProperty('naturalWidth', 48);
  await select.selectOption(otherSlot.id);
  await expect(page.locator('.archive-gallery')).toContainText('No photographs saved for this journey.');
  await select.selectOption(savedSlot.id);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#archive-export').click(),
  ]);
  const path = await download.path();
  const archive = readFileSync(path!, 'utf8');
  const parsed = parseArchive(archive);
  expect(parsed.slot.id).toBe(savedSlot.id);
  expect(parsed.photos.map(photo => photo.caption)).toEqual(['Violet dust outside Lab 7']);
  expect(parsed.photos[0].image.size).toBe(smallBytes);
  await page.locator('#archive-import').setInputFiles(path!);
  await expect(page.locator('.archive-status')).toContainText('A separate copy was imported');
  const restoredId = await select.inputValue();
  expect(restoredId).not.toBe(savedSlot.id);
  await expect(page.locator('.archive-gallery figcaption')).toContainText('Violet dust outside Lab 7');
  const count = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).length, storageKey);
  expect(count).toBe(3);

  const broken = JSON.parse(archive);
  broken.photos[0].jpeg = 'not a valid image';
  await page.locator('#archive-import').setInputFiles({
    name: 'broken.walker-archive.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)),
  });
  await expect(page.locator('.archive-status')).toContainText('The archive could not be imported');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).length, storageKey)).toBe(3);

  await page.reload();
  await page.locator('#journey-archive').click();
  await select.selectOption(restoredId);
  await page.locator('[data-archive-view="photos"]').click();
  await expect(page.locator('.archive-gallery figcaption')).toContainText('Violet dust outside Lab 7');
  await expect(page.locator('.archive-gallery img')).toHaveJSProperty('naturalHeight', 64);
  expect(errors).toEqual([]);
});

test('a large 36-photo roll transfers within 24 MiB without changing its original album', async ({ page }) => {
  await page.context().setOffline(true);
  await page.goto(asset);
  await page.evaluate(({ storageKey, savedSlot }) => {
    localStorage.setItem(storageKey, JSON.stringify([savedSlot]));
  }, { storageKey, savedSlot });
  const { smallBytes, denseBytes } = await storeJPEG(page, savedSlot.id, true);
  expect(Math.ceil(denseBytes / 3) * 4 * 35).toBeGreaterThan(MAX_ARCHIVE_BYTES);
  await page.reload();
  await page.locator('#journey-archive').click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.locator('#archive-export').click(),
  ]);
  const path = (await download.path())!;
  expect(statSync(path).size).toBeLessThanOrEqual(MAX_ARCHIVE_BYTES);
  const parsed = parseArchive(readFileSync(path, 'utf8'));
  expect(parsed.photos).toHaveLength(36);
  expect(parsed.photos[0].image.size).toBe(smallBytes);
  expect(parsed.photos[35].image.size).toBeLessThan(denseBytes);
  expect(parsed.photos[35].caption).toBe('Desert frame 35');
  await page.locator('#archive-import').setInputFiles(path);
  await expect(page.locator('.archive-status')).toContainText('A separate copy was imported', { timeout: 60_000 });
  await page.locator('[data-archive-view="photos"]').click();
  await expect(page.locator('.archive-photo-actions')).toContainText('1 / 36');
  const select = page.locator('#archive-journey');
  expect(await select.inputValue()).not.toBe(savedSlot.id);
  await select.selectOption(savedSlot.id);
  await expect(page.locator('.archive-photo-actions')).toContainText('1 / 36');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const [original] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download photo', exact: true }).click(),
  ]);
  expect(statSync((await original.path())!).size).toBe(denseBytes);
});
