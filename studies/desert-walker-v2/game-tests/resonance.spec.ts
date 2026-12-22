import { chargeResonance, strikeResonance } from './resonance-strikes';
import { boardPilotSeat } from './embark';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Slot } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';

async function start(page: Page) {
  await page.goto(url);
  await page.locator('#new-journey').click();
  await page.locator('#start-journey').click();
  await boardPilotSeat(page);
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
}

async function clickSocket(page: Page) {
  const position = await page.evaluate(() => {
    const socket = window.walkerModel!.getObjectByName('Resonance drive socket')!;
    const camera = window.walkerGait!.camera;
    const ndc = socket.getWorldPosition(camera.position.clone()).project(camera);
    const canvas = document.querySelector('#walker')!;
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + rect.width * (ndc.x + 1) / 2, y: rect.top + rect.height * (1 - ndc.y) / 2 };
  });
  await page.mouse.move(position.x, position.y);
  await expect(page.locator('#object-tag')).toHaveText('Resonance drive unit');
  await page.mouse.click(position.x, position.y);
}

async function installClock(page: Page) {
  await page.evaluate(() => {
    const frames = new Map<number, FrameRequestCallback>();
    let sequence = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      frames.set(++sequence, callback);
      return sequence;
    };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    window.addEventListener('resonance-test-tick', event => {
      now += (event as CustomEvent<number>).detail;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return (milliseconds: number) => page.evaluate(milliseconds => {
    window.dispatchEvent(new CustomEvent('resonance-test-tick', { detail: milliseconds }));
  }, milliseconds);
}

test('the dash drive socket charges fourfold cruise that stays on while steering', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await start(page);
  const walker = page.locator('#walker');
  const instrument = page.locator('#instrument');
  const unit = page.locator('#resonance-unit');
  await page.screenshot({ path: info.outputPath('resonance-socket.jpg'), quality: 94 });
  const tick = await installClock(page);
  await clickSocket(page);
  await expect(instrument).toBeVisible();
  await expect(unit).toHaveAttribute('data-focus', 'false');
  const glass = unit.locator('canvas');
  await expect.poll(() => glass.evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d')!;
    const width = Math.floor(canvas.width / 2);
    const height = Math.floor(canvas.height / 2);
    const { data } = context.getImageData(Math.floor(width / 2), Math.floor(height / 2), width, height);
    let drawn = 0;
    let transparent = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 64) drawn++;
      if (data[i] === 0) transparent++;
    }
    return drawn > 100 && transparent > 100;
  })).toBe(true);
  await page.screenshot({ path: info.outputPath('resonance-ar.jpg'), quality: 94 });
  await page.locator('#resonance-focus').click();
  await expect(page.locator('#resonance-strike')).toBeFocused();
  await expect(unit).toHaveAttribute('data-focus', 'true');
  await expect.poll(() => glass.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data[3])).toBe(255);
  await page.screenshot({ path: info.outputPath('resonance-focus.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  await expect(unit).toHaveCount(0);
  await expect(walker).toHaveAttribute('data-cruise', 'idle');
  await page.keyboard.press('r');
  await expect(unit).toBeVisible();
  const advance = (seconds: number) => tick(seconds * 1000);
  await expect(unit).toHaveAttribute('data-variation', 'cruise');
  await expect(page.locator('#resonance-charge')).toHaveAttribute('max', '12');
  await expect(page.locator('#resonance-assist')).toHaveCount(0);
  await strikeResonance(page, advance);
  await expect(unit).toHaveAttribute('data-charge', '2');
  await page.keyboard.press('Space');
  await expect(unit).toHaveAttribute('data-charge', '2');
  await strikeResonance(page, advance, { strike: () => page.locator('#resonance-strike').click() });
  await expect(unit).toHaveAttribute('data-charge', '4');
  await strikeResonance(page, advance);
  await expect(unit).toHaveAttribute('data-charge', '6');
  await expect(unit).toHaveAttribute('data-state', 'charging');
  await expect(unit).toHaveAttribute('data-perfect-chain', '3');
  for (let i = 0; i < 3; i++) await strikeResonance(page, advance);
  await expect(unit).toHaveAttribute('data-state', 'charged');
  await expect(unit).toHaveAttribute('data-charge', '12');
  await expect(unit).toHaveAttribute('data-result', 'sync');
  await expect(unit.locator('.resonance-verdict')).toContainText('Perfect Sync');
  await tick(100);
  await page.screenshot({ path: info.outputPath('resonance-charge.jpg'), quality: 94 });
  await tick(1300);
  await expect(instrument).toBeHidden();
  await expect(walker).toHaveAttribute('data-cruise', 'ready');
  await page.keyboard.press('w');
  await tick(2000);
  await expect(walker).toHaveAttribute('data-cruise', 'active');
  const heading = Number(await walker.getAttribute('data-heading'));
  await page.keyboard.down('a');
  await tick(750);
  await page.keyboard.up('a');
  expect(Number(await walker.getAttribute('data-heading'))).toBeGreaterThan(heading);
  await expect(walker).toHaveAttribute('data-cruise', 'active');
  await expect(walker).toHaveAttribute('data-drive', 'walking');
  expect(errors).toEqual([]);
});

test.describe('touch and reduced motion', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  test('inspect can charge Resonance by touch and close it without leaving input behind', async ({ page }, info) => {
    await start(page);
    const walker = page.locator('#walker');
    const unit = page.locator('#resonance-unit');
    await page.locator('#inspect').tap();
    const tick = await installClock(page);
    await page.getByRole('button', { name: 'Resonance drive unit' }).tap();
    await expect(unit).toHaveAttribute('data-state', 'charging');
    await strikeResonance(page, seconds => tick(seconds * 1000), {
      strike: () => page.locator('#resonance-strike').tap(),
    });
    await expect(unit).toHaveAttribute('data-charge', '2');
    await tick(60);
    await page.screenshot({ path: info.outputPath('resonance-touch.jpg'), quality: 94 });
    await page.locator('#put-down').tap();
    await expect(unit).toHaveCount(0);
    await tick(1000);
    await expect(walker).toHaveAttribute('data-cruise', 'idle');
    await page.locator('#stand').tap();
    await tick(1100);
    await expect(walker).toHaveAttribute('data-camera', 'deck');
  });
});


