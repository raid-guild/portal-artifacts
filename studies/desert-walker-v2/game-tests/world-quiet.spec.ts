import { expect, test } from '@playwright/test';
import { Group, Points, ShaderMaterial } from 'three';
import type { FieldLog } from '../src/discovery';
import { createBasinDrift, duskWeight, lampPulse, windColumn } from '../src/world-quiet';

test('wind columns fade to zero before each loop and always move with the wind', () => {
  const full = windColumn(17, 0);
  expect(full.opacity).toBe(1);
  expect(windColumn(18, 0).drift).toBeGreaterThan(full.drift);
  expect(windColumn(43, 0).opacity).toBe(0);
  expect(windColumn(43 - .001, 0).opacity).toBeLessThan(.00001);
  expect(windColumn(17 + 52 * 30, 0)).toEqual(full);
});

test('night lights fade at dawn and remain steady under reduced motion', () => {
  expect(duskWeight(15)).toBe(0);
  expect(duskWeight(23)).toBe(1);
  expect(duskWeight(5)).toBeGreaterThan(duskWeight(6));
  expect(lampPulse(3.5, true)).toBe(lampPulse(25, true));
  expect(lampPulse(3.5, false)).toBeLessThan(lampPulse(4, false));
});

test('basin drift keeps the particle buffer bounded and freezes visible positions for reduced motion', () => {
  const basin = new Group();
  const update = createBasinDrift(basin, () => 0);
  const points = basin.children[0] as Points;
  const log: FieldLog = { seen: false, recovered: false, notes: '' };
  const { geometry } = points;
  const attributes = geometry.getAttribute('position').array;
  update(-245, -102, 0, 13, 0, 0, 9, false, true, log);
  expect(geometry.drawRange.count).toBeGreaterThan(15);
  const frozen = attributes.slice();
  update(-245, -102, 0, 13, 0, 0, 55, false, true, log);
  expect(attributes).toEqual(frozen);
  const lowRange = 8 * 12 + 13 + 8;
  for (let i = 0; i < 64; i++) {
    update(-245 + i * 35, -102 - 3 * i, i * .01, 13, 0, .32, i * 12.28, true, false, log);
    expect(geometry.drawRange.count).toBeLessThanOrEqual(lowRange);
    expect(geometry.drawRange.count).toBeLessThanOrEqual(attributes.length / 3);
  }
  expect((points.material as ShaderMaterial).uniforms.wind.value).toBeGreaterThan(0);
});
