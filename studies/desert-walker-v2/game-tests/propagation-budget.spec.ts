import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { load } from './field-trial';
import { parseSave } from '../src/saves';
import type { FrameMetrics } from '../src/measure';

test('six nearby Propagation batches stay within the scene budget', async ({page},info)=>{
  const slot = parseSave(await readFile('game-tests/fixtures/Walker-8-Propagation.json','utf8'));
  const chapter = slot.journey.fieldLog!.chapter!;
  chapter.harvests = {ridge:{count:6,at:1}, hollow:{count:6,at:2}};
  chapter.culture!.pairsUsed = 6;
  chapter.culture!.trail = Array.from({length:144},(_,i)=>({
    worldX:-61 - (i % 24) * 1.3, worldZ:15 + Math.floor(i/24)*2, yaw:0, at:3,
  }));
  const {canvas,tick,errors}=await load(page,'dense-growth',slot);
  await tick(.5);
  expect(await page.evaluate(()=>{
    let visible=0;
    window.walkerModel!.parent!.traverseVisible(o=>{if(o.name.includes('tread seedlings')) visible++;});
    return visible;
  })).toBe(6);
  const metrics:FrameMetrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  console.log('Six batches',metrics);
  expect(metrics.drawCalls).toBeGreaterThan(0);
  expect(metrics.drawCalls).toBeLessThanOrEqual(400);
  expect(metrics.triangles).toBeLessThanOrEqual(690_000);
  expect(metrics.estimatedSceneTextureBytes).toBeLessThanOrEqual(34_000_000);
  await page.screenshot({path:info.outputPath('six-batches.jpg'),quality:94});
  expect(errors).toEqual([]);
});