test('failed circuits persist on cancellation and Resonance restores one selected system', async ({ page }, info) => {
  const slot = JSON.parse(await readFile('game-tests/fixtures/Walker-75-Field-Trial.json', 'utf8')) as Slot;
  slot.journey.fieldLog!.journeySeconds = 120;
  slot.journey.fieldLog!.condition = {
    faults: ['throttle', 'health', 'scope'], wear: 180, exposure: 1,
    stormRisk: 0, lastStrike: -1, goggles: 'broken',
  };
  const storage = 'the-long-crossing.journeys.v1';
  await page.goto(url);
  await page.evaluate(({ storage, slot }) => localStorage.setItem(storage, JSON.stringify([slot])), { storage, slot });
  await page.reload();
  await page.click('#continue-journey');
  const walker = page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(walker).toHaveAttribute('data-faults', 'throttle health scope goggles');
  const tick = await installClock(page);
  const target = page.locator('#resonance-target');
  const unit = page.locator('#resonance-unit');
  await page.keyboard.press('r');
  await expect(target).toHaveValue('throttle');
  await expect(target.locator('option[value="cruise"]')).toHaveJSProperty('disabled',true);
  await expect(target.locator('option[value="drone"]')).toHaveJSProperty('disabled',true);
  await expect(target.locator('option[value="goggles"]')).toHaveJSProperty('disabled',false);
  const advance = (seconds: number) => tick(seconds * 1000);
  await target.selectOption('scope');
  await expect(unit).toHaveAttribute('data-variation', 'repair');
  await page.screenshot({ path: info.outputPath('resonance-repair.jpg'), quality: 94, timeout: 60000 });
  await strikeResonance(page, advance);
  await expect(unit).toHaveAttribute('data-charge', '2');
  await target.selectOption('health');
  await expect(unit).toHaveAttribute('data-variation', 'healing');
  await expect(unit).toHaveAttribute('data-charge', '0');
  await expect(unit).toHaveAttribute('data-perfect-chain', '0');
  await expect(unit).toHaveAttribute('data-state', 'charging');
  await strikeResonance(page, advance);
  await expect(unit).toHaveAttribute('data-charge', '2');
  await strikeResonance(page, advance, { offset: -.24 });
  await expect(unit).toHaveAttribute('data-charge', '1');
  await expect(unit).toHaveAttribute('data-result', 'miss');
  await expect(unit).toHaveAttribute('data-perfect-chain', '0');
  await page.keyboard.press('Escape');
  await tick(1000);
  await expect(walker).toHaveAttribute('data-faults', 'throttle health scope goggles');

  async function repair(targetName: 'health' | 'throttle' | 'goggles') {
    await page.keyboard.press('r');
    await target.selectOption(targetName);
    await expect(target).toBeEnabled();
    if (targetName === 'health') {
      for (let i = 0; i < 12; i++) {
        await strikeResonance(page, advance, { offset: -.1 });
        await expect(unit).toHaveAttribute('data-charge', String(i + 1));
      }
      await expect(unit).toHaveAttribute('data-result', 'discharge');
    } else {
      await chargeResonance(page, advance);
    }
    await expect(unit).toHaveAttribute('data-state', 'charged');
    await tick(1000);
    await expect(unit).toHaveCount(0);
  }
  await repair('health');
  await expect(walker).toHaveAttribute('data-faults', 'throttle scope goggles');
  await expect(walker).toHaveAttribute('data-health-exposure', '0');
  await repair('throttle');
  await expect(walker).toHaveAttribute('data-faults', 'scope goggles');
  await repair('goggles');
  await expect(walker).toHaveAttribute('data-faults', 'scope');
  await expect(walker).toHaveAttribute('data-cruise', 'idle');

  await page.click('#game-menu');
  await page.click('#save-journey');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!)[0] as Slot, storage);
  expect(saved.journey.fieldLog?.condition).toMatchObject({
    faults: ['scope'], wear: 0, exposure: 0, goggles: 'stored',
  });
  await page.reload();
  await page.click('#continue-journey');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(walker).toHaveAttribute('data-faults', 'scope');
  await page.keyboard.press('r');
  await expect(target).toHaveValue('scope');
  await expect(target.locator('option[value="cruise"]')).toHaveJSProperty('disabled',false);
});
