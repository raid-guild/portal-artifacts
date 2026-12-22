import { test, expect } from '@playwright/test';
import { sites } from '../src/chapter';
import { canWalkPastLandmarks } from '../src/discovery';
import { markPumpKnock, pumpNeedleTwitch } from '../src/pump-layout';

for (const site of ['pump', 'archive'] as const) {
  test(site + ' allows a return walk through the door and blocks the walls and furniture', () => {
    const { x, z } = sites[site];
    const path = site === 'pump'
      ? [[-.8, 4], [-.8, 3.2], [-.25, 1.6], [.05, .3], [.05, -2.9]]
      : [[-.9, 4], [-.9, 1.04], [-.9, 0], [.55, -1], [.55, -2.45]];
    const solid = site === 'pump' ? [[-2, 0], [4, -1], [0, -5.42], [4.92, 3.86]]
      : [[-2, -2.4], [3.45, -1], [0, -3.5], [.82, 2.18]];
    const walk = [...path, ...path.slice().reverse()];
    for (let i = 1; i < walk.length; ++i) {
      const [a, b] = walk[i - 1], [c, d] = walk[i];
      for (let step = 0; step <= 24; step++) {
        const u = a + (c - a) * step / 24, v = b + (d - b) * step / 24;
        expect(canWalkPastLandmarks(x + u, z + v), 'passage at ' + [u,v]).toBe(true);
      }
    }
    for (const [u,v] of solid) expect(canWalkPastLandmarks(x + u, z + v)).toBe(false);
  });
}

test('the pressure needle responds to both beats of a knock and settles', () => {
  markPumpKnock(15);
  expect(Math.abs(pumpNeedleTwitch(15.035))).toBeGreaterThan(.05);
  expect(Math.abs(pumpNeedleTwitch(15.405))).toBeGreaterThan(.03);
  expect(Math.abs(pumpNeedleTwitch(16.1))).toBeLessThan(.001);
});
