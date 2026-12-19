import { test, expect, type Page } from '@playwright/test';
import { load, clock } from './field-trial';
import { MAX_SAVES, type Slot } from '../src/saves';
import { sites } from '../src/chapter';
import { parkClearance, shorePoint } from '../src/shore';

const storageKey = 'the-long-crossing.journeys.v1';

async function journeys(page: Page): Promise<Slot[]> {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), storageKey);
}

test('a muted crossing records the dispatch only after moving and keeps its transcript on reload', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, volume: .5 }));
  });
  const { canvas, tick, errors } = await load(page, '7-Landfall');
  await page.keyboard.press('j');
  await page.click('#survey-contract');
  await expect(page.locator('#contract-page')).toContainText('Tyrell Corporation · Carbon copy');
  await expect(page.locator('#contract-page')).toContainText('Do not stray from your course.');
  await expect(page.locator('#contract-page')).toContainText('company property under your original NDA.');
  await expect(page.locator('#contract-page')).not.toContainText('Please disregard the smoke plume');
  await page.keyboard.press('Escape');

  await page.keyboard.press('w');
  await tick(1, 4);
  await expect(canvas).not.toHaveAttribute('data-relay', 'received');
  await tick(1);
  await expect(canvas).toHaveAttribute('data-relay', 'received');
  await expect(canvas).toHaveAttribute('data-sound', 'off');
  await page.click('#game-menu');
  await page.click('#return-to-title');
  await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(canvas).toHaveAttribute('data-relay', 'received');
  await page.keyboard.press('j');
  await page.click('#survey-contract');
  await expect(page.locator('#contract-page')).toContainText('Survey Control. Please disregard the smoke plume at bearing zero two five from the landing zone. Straying off course may result in early retrieval and termination.');
  await page.screenshot({ path: info.outputPath('survey-contract.jpg') });
  expect(errors).toEqual([]);
});

test('the dispatch plays once the cold start has settled on a clear, unmuted crossing', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: true, volume: .5 }));
    window.Audio = new Proxy(window.Audio, {
      construct(target, args: ConstructorParameters<typeof Audio>): HTMLAudioElement {
        const audio = new target(...args);
        if (args[0]) {
          audio.addEventListener('timeupdate', () => {
            document.documentElement.dataset.relayPlayback = String(audio.currentTime);
          });
        }
        return audio;
      },
    });
  });
  // The imported crossing already has more than twelve seconds of journey time.
  const { canvas, tick, errors } = await load(page, '7-Landfall');
  await expect(canvas).toHaveAttribute('data-sound', 'on');
  await page.keyboard.press('w');
  await tick(1, 4);
  await expect(canvas).not.toHaveAttribute('data-relay', 'received');
  expect(await page.locator('html').getAttribute('data-relay-playback')).toBeNull();

  await tick(1);
  await expect(canvas).toHaveAttribute('data-relay', 'received');
  await expect.poll(async () => Number(await page.locator('html').getAttribute('data-relay-playback'))).toBeGreaterThan(.05);
  expect(errors).toEqual([]);
});

