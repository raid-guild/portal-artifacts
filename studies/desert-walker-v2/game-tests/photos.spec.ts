import { boardPilotSeat } from './embark';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export';

async function startJourney(page: Page) {
  await page.goto(url);
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  return canvas;
}

async function openAlbum(page: Page) {
  await page.keyboard.press('j');
  await page.click('#photo-journal');
  const album = page.locator('#field-photos');
  await expect(album).toBeVisible();
  return album;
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
    window.addEventListener('photo-frame', event => {
      now += (event as CustomEvent<number>).detail * 1000;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return async (seconds: number, iterations = 1) => page.evaluate(([dt, count]) => {
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      for (let i = 0; i < count; i++) {
        renderer.render = i < count - 1 ? () => {} : render;
        window.dispatchEvent(new CustomEvent('photo-frame', { detail: dt }));
      }
    } finally {
      renderer.render = render;
    }
  }, [seconds, iterations]);
}

test('periscope photos persist with captions and can mark and export a position', async ({ page }, info) => {
  const canvas = await startJourney(page);
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope', 'active');
  await page.click('#scope-photo');
  await expect(page.locator('#scope-photo-status')).toContainText('Photo saved');
  await expect(canvas).toHaveAttribute('data-periscope', 'active');
  await page.keyboard.press('p');
  const album = await openAlbum(page);
  await expect(album.locator('img')).toBeVisible();
  await expect(album.locator('figcaption')).toContainText('Periscope');
  await page.fill('#photo-caption', 'A breath of clear air');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#photo-download'),
  ]);
  const path = await download.path();
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]));
  expect(bytes.length).toBeGreaterThan(20000);
  await page.screenshot({ path: info.outputPath('photo-journal.jpg'), quality: 94 });
  await page.click('#photo-mark');
  await expect(page.locator('#photo-album-status')).toContainText('marked');
  await expect(page.locator('#photo-mark')).toBeDisabled();
  await page.locator('#photo-mark').evaluate((b: HTMLButtonElement) => b.click());
  await page.click('#photo-back');
  await expect(page.locator('#track-waypoint option[value^="pin:"]')).toHaveCount(1);
  await expect(page.locator('#waypoint-notes')).toHaveValue('A breath of clear air');
  await page.keyboard.press('Escape');
  await page.click('#game-menu');
  await page.click('#save-journey');
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await openAlbum(page);
  await expect(page.locator('#photo-caption')).toHaveValue('A breath of clear air');
  await expect(page.locator('#photo-mark')).toBeDisabled();
  await page.click('#photo-delete');
  await expect(page.locator('#photo-delete')).toHaveText('Confirm delete');
  await page.click('#photo-delete');
  await expect(page.locator('#photo-album-status')).toContainText('No photos yet');
});

test('the expanded drone feed offers a shutter while the Walker holds its course', async ({ page }, info) => {
  const canvas = await startJourney(page);
  const advance = await frameClock(page);
  const click = (id: string) => page.locator('#' + id).evaluate((element: HTMLButtonElement) => element.click());
  await page.keyboard.press('w');
  await advance(1);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await click('stand');
  await advance(.3);
  await page.keyboard.down('w');
  try { await advance(.22, 23); }
  finally { await page.keyboard.up('w'); }
  await advance(.1);
  await expect(page.locator('#rear-monitor')).toHaveCSS('clip-path', 'inset(50%)');
  await click('rear-monitor');
  await advance(.5);
  await click('drone-tab');
  await click('drone-launch');
  await advance(5);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await click('drone-expand');
  await advance(.2);
  await expect(canvas).toHaveAttribute('data-drone-expanded', 'true');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await page.click('#drone-photo');
  await expect(page.locator('#drone-photo-status')).toContainText('Photo saved');
  await expect(canvas).toHaveAttribute('data-drone-expanded', 'true');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await page.screenshot({ path: info.outputPath('drone-shutter.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await openAlbum(page);
  await expect(page.locator('#photo-frame figcaption')).toContainText('Drone');
  await expect(page.locator('#photo-frame img')).toBeVisible();
});

test('photo storage failure leaves a downloadable photo during the current visit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new Error('Photo storage denied'); } });
  });
  const canvas = await startJourney(page);
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope', 'active');
  await page.click('#scope-photo');
  await expect(page.locator('#scope-photo-status')).toContainText('Download pictures');
  await page.keyboard.press('p');
  await openAlbum(page);
  await expect(page.locator('#photo-album-status')).toContainText('Download pictures');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#photo-download'),
  ]);
  expect(await download.failure()).toBeNull();
});

test('the recovered page adds the White ridge bearing to the clipboard and gyro', async ({ page }) => {
  await page.goto(url);
  const slot = JSON.parse(await readFile('game-tests/fixtures/Walker-In-the-Lee.json', 'utf8'));
  await page.evaluate(slot => localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify([slot])), slot);
  await page.reload();
  await page.click('#continue-journey');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await page.keyboard.press('j');
  await page.click('#open-recovered-page');
  await page.click('#track-white-ridge');
  await page.getByRole('button', { name: 'Back to clipboard' }).click();
  await expect(page.locator('#track-waypoint')).toHaveValue('ridge');
  await expect(page.locator('#clipboard-contact')).toHaveText('White ridge');
  await expect(page.locator('#clipboard-bearing')).toContainText('BRG 090°');
  await expect(canvas).toHaveAttribute('data-gyro-target', '090');
});

test('a full film roll survives reload and never overwrites a photograph', async ({page}) => {
  const canvas = await startJourney(page);
  await page.keyboard.press('p');
  await page.click('#scope-photo');
  await expect(page.locator('#scope-photo-status')).toContainText('Photo saved');
  await page.keyboard.press('p');
  await page.click('#game-menu');
  await page.click('#save-journey');
  await page.evaluate(() => new Promise<void>((resolve,reject) => {
    const request=indexedDB.open('the-long-crossing.photos');
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('photos','readwrite');
      const store=tx.objectStore('photos');
      const first=store.openCursor();
      first.onsuccess=()=>{
        const photo=first.result!.value;
        for(let i=1;i<36;i++) store.add({...photo,id:String(i),takenAt:photo.takenAt+i,caption:'Frame '+(i+1)});
      };
      tx.oncomplete=()=>{db.close();resolve()};
      tx.onabort=()=>reject(tx.error);
    };
    request.onerror=()=>reject(request.error);
  }));
  await page.reload();
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await page.keyboard.press('p');
  await page.click('#scope-photo');
  await expect(page.locator('#scope-photo-status')).toContainText('36 photos saved');
  await page.keyboard.press('p');
  await openAlbum(page);
  await expect(page.locator('#photo-count')).toHaveText('36 / 36');
  await expect(page.locator('#photo-caption')).toHaveValue('Frame 36');
});
