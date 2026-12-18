import { MathUtils, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { addDroneBody } from './drone-body';

const positions = {
  threeQuarter: [-15, 6.5, -17],
  profile: [0, 6, -23],
  trail: [15, 11, -13],
  bow: [-23, 7, 0],
  leg: [-8.3, 3.3, 8.5],
  periscope: [0, 29, 0],
} as const;
export type DronePreset = keyof typeof positions;
export type DronePhase = 'docked' | 'launching' | 'survey' | 'returning';

const twoPi = Math.PI * 2;
const reserve = .15;
const launchCharge = .22;
const flightDuration = 240;
const up = new Vector3(0, 1, 0);

export function addDrone(model: Object3D, groundHeight: (x: number, z: number) => number,
  cue: (event: 'release' | 'latch') => void) {
  const { craft, dock, spin } = addDroneBody(model);
  const camera = new PerspectiveCamera(44, 320 / 176, .07, 650);
  const position = dock.clone();
  const destination = new Vector3();
  const aim = new Vector3();
  const world = new Vector3();
  const worldAim = new Vector3();
  // The basin moves around this reference frame. Gait only moves the hull within it.
  if (__GAME__) model.updateWorldMatrix(true, false);
  const flightFrame = __GAME__ ? model.matrixWorld.clone() : undefined;
  const hullPoint = new Vector3();
  let phase: DronePhase = 'docked';
  let preset: DronePreset = 'threeQuarter';
  let battery = 1;
  let bearing = 0;
  let trim = 0;
  let magnification = 1;
  let expanded = false;
  let lowBattery = false;
  let previous = performance.now();
  let flight: { path: Vector3[]; durations: number[]; start: number } | undefined;

  function target() {
    const [x, y, z] = positions[preset];
    destination.set(x, y, z);
    if (preset !== 'periscope') destination.applyAxisAngle(up, trim);
    return destination;
  }

  function plan(end: Vector3, now: number) {
    const clearance = Math.max(dock.y + 2.3, position.y, end.y);
    const path = [
      position.clone(),
      new Vector3(position.x, clearance, position.z),
      new Vector3(end.x, clearance, end.z),
      end.clone(),
    ];
    const durations = path.slice(1).map((point, i) => {
      const distance = point.distanceTo(path[i]);
      return distance < .01 ? 0 : MathUtils.clamp(distance / (i === 1 ? 11 : 5), .23, 2.1);
    });
    flight = { path, durations, start: now };
  }

  function launch(view: DronePreset = preset) {
    if (phase === 'returning' || (phase === 'docked' && battery < launchCharge)) return;
    if (phase !== 'docked' && view === preset) return;
    const now = performance.now();
    if (phase === 'docked') {
      previous = now;
      cue('release');
    }
    preset = view;
    trim = view === 'periscope' ? Math.PI : 0;
    magnification = 1;
    lowBattery = false;
    phase = 'launching';
    plan(target(), now);
  }

  function recall(now = performance.now()) {
    if (phase === 'docked' || phase === 'returning') return;
    phase = 'returning';
    plan(dock, now);
  }

  function update(now: number, ratio: number, walkerYaw: number, reduced: boolean) {
    const seconds = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (phase === 'docked') {
      battery = Math.min(1, battery + seconds / 75);
      return;
    }
    battery = Math.max(0, battery - seconds / flightDuration);
    if (battery <= reserve && phase !== 'returning') {
      lowBattery = true;
      recall(now);
    }

    if (flight) {
      let remaining = (now - flight.start) / 1000;
      const { path, durations } = flight;
      let segment = 0;
      while (segment < durations.length && remaining >= durations[segment]) remaining -= durations[segment++];
      if (segment === durations.length) {
        position.copy(path[segment]);
        flight = undefined;
        if (phase === 'returning') {
          phase = 'docked';
          expanded = false;
          craft.position.copy(dock);
          craft.rotation.set(0, 0, 0);
          spin(now / 1000, 0);
          cue('latch');
          return;
        }
        phase = 'survey';
      } else {
        position.lerpVectors(path[segment], path[segment + 1],
          MathUtils.smoothstep(remaining, 0, durations[segment]));
      }
    } else {
      target();
      position.lerp(destination, 1 - Math.exp(-seconds * 5));
    }

    const hover = phase === 'survey' && !reduced ? .072 * Math.sin(now * .0027) : 0;
    const hullBlend = __GAME__ && flight
      ? 1 - MathUtils.smoothstep(position.distanceTo(dock), .05, 2.3) : 0;
    if (__GAME__) {
      world.copy(position).applyMatrix4(flightFrame!);
      if (hullBlend) world.lerp(model.localToWorld(hullPoint.copy(position)), hullBlend);
      const floor = groundHeight(world.x, world.z) + 1.15;
      world.y = Math.max(floor, world.y);
      hullPoint.copy(world);
      hullPoint.y = Math.max(floor, world.y + hover);
      model.worldToLocal(craft.position.copy(hullPoint));
    } else {
      craft.position.copy(position);
      craft.position.y += hover;
      model.localToWorld(world.copy(craft.position));
      const clearance = groundHeight(world.x, world.z) + 1.15 - world.y;
      if (clearance > 0) {
        world.y += clearance;
        model.worldToLocal(craft.position.copy(world));
      }
    }
    if (preset === 'periscope') {
      // Keep the horizon steady while the Walker is pitched on a dune.
      bearing = MathUtils.euclideanModulo(Math.round(180 - MathUtils.radToDeg(trim + walkerYaw)), 360);
      // The terrain is transformed around the hull reference frame by the environment.
      worldAim.set(world.x + Math.cos(trim) * 90, world.y - 13, world.z - Math.sin(trim) * 90);
      aim.set(position.x + Math.cos(trim), position.y, position.z - Math.sin(trim));
    } else {
      aim.set(preset === 'trail' ? 2 : preset === 'leg' ? -2.45 : 0,
        preset === 'leg' ? 1.5 : 2.55, preset === 'leg' ? 1.2 : 0);
      if (__GAME__) {
        worldAim.copy(aim).applyMatrix4(flightFrame!);
        if (hullBlend) worldAim.lerp(model.localToWorld(hullPoint.copy(aim)), hullBlend);
      } else model.localToWorld(worldAim.copy(aim));
      bearing = MathUtils.euclideanModulo(Math.round(MathUtils.radToDeg(
        Math.atan2(world.z - worldAim.z, world.x - worldAim.x) - walkerYaw)), 360);
    }
    const yaw = phase === 'returning' || (phase === 'launching' && position.y < dock.y + .35)
      ? 0 : Math.atan2(aim.z - position.z, position.x - aim.x);
    const correction = MathUtils.euclideanModulo(yaw - craft.rotation.y + Math.PI, twoPi) - Math.PI;
    craft.rotation.y += correction * (1 - Math.exp(-seconds * 7));
    spin(now / 1000, 1);
    camera.position.copy(world);
    if (__GAME__ && expanded && flight && position.distanceToSquared(dock) < 4) {
      // Hold the lens out over the side until the craft clears its charging shoe.
      const lift = MathUtils.smoothstep(position.distanceTo(dock), .05, 2);
      camera.position.y += .24 * (1-lift);
      worldAim.lerp(aim.set(world.x, world.y + .15, world.z - 4), 1-lift);
    }
    camera.lookAt(worldAim);
    camera.aspect = expanded ? ratio : 320 / 176;
    camera.fov = preset === 'periscope' ? 49 : preset === 'leg' ? 36 : 40;
    if (expanded && ratio < 1) camera.fov = Math.min(86, camera.fov / ratio);
    camera.zoom = magnification;
    camera.updateProjectionMatrix();
  }

  return {
    camera, craft, update, launch, recall,
    ...(__GAME__ ? {
      restoreCharge(value: number) {
        battery = value;
        previous = performance.now();
      },
      resumeClock(now: number, pausedFor: number) {
        previous = now;
        if (flight) flight.start += pausedFor;
      },
      stageForScene() {
        const initialPosition = craft.position.clone();
        const initialRotation = craft.quaternion.clone();
        const initialTime = previous;
        return {
          craft, spin,
          restore() {
            craft.position.copy(initialPosition);
            craft.quaternion.copy(initialRotation);
            spin(initialTime / 1000, phase === 'docked' ? 0 : 1);
          },
        };
      },
    } : {}),
    pan(radians: number) {
      if (phase !== 'survey') return;
      trim = preset === 'periscope' ? MathUtils.euclideanModulo(trim + radians, twoPi)
        : MathUtils.clamp(trim + radians, -.34, .34);
    },
    zoom(step: number) {
      if (phase === 'survey') magnification = MathUtils.clamp(magnification + step, 1, 3);
    },
    setExpanded(value: boolean) {
      expanded = value && phase !== 'docked';
    },
    get expanded() { return expanded; },
    get snapshot() { return { phase, preset, battery, heading: bearing, zoom: magnification, expanded, lowBattery }; },
  };
}

export type DroneController = ReturnType<typeof addDrone>;
