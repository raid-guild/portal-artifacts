import { Euler, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import { addExterior } from './exterior';

export type GraftPace = 'walk' | 'gallop';
export type GraftImpact = { name: string; x: number; y: number; z: number };
export type GraftFrame = { distance: number; phase: number; speed: number; impacts: GraftImpact[] };
type Leg = ReturnType<typeof addExterior>['studyLegs'][number];
type Ground = {
  move(distance: number, dt: number): number;
  height(x: number, z: number): number;
  anchor(x: number, z: number, into: Vector3): Vector3;
  relative(anchor: Vector3, into: Vector3): Vector3;
};

const strideOrder = ['Leg_Rear_Starboard', 'Leg_Rear_Port', 'Leg_Front_Starboard', 'Leg_Front_Port'];
// The walk follows the X19's rear/front alternating cadence. The gallop pushes
// off its rear legs before the front pair catches the chassis.
const walkContacts = [0, .50, .25, .75];
const gallopContacts = [0, .092, .44, .532];
const walkRate = 1 / 3.25;
const gallopRate = 1 / 1.38;
const walkSpeed = .55;
const gallopSpeed = 3.52;
const axisUp = new Vector3(0, 1, 0);
const pitchAxis = new Vector3(0, 0, 1);
const hullPivot = new Vector3(0, 2.66, 0);
const { clamp, lerp, smoothstep } = MathUtils;
const cycle = (n: number) => n - Math.floor(n);
const decay = (age: number, through: number) =>
  smoothstep(age, 0, .07) * (1 - smoothstep(age, .07, through));

export function createGraftDrive(walker: Object3D, legs?: readonly Leg[], ground?: Ground) {
  const base = walker.position.clone();
  const originRotation = walker.quaternion.clone();
  const studyLegs = legs ?? addExterior(walker).studyLegs;
  const feet = strideOrder.map(name => {
    const leg = studyLegs.find(candidate => candidate.name === name);
    if (!leg) throw new Error('Missing graft leg ' + name);
    return {
      leg, anchor: leg.ankle.x, from: leg.ankle.x, to: leg.ankle.x,
      swing: false, swingStart: 0, localPhase: 0, progress: 0, age: 5,
      target: new Vector3(), rotation: new Quaternion(),
      plantedPoint: new Vector3(), planted: false,
    };
  });
  let distance = 0;
  let stride = 0;
  let blend = 0;
  let speed = 0;
  let warmup = 0;
  let initialized = false;
  const hullRotation = new Quaternion();
  const inverseHull = new Quaternion();
  const shift = new Vector3();
  const transformedPivot = new Vector3();
  const up = new Vector3();
  const angles = new Euler();
  const hitPoint = new Vector3();
  const relative = new Vector3();

  function reset() {
    distance = 0;
    stride = 0;
    blend = 0;
    speed = 0;
    warmup = 0;
    initialized = false;
    walker.position.copy(base);
    walker.quaternion.copy(originRotation);
    for (const foot of feet) {
      foot.anchor = foot.from = foot.to = foot.leg.ankle.x;
      foot.swing = false;
      foot.planted = false;
      foot.localPhase = foot.progress = foot.swingStart = 0;
      foot.age = 5;
      foot.leg.solve(foot.leg.ankle, foot.rotation.identity());
    }
  }

  function update(dt: number, mode: GraftPace, solvePose = true): GraftFrame {
    const step = clamp(dt, 0, .09);
    const gallop = mode === 'gallop';
    if (!initialized) {
      blend = Number(gallop);
      initialized = true;
    }
    blend += clamp(Number(gallop) - blend, -step * .62, step * .62);
    warmup = Math.min(1, warmup + step * .84);
    const intensity = smoothstep(warmup, 0, 1);
    const rate = lerp(walkRate, gallopRate, blend);
    const support = lerp(.79, .356, blend);
    const velocity = lerp(walkSpeed, gallopSpeed, blend) * intensity;
    stride += step * rate * lerp(.70, 1, intensity);
    const phase = cycle(stride);
    speed = velocity * (1 + .06 * blend * Math.sin(phase * Math.PI * 4 + .38));
    const travel = ground?.move(speed * step, step) ?? speed * step;
    distance += travel;
    if (step > 0) speed = travel / step;

    const impacts: GraftImpact[] = [];
    let frontLoad = 0;
    let rearLoad = 0;

    for (const [slot, foot] of feet.entries()) {
      const local = cycle(stride - lerp(walkContacts[slot], gallopContacts[slot], blend));
      const { leg } = foot;
      foot.age += step;
      if (step > 0 && foot.swing && local + .5 < foot.localPhase) {
        foot.anchor = foot.to;
        foot.swing = false;
        foot.planted = false;
        foot.age = 0;
        hitPoint.set(foot.anchor + distance, 0, leg.ankle.z).applyQuaternion(originRotation).add(base);
        impacts.push({ name: leg.name, x: hitPoint.x, y: 0, z: hitPoint.z });
      }
      const extension = foot.anchor + distance - leg.ankle.x;
      const release = local >= support || extension > (slot < 2 ? 1.04 : 1.55);
      const startingSwing = step > 0 && release && !foot.swing;
      if (startingSwing) {
        if (ground && foot.planted) foot.anchor = ground.relative(foot.plantedPoint, relative).x - distance;
        foot.swing = true;
        foot.planted = false;
        foot.swingStart = local;
        foot.from = foot.anchor;
        foot.progress = 0;
      }
      const p = foot.swing
        ? Math.max(foot.progress, clamp((local - foot.swingStart) / (1 - foot.swingStart), 0, 1))
        : 0;
      if (foot.swing && p < .84 && step > 0) {
        // Predict a neutral ankle halfway through the next support. Let the toe
        // adapt in the air as the throttle changes, then lock before contact.
        const reachTime = (1 - local + support / 2) / rate;
        let plantLead = 0;
        for (let i = 0; i < 5; i++) {
          const future = reachTime * (i + .5) / 5;
          const futureBlend = blend + clamp(Number(gallop) - blend, -future * .62, future * .62);
          const ramp = smoothstep(warmup + future * .84, 0, 1);
          plantLead += lerp(walkSpeed, gallopSpeed, futureBlend) * ramp * reachTime / 5;
        }
        const desired = leg.ankle.x - distance - plantLead;
        foot.to = startingSwing ? desired : lerp(foot.to, desired, 1 - Math.exp(-step * 12));
      }
      foot.progress = p;
      foot.localPhase = local;
      const reach = p ** 2 * (3 - 2 * p);
      const ankle = leg.ankle;
      const toeX = foot.swing ? lerp(foot.from, foot.to, reach) : foot.anchor;
      let x = toeX + distance;
      let z = ankle.z;
      if (ground && !foot.swing) {
        if (!foot.planted) {
          ground.anchor(x, z, foot.plantedPoint);
          foot.planted = true;
        }
        ground.relative(foot.plantedPoint, relative);
        x = relative.x;
        z = relative.z;
      }
      if (!solvePose) continue;
      const arc = Math.sin(p * Math.PI) ** 2;
      const fore = slot >= 2;
      const kick = lerp(.18, fore ? .71 : .79, blend) * (.43 + .57 * intensity);
      const curl = blend * intensity * Math.sin(Math.PI * 2 * p) * (fore ? -.29 : .34) * Math.sin(Math.PI * p);
      const lift = kick * arc + .44 * Math.abs(Math.sin(curl));
      const y = ground ? Math.max(ground.height(x, z), ground.height(x - .43, z),
        ground.height(x + .43, z), ground.height(x, z - .36), ground.height(x, z + .36)) : 0;
      foot.target.set(x, ankle.y + lift + y, z);
      foot.rotation.setFromAxisAngle(pitchAxis, curl);
      const load = decay(foot.age, fore ? .47 : .34);
      if (fore) frontLoad += load;
      else rearLoad += load;
    }

    // Intermediate steps still track planted feet and impacts. Sample slopes
    // and solve the visible chassis once per painted frame.
    if (!solvePose) return { distance, phase, speed, impacts };

    const effort = blend * intensity;
    // Rear push, a brief release of the full mass, then front suspension sink.
    const surge = Math.sin((phase - .19) * Math.PI * 2);
    const float = Math.max(0, Math.sin((phase - .70) * Math.PI * 2));
    const compression = (frontLoad * .086 + rearLoad * .053) * intensity;
    const lean = effort * (.097 * surge + .016) + (frontLoad - rearLoad) * .019 * intensity;
    const roll = effort * .030 * Math.sin((phase + .18) * Math.PI * 4);
    const front = ground?.height(-2.7, 0) ?? 0;
    const rear = ground?.height(2.7, 0) ?? 0;
    const bank = ground ? (ground.height(0, -1.7) - ground.height(0, 1.7)) / 3.4 : 0;
    hullRotation.setFromEuler(angles.set(roll + Math.atan(bank), 0, lean + Math.atan((rear - front) / 5.4)));
    inverseHull.copy(hullRotation).invert();
    shift.set(-.18 * surge * effort, (front + rear) * .5 - intensity * lerp(.23, .56, blend) - compression + .53 * float * effort,
      -.053 * effort * Math.cos(phase * Math.PI * 4));
    shift.add(hullPivot).sub(transformedPivot.copy(hullPivot).applyQuaternion(hullRotation));
    up.copy(axisUp).applyQuaternion(inverseHull);
    let settle = 0;
    for (const { leg, target, rotation } of feet) {
      target.sub(shift).applyQuaternion(inverseHull);
      rotation.premultiply(inverseHull);
      settle = Math.max(settle, leg.compressionNeeded(target, up));
    }
    shift.y -= settle;
    walker.position.copy(shift).applyQuaternion(originRotation).add(base);
    walker.quaternion.copy(originRotation).multiply(hullRotation);
    for (const { leg, target, rotation } of feet) {
      leg.solve(target.addScaledVector(up, settle), rotation);
    }
    return { distance, phase, speed, impacts };
  }

  return { update, reset };
}
