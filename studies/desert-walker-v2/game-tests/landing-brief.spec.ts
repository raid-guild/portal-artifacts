import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { walkToPilotSeat } from './embark';
import { clock } from './field-trial';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;

for (const portrait of [false, true]) {
  test(`new journey opens the employer contract on the rear CRT · ${portrait ? 'portrait' : 'desktop'}`, async ({ page }, info) => {
    if (portrait) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);
    await page.click('#new-journey');
    await page.fill('#journey-name', 'First crossing');
    await page.click('#start-journey');
    const walker = page.locator('#walker');
    const orders = page.locator('#rear-objectives');
    await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
    await expect(walker).toHaveAttribute('data-camera', 'monitor');
    await expect(walker).toHaveAttribute('data-rear-page', 'objectives');
    await expect(walker).toHaveAttribute('data-drive', 'parked');
    await expect(orders).toHaveAccessibleDescription(/TYRELL CORPORATION EMPLOYER CONTRACT.*Sirocco Oasis.*DO NOT STRAY.*your original NDA/);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('#leave-window')).toHaveText('Step back · Pilot seat ahead');
    await expect(page.locator('#leave-window')).toBeInViewport();
    await page.screenshot({ path: info.outputPath('employer-contract.jpg'), quality: 94 });

    if (portrait) await page.click('#leave-window');
    else await page.keyboard.press('Escape');
    await expect(walker).toHaveAttribute('data-camera', 'deck');
    await expect(walker).not.toHaveAttribute('data-rear-page', 'objectives');
    await walkToPilotSeat(page);
    await page.keyboard.press('j');
    const clipboard = page.locator('#clipboard');
    await expect(clipboard.locator('#track-waypoint')).toHaveValue('oasis');
    await expect(clipboard.locator('option[value=contact]')).toHaveCount(0);
    await expect(clipboard.locator('#clipboard-record')).toContainText('target mark is at the top of the gyro');
    await expect(clipboard.locator('#clipboard-record')).toContainText('Use Walk / Park to move');
    await expect(clipboard.locator('#clipboard-record')).toContainText('set your pace with the throttle');
    await clipboard.locator('#survey-contract').click();
    await expect(page.locator('#contract-page')).toContainText('use Walk / Park to start and stop');
    await expect(page.locator('#contract-page')).toContainText('park and stabilize, then open the side hatch');
    if (portrait) await page.screenshot({ path: info.outputPath('operating-notes-phone.jpg'), quality: 94 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('w');
    await expect(walker).toHaveAttribute('data-drive', 'walking');
    await page.click('#game-menu');
    await page.click('#return-to-title');
    await page.click('#continue-journey');
    await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
    await expect(walker).toHaveAttribute('data-camera', 'cockpit');
    await expect(walker).not.toHaveAttribute('data-rear-page', 'objectives');
  });
}

