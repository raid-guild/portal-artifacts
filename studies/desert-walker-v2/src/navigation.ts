import { MathUtils } from 'three';
import { avoidLandmarks, avoidWreck } from './discovery';

export type DrivePose = { x: number; z: number; yaw: number };

// Curvature in inverse assembly metres. The cruise yaw rate is about 2.5 degrees per second.
const maxCurvature = .20;
const steeringTime = .48;

function advance(pose: DrivePose, distance: number, steer: number): DrivePose {
  const yaw = pose.yaw + maxCurvature * steer * distance;
  const heading = (pose.yaw + yaw) * .5;
  const next = {
    x: pose.x - distance * Math.cos(heading),
    z: pose.z + distance * Math.sin(heading),
    yaw,
  };
  return typeof __GAME__ !== 'undefined' && __GAME__ ? avoidLandmarks(pose, avoidWreck(pose, next)) : next;
}

export function toBasin(x: number, z: number, pose: DrivePose): DrivePose {
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  return { x: pose.x + x * c + z * s, z: pose.z - x * s + z * c, yaw: pose.yaw };
}

export function createNavigation(firstLift: number, beat: number, reachTime: number, cruiseDistance: (time: number) => number) {
  let origin: DrivePose = { x: 0, z: 0, yaw: 0 };
  let pose = origin;
  let steer = 0;
  let time = 0;
  let nextSlot = 0;
  const targets: DrivePose[] = [];

  function reset(start = { x: 0, z: 0, yaw: 0 }) {
    origin = start;
    pose = start;
    steer = 0;
    time = 0;
    nextSlot = 0;
    targets.length = 0;
  }

  function sample(seconds: number, finalSlot: number, command: number, distanceAt: (time: number) => number) {
    if (seconds < time) reset(origin);
    const targetSteer = MathUtils.clamp(command, -1, 1);
    let distance = distanceAt(time);

    function travelTo(end: number) {
      // Bound integration steps so even a slow display does not turn the Walker
      // faster than the simulation allows. Straight samples need only one step.
      while (time < end) {
        const straight = Math.abs(steer) < 1e-9 && targetSteer === 0;
        const next = straight ? end : Math.min(end, time + 1 / 30);
        const nextDistance = distanceAt(next);
        const nextSteer = straight ? 0 : MathUtils.damp(steer, targetSteer, 1 / steeringTime, next - time);
        pose = advance(pose, nextDistance - distance, (steer + nextSteer) / 2);
        distance = nextDistance;
        steer = nextSteer;
        time = next;
      }
    }

    while (nextSlot <= finalSlot) {
      const lift = firstLift + nextSlot * beat;
      if (lift > seconds) break;
      travelTo(lift);
      // Fix the landing pose at the moment this foot lifts. Steering while it
      // swings changes the chassis course without dragging the support feet.
      const ahead = cruiseDistance(lift + reachTime) - cruiseDistance(lift);
      // Subdivide the predicted arc to match the integrated course.
      let predicted = pose;
      for (let step = 0; step < 6; step++) predicted = advance(predicted, ahead / 6, steer);
      targets[nextSlot % 8] = predicted;
      nextSlot++;
    }
    travelTo(seconds);
    return { pose, steer };
  }

  return {
    begin: () => reset(pose),
    reset,
    holdCourse: () => { steer = 0; },
    sample,
    landing: (slot: number) => slot < 0 ? origin : targets[slot % 8]!,
  };
}
