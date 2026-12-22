import { expect, test, type Page } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { servePwa } from './pwa-fixture';

async function cacheReady(page: Page) {
  return page.evaluate(async () => {
    const worker = navigator.serviceWorker.controller;
    if (!worker) return false;
    const channel = new MessageChannel();
    return new Promise<boolean>((resolve) => {
      channel.port1.onmessage = (event: MessageEvent<{ready: boolean}>) => resolve(event.data.ready);
      worker.postMessage({ type: 'CHECK_OFFLINE' }, [channel.port2]);
    });
  });
}

async function updateWorker(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const outcome = new Promise<string>(resolve => {
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing!;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' || worker.state === 'redundant') resolve(worker.state);
        });
      }, { once: true });
    });
    await registration.update();
    return outcome;
  });
}

async function acceptUpdate(page: Page) {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await new Promise<void>((resolve, reject) => {
      const worker = registration.waiting;
      if (!worker) {
        reject(new Error('Expected a waiting game update'));
        return;
      }
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      worker.postMessage({ type: 'SKIP_WAITING' });
    });
  });
}

test('only the hosted game declares installation metadata', async () => {
  const [html, standalone, manifest] = await Promise.all([
    readFile('dist-game/index.html', 'utf8'),
    readFile('dist-game/Walker-Game.html', 'utf8'),
    readFile('dist-game/manifest.webmanifest', 'utf8').then(JSON.parse),
  ]);
  expect(html).toContain('rel="manifest" href="./manifest.webmanifest"');
  expect(html).toContain('rel="apple-touch-icon" href="./icons/walker-180.png"');
  expect(/<link[^>]*rel="manifest"/.test(standalone)).toBe(false);
  expect(manifest).toMatchObject({ id: '/the-long-crossing/', scope: './', start_url: './', display: 'standalone' });
  for (const { src, sizes } of [...manifest.icons, { src: 'icons/walker-180.png', sizes: '180x180' }]) {
    const icon = await readFile('dist-game/' + src);
    const [width, height] = sizes.split('x').map(Number);
    expect([icon.readUInt32BE(16), icon.readUInt32BE(20)]).toEqual([width, height]);
  }
});

test('offline reload keeps the game, journey preferences and seekable bundled audio', async ({ page, context }) => {
  const host = await servePwa();
  try {
    await page.goto(host.url);
    await expect(page.locator('#game-title')).toBeVisible();
    await expect.poll(() => cacheReady(page), { timeout: 45_000 }).toBe(true);

    const bundle = await readdir('dist-game/assets');
    const station = bundle.find(name => name.startsWith('walker-radio-'))!;
    const savePath = 'game-tests/fixtures/Walker-935-Circuits.json';
    const { name } = JSON.parse(await readFile(savePath, 'utf8')) as { name: string };
    await page.click('#saved-journeys');
    await page.locator('#import-journey').setInputFiles(savePath);
    await expect(page.locator('#game-dialog')).toContainText(name);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#game-title')).toBeVisible();
    await page.click('#saved-journeys');
    await expect(page.locator('#game-dialog')).toContainText(name);
    const range = await page.evaluate(async name => {
      const request = await fetch('./assets/' + name, { headers: { Range: 'bytes=1-3' } });
      return { status: request.status, range: request.headers.get('content-range'), length: (await request.arrayBuffer()).byteLength };
    }, station);
    expect(range).toEqual({ status: 206, range: expect.stringMatching(/^bytes 1-3\/\d+$/), length: 3 });
    await page.click('[data-save-action=load]');
    await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  } finally {
    host.close();
  }
});

test('failed updates leave the current game available and a waiting release needs acceptance', async ({ page }) => {
  const host = await servePwa();
  try {
    // A lightweight page inside the game scope avoids loading the renderer.
    await page.goto(host.url + 'worker-test.html');
    await page.evaluate(() => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(() => {}));
    await expect.poll(() => cacheReady(page), { timeout: 45_000 }).toBe(true);
    const audio = (await readdir('dist-game/assets')).find(name => name.startsWith('walker-radio-'))!;
    const release = async () => page.evaluate(async () => {
      const html = await (await fetch('./index.html')).text();
      return new DOMParser().parseFromString(html, 'text/html').querySelector<HTMLMetaElement>('meta[name="test-release"]')?.content;
    });
    expect(await release()).toBe('1');
    host.state.revision = 2;
    host.state.failedPath = 'icons/walker-192.png';
    host.state.retiredAsset = 'assets/' + audio;
    expect(await updateWorker(page)).toBe('redundant');
    expect(await release()).toBe('1');
    expect(await cacheReady(page)).toBe(true);

    const otherTab = await page.context().newPage();
    await otherTab.goto(host.url + 'worker-test.html');
    host.state.revision = 3;
    host.state.failedPath = '';
    host.state.mismatchedShell = true;
    expect(await updateWorker(page)).toBe('redundant');
    expect(await release()).toBe('1');

    host.state.revision = 4;
    host.state.mismatchedShell = false;
    expect(await updateWorker(page)).toBe('installed');
    expect(await release()).toBe('1');
    await acceptUpdate(page);
    expect(await release()).toBe('4');
    // Existing sessions can still seek an immutable asset retired by the new release.
    expect(await otherTab.evaluate(async path => (await fetch(path, { headers: { Range: 'bytes=-5' } })).status, './' + host.state.retiredAsset)).toBe(206);
    const outsideCached = await page.evaluate(async (otherPath) => {
      await fetch(otherPath);
      return !!(await caches.match(otherPath));
    }, host.origin + '/unrelated-game/');
    expect(outsideCached).toBe(false);

    await otherTab.close();
    host.state.revision = 5;
    expect(await updateWorker(page)).toBe('installed');
    await acceptUpdate(page);
    expect(await release()).toBe('5');
    const remaining = await page.evaluate(async () => (await caches.keys()).filter(name => name.startsWith('the-long-crossing:')).length);
    expect(remaining).toBe(2);
  } finally {
    host.close();
  }
});