for (const portrait of [false, true]) {
  test(`cinematic landing opens on the Walker and its radio dish · ${portrait ? 'portrait' : 'desktop'}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const viewport = { width: portrait ? 390 : 1152, height: portrait ? 844 : 820 };
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, volume: .5 }));
    });
    await page.goto(url + '?export&measure');
    await page.click('#new-journey');
    await page.click('#start-journey');
    const walker = page.locator('#walker');
    const intro = page.locator('#landing-intro');
    await expect(intro).toBeVisible({ timeout: 60000 });
    const tick = await clock(page);
    async function capture(shot: string) {
      const metrics = await walker.evaluate(node => {
        // The controlled test clock is static within a frame.
        const now = () => Performance.prototype.now.call(performance);
        const start = now();
        window.dispatchEvent(new CustomEvent('land-advance', { detail: .016 }));
        return { ...JSON.parse(node.getAttribute('data-frame-metrics')!), renderMs: now() - start };
      });
      console.log(shot, metrics);
      expect(metrics.drawCalls).toBeGreaterThan(0);
      expect(metrics.drawCalls).toBeLessThanOrEqual(400);
      expect(metrics.triangles).toBeGreaterThan(0);
      expect(metrics.triangles).toBeLessThanOrEqual(690_000);
      expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
      await page.screenshot({ path: info.outputPath(`landing-${shot}.jpg`), quality: 94, animations: 'disabled' });
    }
    // Resize queues an immediate opening frame under the controlled clock.
    await page.setViewportSize({ ...viewport, height: viewport.height + 1 });
    await expect(walker).toHaveAttribute('data-landing-shot', 'wide');
    await tick(.3);
    await capture('wide');
    await expect(page.locator('#game-menu')).toBeHidden();
    await page.keyboard.press('w');
    await page.keyboard.press('j');
    await expect(walker).toHaveAttribute('data-drive', 'parked');
    await expect(page.locator('#instrument')).not.toBeVisible();

    await tick(6.1);
    await expect(walker).toHaveAttribute('data-landing-shot', 'dish');
    await expect(page.locator('#landing-caption')).toContainText('model X19, has landed on AdaCol2');
    await expect(page.locator('#skip-landing-intro')).toBeInViewport();
    await capture('dish');

    await tick(10.1);
    await expect(walker).toHaveAttribute('data-landing-shot', 'horizon');
    await expect(page.locator('#landing-caption')).toContainText('your original nondisclosure agreement', { ignoreCase: true });
    await capture('horizon');
    if (portrait) await page.keyboard.press('Escape');
    else await tick(5.5);
    await expect(intro).toHaveCount(0);
    await expect(walker).toHaveAttribute('data-camera', 'monitor');
    await expect(walker).toHaveAttribute('data-rear-page', 'objectives');
    await expect(walker).toBeFocused();
    await expect(page.locator('#leave-window')).toBeVisible();
    await expect(page.locator('#game-dialog')).not.toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('landing call plays, pauses in a hidden tab and stops on skip', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: true, volume: .5 }));
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      const opening = document.querySelector('#landing-intro');
      const duration = this.buffer?.duration ?? 0;
      if (opening && !this.loop && duration >= 19.8 && duration <= 20.1) {
        const data = document.documentElement.dataset;
        data.callStarts = String(Number(data.callStarts ?? 0) + 1);
        data.callOffset = String(args[1] ?? 0);
        this.addEventListener('ended', () => {
          data.callStops = String(Number(data.callStops ?? 0) + 1);
        }, { once: true });
      }
      start.apply(this, args);
    };
  });
  await page.goto(url + '?export');
  await page.click('#new-journey');
  await page.click('#start-journey');
  const intro = page.locator('#landing-intro');
  const data = page.locator('html');
  await expect(intro).toBeVisible({ timeout: 60000 });
  // The transmission starts on the first render after audio decoding. Wait
  // for that real frame before taking control of the animation clock.
  await expect(data).toHaveAttribute('data-call-starts', '1');
  const firstOffset = Number(await data.getAttribute('data-call-offset'));
  expect(firstOffset).toBeLessThan(3);
  const tick = await clock(page);
  await tick(6.4 - firstOffset);
  const caption = page.locator('#landing-caption');
  await expect(caption).toContainText('model X19');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(data).toHaveAttribute('data-call-stops', '1');
  await tick(30);
  await expect(data).toHaveAttribute('data-call-starts', '1');
  await expect(caption).toContainText('model X19');
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await tick(.1);
  await expect(data).toHaveAttribute('data-call-starts', '2');
  const resumedOffset = Number(await data.getAttribute('data-call-offset'));
  expect(resumedOffset).toBeGreaterThan(firstOffset);
  expect(resumedOffset).toBeLessThan(10);

  await page.click('#skip-landing-intro');
  await expect(intro).toHaveCount(0);
  await expect(data).toHaveAttribute('data-call-stops', '2');
  await expect(page.locator('#walker')).toHaveAttribute('data-rear-page', 'objectives');
  expect(errors).toEqual([]);
});
