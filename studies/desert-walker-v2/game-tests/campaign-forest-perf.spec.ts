import { expect, test } from '@playwright/test';
import { BufferAttribute, Camera, Group, InstancedMesh, Mesh, Vector3 } from 'three';
import { createCampaignForest } from '../src/campaign-forest';
import type { FieldLog } from '../src/discovery';

function forestTest() {
  const parent = new Group();
  const log = {
    recovered: false, seen: false, notes: '', journeySeconds: 100,
    chapter: { culture: { gardenerFrom: 0, trail: [{ worldX: 0, worldZ: 0, yaw: .2, at: 0 }] } },
  } as FieldLog;
  let queries = 0, terrainRevision = 0;
  const forest = createCampaignForest(parent, log, {
    sample: (x, z) => { queries++; return .01 * (x - z); },
    revision: () => terrainRevision,
  });
  const camera = new Camera();
  const sun = new Vector3(1, 1, 1);
  const update = (viewX: number, walkerX = 0, low = true) => {
    camera.position.set(viewX, 4, 0);
    forest.update(walkerX, 0, camera, sun, 0, 0, 100, low, true);
  };
  const soil = (parent.getObjectByName('Gardener meadow floor') as Mesh).geometry;
  const position = soil.getAttribute('position') as BufferAttribute;
  return { log, parent, update, soil, position, queries: () => queries, changeTerrain: () => terrainRevision++ };
}

test('a mature grove avoids geometry uploads when moving within the same detail band', () => {
  const { parent, update, soil, position, queries, changeTerrain } = forestTest();
  update(0);
  expect(soil.drawRange.count).toBe(540);
  expect(position.updateRanges).toEqual([{ start: 0, count: 1620 }]);
  expect(queries()).toBeLessThan(250);
  const grass = parent.getObjectByName('Forest grasses · distant') as InstancedMesh;
  expect(grass.count).toBeGreaterThan(0);
  expect(grass.instanceMatrix.updateRanges).toEqual([{ start: 0, count: grass.count * 16 }]);
  expect(grass.instanceColor?.updateRanges).toEqual([{ start: 0, count: grass.count * 3 }]);
  const sampleCount = queries();
  const matrixVersion = grass.instanceMatrix.version;
  const soilVersion = position.version;

  update(3);
  expect(queries() - sampleCount).toBeLessThanOrEqual(5); // camera height and visible wildlife
  expect(position.version).toBe(soilVersion);
  expect(grass.instanceMatrix.version).toBe(matrixVersion);

  changeTerrain();
  update(3);
  expect(position.version).toBe(soilVersion + 1);
  expect(grass.instanceMatrix.version).toBe(matrixVersion + 1);
});

test('the forest keeps the Walker vicinity in a remote view and rebuilds when returning', () => {
  const { parent, update, soil, position } = forestTest();
  update(0);
  const initial = position.array.slice(0, soil.drawRange.count * 3);
  update(100);
  expect(soil.drawRange.count).toBe(540);
  update(100, 100);
  expect(soil.drawRange.count).toBe(0);
  update(0, 100, false);
  expect(soil.drawRange.count).toBe(540);
  expect(position.array.slice(0, soil.drawRange.count * 3)).toEqual(initial);
  expect((parent.getObjectByName('Forest grasses') as InstancedMesh).count).toBeGreaterThan(0);
});

test('the last growth update reaches the mature scale even after a clock jump', () => {
  const { log, update, soil, position } = forestTest();
  log.journeySeconds = 6;
  update(0);
  const immature = position.array.slice(0, soil.drawRange.count * 3);
  log.journeySeconds = 100;
  update(0);
  expect(position.array.slice(0, soil.drawRange.count * 3)).not.toEqual(immature);
});
