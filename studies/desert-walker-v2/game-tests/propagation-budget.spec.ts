import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { load } from './field-trial';
import { parseSave } from '../src/saves';
import { armPropagation, cultureTrailSteps, plantContact } from '../src/culture';
import type { FrameMetrics } from '../src/measure';

test('six nearby Propagation batches and a long trail stay within the scene budget', async ({page},info)=>{
  const slot = parseSave(await readFile('game-tests/fixtures/Walker-8-Propagation.json','utf8'));
  const log = slot.journey.fieldLog!;
  expect(armPropagation(log)).toBe(true);
  for (let i = 0; i < cultureTrailSteps; i++) {
    expect(plantContact(log, {
      worldX: i < 144 ? -39 - (i % 24) * .65 : -63 - Math.floor((i - 144) / 2) * 1.16,
      worldZ: i < 144 ? 18 + Math.floor(i / 24) * .9 : 19 + (i % 2) * 2,
      yaw: 0,
      at: 3,
    })).toBe(true);
  }
  const {canvas,tick,errors}=await load(page,'dense-growth',slot);
  await tick(.5);
  expect(await page.evaluate(()=>{
    let visible=0;
    window.walkerModel!.parent!.traverseVisible(o=>{if(o.name.includes('tread seedlings')) visible++;});
    return visible;
  })).toBe(6);
  expect(await page.evaluate(() => window.walkerModel!.parent!.getObjectByName('Propagation · distant carpet')?.visible)).toBe(true);
  const metrics:FrameMetrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  console.log('Six batches',metrics);
  expect(metrics.drawCalls).toBeGreaterThan(0);
  expect(metrics.drawCalls).toBeLessThanOrEqual(400);
  expect(metrics.triangles).toBeLessThanOrEqual(690_000);
  expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
  await page.screenshot({path:info.outputPath('six-batches.jpg'),quality:94,timeout:45000});
  expect(errors).toEqual([]);
});
