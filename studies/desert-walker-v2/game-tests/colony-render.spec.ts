import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { BufferGeometry, InstancedMesh, Mesh, MeshBasicMaterial, Vector2, Vector4 } from 'three';
import { flowerIds, sites, wormIds } from '../src/chapter';
import type { FrameMetrics } from '../src/measure';
import { parseSave } from '../src/saves';
import { wellLayout } from '../src/well-layout';
import { load } from './field-trial';

async function visibleColony(page: Page) {
  return page.evaluate(() => {
    const scene = window.walkerModel!.parent!;
    const { renderer } = window.walkerGait!;
    const blossoms = scene.getObjectByName('Blood blossoms')!;
    const floor = scene.getObjectByName('Salt and wind-sculpted dunes') as Mesh<BufferGeometry, MeshBasicMaterial>;
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>' };
    floor.material.onBeforeCompile(shader as Parameters<typeof floor.material.onBeforeCompile>[0], renderer);
    const { blossomRegions, wormCenters } = shader.uniforms as {
      blossomRegions: { value: Vector4[] };
      wormCenters: { value: Vector2[] };
    };
    const crops = blossoms.children.flatMap(root => root.children
      .filter((object): object is InstancedMesh => (object as InstancedMesh).isInstancedMesh));
    const worms = scene.getObjectByName('Tangled worm colony') as Mesh | undefined;
    return {
      flowerCenters: blossomRegions.value.map(({ x, y }) => [x, y]),
      wormCenters: wormCenters.value.map(({ x, y }) => [x, y]),
      flowerRoots: blossoms.children.map(root => [root.position.x, root.position.z]),
      flowerCount: crops.length,
      visibleSprigs: crops.reduce((count, crop) => count + (crop.visible && crop.parent?.visible ? crop.count : 0), 0),
      activeFlower: crops[0]?.parent?.position.toArray(),
      activeWorm: worms?.parent?.parent?.position.toArray(),
      visibleWormIndices: worms?.visible ? worms.geometry.drawRange.count : 0,
      programKey: floor.material.customProgramCacheKey(),
    };
  });
}

for (const [id, viewport] of [
  ['flower5', { width: 1152, height: 820 }],
  ['worm3', { width: 390, height: 844 }],
] as const) {
  test(`the seeded ${id} colony shares detail and keeps its stain after harvesting`, async ({ page }, info) => {
    const shaderErrors: string[] = [];
    page.on('console', message => {
      if (message.type() === 'error' && /WebGLProgram|Shader Error/.test(message.text())) shaderErrors.push(message.text());
    });
    await page.setViewportSize(viewport);
    const slot = parseSave(await readFile('game-tests/fixtures/Walker-8-Seeded-Wells.json', 'utf8'));
    const seeded = wellLayout(slot.journey.fieldLog!.chapter!.layout!.seed);
    const site = seeded.find(site => site.id === id)!;
    slot.id += '-' + id;
    slot.journey.pose = { x: site.x + 12, z: site.z, yaw: 0 };
    slot.journey.hour = 14;
    slot.journey.flow = false;
    const { canvas, click, tick, errors } = await load(page, 'seeded-render-' + id, slot);
    const before = await visibleColony(page);
    const originalCenters = (ids: readonly (keyof typeof sites)[]) => ids.map(id => [sites[id].x, sites[id].z]);
    expect(before).toMatchObject({
      flowerCenters: [...originalCenters(flowerIds), ...seeded.filter(well => well.id.startsWith('flower')).map(well => [well.x, well.z])],
      wormCenters: [...originalCenters(wormIds), ...seeded.filter(well => well.id.startsWith('worm')).map(well => [well.x, well.z])],
      programKey: expect.stringMatching(/blossom-beds-6-.*worm-stains-5/),
    });
    expect(before.flowerRoots).toEqual(before.flowerCenters);
    expect(before.flowerCount).toBeLessThanOrEqual(3);
    if (id === 'flower5') {
      expect(before.activeFlower).toEqual([site.x, 0, site.z]);
      expect(before.visibleSprigs).toBeGreaterThan(0);
      await page.screenshot({ path: info.outputPath('from-the-pilot-seat.jpg'), quality: 93 });
      await page.keyboard.press('p');
      await tick(.4);
      await expect(canvas).toHaveAttribute('data-periscope', 'active');
      for (let press = 0; press < 7; press++) await page.keyboard.press('ArrowDown');
      await page.screenshot({ path: info.outputPath('through-the-periscope.jpg'), quality: 93 });
      await page.keyboard.press('Escape');
      await tick(.4);
    } else {
      expect(before.activeWorm?.[0]).toBe(site.x);
      expect(before.activeWorm?.[2]).toBe(site.z);
      expect(before.visibleWormIndices).toBeGreaterThan(0);
    }

    await click('goggles-drone');
    await tick(.2);
    await click('drone-launch');
    await tick(.2, 30);
    await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
    await click('drone-expand');
    await tick(.2);
    await expect(canvas).toHaveAttribute('data-drone-expanded', 'true');
    // Keep the actual drone camera position. Aim the lens at the centre of
    // the patch for two matched frames of terrain with and without organisms.
    const photograph = async (name: string) => {
      await page.evaluate(({ x, z }) => {
        const scene = window.walkerModel!.parent!;
        const basin = scene.getObjectByName('Basin coordinates')!;
        const { renderer } = window.walkerGait!;
        const { camera } = window.walkerDrone!;
        const target = camera.position.clone().set(x, .16, z);
        camera.lookAt(basin.localToWorld(target));
        renderer.render(scene, camera);
      }, site);
      await page.screenshot({ path: info.outputPath(name + '.jpg'), quality: 93 });
    };
    await photograph('drone-live-colony');
    const metrics = JSON.parse((await canvas.getAttribute('data-frame-metrics'))!) as FrameMetrics;
    expect(metrics.drawCalls).toBeGreaterThan(0);
    expect(metrics.drawCalls).toBeLessThanOrEqual(400);
    expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
    console.log('colony frame', id, viewport, metrics);

    await click('drone-harvest');
    await expect(page.locator('#collect-harvest')).toBeVisible();
    await click('collect-harvest');
    await expect(page.locator('.field-equipment')).toContainText(id === 'flower5' ? 'red vat' : 'black vat');
    await click('put-down');
    await tick(.2);
    const after = await visibleColony(page);
    expect(after.flowerCenters).toEqual(before.flowerCenters);
    expect(after.wormCenters).toEqual(before.wormCenters);
    expect(id === 'flower5' ? after.visibleSprigs : after.visibleWormIndices).toBe(0);
    await photograph('drone-harvested-stain');
    expect(shaderErrors).toEqual([]);
    expect(errors).toEqual([]);
  });
}
