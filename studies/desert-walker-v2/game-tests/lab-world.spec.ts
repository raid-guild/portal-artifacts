import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { sites } from '../src/chapter';
import { availableSites, canWalkPastLandmarks, landmarkClearance, type FieldLog } from '../src/discovery';
import { nextSurvey } from '../src/expedition';
import { labFloor } from '../src/lab-layout';
import { aimForStairs } from '../src/outside';
import { parseSave } from '../src/saves';
import { heightAt } from '../src/terrain';

test('the Watchtower paper reveals Lab 7 and the clear approach save preserves its lead', () => {
  const { journey } = parseSave(readFileSync('game-tests/fixtures/Walker-86-Lab.json', 'utf8'));
  const log = journey.fieldLog!;
  expect(availableSites(log)).toContain('lab');
  expect(log.waypoint).toBe('lab');
  expect(log.chapter?.papers).toContain('watchtower');
  expect(log.chapter?.surveyed).not.toContain('lab');
  expect(nextSurvey(log, journey.pose).target).toBe('lab');
  expect(journey.pose.z - sites.lab.z).toBeGreaterThan(sites.lab.radius);
  expect(landmarkClearance('lab')).toBeLessThan(sites.lab.radius);
  expect(journey.route.at(-1)).toEqual({ x: journey.pose.x, z: journey.pose.z });

  const uncharted: FieldLog = { seen: false, recovered: false, notes: '' };
  expect(availableSites(uncharted)).not.toContain('lab');
  expect(nextSurvey(uncharted, journey.pose).target).toBe('lab');
});

test('the Lab 7 recording and evidence flags survive export and restore', () => {
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-86-Lab.json', 'utf8'));
  const log = slot.journey.fieldLog!;
  log.labPhoto = log.labRecording = log.labShutdown = log.graftSeen = true;
  const restored = parseSave(JSON.stringify(slot)).journey.fieldLog!;
  expect(restored).toMatchObject({labPhoto:true, labRecording:true, labShutdown:true, graftSeen:true});
  expect(restored.samples).toEqual(log.samples);
});

test('Lab 7 has a traversable route into the lower hangar and back to the desert', () => {
  const lab = sites.lab;
  const route = [[0, 18], [0, 10], [0, -5], [6.6, -5], [6.6, -14], [5.6, -15]];
  for (let i = 1; i < route.length; i++) {
    const [fromX, fromZ] = route[i - 1];
    const [toX, toZ] = route[i];
    let x = fromX;
    let z = fromZ;
    const steps = Math.ceil(Math.hypot(toX - fromX, toZ - fromZ) / .1);
    for (let j = 1; j <= steps; j++) {
      const nextX = fromX + (toX - fromX) * j / steps;
      const nextZ = fromZ + (toZ - fromZ) * j / steps;
      expect(canWalkPastLandmarks(lab.x + nextX, lab.z + nextZ, lab.x + x, lab.z + z)).toBe(true);
      expect(canWalkPastLandmarks(lab.x + x, lab.z + z, lab.x + nextX, lab.z + nextZ)).toBe(true);
      x = nextX;
      z = nextZ;
    }
  }
  expect(labFloor(0, 18)).toBeUndefined();
  expect(labFloor(0, 10)).toBeCloseTo(2.6);
  expect(labFloor(5.6, -15)).toBeCloseTo(.12);
  expect(canWalkPastLandmarks(lab.x + 4, lab.z + 10.8)).toBe(false);
  expect(canWalkPastLandmarks(lab.x - 7.9, lab.z)).toBe(false);
  expect(canWalkPastLandmarks(lab.x, lab.z - 20)).toBe(false);
  expect(heightAt(lab.x, lab.z + 17)).toBe(heightAt(lab.x, lab.z - 20));
});

test('stairs guidance points back toward the hangar stairs', () => {
  const flag = Object.getOwnPropertyDescriptor(globalThis, '__GAME__');
  Reflect.set(globalThis, '__GAME__', true);
  try {
    const lab = sites.lab;
    const frame = {
      toBasin: (x: number, z: number) => ({x: lab.x + x, z: lab.z + z}),
      fromBasin: (x: number, z: number) => ({x: x - lab.x, z: z - lab.z}),
    };
    const inside = {x: 5.4, z: -15};
    const landing = {x: -.5, z: 26};
    const clear = (x: number, z: number, fromX = x, fromZ = z) =>
      canWalkPastLandmarks(lab.x + x, lab.z + z, lab.x + fromX, lab.z + fromZ);
    const step = aimForStairs(inside.x, inside.z, landing, [], undefined, frame, clear);
    expect(step).not.toEqual(landing);
    expect(step.z).toBeLessThan(-7);
    expect(step.z).toBeGreaterThan(inside.z);
  } finally {
    if (flag) Object.defineProperty(globalThis, '__GAME__', flag);
    else Reflect.deleteProperty(globalThis, '__GAME__');
  }
});

test('the lower hangar landing has a flat passage between the stair and Graft', () => {
  const lab = sites.lab;
  for (const z of [-12.2, -12.8, -13.4]) {
    for (let step = 0; step < 56; step++) {
      const x = 1 + step / 10;
      expect(labFloor(x, z)).toBeCloseTo(.12);
      expect(canWalkPastLandmarks(lab.x + x + .1, lab.z + z, lab.x + x, lab.z + z)).toBe(true);
      expect(canWalkPastLandmarks(lab.x + x, lab.z + z, lab.x + x + .1, lab.z + z)).toBe(true);
    }
  }
  expect(canWalkPastLandmarks(lab.x + 1, lab.z - 13.7, lab.x + 1, lab.z - 13.4)).toBe(false);
});
