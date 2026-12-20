import { test, expect } from '@playwright/test';
import { Group, Mesh } from 'three';
import { createCultureTrail } from '../src/culture-trail';
import type { FieldLog } from '../src/discovery';
import { sites } from '../src/chapter';
import { armPropagation, cultureBatchSteps, cultureTrailSteps, maxCultureContacts, stopPropagation, type Culture } from '../src/culture';

function trial(surface?: { sample(x: number, z: number): number; revision(): number }) {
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
  const growth = createCultureTrail(parent, log, surface);
  expect(armPropagation(log)).toBe(true);
  const mesh = () => parent.children.find(child => child.name.includes('tread seedlings')) as Mesh;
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
  expect(culture.remaining).toBe(cultureTrailSteps - 2);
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

test('the carpet survives reload and one load pair covers 480 eligible contacts', () => {
  const { culture, log, growth, mesh } = trial();
  for (let i = 0; i < cultureTrailSteps + 5; i++) growth.stamp({ worldX: 40 + i, worldZ: 20, yaw: 0 });
  log.journeySeconds = 20;
  growth.update(40, 20);
  expect(culture.trail).toHaveLength(cultureTrailSteps);
  expect(culture.trail!.at(-1)?.worldX).toBe(40 + cultureTrailSteps - 1);
  const parent = new Group();
  const restored = JSON.parse(JSON.stringify(log)) as FieldLog;
  createCultureTrail(parent, restored).update(40, 20);
  const copy = parent.children.find(child => child.name.includes('tread seedlings')) as Mesh;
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

test('refilling resumes propagation and preserves the original trail after travelling away and back', () => {
  const { culture, log, growth, mesh, parent } = trial();
  const stamp = (worldX: number) => growth.stamp({ worldX, worldZ: 20, yaw: 0 });
  for (let i = 0; i < cultureTrailSteps; i++) stamp(40 + i);
  growth.update(40, 20, true);
  const original = positions(mesh());
  growth.update(1000, 20, true);
  expect(parent.children).toHaveLength(1);
  expect(parent.children[0].name).toContain('distant carpet');
  expect(culture.trail).toHaveLength(cultureTrailSteps);

  log.chapter!.harvests!.ridge!.count++;
  log.chapter!.harvests!.hollow!.count++;
  expect(culture.pairsUsed).toBe(1);
  stamp(40);
  expect(culture.pairsUsed).toBe(1);
  stamp(1000);
  growth.update(1000, 20, true);
  expect(mesh().visible).toBe(true);
  expect(culture.pairsUsed).toBe(2);
  expect(culture.trail).toHaveLength(cultureTrailSteps + 1);
  growth.update(40, 20, true);
  expect(positions(mesh())).toEqual(original);
});

test('a stopped circuit keeps its remaining charge and renders earlier contacts', () => {
  const { culture, growth, log, mesh } = trial();
  growth.stamp({ worldX: -50, worldZ: 20, yaw: 0 });
  expect(stopPropagation(log)).toBe(true);
  growth.stamp({ worldX: -55, worldZ: 20, yaw: 0 });
  growth.update(-50, 20);
  growth.update(-50, 20, true);
  expect(mesh().visible).toBe(true);
  expect(culture.trail).toHaveLength(1);
  expect(culture.remaining).toBe(cultureTrailSteps - 1);
});

test('detailed blades stay within six batches and the rest of the trail uses one mesh', () => {
  const { culture, log, growth, parent } = trial();
  for (let step = 0; step < cultureTrailSteps; step++) {
    growth.stamp({ worldX: 40 + step % 24 * .52, worldZ: 20 + Math.floor(step / 24) * 1.2, yaw: 0 });
  }
  expect(culture.trail).toHaveLength(cultureTrailSteps);
  growth.update(46, 23, true);
  expect(parent.children.filter(mesh => mesh.name.includes('tread seedlings'))).toHaveLength(6);
  expect(parent.children.filter(mesh => mesh.name.includes('distant carpet'))).toHaveLength(1);
  expect(parent.children.every(mesh => mesh.visible)).toBe(true);
  expect(log.chapter!.culture!.pairsUsed).toBe(1);
});

test('the distant carpet follows visible terrain and replaces discarded contacts', () => {
  let revision = 0;
  const { culture, log, growth, parent } = trial({ sample: () => revision, revision: () => revision });
  log.chapter!.harvests!.ridge!.count = 5;
  log.chapter!.harvests!.hollow!.count = 5;
  const stamp = (step: number) => growth.stamp({ worldX: 40 + step * .26, worldZ: 20, yaw: 0 });
  for (let step = 0; step < maxCultureContacts; step++) stamp(step);
  growth.update(1000, 20, true);
  const distant = parent.children[0] as Mesh;
  expect(distant.name).toContain('distant carpet');
  expect(distant.geometry.index!.getX(0)).toBe(0);
  expect(distant.geometry.attributes.position.getX(0)).toBe(40);
  expect(distant.geometry.attributes.position.getY(0)).toBeCloseTo(.075);

  revision = 1;
  growth.update(1000, 20, true);
  expect(distant.geometry.attributes.position.getY(0)).toBeCloseTo(1.075);
  stamp(maxCultureContacts);
  growth.update(1000, 20, true);
  expect(culture.discardedSteps).toBe(cultureBatchSteps);
  const rolled = parent.children[0] as Mesh;
  expect(rolled).not.toBe(distant);
  expect(rolled.geometry.attributes.position.getX(0)).toBeCloseTo(40 + cultureBatchSteps * .26);
});
