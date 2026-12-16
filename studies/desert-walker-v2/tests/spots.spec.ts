import { expect, test, type Page } from '@playwright/test';
import { createSpotSchedule } from '../src/radio-spots';

const raidSpot = /raid-(?:take1|portal|cohort|hire)/;

test('The first spot follows ten listening seconds and Take 1 has triple weight', () => {
  const selected: number[] = [];
  for (let i = 0; i < 6; i++) {
    const schedule = createSpotSchedule(() => (i + .5) / 6);
    expect(schedule.listen(1, 9)).toBeUndefined();
    selected.push(schedule.listen(1, 1)!);
    expect(schedule.listen(1, 1)).toBeUndefined();
    schedule.startBreak();
    expect(schedule.listen(1, 299)).toBeUndefined();
    schedule.leaveStation();
    expect(schedule.listen(1, 1)).toBeUndefined();
    expect(schedule.listen(1, 1)).toBe(selected[i]);
  }
  expect(selected).toEqual([0, 0, 0, 1, 2, 3]);
});

test('Rapid retunes wait for two stable seconds and repeated tuning does not replay the spot', () => {
  const schedule = createSpotSchedule(() => 0);
  schedule.tuneStation(1);
  expect(schedule.listen(2, 1)).toBeUndefined();
  expect(schedule.listen(3, 1)).toBeUndefined();
  expect(schedule.listen(3, 1)).toBe(0);
  schedule.startBreak();

  schedule.leaveStation();
  expect(schedule.listen(3, 2)).toBeUndefined();
  expect(schedule.listen(2, 2)).toBe(0);
});

test('Retuning before a spot starts releases the pending break', () => {
  const schedule = createSpotSchedule(() => 0);
  expect(schedule.listen(1, 10)).toBe(0);
  schedule.tuneStation(4);
  expect(schedule.listen(4, 2)).toBe(0);
  schedule.startBreak();
  expect(schedule.listen(4, 3)).toBeUndefined();
});

test('Failed advertisements become eligible after ten more listening seconds', () => {
  const schedule = createSpotSchedule(() => 0);
  expect(schedule.listen(1, 10)).toBe(0);
  schedule.failBreak();
  expect(schedule.listen(1, 9)).toBeUndefined();
  expect(schedule.listen(1, 1)).toBe(0);
  schedule.startBreak();
  expect(schedule.listen(1, 2)).toBeUndefined();
});

async function tuneToFirstBreak(page: Page, rejectFirstSpot = false) {
  await page.addInitScript(rejectSpot => {
    const media = new Set<HTMLAudioElement>();
    const play = HTMLAudioElement.prototype.play;
    let attempts = 0;
    HTMLAudioElement.prototype.play = function () {
      if (this.dataset.radioRole) media.add(this);
      if (this.dataset.radioRole === 'spot' && ++attempts === 1 && rejectSpot) {
        return Promise.reject(new DOMException('Test blocked the first spot', 'NotAllowedError'));
      }
      return play.call(this);
    };
    Reflect.set(window, 'receiverMediaInTest', media);
    Reflect.set(window, 'receiverSpotAttempts', () => attempts);
  }, rejectFirstSpot);

  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?pilot&dunes');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
  await page.locator('#inspect').click();
  const panel = page.locator('#instrument');
  await panel.getByRole('button', { name: 'Radio', exact: true }).click();
  const tuning = panel.getByRole('slider', { name: 'Tuning' });
  await tuning.evaluate(input => {
    (input as HTMLInputElement).value = '1.12';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(tuning).toHaveValue('1.12');
  await panel.getByRole('button', { name: 'Enable audio' }).click();
  const volume = panel.getByRole('slider', { name: 'Volume' });
  await volume.focus();
  await page.keyboard.press('End');

  const readMedia = () => page.evaluate(() => {
    const all = Reflect.get(window, 'receiverMediaInTest') as Set<HTMLAudioElement>;
    return [...all]
      .filter(media => /walker-radio|orbital-rad|docking-lights|raid-/.test(media.currentSrc || media.src))
      .map(media => ({
        source: media.currentSrc || media.src,
        paused: media.paused,
        seconds: media.currentTime,
        volume: media.volume,
      }));
  });
  await expect.poll(async () => (await readMedia()).some(media => /walker-radio/.test(media.source) && media.seconds > .1)).toBe(true);
  expect((await readMedia()).some(media => raidSpot.test(media.source))).toBe(false);

  if (rejectFirstSpot) {
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'receiverSpotAttempts')()), {
      timeout: 25_000,
    }).toBe(1);
    await expect.poll(async () => (await readMedia()).some(media =>
      /walker-radio/.test(media.source) && !media.paused && media.seconds > 10)).toBe(true);
  }
  await expect(panel.locator('.cab-receiver-station')).toHaveText('RaidGuild · On air', { timeout: 25_000 });
  await expect.poll(async () => (await readMedia()).some(media => raidSpot.test(media.source) && media.seconds > 0)).toBe(true);
  const attempts = await page.evaluate(() => Reflect.get(window, 'receiverSpotAttempts')());
  expect(attempts).toBe(rejectFirstSpot ? 2 : 1);
  return { canvas, panel, volume, readMedia, errors };
}

test('The receiver plays a bundled spot, then resumes its station at the same position', async ({ page }) => {
  const { panel, volume, readMedia, errors } = await tuneToFirstBreak(page);
  const duringBreak = await readMedia();
  const station = duringBreak.find(media => /walker-radio/.test(media.source));
  expect(station?.paused).toBe(true);
  expect(station?.seconds).toBeGreaterThanOrEqual(10);
  expect(duringBreak.filter(media => !media.paused)).toHaveLength(1);

  const spot = duringBreak.find(media => raidSpot.test(media.source));
  await volume.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await readMedia()).find(media => raidSpot.test(media.source))?.volume)
    .toBeLessThan(spot!.volume);
  await page.evaluate(() => {
    const all = Reflect.get(window, 'receiverMediaInTest') as Set<HTMLAudioElement>;
    const spot = [...all].find(media => media.dataset.radioRole === 'spot')!;
    spot.currentTime = spot.duration - 0.15;
  });

  await expect(panel.locator('.cab-receiver-station')).toHaveText('Walker Radio');
  await expect.poll(async () => (await readMedia()).find(media => /walker-radio/.test(media.source))?.seconds)
    .toBeGreaterThan(station!.seconds);
  expect((await readMedia()).filter(media => !media.paused)).toHaveLength(1);

  expect(errors).toEqual([]);
});

test('The receiver retries a failed spot and mute stops the active break', async ({ page }) => {
  const { canvas, panel, readMedia, errors } = await tuneToFirstBreak(page, true);
  await panel.getByRole('button', { name: 'Mute audio' }).click();
  await expect(canvas).toHaveAttribute('data-radio', 'off');
  await expect(panel.locator('.cab-receiver-station')).toHaveText('Walker Radio');
  expect((await readMedia()).every(media => media.paused)).toBe(true);

  await panel.getByRole('button', { name: 'CH 03', exact: true }).click();
  await panel.getByRole('button', { name: 'Enable audio' }).click();
  await expect.poll(async () => (await readMedia()).some(media =>
    /docking-lights/.test(media.source) && media.seconds >= 2 && media.paused)).toBe(true);
  await expect(panel.locator('.cab-receiver-station')).toHaveText('RaidGuild · On air');
  expect((await readMedia()).filter(media => !media.paused)).toHaveLength(1);
  expect(errors).toEqual([]);
});
