import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Scene } from 'three';
import { broadcastForestStart, colonyReplyStart, colonyThanksStart } from '../src/gardener-broadcast';

test('Gardener archive replay frames the Walker throughout the colony reply', async ({ page }, info) => {
  const game = pathToFileURL(resolve('dist-game/Walker-Game.html')).href;
  const save = JSON.parse(readFileSync('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 912, height: 1042 });
  await page.goto(game + '?export');
  await page.evaluate(slot => {
    localStorage.setItem('the-long-crossing.journeys.v1', JSON.stringify([slot]));
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({ sound: false, quality: 'high' }));
  }, save);
  await page.reload();
  await page.click('#journey-archive');
  await page.click('[data-archive-view="reports"]');
  const initialSave = await page.evaluate(() => localStorage.getItem('the-long-crossing.journeys.v1'));
  await page.evaluate(() => {
    const start = performance.now();
    let now = start;
    let nextId = 0;
    const callbacks = new Map<number, FrameRequestCallback>();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      callbacks.set(++nextId, callback);
      return nextId;
    };
    window.cancelAnimationFrame = id => { callbacks.delete(id); };
    Reflect.set(window, 'seekGardenerReplay', (seconds: number) => {
      now = start + seconds * 1000;
      const frame = [...callbacks.values()];
      callbacks.clear();
      frame.forEach(callback => callback(now));
    });
  });
  const seek = (seconds: number) => page.evaluate(value => {
    Reflect.get(window, 'seekGardenerReplay')(value);
    return document.querySelector<HTMLElement>('#retrieval-film')?.dataset.loading;
  }, seconds);
  // Hold the film clock at its start while setup and GLB loading complete.
  await page.locator('#archive-replay-gardener').evaluate((button: HTMLButtonElement) => button.click());
  await expect.poll(() => seek(0), { timeout: 90_000 }).toBe('false');
  await page.evaluate(() => {
    const renderer = window.walkerGait!.renderer;
    const draw = renderer.render.bind(renderer);
    renderer.render = (scene, camera) => {
      draw(scene, camera);
      const walker = scene.getObjectByName('X19 Gardener');
      if (!walker || !('isScene' in scene)) return;
      const meshes = renderer.renderLists.get(scene as Scene, 0).opaque;
      const hull = walker.getObjectByName('hull_and_armor__weathered_ochre_enamel');
      const hullDrawn = meshes.some(item => item.object === hull);
      const feet = ['Front_Port', 'Front_Starboard', 'Rear_Port', 'Rear_Starboard'].map(leg => {
        const sole = walker.getObjectByName('Leg_' + leg + '_Foot');
        return sole?.getWorldPosition(camera.position.clone()).project(camera).toArray();
      });
      const shaded = scene.children.some(child => 'shadow' in child && child.castShadow &&
        !!(child.shadow as { map?: unknown }).map);
      Reflect.set(window, 'gardenerFraming', { hullDrawn, feet, shaded });
    };
  });

  for (const shot of [
    { at: colonyReplyStart + .1, caption: 'We have been without rain for eleven years.', file: 'colony-reply' },
    { at: colonyThanksStart + .15, caption: 'Thank you.', file: 'colony-thanks' },
  ]) {
    await seek(broadcastForestStart + shot.at);
    await expect(page.locator('#retrieval-captions')).toHaveText(shot.caption);
    const framing = await page.evaluate(() => Reflect.get(window, 'gardenerFraming') as {
      hullDrawn: boolean; feet: ([number, number, number] | null)[]; shaded: boolean;
    });
    expect(framing.hullDrawn).toBe(true);
    expect(framing.shaded).toBe(true);
    for (const foot of framing.feet) {
      expect(foot).not.toBeNull();
      expect(Math.abs(foot![0])).toBeLessThan(.95);
      expect(Math.abs(foot![1])).toBeLessThan(.95);
    }
    await page.screenshot({ path: info.outputPath(shot.file + '.jpg'), quality: 90, timeout: 60_000 });
  }
  expect(await page.evaluate(() => localStorage.getItem('the-long-crossing.journeys.v1'))).toBe(initialSave);
});
