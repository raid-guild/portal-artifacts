import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const customStream = 'https://radio.example.test/dune.mp3';
const secondLiveStream = 'https://stream.nightride.fm/nightride.mp3';
const streamPaths = new Set([customStream, secondLiveStream].map(url => new URL(url).pathname));

test('Live radio connects on demand, recovers from errors and reconnects after a RaidGuild spot', async ({ page }) => {
  const fixture = await readFile(new URL('../../../public/desert-walker/assets/docking-lights.mp3', import.meta.url));
  const hits: string[] = [];
  let rejectCustomStream = true;
  await page.route(/^https:\/\//, async route => {
    const url = new URL(route.request().url());
    hits.push(url.pathname);
    if (!streamPaths.has(url.pathname) || (url.pathname === '/dune.mp3' && rejectCustomStream)) {
      await route.fulfill({ status: 503 });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'audio/mpeg',
      headers: url.origin === new URL(secondLiveStream).origin
        ? { 'cache-control': 'no-store', 'access-control-allow-origin': '*' }
        : { 'cache-control': 'no-store' },
      body: fixture,
    });
  });
  await page.addInitScript(() => {
    const media = new Set<HTMLMediaElement>();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.dataset.radioRole) media.add(this);
      return play.call(this);
    };
    Reflect.set(window, 'liveTestMedia', media);
  });

  const mediaState = () => page.evaluate(() => {
    const media = Reflect.get(window, 'liveTestMedia') as Set<HTMLMediaElement>;
    return [...media].map(audio => ({
      role: audio.dataset.radioRole,
      source: audio.getAttribute('src'),
      crossOrigin: audio.crossOrigin,
      seconds: audio.currentTime,
      paused: audio.paused,
    }));
  });

  await page.goto('/?pilot&dunes');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await page.locator('#inspect').click();
  const panel = page.locator('#instrument');
  await panel.getByRole('button', { name: 'Radio', exact: true }).click();

  const local = panel.getByRole('button', { name: 'Local', exact: true });
  const live = panel.getByRole('button', { name: 'Live', exact: true });
  const enable = panel.getByRole('button', { name: 'Enable audio' });
  const mute = panel.getByRole('button', { name: 'Mute audio' });
  const volume = panel.getByRole('slider', { name: 'Volume' });
  const status = panel.locator('.cab-live-connection .cab-live-status');
  const stationName = panel.locator('.cab-receiver-station');
  const edit = panel.getByText('Edit live preset', { exact: true });
  const streamInput = panel.getByRole('textbox', { name: 'Stream URL' });
  const stationInput = panel.getByRole('textbox', { name: 'Station name' });
  const savePreset = panel.getByRole('button', { name: 'Save preset' });

  await expect(local).toHaveAttribute('aria-pressed', 'true');
  expect(hits).toEqual([]);
  await live.click();
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await expect(stationName).toHaveText('Chillsynth');
  await edit.click();
  await stationInput.fill('Dune signal');
  await streamInput.fill('http://radio.example.test/dune.mp3');
  await savePreset.click();
  await expect(stationName).toHaveText('Chillsynth');
  await streamInput.fill(customStream);
  await savePreset.click();
  await expect(stationName).toHaveText('Dune signal');

  await enable.click();
  expect(hits).toEqual([]);
  await volume.focus();
  await page.keyboard.press('End');
  await expect(status).toContainText('Station unavailable');
  expect(hits).toContain('/dune.mp3');
  rejectCustomStream = false;
  await panel.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(status).toContainText('Live signal');
  await expect.poll(async () => (await mediaState()).some(item =>
    item.source === customStream && item.crossOrigin === null && !item.paused && item.seconds > 2.7)).toBe(true);
  expect((await mediaState()).some(item => item.role === 'spot')).toBe(false);

  await panel.getByRole('button', { name: 'CH 02', exact: true }).click();
  await expect(stationName).toHaveText('RaidGuild · On air');
  await expect.poll(async () => (await mediaState()).some(item =>
    item.role === 'spot' && /raid-(?:take1|portal|cohort|hire)/.test(item.source ?? '') && item.seconds > 0 && !item.paused)).toBe(true);
  const onAir = await mediaState();
  expect(onAir.filter(item => !item.paused)).toHaveLength(1);
  expect(onAir.filter(item => item.role === 'station').every(item => item.source === null)).toBe(true);
  const hitsBeforeReturn = hits.filter(path => path === '/nightride.mp3').length;
  expect(hitsBeforeReturn).toBeGreaterThan(0);

  await page.evaluate(() => {
    const media = Reflect.get(window, 'liveTestMedia') as Set<HTMLMediaElement>;
    const spot = [...media].find(audio => audio.dataset.radioRole === 'spot')!;
    spot.currentTime = spot.duration - .15;
  });
  await expect(stationName).toHaveText('Nightride');
  await expect(status).toContainText('Live signal');
  await expect.poll(() => hits.filter(path => path === '/nightride.mp3').length).toBeGreaterThan(hitsBeforeReturn);
  await expect.poll(async () => (await mediaState()).some(item =>
    item.source === secondLiveStream && item.crossOrigin === 'anonymous' && item.seconds > 0 && !item.paused)).toBe(true);
  expect((await mediaState()).filter(item => !item.paused)).toHaveLength(1);

  await mute.click();
  const mutedMedia = await mediaState();
  expect(mutedMedia.every(item => item.paused)).toBe(true);
  expect(mutedMedia.filter(item => item.role === 'station').every(item => item.source === null)).toBe(true);
  const hitsAfterMute = hits.length;
  await panel.getByRole('button', { name: 'CH 01', exact: true }).click();
  await expect(stationName).toHaveText('Dune signal');
  if (!await streamInput.isVisible()) await edit.click();
  await expect(streamInput).toHaveValue(customStream);
  await panel.getByRole('button', { name: 'Restore default' }).click();
  await expect(stationName).toHaveText('Chillsynth');
  await local.click();
  await enable.click();
  await expect(local).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await mediaState()).some(item =>
    /walker-radio/.test(item.source ?? '') && !item.paused && item.seconds > 0)).toBe(true);
  expect(hits).toHaveLength(hitsAfterMute);
  expect(hits.every(path => streamPaths.has(path))).toBe(true);
});
