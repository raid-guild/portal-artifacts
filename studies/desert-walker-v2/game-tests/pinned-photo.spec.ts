import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { Mesh, MeshStandardMaterial } from 'three';
import type { Photo } from '../src/photos';
import { clock } from './field-trial';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';
const saved = JSON.parse(readFileSync('game-tests/fixtures/Walker-84-Greenhouse.json', 'utf8'));
const differentJourney = { ...saved, id: 'photo-isolation-check', name: 'Other crossing', savedAt: saved.savedAt - 1 };
const fixtureSlots = [saved, differentJourney];

async function seedAlbum(page: Page) {
  await page.evaluate(async slot => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 46;
    const ctx = canvas.getContext('2d')!;
    const records: Photo[] = [];
    for (const [i, color] of ['#d94b36', '#3665dc'].entries()) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffd48d';
      ctx.fillRect(i ? 57 : 8, 7, 10, 10);
      records.push({
        slot, id: 'print-' + i, takenAt: 1 + i, hour: 16.2, bearing: 20, x: -20, z: 25,
        source: 'drone', caption: i ? 'Blue field test' : 'Red field test', basinVersion: 2,
        image: await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!), 'image/jpeg')),
      });
    }
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('the-long-crossing.photos', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('photos', { keyPath: ['slot', 'id'] });
        store.createIndex('slot', 'slot');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('photos', 'readwrite');
        records.forEach(photo => tx.objectStore('photos').put(photo));
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }, saved.id);
}

const openAlbum = async (page: Page) => {
  await page.keyboard.press('j');
  await page.locator('#photo-journal').evaluate((button: HTMLButtonElement) => button.click());
  return page.locator('#field-photos');
};

const printColor = (page: Page) => page.evaluate(() => {
  const root = window.walkerModel?.getObjectByName('Clipped field photograph');
  if (!root?.visible) return 'empty';
  const print = root.getObjectByName('Cockpit print') as Mesh | undefined;
  const map = (print?.material as MeshStandardMaterial).map!;
  const [red, , blue] = (map.image as HTMLCanvasElement).getContext('2d')!.getImageData(160, 104, 1, 1).data;
  return red > blue ? 'red' : 'blue';
});

test('the cockpit print follows the selected photo and stays with its journey', async ({ page }, info) => {
  await page.context().setOffline(true);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /shader error|VALIDATE_STATUS|WebGLProgram/i.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(slots => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'low' }));
    if (!localStorage.getItem('the-long-crossing.journeys.v1')) {
      localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify(slots));
    }
  }, fixtureSlots);

  async function embark(slot: string) {
    await page.locator('#saved-journeys').click();
    await page.locator(`[data-slot-id="${slot}"] [data-save-action="load"]`).click();
    await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
    await clock(page);
  }

  async function click(id: string) {
    const locator = page.locator('#' + id);
    await expect(locator).toBeEnabled();
    await locator.evaluate((button: HTMLButtonElement) => button.click());
  }

  await page.goto(url);
  await seedAlbum(page);
  await embark(saved.id);
  const album = await openAlbum(page);
  const pin = page.locator('#photo-pin-cockpit');
  await expect(album.locator('img')).toHaveAttribute('alt', 'Blue field test');
  await click('photo-pin-cockpit');
  await expect(pin).toHaveText('Remove cockpit print');
  await expect.poll(() => printColor(page)).toBe('blue');

  await click('photo-previous');
  await expect(pin).toHaveText('Pin in cockpit');
  await page.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('the-long-crossing.print.')) throw new DOMException('Full', 'QuotaExceededError');
      store.call(this, key, value);
    };
    window.addEventListener('restore-print-storage', () => { Storage.prototype.setItem = store; }, { once: true });
  });
  await click('photo-pin-cockpit');
  await expect(page.locator('#photo-album-status')).toContainText('Could not change the cockpit print');
  expect(await printColor(page)).toBe('blue');
  await page.evaluate(() => window.dispatchEvent(new Event('restore-print-storage')));
  await click('photo-pin-cockpit');
  await expect.poll(() => printColor(page)).toBe('red');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: info.outputPath('printed-photo.jpg'), quality: 92 });

  await page.reload();
  await embark(differentJourney.id);
  await expect.poll(() => printColor(page)).toBe('empty');

  await page.reload();
  await embark(saved.id);
  await expect.poll(() => printColor(page)).toBe('red');
  await openAlbum(page);
  await click('photo-previous');
  await expect(pin).toHaveText('Remove cockpit print');
  await click('photo-pin-cockpit');
  await expect.poll(() => printColor(page)).toBe('empty');

  await click('photo-pin-cockpit');
  await expect.poll(() => printColor(page)).toBe('red');
  await click('photo-delete');
  await click('photo-delete');
  await expect(album.locator('img')).toHaveAttribute('alt', 'Blue field test');
  await expect.poll(() => printColor(page)).toBe('empty');
  expect(errors).toEqual([]);
});
