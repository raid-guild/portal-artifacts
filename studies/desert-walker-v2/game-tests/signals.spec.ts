import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sites, flowerIds } from '../src/chapter';
import { firstStorm, stormWarningSeconds } from '../src/condition';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

async function recordCabinCues(page: Page) {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const recorder = document.body?.dataset;
      if (recorder && this.buffer) {
        const duration = this.buffer.duration;
        const key = Math.abs(duration - .42) < .0001 ? 'chimes'
          : Math.abs(duration - .22) < .0001 && this.playbackRate.value > 1.9 ? 'relays' : undefined;
        if (key) recorder[key] = String(Number(recorder[key] ?? 0) + 1);
      }
      return start.apply(this, args);
    };
  });
}

test('an overheating drive chimes once and acknowledgment persists from the seat to the bunk', async ({ page }, info) => {
  await recordCabinCues(page);
  const { canvas, tick, click, errors } = await load(page, '752-Wear');
  await expect(canvas).toHaveAttribute('data-audio-state', 'running');
  const goggles = page.locator('#goggles-equip');
  const gogglesTop = await goggles.evaluate(button => getComputedStyle(button).top);
  await page.keyboard.press('w');
  await tick(12);
  const warning = page.locator('#field-warning');
  const cruise = page.locator('#cruise-cancel');
  const counters = page.locator('body');
  await expect(warning).toHaveAttribute('data-unread-fault', '');
  await expect(counters).toHaveAttribute('data-chimes', '1');
  await tick(1, 3);
  await expect(counters).toHaveAttribute('data-chimes', '1');
  await page.screenshot({ path: info.outputPath('cabin-fault.jpg'), quality: 93 });

  await warning.click();
  await expect(page.locator('#resonance-target')).toHaveValue('throttle');
  await page.keyboard.press('Escape');
  await expect(warning).not.toHaveAttribute('data-unread-fault', '');
  await expect(warning).toBeHidden();
  await expect(canvas).toHaveAttribute('data-cruise', 'blocked');
  await expect(cruise).toBeHidden();
  await expect(goggles).toHaveCSS('top', gogglesTop);
  await page.keyboard.press('h');
  await expect(warning).toContainText('Drive limited');
  await expect(warning).toBeVisible();
  await expect(cruise).toBeVisible();
  await page.keyboard.press('h');
  await expect(warning).toBeHidden();

  await click('stand');
  await tick(.45);
  await page.keyboard.down('w');
  await tick(.22, 21);
  await page.keyboard.up('w');
  await tick(.1);
  await click('inspect');
  await page.getByRole('button', { name: 'Lie down on bunk' }).click();
  await tick(.5);
  await expect(canvas).toHaveAttribute('data-camera', 'bunk');
  await expect(warning).toBeHidden();
  await expect(warning).not.toHaveAttribute('data-unread-fault', '');
  await expect(canvas).toHaveAttribute('data-faults', 'throttle');
  await expect(cruise).toBeHidden();
  await page.screenshot({ path: info.outputPath('bunk-fault-acknowledged.jpg'), quality: 93 });
  await page.keyboard.press('r');
  await expect(page.locator('#resonance-target')).toHaveValue('throttle');
  await page.keyboard.press('Escape');
  await expect(counters).toHaveAttribute('data-chimes', '1');
  expect(errors).toEqual([]);
});

test('a storm hold makes no fault chime and resumed cruise clicks once', async ({ page }) => {
  await recordCabinCues(page);
  const slot = parseSave(await readFile('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));
  const log = slot.journey.fieldLog!;
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  log.condition!.lastStrike = 0;
  log.journeySeconds = firstStorm + stormWarningSeconds + 1;
  log.cruiseSeconds = 60;
  const { canvas, tick, errors } = await load(page, 'storm-relay', slot);
  await expect(canvas).toHaveAttribute('data-audio-state', 'running');
  await page.keyboard.press('w');
  await tick(1, 12);
  await expect(canvas).toHaveAttribute('data-cruise', 'held');
  const warning = page.locator('#field-warning');
  await expect(page.locator('#survey-goggles').getByText('Sandstorm · Park and stabilize')).toBeVisible();
  await expect(warning).toBeHidden();
  await page.keyboard.press('g');
  await expect(warning).toHaveText('Sandstorm · Park and stabilize');
  await expect(warning).toBeVisible();
  await expect(warning).not.toHaveAttribute('data-unread-fault', '');
  await expect(page.locator('body')).not.toHaveAttribute('data-chimes', /.+/);
  await tick(1, 53);
  await expect(canvas).toHaveAttribute('data-cruise', 'active');
  await expect(page.locator('body')).toHaveAttribute('data-relays', '1');
  await tick(1, 2);
  await expect(page.locator('body')).toHaveAttribute('data-relays', '1');
  expect(errors).toEqual([]);
});

test('all four blossom stains are mapped while distant flower geometry is culled', async ({ page }) => {
  const shaderErrors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|Shader Error/.test(message.text())) shaderErrors.push(message.text());
  });
  const slot = parseSave(await readFile('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));
  slot.journey.pose = { x: 0, z: 0, yaw: 0 };
  const { errors } = await load(page, 'far-blossom-stains', slot);
  const mapped = await page.evaluate(() => {
    const model = window.walkerModel!;
    const { renderer } = window.walkerGait!;
    const scene = model.parent!;
    const bed = scene.getObjectByName('Blood blossoms')!;
    const floor = scene.getObjectByName('Salt and wind-sculpted dunes') as import('three').Mesh<
      import('three').BufferGeometry, import('three').MeshBasicMaterial>;
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>' };
    floor.material.onBeforeCompile(shader as Parameters<typeof floor.material.onBeforeCompile>[0], renderer);
    const { blossomRegions } = shader.uniforms as { blossomRegions: { value: Array<{ x: number; y: number }> } };
    return { visible: bed.visible, centers: blossomRegions.value.map(point => [point.x, point.y]) };
  });
  expect(mapped).toEqual({
    visible: false,
    centers: flowerIds.map(id => [sites[id].x, sites[id].z]),
  });
  expect(shaderErrors).toEqual([]);
  expect(errors).toEqual([]);
});
