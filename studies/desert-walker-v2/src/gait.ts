import { MathUtils } from 'three';
import { createNavigation, toBasin, type DrivePose } from './navigation';

export type Contact = {
  id: number; name: string; age: number;
  x: number; y: number; z: number;
  worldX: number; worldZ: number; yaw: number;
};

export type LegSwing = Pick<Contact, 'id' | 'name' | 'z' | 'age'> & { recovery: boolean };

export type GaitState = {
  distance: number;
  pose: DrivePose;
  steer: number;
  phase: number;
  contacts: Contact[];
  landings: Contact[];
  throttle: number;
  grade: number;
  elevation: number;
  swing: LegSwing | undefined;
  moving: boolean;
  parked: boolean;
};

type FootPlacement = DrivePose & {
  lift: number;
  tilt: number;
};

type FootRest = { name: string; x: number; z: number };

const preparation = .8;
const beat = 1.2;
const swingSeconds = .88;
const cycle = 4 * beat;
export const pace = 1.04 / cycle;
const acceleration = 1.05;
const braking = .72;
const recoveryBeat = .96;
const recoverySwing = .70;
const rise = .61;
const crouch = .48;

// Foot placements are in the terrain frame. Distance is the body's travel toward −X.
function driveDistance(time: number) {
  const driveTime = Math.max(0, time - preparation);
  if (driveTime >= acceleration) return pace * (driveTime - acceleration / 2);
  return pace * driveTime ** 2 / (acceleration * 2);
}

function baseSpeed(time: number) {
  return pace * MathUtils.clamp((time - preparation) / acceleration, 0, 1);
}

function swing(from: DrivePose, to: DrivePose, fraction: number, height: number): FootPlacement {
  const progress = MathUtils.clamp(fraction, 0, 1);
  const reach = MathUtils.smootherstep(progress, .08, .95);
  const lift = MathUtils.smoothstep(progress, 0, .32)
    * (1 - MathUtils.smoothstep(progress, .49, 1));
  return {
    x: MathUtils.lerp(from.x, to.x, reach),
    z: MathUtils.lerp(from.z, to.z, reach),
    yaw: MathUtils.lerp(from.yaw, to.yaw, reach),
    lift: height * lift,
    tilt: .19 * Math.sin(progress * 2 * Math.PI) * lift,
  };
}

function planted(anchor: DrivePose): FootPlacement {
  return { ...anchor, lift: 0, tilt: 0 };
}

