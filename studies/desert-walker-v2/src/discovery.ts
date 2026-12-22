import { pumpBounds } from './pump-layout';
import { archiveBounds } from './archive-layout';
import { fossilSite, fossilSolids } from './fossil-layout';
import { labWalkable } from './lab-layout';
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
  roamerSurveyed?: boolean;
  roamerRead?: boolean;
  flowersShown?: boolean;
  labRecording?: boolean;
  labPhoto?: boolean;
  labShutdown?: boolean;
  graftSeen?: boolean;
  grafted?: true;
  graftTrail?: Point[];
  contractFulfilled?: true;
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
    ...(log.graftTrail ? { graftTrail: log.graftTrail.map(point => ({ ...point })) } : {}),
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
  pump: pumpBounds,
  archive: archiveBounds,
  greenhouse: [
    { minX: .55, maxX: 2.15, minZ: 3.18, maxZ: 3.82 },
    { minX: -2.55, maxX: -1.75, minZ: 2.55, maxZ: 3.05 },
  ],
  relay: [
    { minX: -.8, maxX: .8, minZ: 10.38, maxZ: 11.02 },
    { minX: 3.09, maxX: 5.19, minZ: -9.77, maxZ: -7.80 },
    { minX: -7.78, maxX: -7.22, minZ: -6.89, maxZ: -6.41 },
    { minX: -4.38, maxX: -3.82, minZ: -6.89, maxZ: -6.41 },
  ],
  watchtower: [
    { minX: -1.7, maxX: 1.7, minZ: -3.7, maxZ: -.3 },
    { minX: -7, maxX: -2, minZ: 5.8, maxZ: 6.2 },
    { minX: 2, maxX: 7, minZ: 5.8, maxZ: 6.5 },
    { minX: .4, maxX: 2, minZ: 2.78, maxZ: 3.42 },
  ],
};
export function landmarkClearance(id: typeof landmarkIds[number]) {
  if (id === 'lab') return 23;
  return id === 'relay' || id === 'greenhouse' ? 16 : 11.5;
}
export const greenhouseDoor = { halfWidth: 1.2, inner: 6.18, outer: 6.8 };

// Include a little shoulder room at solid walls on foot.
export function canWalkPastLandmarks(x: number, z: number, fromX = x, fromZ = z, labHeight?: number) {
  if ((typeof __GAME__ === 'undefined' || __GAME__) && (x - fossilSite.x) ** 2 + (z - fossilSite.z) ** 2 < 35 ** 2 &&
      fossilSolids.some(solid => {
        const separation = (x - solid.x) ** 2 + (z - solid.z) ** 2;
        return separation < (solid.radius + .24) ** 2 &&
          separation <= (fromX - solid.x) ** 2 + (fromZ - solid.z) ** 2;
      })) return false;
  return landmarkIds.every(id => {
    const dx = x - sites[id].x;
    const dz = z - sites[id].z;
    if (id === 'lab') return labWalkable(dx, dz, fromX - sites.lab.x, fromZ - sites.lab.z, labHeight);
    const distanceSq = dx * dx + dz * dz;
    if (id === 'greenhouse' &&
        distanceSq > greenhouseDoor.inner ** 2 && distanceSq < greenhouseDoor.outer ** 2 &&
        (dz <= 0 || Math.abs(dx) >= greenhouseDoor.halfWidth)) return false;
    return landmarkWalkingBounds[id].every(bounds =>
      dx <= bounds.minX - .24 || dx >= bounds.maxX + .24 ||
      dz <= bounds.minZ - .24 || dz >= bounds.maxZ + .24);
  });
}

export function avoidLandmarks<T extends Point>(start: Point, next: T): T {
  if ((typeof __GAME__ === 'undefined' || __GAME__) &&
      Math.min(start.x, next.x) < fossilSite.x + 35 && Math.max(start.x, next.x) > fossilSite.x - 35 &&
      Math.min(start.z, next.z) < fossilSite.z + 35 && Math.max(start.z, next.z) > fossilSite.z - 35) {
    for (const solid of fossilSolids) slideAround(start, next, solid, solid.radius + 3.6);
  }
  for (const id of landmarkIds) {
    if (id === 'lab') slidePastLab(start, next);
    else slideAround(start, next, sites[id], landmarkClearance(id));
  }
  return next;
}

// Convex envelope around the hangar, upper lab, and forward stair rails.
const labFootprint = [
  [-9.5, -20.4], [9.5, -20.4], [9.5, -7.7], [8.4, 11.4],
  [2.75, 17.3], [-2.75, 17.3], [-8.4, 11.4], [-9.5, -7.7],
];
const labHullClearance = 5.45;
const labPlanes = (typeof __GAME__ === 'undefined' || __GAME__) ? labFootprint.map(([x, z], i) => {
  const [endX, endZ] = labFootprint[(i + 1) % labFootprint.length];
  const length = Math.hypot(endX - x, endZ - z);
  const normalX = (endZ - z) / length;
  const normalZ = (x - endX) / length;
  return { normalX, normalZ, limit: normalX * x + normalZ * z + labHullClearance };
}) : [];

function slidePastLab(start: Point, next: Point) {
  const {x, z} = sites.lab;
  const startX = start.x - x, startZ = start.z - z;
  const dx = next.x - start.x, dz = next.z - start.z;
  if (!dx && !dz) return;
  if (Math.min(startX, next.x - x) > 16 || Math.max(startX, next.x - x) < -16 ||
      Math.min(startZ, next.z - z) > 24 || Math.max(startZ, next.z - z) < -27) return;

  let enter = 0, exit = 1;
  let hit = labPlanes[0], closest = hit;
  let separation = -Infinity;
  for (const plane of labPlanes) {
    const offset = plane.normalX * startX + plane.normalZ * startZ - plane.limit;
    const speed = plane.normalX * dx + plane.normalZ * dz;
    if (offset > separation) { separation = offset; closest = plane; }
    if (speed < 0) {
      const time = -offset / speed;
      if (time >= enter) { enter = time; hit = plane; }
    } else if (speed > 0) {
      exit = Math.min(exit, -offset / speed);
    } else if (offset >= 0) return;
  }
  if (separation < 0) {
    // Old saves can begin inside a wall. Permit travel toward an exit and
    // preserve yaw so the pilot can turn toward the closest face.
    hit = closest;
    enter = 0;
  } else if (enter >= exit || enter >= 1) return;
  const inward = Math.min(0, hit.normalX * dx + hit.normalZ * dz);
  next.x -= inward * hit.normalX * (1 - enter);
  next.z -= inward * hit.normalZ * (1 - enter);
}

export const roamingVehicleClearance = 9;
export function avoidRoamer<T extends Point>(start: Point, next: T, roamer: Point) {
  return slideAround(start, next, roamer, roamingVehicleClearance);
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
