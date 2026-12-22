import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

test('the receiver falls back when a live signal drops and waits for a retune', async ({ page }) => {
  const clip = await readFile(new URL('../../../public/desert-walker/assets/docking-lights.mp3', import.meta.url));
  const stream = 'https://radio.example.test/crossing.mp3';
  let failStream = false;
  let attempts = 0;
  await page.route(stream, async route => {
    attempts++;
    if (failStream) {
      await route.abort('connectionfailed');
      return;
    }
    await route.fulfill({ status: 200, contentType: 'audio/mpeg', headers: { 'cache-control': 'no-store' }, body: clip });
  });
  await page.addInitScript(source => {
    localStorage.setItem('walker-live-radio-v1', JSON.stringify([null, { name: 'Crossing Signal', source }]));
    let connected = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => connected });
    const media = new Set<HTMLMediaElement>();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.dataset.radioRole) media.add(this);
      return play.call(this);
    };
    Reflect.set(window, 'receiverTest', {
      reconnect(online: boolean) {
        connected = online;
        window.dispatchEvent(new Event(online ? 'online' : 'offline'));
      },
      playing() {
        return [...media].filter(audio => !audio.paused).map(audio => audio.getAttribute('src'));
      },
      stall() {
        const live = [...media].find(audio => audio.getAttribute('src') === source)!;
        Object.defineProperty(live, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_CURRENT_DATA });
        live.dispatchEvent(new Event('waiting'));
        Reflect.deleteProperty(live, 'readyState');
      },
    });
  }, stream);

  const slot = parseSave(await readFile('game-tests/fixtures/Walker-935-Circuits.json', 'utf8'));
  slot.journey.radio = { live: false, tune: 2, volume: 37 };
  const { click, errors } = await load(page, 'radio-fallback', slot);
  await click('inspect');
  const panel = page.locator('#instrument');
  await panel.getByRole('button', { name: 'Radio', exact: true }).click();
  const live = panel.getByRole('button', { name: 'Live', exact: true });
  const local = panel.getByRole('button', { name: 'Local', exact: true });
  const retry = panel.getByRole('button', { name: 'Retry', exact: true });
  const label = panel.locator('.cab-receiver-station');
  const status = panel.locator('.cab-live-connection .cab-live-status');
  const playing = () => page.evaluate(() => Reflect.get(window, 'receiverTest').playing() as string[]);
  const setOnline = (online: boolean) => page.evaluate(state => Reflect.get(window, 'receiverTest').reconnect(state), online);

  await live.click();
  await expect(status).toHaveText('Live signal');
  await expect.poll(playing).toEqual([stream]);
  await page.evaluate(() => Reflect.get(window, 'receiverTest').stall());
  await expect(status).toHaveText('Connecting');
  await expect(label).toHaveText('Crossing Signal');

  await setOnline(false);
  await expect(status).toHaveText('Offline · Local backup');
  await expect(label).toHaveText('Orbital Rad');
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await expect(retry).toBeHidden();
  await expect.poll(playing).toEqual([expect.stringMatching(/^(?:data:audio\/|.*orbital-rad)/)]);
  await expect(panel.getByRole('slider', { name: 'Tuning' })).toHaveValue('2');
  await expect(panel.getByRole('slider', { name: 'Volume' })).toHaveValue('37');

  const attemptsBeforeReconnect = attempts;
  await setOnline(true);
  await expect(retry).toBeVisible();
  await expect(label).toHaveText('Orbital Rad');
  expect(attempts).toBe(attemptsBeforeReconnect);

  failStream = true;
  await retry.click();
  await expect(status).toHaveText('Station unavailable · Local backup');
  await expect(label).toHaveText('Orbital Rad');
  expect(attempts).toBeGreaterThan(attemptsBeforeReconnect);
  failStream = false;
  await retry.click();
  await expect(status).toHaveText('Live signal');
  await expect.poll(playing).toEqual([stream]);
  await expect(label).toHaveText('Crossing Signal');

  await local.click();
  await expect(label).toHaveText('Orbital Rad');
  await expect(status).toBeHidden();
  await setOnline(false);
  await expect(status).toBeHidden();
  await expect(local).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
