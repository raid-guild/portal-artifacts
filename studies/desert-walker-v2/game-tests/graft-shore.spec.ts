import { expect, test } from '@playwright/test';
import { createGraftShoreAssist } from '../src/graft-shore';
import { approachGap, oasisX, oasisZ, parkClearance, shorePoint } from '../src/shore';

for (const angle of [-2.0, -.4, .24, 1.72]) {
  test('Graft can leave the shore after approaching at angle ' + angle, () => {
    const shore = createGraftShoreAssist();
    const start = shorePoint(angle, parkClearance + 2);
    let pose = { x: oasisX + start.x, z: oasisZ + start.z, yaw: -angle };
    let minimumGap = Infinity;
    let blocked = false;
    for (let frame = 0; frame < 600; frame++) {
      const yaw = pose.yaw + shore.turn(pose, 0, false) * (1.18 / 60);
      const heading = (yaw + pose.yaw) * .5;
      const next = { x: pose.x - Math.cos(heading) * .055, z: pose.z + Math.sin(heading) * .055, yaw };
      shore.constrain(pose, next);
      if (shore.leaving) {
        blocked = true;
        expect(shore.turn(pose, -.42, true)).toBe(-.42);
      }
      minimumGap = Math.min(minimumGap, approachGap(next.x, next.z));
      pose = next;
    }
    expect(blocked).toBe(true);
    expect(minimumGap).toBeGreaterThanOrEqual(0);
    expect(shore.leaving).toBe(false);
    expect(approachGap(pose.x, pose.z)).toBeGreaterThan(6);
  });
}
