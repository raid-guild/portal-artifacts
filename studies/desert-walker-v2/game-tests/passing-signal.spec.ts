import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { Group, Mesh, Points, ShaderMaterial } from 'three';
import { createAutomaticWalker } from '../src/automatic-walker';
import { createPassingSignal, signalsOnPass } from '../src/passing-signal';
import { roamingPeriod, roamingPose } from '../src/roaming-route';

const seed = 47;
const save = JSON.parse(readFileSync('game-tests/fixtures/Walker-925-Signal.json', 'utf8')).journey;

test('a seeded pass dips twice and holds steady after returning to the same Walker', () => {
  const update = createPassingSignal();
  const when = save.fieldLog.journeySeconds + 9.05;
  const pass = roamingPose(when, seed).pass;
  expect(signalsOnPass(seed, pass)).toBe(true);
  expect(update(when, seed, pass, true, false)).toBe(1);
  expect(update(when, seed, pass, true, true)).toBe(1);
  expect(update(when + .8, seed, pass, true, true)).toBeCloseTo(.35);
  expect(update(when + 1.75, seed, pass, true, true)).toBe(1);
  expect(update(when + 2.8, seed, pass, true, true)).toBeCloseTo(.35);
  expect(update(when + 4, seed, pass, true, false)).toBe(1);
  expect(update(when + 8, seed, pass, true, true)).toBe(1);
  expect(update(when + 8.8, seed, pass, true, true)).toBe(1);

  const next = when + roamingPeriod;
  const nextPass = roamingPose(next, seed).pass;
  expect(signalsOnPass(seed, nextPass)).toBe(false);
  expect(update(next, seed, nextPass, true, true)).toBe(1);
  expect(update(next + .8, seed, nextPass, true, true)).toBe(1);
});

test('the two existing headlight effects react only during a clear night approach', () => {
  const basin = new Group();
  const roamer = createAutomaticWalker(basin);
  const lamp = basin.getObjectByName('Automatic Walker headlamp glow') as Points;
  const beam = basin.getObjectByName('Automatic Walker beams through windblown grit') as Mesh;
  const brightness = () => (lamp.material as ShaderMaterial).uniforms.light.value as number;
  const beamOpacity = () => (beam.material as ShaderMaterial).uniforms.strength.value as number;
  const { pose, hour } = save;
  const when = save.fieldLog.journeySeconds + 9.05;
  roamer.update(when, seed, pose, .23, false, undefined, hour);
  roamer.update(when + .8, seed, pose, .23, false, undefined, hour);
  expect(brightness()).toBeGreaterThan(.8);
  roamer.update(when + 1, seed, pose, 0, false, undefined, 14);
  expect(lamp.parent!.visible).toBe(false);
  roamer.update(when + 1.1, seed, pose, 0, true, undefined, hour);
  roamer.update(when + 1.9, seed, pose, 0, true, undefined, hour);
  expect(brightness()).toBeCloseTo(1);
  roamer.update(when + 2, seed, pose, 0, false, undefined, hour, false);
  roamer.update(when + 2.8, seed, pose, 0, false, undefined, hour, false);
  expect(brightness()).toBeCloseTo(1);

  roamer.update(when + 3, seed, pose, 0, false, undefined, hour);
  expect(brightness()).toBeCloseTo(1);
  const clearBeam = beamOpacity();
  expect(clearBeam).toBeGreaterThan(0);
  roamer.update(when + 3.8, seed, pose, 0, false, undefined, hour);
  expect(brightness()).toBeCloseTo(.35);
  expect(beamOpacity()).toBeLessThan(clearBeam);
  roamer.update(when + 4, seed, pose, 0, false, undefined, hour, false);
  expect(brightness()).toBeCloseTo(1);
  roamer.update(when + 4.5, seed, pose, 0, false, undefined, hour);
  expect(brightness()).toBeCloseTo(1);
});
