import type { Condition } from './condition';

export const WHITE_RIDGE = { x: -169, z: -55 };
export const WRECK = { x: -128, z: -60 };
export const wreckVehicleClearance = 9.5;
export const surveyGuidance = 'Move closer and stay aboard. The Walker will park and launch the survey drone.';
export const MAX_FIELD_NOTES = 1000;
const clue = { x: WRECK.x - 2, z: WRECK.z + 1 };

export const MAX_WAYPOINTS = 12;
export const MAX_WAYPOINT_NAME = 32;
export const MAX_WAYPOINT_NOTES = 300;

export type Waypoint = 'ridge' | 'contact' | 'oasis' | 'off' | `pin:${number}`;
export type WaypointPin = Point & { id: number; name: string; notes: string };

export type FieldLog = {
  seen: boolean;
  recovered: boolean;
  notes: string;
  seenHour?: number;
  recoveredHour?: number;
  waypoint?: Waypoint;
  pins?: WaypointPin[];
  approachShown?: boolean;
  wreckSurveyPending?: boolean;
  flowerSurveyPending?: number;
  wormSurveyPending?: boolean;
  wormsShown?: boolean;
  samples?: ('glass' | 'flower' | 'worm')[];
  cruiseSeconds?: number;
  journeySeconds?: number;
  flowersShown?: boolean;
  condition?: Condition;
};

// Leave room at the pressure hull and around the fallen actuator on its positive-Z side.
export const wreckWalkingBounds = [
  { minX: -4.60, maxX: 4.60, minZ: -1.75, maxZ: 1.75 },
  { minX: -1.35, maxX: 2.35, minZ: 1.55, maxZ: 3.02 },
];

export function canWalkPastWreck(x: number, z: number) {
  const offsetX = x - WRECK.x;
  const offsetZ = z - WRECK.z;
  for (const { minX, maxX, minZ, maxZ } of wreckWalkingBounds) {
    if (offsetX > minX && offsetX < maxX && offsetZ > minZ && offsetZ < maxZ) return false;
  }
  return true;
}

type Point = { x: number; z: number };

export function pinTarget(id: number): Waypoint {
  return `pin:${id}`;
}

export function isWaypoint(value: unknown, pins?: WaypointPin[]): value is Waypoint {
  return value === 'ridge' || value === 'contact' || value === 'oasis' || value === 'off'
    || (pins?.some(pin => pinTarget(pin.id) === value) ?? false);
}

export function trackedPin(log?: FieldLog) {
  return log?.pins?.find(pin => pinTarget(pin.id) === log.waypoint);
}

export function copyFieldLog(log: FieldLog): FieldLog {
  return {
    ...log,
    ...(log.samples ? { samples: [...log.samples] } : {}),
    ...(log.pins ? { pins: log.pins.map(pin => ({ ...pin })) } : {}),
    ...(log.condition ? { condition: { ...log.condition, faults: [...log.condition.faults] } } : {}),
  };
}

export function contactPoint(seen: boolean): Point {
  return seen ? WRECK : clue;
}

export function contactName(seen: boolean) {
  return seen ? 'Walker 17' : 'Possible contact';
}

export function bearingTo(from: Point, to: Point) {
  const degrees = Math.round(Math.atan2(from.z - to.z, from.x - to.x) * 180 / Math.PI);
  return (degrees + 360) % 360;
}

// Slide along the wreck's vehicle clearance without changing the pilot's steering.
export function avoidWreck<T extends Point>(start: Point, next: T) {
  const x = start.x - WRECK.x;
  const z = start.z - WRECK.z;
  const dx = next.x - start.x;
  const dz = next.z - start.z;
  const along = x * dx + z * dz;
  const step = dx * dx + dz * dz;
  if (step === 0 || along >= 0) return next;
  const separation = x * x + z * z - wreckVehicleClearance * wreckVehicleClearance;
  const discriminant = along * along - step * Math.max(0, separation);
  if (discriminant <= 0) return next;
  // Legacy or imported poses can be inside the clearance. Slide inward
  // commands along the current radial tangent and let outward commands leave.
  const contactTime = separation < 0 ? 0 : (-along - Math.sqrt(discriminant)) / step;
  if (contactTime >= 1) return next;
  const contactX = x + dx * contactTime;
  const contactZ = z + dz * contactTime;
  const inward = (contactX * dx + contactZ * dz) / (contactX * contactX + contactZ * contactZ);
  const remainder = 1 - contactTime;
  next.x = WRECK.x + contactX + (dx - contactX * inward) * remainder;
  next.z = WRECK.z + contactZ + (dz - contactZ * inward) * remainder;
  return next;
}
