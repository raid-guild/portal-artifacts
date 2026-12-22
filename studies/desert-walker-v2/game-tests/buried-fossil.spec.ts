import { expect, test } from '@playwright/test';
import { Group, Mesh, Vector3 } from 'three';
import { createBuriedFossil } from '../src/buried-fossil';
import { avoidLandmarks, canWalkPastLandmarks } from '../src/discovery';
import { fossilPoint, fossilSite } from '../src/fossil-layout';

test('the buried giant draws two terrain-level batches only when nearby', () => {
  const basin = new Group();
  const update = createBuriedFossil(basin);
  const fossil = basin.getObjectByName('The buried giant')!;
  update({ x: 0, z: 0 }, 0);
  expect(fossil.visible).toBe(false);
  update({ x: -840, z: -312 }, 0);
  expect(fossil.visible).toBe(true);
  expect(fossil.children).toHaveLength(2);
  const bones = fossil.children[0] as Mesh;
  bones.geometry.computeBoundingBox();
  const { x, y, z } = bones.geometry.boundingBox!.getSize(new Vector3());
  expect(x).toBeGreaterThan(47);
  expect(y).toBeGreaterThan(5);
  expect(z).toBeGreaterThan(12);
  expect(bones.geometry.getAttribute('position').count / 3).toBeLessThan(15_000);
  update({ x: fossilSite.x + 175, z: fossilSite.z }, .85);
  expect(fossil.visible).toBe(false);
});

test('the skull is solid and approaching its exposed side leaves a safe route away', () => {
  const skull = fossilPoint(18, .15);
  expect(canWalkPastLandmarks(skull.x, skull.z)).toBe(false);
  const stepAway = fossilPoint(18, .75);
  expect(canWalkPastLandmarks(stepAway.x, stepAway.z, skull.x, skull.z)).toBe(true);
  const open = fossilPoint(18, 60);
  expect(canWalkPastLandmarks(open.x, open.z)).toBe(true);
  const across = fossilPoint(18, -70);
  const reached = avoidLandmarks(open, { ...across });
  expect(Math.hypot(reached.x - skull.x, reached.z - skull.z)).toBeGreaterThanOrEqual(7.999);
  expect(reached).not.toEqual(across);
  expect(avoidLandmarks(reached, { ...open })).toEqual(open);
});
