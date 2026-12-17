import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Slot } from '../src/saves';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export';
const storage = 'the-long-crossing.journeys.v1';

function click(page: Page, id: string) {
  return page.locator('#' + id).evaluate((control: HTMLButtonElement) => control.click());
}

async function saved(page: Page): Promise<Slot> {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)!)[0], storage);
}

async function fixture(name: '17-Approach' | 'In-the-Lee' | '752-Worms'): Promise<Slot> {
  return JSON.parse(await readFile('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));
}

async function load(page: Page, slot: Slot) {
  await page.goto(url);
  await page.evaluate(({ storage, slot }) => localStorage.setItem(storage, JSON.stringify([slot])), { storage, slot });
  await page.reload();
  await page.click('#continue-journey');
  await expect(page.locator('#walker')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
}

async function clock(page: Page) {
  await page.evaluate(() => {
    const pending = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      pending.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); };
    window.addEventListener('specimen-step', event => {
      now += (event as CustomEvent<number>).detail * 1000;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return (seconds: number, steps = 1) => page.evaluate(([dt, count]) => {
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      for (let i = 0; i < count; i++) {
        renderer.render = i < count - 1 ? () => {} : render;
        window.dispatchEvent(new CustomEvent('specimen-step', { detail: dt }));
      }
    } finally {
      renderer.render = render;
    }
  }, [seconds, steps]);
}

async function walk(page: Page, steps: number, advance: Awaited<ReturnType<typeof clock>>) {
  await page.keyboard.down('w');
  try {
    await advance(.22, steps);
  } finally {
    await page.keyboard.up('w');
  }
  await advance(.1);
}

test('drone and on-foot samples fill the same physical cabinet and persist across reload', async ({ page }, info) => {
  test.setTimeout(300000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(page, await fixture('17-Approach'));
  let advance = await clock(page);
  const walker = page.locator('#walker');
  await click(page, 'stand');
  await advance(.4);
  await walk(page, 7, advance);
  await expect(walker).toHaveAttribute('data-camera', 'deck');

  // Set the deck view to look directly at the case, then use the real raycast click.
  const aim = await page.evaluate(() => {
    const camera = window.walkerGait!.camera;
    const face = window.walkerModel!.getObjectByName('Specimen cabinet face')!;
    camera.lookAt(face.getWorldPosition(camera.position.clone()));
    const rect = document.querySelector('#walker')!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.click(aim.x, aim.y);
  const cabinet = page.locator('#specimen-case');
  await expect(cabinet.locator('[data-filled=false]')).toHaveCount(8);
  await page.screenshot({ path: info.outputPath('empty-cabinet.jpg'), quality: 94, timeout: 60000 });
  await page.keyboard.press('Escape');

  await walk(page, 18, advance);
  await click(page, 'rear-monitor');
  await advance(.45);
  await click(page, 'drone-tab');
  await expect(page.locator('#drone-sample')).toBeVisible();
  await click(page, 'drone-sample');
  await expect(page.locator('#instrument-title')).toHaveText('Windshield glass');
  await page.click('#take-sample');
  await expect(page.locator('#drone-sample')).toBeHidden();
  await expect(page.locator('#sample-feedback')).toContainText('Windshield glass secured');
  await click(page, 'game-menu');
  await click(page, 'save-journey');
  const slot = await saved(page);
  expect(slot.journey.fieldLog?.samples).toEqual(['glass']);

  // Resume the same inventory at the flower landing using the existing playtest fixture.
  const lee = await fixture('In-the-Lee');
  await load(page, { ...slot, journey: { ...lee.journey, fieldLog: slot.journey.fieldLog } });
  advance = await clock(page);
  await click(page, 'stand');
  await advance(.4);
  await walk(page, 11, advance);
  await click(page, 'hatch-toggle');
  await advance(5);
  await click(page, 'descend');
  await advance(4);
  await expect(walker).toHaveAttribute('data-camera', 'outside');
  if (!(await page.locator('#inspect-sample').isVisible())) {
    // Approach the patch on the same path used for the blossom discovery.
    await page.mouse.move(900, 320);
    await page.mouse.down();
    await page.mouse.move(115, 231);
    await page.mouse.up();
    await walk(page, 16, advance);
  }
  await expect(page.locator('#inspect-sample')).toBeVisible();
  await click(page, 'inspect-sample');
  await expect(page.locator('#instrument-title')).toHaveText('Blood blossom');
  await page.click('#take-sample');
  await expect(walker).toHaveAttribute('data-camera', 'outside');
  await expect(page.locator('#inspect-sample')).toBeHidden();
  await click(page, 'game-menu');
  await click(page, 'save-journey');
  expect((await saved(page)).journey.fieldLog?.samples).toEqual(['glass', 'flower']);
  await page.reload();
  await page.click('#continue-journey');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  advance = await clock(page);
  await click(page, 'stand');
  await advance(.4);
  await walk(page, 7, advance);
  await page.keyboard.press('i');
  await page.getByRole('button', { name: 'Inspect specimen cabinet' }).click();
  await expect(cabinet.locator('[data-filled=true]')).toHaveCount(2);
  await expect(cabinet.locator('[data-filled=false]')).toHaveCount(6);
  await expect(cabinet.locator('[data-sample]').first()).toHaveAttribute('data-sample', 'flower');
  await expect(cabinet.locator('[data-sample=glass]')).toContainText('Windshield glass');
  await expect(cabinet.locator('[data-sample=flower]')).toContainText('Blood blossom');
  expect(await page.evaluate(() => {
    const model = window.walkerModel!;
    return ['Windshield glass specimen jar', 'Blood blossom specimen jar']
      .every(name => model.getObjectByName(name)?.visible);
  })).toBe(true);
  await page.screenshot({ path: info.outputPath('filled-cabinet.jpg'), quality: 94, timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const { camera, renderer } = window.walkerGait!;
    const model = window.walkerModel!;
    const face = model.getObjectByName('Specimen cabinet face')!;
    camera.lookAt(face.getWorldPosition(camera.position.clone()));
    renderer.render(model.parent!, camera);
  });
  await page.screenshot({ path: info.outputPath('cabinet-on-deck.jpg'), quality: 94, timeout: 60000 });
});


test('worms can only be collected on foot and persist in the third cabinet clamp', async ({ page }, info) => {
  await load(page, await fixture('752-Worms'));
  const advance = await clock(page);
  const walker = page.locator('#walker');
  const sample = page.locator('#inspect-sample');

  await expect(sample).toBeHidden();
  await click(page, 'stand');
  await advance(.4);
  await walk(page, 11, advance);
  await click(page, 'hatch-toggle');
  await advance(5);
  await click(page, 'descend');
  await advance(4);
  await expect(walker).toHaveAttribute('data-camera', 'outside');
  await expect(sample).toBeHidden();
  await page.mouse.move(900, 320);
  await page.mouse.down();
  await page.mouse.move(115, 190);
  await page.mouse.up();
  await advance(.1);
  await page.keyboard.down('w');
  await advance(.19, 10);
  await page.keyboard.up('w');
  await advance(.1);

  await expect(walker).toHaveAttribute('data-on-worms', 'true');
  await expect(sample).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sample).toBeInViewport();
  await page.screenshot({ path: info.outputPath('worm-hud.jpg'), quality: 94 });
  await sample.click();
  await expect(page.locator('#instrument-title')).toHaveText('Black dune worm');
  await page.screenshot({ path: info.outputPath('worm-sample.jpg'), quality: 94 });
  await page.click('#take-sample');
  await expect(sample).toBeHidden();
  await click(page, 'game-menu');
  await click(page, 'save-journey');
  expect((await saved(page)).journey.fieldLog?.samples).toEqual(['glass', 'worm']);

  await page.reload();
  await page.click('#continue-journey');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  expect(await page.evaluate(() => window.walkerModel!.getObjectByName('Black dune worm specimen jar')?.visible)).toBe(true);
  const afterReload = await clock(page);
  await click(page, 'stand');
  await afterReload(.4);
  await walk(page, 7, afterReload);
  await page.keyboard.press('i');
  await page.getByRole('button', { name: 'Inspect specimen cabinet' }).click();
  const cabinet = page.locator('#specimen-case');
  await expect(cabinet.locator('[data-sample=worm]')).toContainText('Black dune worm');
  await expect(cabinet.locator('.sample-plate').nth(2)).toHaveAttribute('data-sample', 'worm');
  await page.screenshot({ path: info.outputPath('worm-cabinet.jpg'), quality: 94 });
});
