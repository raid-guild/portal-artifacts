import { approachGap, departureClearance, departureSteer, restrictShoreDrive } from './shore';

type Pose = { x: number; z: number; yaw: number };

export function createGraftShoreAssist() {
  let leaving = false;
  return {
    turn(pose: Pose, steer: number, manual: boolean) {
      if (manual || !leaving) return steer;
      return departureSteer(pose);
    },
    constrain(start: Pose, next: Pose) {
      const { x, z } = next;
      restrictShoreDrive(start, next);
      if (next.x !== x || next.z !== z) leaving = true;
      if (leaving && approachGap(next.x, next.z) > departureClearance) leaving = false;
    },
    reset() { leaving = false; },
    get leaving() { return leaving; },
  };
}
