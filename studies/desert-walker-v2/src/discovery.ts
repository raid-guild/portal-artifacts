import type { Condition } from './condition';
import { fixedSite, landmarkIds, siteIds, sites, type Chapter, type SampleId, type SiteId, type WellId } from './chapter';

export const WHITE_RIDGE = sites.ridge;
export const WRECK = { x: -128, z: -60 };
export const wreckVehicleClearance = 9.5;
export const surveyGuidance = 'Move closer and stay aboard. The Walker will park and launch the survey drone.';
export const MAX_FIELD_NOTES = 1000;
const clue = { x: WRECK.x - 2, z: WRECK.z + 1 };
const wreckTarget = { ...WRECK, name: 'Walker 17' };
const unknownTarget = { ...clue, name: 'Possible contact' };

export const MAX_WAYPOINTS = 12;
export const MAX_WAYPOINT_NAME = 32;
export const MAX_WAYPOINT_NOTES = 300;

export type Waypoint = 'contact' | 'off' | SiteId | `pin:${number}`;
export type WaypointPin = Point & { id: number; name: string; notes: string; wellId?: WellId };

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
  samples?: SampleId[];
  chapter?: Chapter;
  cruiseSeconds?: number;
  journeySeconds?: number;
  relayReceived?: boolean;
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

export function isWaypoint(value: unknown, pins?: WaypointPin[], catalogue: readonly SiteId[] = siteIds): value is Waypoint {
  return value === 'contact' || value === 'off'
    || catalogue.includes(value as SiteId)
    || !!pins?.some(pin => pinTarget(pin.id) === value);
}

export function availableSites(log?: FieldLog): SiteId[] {
  const result = new Set<SiteId>(['oasis']);
  if (log?.recovered) result.add('ridge');
  const chapter = log?.chapter;
  if (chapter?.pumpLead) result.add('pump');
  for (const id of chapter?.visited ?? []) result.add(id);
  for (const id of chapter?.papers ?? []) {
    result.add(id);
    const lead = fixedSite(id)?.lead;
    if (lead) result.add(lead);
  }
  return [...result];
}

export function contactKnown(log: FieldLog) {
  // Older saves could already track the contact before any transmission.
  return log.relayReceived !== false || log.seen || log.waypoint === undefined || log.waypoint === 'contact';
}

export function targetFor(log?: FieldLog): (Point & { name: string }) | undefined {
  const waypoint = log?.waypoint ?? 'contact';
  if (waypoint === 'off') return;
  if (Object.hasOwn(sites, waypoint)) return sites[waypoint as SiteId];
  return trackedPin(log) ?? (log?.seen ? wreckTarget : unknownTarget);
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
    ...(log.chapter ? { chapter: copyChapter(log.chapter) } : {}),
  };
}

function copyChapter(chapter: Chapter): Chapter {
  const harvests: NonNullable<Chapter['harvests']> = {};
  for (const [id, record] of Object.entries(chapter.harvests ?? {})) {
    harvests[id as WellId] = { ...record };
  }
  const copy: Chapter = {
    ...chapter, visited: [...chapter.visited], surveyed: [...chapter.surveyed], papers: [...chapter.papers],
    ...(chapter.layout ? { layout: { ...chapter.layout } } : {}),
    ...(chapter.harvests ? { harvests } : {}),
    ...(chapter.paperTimes ? { paperTimes: { ...chapter.paperTimes } } : {}),
  };
  if (chapter.culture) {
    copy.culture = { ...chapter.culture };
    if (chapter.culture.trail) copy.culture.trail = chapter.culture.trail.map(contact => ({ ...contact }));
  }
  return copy;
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
export function avoidWreck<T extends Point>(start: Point, next: T): T {
  return slideAround(start, next, WRECK, wreckVehicleClearance);
}

export const landmarkWalkingBounds = {
  pump: { minX: -4.2, maxX: 4.2, minZ: -3.6, maxZ: 1.1 },
  archive: { minX: -3.7, maxX: 3.7, minZ: -3.9, maxZ: 1.5 },
};
export const landmarkClearance = 11.5;

// Include a little shoulder room at solid walls on foot.
export function canWalkPastLandmarks(x: number, z: number) {
  return landmarkIds.every(id => {
    const bounds = landmarkWalkingBounds[id];
    const dx = x - sites[id].x;
    const dz = z - sites[id].z;
    return dx <= bounds.minX - .24 || dx >= bounds.maxX + .24 ||
      dz <= bounds.minZ - .24 || dz >= bounds.maxZ + .24;
  });
}

export function avoidLandmarks<T extends Point>(start: Point, next: T): T {
  for (const id of landmarkIds) slideAround(start, next, sites[id], landmarkClearance);
  return next;
}

function slideAround<T extends Point>(start: Point, next: T, obstacle: Point, radius: number): T {
  const x = start.x - obstacle.x;
  const z = start.z - obstacle.z;
  const dx = next.x - start.x;
  const dz = next.z - start.z;
  const along = x * dx + z * dz;
  const step = dx * dx + dz * dz;
  if (step === 0 || along >= 0) return next;
  const separation = x * x + z * z - radius * radius;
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
  next.x = obstacle.x + contactX + (dx - contactX * inward) * remainder;
  next.z = obstacle.z + contactZ + (dz - contactZ * inward) * remainder;
  return next;
}
