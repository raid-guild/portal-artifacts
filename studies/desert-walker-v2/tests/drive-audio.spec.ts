import { expect, test } from '@playwright/test';

test('Walk controls diesel ignition and Stabilize sounds the leg locks', async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioScheduledSourceNode.prototype.stop;
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (data) {
      return decode.call(this, data).then(async (buffer) => {
        document.documentElement.dataset.dieselDecoded = 'true';
        await new Promise<void>((resolve) => window.addEventListener('test-release-diesel', () => resolve(), { once: true }));
        return buffer;
      });
    };
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (this.loopStart === 3 || !this.loop && Math.abs((this.buffer?.duration ?? 0) - .53) < .001) {
        window.dispatchEvent(new CustomEvent('walker-audio-start', {
          detail: this.loop ? ['engine', args[1] ?? 0] : ['lock', this.playbackRate.value],
        }));
      }
      start.apply(this, args);
    };
    AudioScheduledSourceNode.prototype.stop = function (...args: Parameters<typeof stop>) {
      if (this instanceof AudioBufferSourceNode && this.loopStart === 3) {
        window.dispatchEvent(new CustomEvent('walker-audio-stop'));
      }
      stop.apply(this, args);
    };
    window.addEventListener('walker-audio-start', (event) => {
      const doc = document.documentElement;
      const entries = JSON.parse(doc.dataset.audioStarts ?? '[]');
      entries.push((event as CustomEvent).detail);
      doc.dataset.audioStarts = JSON.stringify(entries);
    });
    window.addEventListener('walker-audio-stop', () => {
      const doc = document.documentElement;
      doc.dataset.audioStops = String(Number(doc.dataset.audioStops ?? 0) + 1);
    });
  });
  await page.goto('/?pilot&dunes');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  const soundOn = page.getByRole('button', { name: 'Sound off', exact: true });
  const soundOff = page.getByRole('button', { name: 'Sound on', exact: true });
  const walk = page.getByRole('button', { name: 'Walk', exact: true });
  const park = page.getByRole('button', { name: 'Park', exact: true });
  const stabilize = page.getByRole('button', { name: 'Stabilize', exact: true });
  const release = page.getByRole('button', { name: 'Release stabilizers', exact: true });
  const doc = page.locator('html');
  const starts = async (kind: string) => JSON.parse(await doc.getAttribute('data-audio-starts') ?? '[]')
    .filter(([type]: [string, number]) => type === kind)
    .map(([, value]: [string, number]) => value);

  await soundOn.click();
  await expect(canvas).toHaveAttribute('data-audio-state', 'running');
  await stabilize.click();
  await expect.poll(() => starts('lock')).toHaveLength(1);
  await expect(walk).toBeDisabled();
  await canvas.press('w');
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  expect(await starts('engine')).toEqual([]);
  await release.click();
  await expect.poll(() => starts('lock')).toHaveLength(2);

  // Hold the first decode completion until a mute and park have canceled it.
  await walk.click();
  await expect(doc).toHaveAttribute('data-diesel-decoded', 'true');
  await soundOff.click();
  await park.click();
  await page.evaluate(() => window.dispatchEvent(new Event('test-release-diesel')));
  await expect(canvas).toHaveAttribute('data-drive', 'parked', { timeout: 25_000 });
  expect(await starts('engine')).toEqual([]);

  await walk.click();
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  expect(await starts('engine')).toEqual([]);
  await soundOn.click();
  await expect.poll(() => starts('engine')).toEqual([3]);
  await park.click();
  await expect(doc).toHaveAttribute('data-audio-stops', '1');
  await expect(canvas).toHaveAttribute('data-drive', 'parked', { timeout: 25_000 });

  await walk.click();
  await expect.poll(() => starts('engine')).toEqual([3, 0]);
  await soundOff.click();
  await expect(doc).toHaveAttribute('data-audio-stops', '2');
  await soundOn.click();
  await expect.poll(() => starts('engine')).toEqual([3, 0, 3]);
});