export function createGait(feet: readonly FootRest[], trackLandings = false, movingObstacle?: Parameters<typeof createNavigation>[4]) {
  const order = ['Leg_Rear_Starboard', 'Leg_Front_Starboard', 'Leg_Rear_Port', 'Leg_Front_Port']
    .map((name) => {
      const foot = feet.find((item) => item.name === name);
      if (!foot) throw new Error('Walker gait is missing ' + name);
      return foot;
    });

  const navigation = createNavigation(preparation, beat, swingSeconds + (cycle - swingSeconds) * .48, driveDistance, movingObstacle);

  function lastLanding(foot: FootRest, slot: number) {
    return toBasin(foot.x, foot.z, navigation.landing(slot));
  }

  let lastSample = -1;

  function sample(seconds: number, stopAt: number, command = 0) {
    const time = Math.max(0, seconds);
    const stop = Math.max(0, stopAt);
    const willStop = Number.isFinite(stop);
    const abortPreparation = stop <= preparation;
    // Copy the normal gait through the entire released swing. Recovery starts
    // only after the drive brakes and the sole is on the ground again.
    const finalSlot = Math.ceil((stop - preparation) / beat) - 1;
    const brakeEnd = stop + braking;
    const recoveryStart = Math.max(brakeEnd, preparation + finalSlot * beat + swingSeconds + .15);
    const recoveryEnd = recoveryStart + 3 * recoveryBeat + recoverySwing;
    const standTime = abortPreparation ? stop : recoveryEnd + .10;
    const parkTime = standTime + (stop === 0 ? 0 : rise);
    const parked = time >= parkTime;
    const stopDistance = driveDistance(stop);
    const stopSpeed = baseSpeed(stop);
    const distanceAt = (t: number) => {
      if (t <= stop) return driveDistance(t);
      const brakingTime = MathUtils.clamp(t - stop, 0, braking);
      return stopDistance + stopSpeed * (brakingTime - brakingTime ** 2 / (2 * braking));
    };
    const distance = distanceAt(time);
    const { pose, steer } = navigation.sample(time, finalSlot, time >= stop ? 0 : command, distanceAt);
    const activeSlot = Math.max(-1, Math.min(finalSlot, Math.floor((time - preparation) / beat)));
    const recoverySlot = MathUtils.clamp(Math.floor((time - recoveryStart) / recoveryBeat), -1, 3);
    const contacts: Contact[] = [];
    const landings: Contact[] = [];
    if (time < lastSample) lastSample = -1;
    let activeSwing: LegSwing | undefined;
    const placements = new Map<string, FootPlacement>();

    const contact = (foot: FootRest, slot: number, landing: number, location: DrivePose) => {
      const age = time - landing;
      const active = age >= 0 && age <= 1.02;
      const fresh = trackLandings && landing > lastSample && age >= 0;
      if (!active && !fresh) return;
      const event = { id: slot + 1, name: foot.name, age,
        x: location.x, y: 0, z: location.z,
        worldX: location.x, worldZ: location.z, yaw: location.yaw };
      if (active) contacts.push(event);
      if (fresh) landings.push(event);
    };

    let balanceX = 0;
    let balanceZ = 0;
    let impact = 0;
    function transfer(foot: FootRest, start: number, end: number, scale = 1) {
      const load = MathUtils.smoothstep(time, start - .29, start + .10)
        * (1 - MathUtils.smoothstep(time, end - .14, end + .20)) * scale;
      balanceX -= Math.sign(foot.x) * load;
      balanceZ -= Math.sign(foot.z) * load;
    }

    for (const [index, foot] of order.entries()) {
      const slot = activeSlot - ((activeSlot - index + 4) % 4);
      const start = preparation + slot * beat;
      const landing = start + swingSeconds;
      const target = lastLanding(foot, slot);
      let placement = planted(target);
      if (slot >= 0) {
        if (time < landing) {
          placement = swing(lastLanding(foot, slot - 4), target, (time - start) / swingSeconds, .315);
          activeSwing = { id: slot + 1, name: foot.name, z: foot.z, age: time - start, recovery: false };
        }
        contact(foot, slot, landing, target);
        // The two latest placements for each leg are retained by navigation.
        const prior = slot - 4;
        const priorLanding = landing - cycle;
        if (trackLandings && prior >= 0 && priorLanding > lastSample) {
          contact(foot, prior, priorLanding, lastLanding(foot, prior));
        }
        transfer(foot, start, landing);
      }
      const nextSlot = slot + 4;
      const nextStart = preparation + nextSlot * beat;
      if (nextSlot <= finalSlot) {
        transfer(foot, nextStart, nextStart + swingSeconds);
      } else if (stop > nextStart - .29) {
        // Release any weight shift already underway at the moment Park was pressed.
        transfer(foot, nextStart, nextStart + swingSeconds, 1 - MathUtils.smoothstep(time, stop, stop + .25));
      }

      if (willStop && !abortPreparation) {
        const recoveryIndex = (index - (finalSlot + 1) % 4 + 4) % 4;
        const recoverStart = recoveryStart + recoveryIndex * recoveryBeat;
        const recoverLanding = recoverStart + recoverySwing;
        const rest = toBasin(foot.x, foot.z, pose);
        const offset = Math.hypot(rest.x - target.x, rest.z - target.z, .3 * (rest.yaw - target.yaw));
        if (recoveryIndex <= recoverySlot) {
          placement = time >= recoverLanding ? planted(rest)
            : swing(target, rest, (time - recoverStart) / recoverySwing, Math.min(.21, offset * .65));
          if (offset > .035) {
            const slot = finalSlot + 1 + recoveryIndex;
            if (time < recoverLanding) {
              activeSwing = { id: slot + 1, name: foot.name, z: foot.z, age: time - recoverStart, recovery: true };
            }
            contact(foot, slot, recoverLanding, rest);
          }
        }
        if (offset > .035) transfer(foot, recoverStart, recoverLanding);
      }
      placements.set(foot.name, placement);
    }

    for (const { age } of contacts) {
      const compression = .075 * MathUtils.smoothstep(age, 0, .11)
        * (1 - MathUtils.smoothstep(age, .11, .34));
      const rebound = .018 * MathUtils.smoothstep(age, .21, .39)
        * (1 - MathUtils.smoothstep(age, .39, .70));
      impact += compression - rebound;
    }

    const loaded = MathUtils.smoothstep(Math.min(time, abortPreparation ? stop : Infinity), 0, preparation);
    const support = loaded * (1 - MathUtils.smoothstep(time, standTime, parkTime));
    const vertical = support * (-crouch - impact);
    lastSample = time;
    return {
      distance,
      pose,
      steer,
      phase: ((Math.max(0, time - preparation) % cycle) / cycle),
      contacts,
      landings,
      swing: activeSwing,
      moving: !parked,
      parked,
      placements,
      body: {
        x: support * balanceX * .097,
        y: vertical,
        z: support * balanceZ * .134,
        pitch: -support * balanceX * .020,
        roll: support * balanceZ * .027,
      },
    };
  }

  return Object.assign(sample, {
    holdCourse: navigation.holdCourse,
    begin() {
      lastSample = -1;
      navigation.begin();
    },
    reset(pose?: DrivePose) {
      lastSample = -1;
      navigation.reset(__GAME__ ? pose : undefined);
    },
  });
}
