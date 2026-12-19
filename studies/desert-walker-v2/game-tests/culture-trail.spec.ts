import { test, expect } from '@playwright/test';
import { Group, Mesh } from 'three';
import { createCultureTrail } from '../src/culture-trail';
import type { FieldLog } from '../src/discovery';
import { sites } from '../src/chapter';
import { armPropagation, cultureTrailSteps, type Culture } from '../src/culture';

function trial() {
  const culture: Culture = { flower: true, worm: true, shoot: true };
  const log: FieldLog = {
    seen: true, recovered: true, notes: '', journeySeconds: 10,
    samples: ['flower', 'worm'],
    chapter: {
      culture, harvester: true, visited: [], papers: [], surveyed: [],
      harvests: { ridge: { at: 1, count: 1 }, hollow: { at: 1, count: 1 } },
    },
  };
  const parent = new Group();
  const growth = createCultureTrail(parent, log);
  expect(armPropagation(log)).toBe(true);
  const mesh = () => parent.children[0] as Mesh;
  return { culture, log, growth, mesh, parent };
}

const positions = (mesh: Mesh) =>
  mesh.geometry.attributes.position.array.slice(0, mesh.geometry.drawRange.count * 3);

test('propagation avoids existing sites and sprouts in both lanes after the Walker passes', () => {
  const { culture, log, growth, mesh } = trial();
  for (const site of Object.values(sites)) {
    growth.stamp({ worldX: site.x, worldZ: site.z, yaw: 0 });
  }
  expect(culture.trail).toBeUndefined();
  expect(culture.pairsUsed).toBeUndefined();
  expect(culture.armed).toBe(true);
  for (const worldZ of [17, 23]) growth.stamp({ worldX: -50, worldZ, yaw: 0 });
  growth.stamp({ worldX: -50, worldZ: 23, yaw: 0 });
  expect(culture.trail).toHaveLength(2);
  expect(culture.pairsUsed).toBe(1);
  expect(culture.remaining).toBe(22);
  growth.update(-50, 20);
  expect(mesh().visible).toBe(false);
  log.journeySeconds = 11.8;
  growth.update(-50, 20);
  expect(mesh().visible).toBe(true);
  expect(mesh().geometry.drawRange.count).toBeGreaterThan(1000);
  const younger = positions(mesh());
  log.journeySeconds = 13.5;
  growth.update(-50, 20);
  const mature = positions(mesh());
  expect(mature).not.toEqual(younger);
  expect(mature.some((z, i) => i % 3 === 2 && z < 17)).toBe(true);
  expect(mature.some((z, i) => i % 3 === 2 && z > 23)).toBe(true);
  expect(mesh().frustumCulled).toBe(true);
});

test('the carpet survives reload and a charge stops after 24 eligible footsteps', () => {
  const { culture, log, growth, mesh } = trial();
  for (let i = 0; i < 140; i++) {
    growth.stamp({ worldX: -50 - i, worldZ: 20, yaw: 0 });
    log.journeySeconds = 11 + i;
    growth.update(-50, 20);
  }
  expect(culture.trail).toHaveLength(cultureTrailSteps);
  expect(culture.trail!.at(-1)?.worldX).toBe(-50 - cultureTrailSteps + 1);
  const parent = new Group();
  const restored = JSON.parse(JSON.stringify(log)) as FieldLog;
  createCultureTrail(parent, restored).update(-50, 20);
  const copy = parent.children[0] as Mesh;
  expect(copy.visible).toBe(true);
  expect(positions(copy)).toEqual(positions(mesh()));
  expect(restored.chapter?.culture?.trail).toEqual(culture.trail);
});

test('reduced motion shows mature plants immediately', () => {
  const { growth, mesh } = trial();
  growth.stamp({ worldX: -50, worldZ: 20, yaw: 0 });
  growth.update(-50, 20, true);
  expect(mesh().visible).toBe(true);
});

test('refilling and calibrating again keeps the original trail after travelling away and back', () => {
  const { culture, log, growth, mesh, parent } = trial();
  const stamp = (worldX: number) => growth.stamp({ worldX, worldZ: 20, yaw: 0 });
  for (let i = 0; i < cultureTrailSteps; i++) stamp(-50 - i);
  growth.update(-50, 20, true);
  const original = positions(mesh());
  growth.update(-1000, 20, true);
  expect(parent.children).toHaveLength(0);
  expect(culture.trail).toHaveLength(cultureTrailSteps);

  log.chapter!.harvests!.ridge!.count++;
  log.chapter!.harvests!.hollow!.count++;
  expect(armPropagation(log)).toBe(true);
  expect(culture.pairsUsed).toBe(1);
  stamp(-50);
  expect(culture.pairsUsed).toBe(1);
  stamp(-1000);
  growth.update(-1000, 20, true);
  expect(mesh().visible).toBe(true);
  expect(culture.pairsUsed).toBe(2);
  expect(culture.trail).toHaveLength(cultureTrailSteps + 1);
  growth.update(-50, 20, true);
  expect(parent.children).toHaveLength(1);
  expect(positions(mesh())).toEqual(original);
});

test('legacy tracks survive import and an uncharged trial cannot spend vat contents', () => {
  const { culture, growth, log, mesh } = trial();
  delete culture.armed;
  culture.trial = true;
  culture.trail = [{ worldX: -50, worldZ: 20, yaw: 0, at: 2 }];
  growth.stamp({ worldX: -55, worldZ: 20, yaw: 0 });
  growth.update(-50, 20);
  expect(mesh().visible).toBe(true);
  expect(culture.trail).toHaveLength(1);
  expect(log.chapter?.culture?.pairsUsed).toBeUndefined();
});

test('nearby carpet batches stay bounded when several charges were planted in one area', () => {
  const { culture, log, growth, parent } = trial();
  const charges = 7;
  log.chapter!.harvests!.ridge!.count = charges;
  log.chapter!.harvests!.hollow!.count = charges;
  for (let charge = 0; charge < charges; charge++) {
    if (charge > 0) expect(armPropagation(log)).toBe(true);
    for (let step = 0; step < cultureTrailSteps; step++) {
      const index = charge * cultureTrailSteps + step;
      growth.stamp({ worldX: -45 - index * .44, worldZ: 20, yaw: 0 });
    }
  }
  expect(culture.trail).toHaveLength(charges * cultureTrailSteps);
  growth.update(-80, 20, true);
  expect(parent.children).toHaveLength(6);
  expect(parent.children.every(mesh => mesh.visible)).toBe(true);
});
