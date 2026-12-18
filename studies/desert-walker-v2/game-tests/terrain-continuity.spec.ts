import { expect, test } from '@playwright/test';
import { landmarkIds, sites, wellIds } from '../src/chapter';
import { heightAt } from '../src/terrain';

const gameFlag = Object.getOwnPropertyDescriptor(globalThis, '__GAME__');
test.beforeEach(() => { Reflect.set(globalThis, '__GAME__', true); });
test.afterEach(() => {
  if (gameFlag) Object.defineProperty(globalThis, '__GAME__', gameFlag);
  else Reflect.deleteProperty(globalThis, '__GAME__');
});

test('the first far dune rises continuously across the old cutoff', () => {
  for (const z of [-179, -148, 106, 121]) {
    const offset = 1.6 * Math.sin(z * .17) + .65 * Math.sin(z * .39);
    const seam = offset - 374;
    const heights = [heightAt(seam + .01, z), heightAt(seam - .01, z)];
    expect(Math.abs(heights[1] - heights[0]), `height jump at z=${z}`).toBeLessThan(.02);
  }
  // The dune still reaches the side of the seam that was previously clipped.
  const z = -179;
  const offset = 1.6 * Math.sin(z * .17) + .65 * Math.sin(z * .39);
  expect(heightAt(offset - 373, z)).toBeGreaterThan(3);
});

test('the White ridge, wells, yards and lake retain flat centers and gradual banks', () => {
  const pads = [
    ...wellIds.map(id => ({ id, inner: 9, outer: 37 })),
    ...landmarkIds.map(id => ({ id, inner: 12, outer: 42 })),
    { id: 'oasis' as const, inner: 35, outer: 64 },
  ];
  const step = .1;
  for (const { id, inner, outer } of pads) {
    const { x, z } = sites[id];
    let maximumGrade = 0;
    for (let direction = 0; direction < 32; direction++) {
      const angle = direction * Math.PI / 16;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      expect(heightAt(x + (inner - .01) * dx, z + (inner - .01) * dz)).toBe(0);
      for (let radius = inner; radius <= outer; radius += .5) {
        const px = x + radius * dx;
        const pz = z + radius * dz;
        const gx = (heightAt(px + step, pz) - heightAt(px - step, pz)) / (2 * step);
        const gz = (heightAt(px, pz + step) - heightAt(px, pz - step)) / (2 * step);
        maximumGrade = Math.max(maximumGrade, Math.hypot(gx, gz));
      }
    }
    expect(maximumGrade, `maximum grade at ${sites[id].name}`).toBeLessThan(id === 'ridge' ? .42 : .6);
  }
});