test('a blocked media start uses the unlocked audio context and pauses and resumes the dispatch', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: true, volume: .5 }));
    window.Audio = new Proxy(window.Audio, {
      construct(target, args: ConstructorParameters<typeof Audio>): HTMLAudioElement {
        const audio = new target(...args);
        if (args[0]) {
          audio.play = () => {
            document.documentElement.dataset.relayDenied = 'true';
            return Promise.reject(new DOMException('User gesture required', 'NotAllowedError'));
          };
        }
        return audio;
      },
    });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      const data = document.documentElement.dataset;
      // The diesel and ambient beds loop. Other cabin effects are under two seconds.
      if (data.relayDenied && !this.loop && (this.buffer?.duration ?? 0) > 2) {
        data.relayStarts = String(Number(data.relayStarts ?? 0) + 1);
        data.relayOffset = String(args[1] ?? 0);
        this.addEventListener('ended', () => { data.relayStopped = 'true'; }, { once: true });
      }
      start.apply(this, args);
    };
  });
  const { canvas, tick, errors } = await load(page, '7-Landfall');
  const playback = page.locator('html');
  await expect(canvas).toHaveAttribute('data-audio-state', 'running');
  await page.keyboard.press('w');
  await tick(1, 4);
  await expect(playback).not.toHaveAttribute('data-relay-denied', 'true');

  await tick(1);
  await expect(playback).toHaveAttribute('data-relay-denied', 'true');
  await expect(playback).toHaveAttribute('data-relay-starts', '1');
  await page.click('#game-menu');
  await expect(playback).toHaveAttribute('data-relay-stopped', 'true');
  await page.click('#resume-journey');
  await tick(1);
  await expect(playback).toHaveAttribute('data-relay-starts', '2');
  expect(Number(await playback.getAttribute('data-relay-offset'))).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Sirocco keeps two independent journeys and the return checkpoint faces open sand', async ({ page }, info) => {
  const { canvas, tick, click, errors } = await load(page, '7-Landfall');
  await page.keyboard.press('w');
  await tick(.3);
  await expect(page.locator('#orders-message')).toContainText('The Walker will park at the shore.');
  await expect(page.locator('#landfall-checkpoint')).toHaveCount(0);
  await tick(54);
  await tick(.15, 4);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect.poll(async () => (await journeys(page)).length).toBe(2);
  const saved = await journeys(page);
  const landfall = saved.find(slot => slot.journey.arrived)!;
  const checkpoint = saved.find(slot => slot.checkpointFor === landfall.id)!;
  expect(checkpoint.id).not.toBe(landfall.id);
  expect(checkpoint.journey.arrived).toBe(false);
  expect(checkpoint.journey.route.at(-1)).toEqual({x:checkpoint.journey.pose.x, z:checkpoint.journey.pose.z});
  const dx = checkpoint.journey.pose.x - sites.oasis.x;
  const dz = checkpoint.journey.pose.z - sites.oasis.z;
  const shore = shorePoint(Math.atan2(dz, dx));
  expect(Math.hypot(dx, dz) - Math.hypot(shore.x, shore.z) - parkClearance).toBeGreaterThan(8);
  expect(landfall.savedAt).toBeGreaterThanOrEqual(checkpoint.savedAt);
  if (await canvas.getAttribute('data-wreck-scene') === 'playing') await page.keyboard.press('Escape');
  await tick(.2);
  const orders = page.locator('#rear-objectives');
  await expect(orders).toHaveAttribute('data-alert', '');
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22, 25);
  await page.keyboard.up('w');
  await click('rear-monitor');
  await tick(.4);
  await expect(orders).toHaveAccessibleName('Orders · Unread update');
  await click('rear-objectives');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'objectives');
  await expect(orders).toHaveAccessibleDescription(/File the log by the shore pump.*Return checkpoint in Saved Journeys/);
  await expect(orders).not.toHaveAttribute('data-alert', '');
  await page.screenshot({ path: info.outputPath('landfall-checkpoint.jpg') });

  await page.click('#game-menu');
  await page.click('#return-to-title');
  await page.click('#saved-journeys');
  await page.locator(`[data-slot-id="${checkpoint.id}"] [data-save-action=load]`).click();
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(canvas).not.toHaveAttribute('data-arrived', 'true');
  const advance = await clock(page);
  const distance = async () => {
    const x = Number(await canvas.getAttribute('data-world-x')) / 1.5;
    const z = Number(await canvas.getAttribute('data-world-z')) / 1.5;
    return Math.hypot(x - sites.oasis.x, z - sites.oasis.z);
  };
  const before = await distance();
  await page.keyboard.press('w');
  await advance(1.5, 4);
  expect(await distance()).toBeGreaterThan(before);
  expect((await journeys(page)).find(slot => slot.id === landfall.id)?.journey.arrived).toBe(true);
  expect(errors).toEqual([]);
});

test('a full save list allows docking and offers a separate checkpoint export', async ({ page }) => {
  const { canvas, tick } = await load(page, '7-Landfall');
  const [original] = await journeys(page);
  const slots = Array.from({ length: MAX_SAVES - 1 }, (_, i) => ({
    ...original, id: 'other-' + i, name: 'Other journey ' + i,
  }));
  await page.evaluate(({ key, slots }) => localStorage.setItem(key, JSON.stringify(slots)),
    { key: storageKey, slots: [original, ...slots] });
  await page.keyboard.press('w');
  await tick(54);
  await tick(.15, 4);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await expect(canvas).toHaveAttribute('data-return-checkpoint', 'full');
  await page.click('#game-menu');
  await expect(page.locator('#game-dialog')).toContainText('Save slots are full.');
  await expect(page.locator('#export-landfall-checkpoint')).toBeVisible();
  expect((await journeys(page)).map(slot => slot.id).sort()).toEqual([original, ...slots].map(slot => slot.id).sort());
});

test('storage failure during docking retains the independent checkpoint export', async ({page}) => {
  const {canvas,tick,errors} = await load(page,'7-Landfall');
  const original = await journeys(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full','QuotaExceededError'); };
  });
  await page.keyboard.press('w');
  await tick(54);
  await tick(.15,4);
  await expect(canvas).toHaveAttribute('data-return-checkpoint','unavailable');
  await page.click('#game-menu');
  const download = page.waitForEvent('download');
  await page.click('#export-landfall-checkpoint');
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  const saved = JSON.parse(Buffer.concat(chunks).toString());
  expect(saved.journey.arrived).toBe(false);
  expect(saved.checkpointFor).toBe(original[0].id);
  expect((await journeys(page))[0].journey.arrived).toBe(false);
  expect(errors).toEqual([]);
});
