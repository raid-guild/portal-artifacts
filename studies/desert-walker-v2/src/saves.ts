import { condition, faultIds, fullThrottleSeconds, stormDamageSeconds, type Condition, type Fault } from './condition';
import { isWaypoint, MAX_FIELD_NOTES, MAX_WAYPOINT_NAME, MAX_WAYPOINT_NOTES, MAX_WAYPOINTS, type FieldLog } from './discovery';

export type Journey = {
  pose: { x: number; z: number; yaw: number };
  distance: number;
  throttle: number;
  arrived: boolean;
  stable: boolean;
  cabinLights: boolean;
  hour: number;
  flow: boolean;
  storm: number;
  headlights: number;
  battery: number;
  radio: { live: boolean; tune: number; volume: number };
  route: { x: number; z: number }[];
  prints: { id: number; worldX: number; worldZ: number; yaw: number }[];
  fieldLog?: FieldLog;
};

export type Slot = {
  version: 1;
  id: string;
  name: string;
  savedAt: number;
  journey: Journey;
};

export const MAX_SAVES = 12;
export const MAX_SAVE_NAME = 48;
export const MAX_SAVE_BYTES = 128 * 1024;
const storageKey = 'the-long-crossing.journeys.v1';
const worldLimit = 1_000_000;
const headingLimit = Math.PI * 2;

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The journey data is incomplete.');
  }
  return value as Record<string, unknown>;
}

function number(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error('A journey value is out of range.');
  }
  return value;
}

function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new Error('A journey setting is invalid.');
  return value;
}

function readCondition(value: unknown, recovered: boolean): Condition {
  const status = object(value);
  const faults = array(status.faults, faultIds.length).map(value => {
    if (!faultIds.includes(value as Fault)) throw new Error('Unknown system fault.');
    return value as Fault;
  });
  if (new Set(faults).size !== faults.length) throw new Error('Duplicate system fault.');
  const goggles = status.goggles === undefined && recovered ? 'broken' : status.goggles;
  if (goggles !== 'missing' && goggles !== 'broken' && goggles !== 'stored' && goggles !== 'worn') {
    throw new Error('The goggles state is invalid.');
  }
  if (faults.includes('goggles') && goggles !== 'broken') throw new Error('The goggles fault is invalid.');
  const lastStrike = number(status.lastStrike, -1, Number.MAX_SAFE_INTEGER);
  if (!Number.isInteger(lastStrike)) throw new Error('The storm record is invalid.');
  return {
    faults, goggles, lastStrike,
    wear: number(status.wear, 0, fullThrottleSeconds),
    exposure: number(status.exposure, 0, 1),
    stormRisk: number(status.stormRisk, 0, stormDamageSeconds),
  };
}

function readFieldLog(value: unknown): FieldLog {
  const log = object(value);
  if (typeof log.notes !== 'string' || log.notes.length > MAX_FIELD_NOTES) {
    throw new Error('The field notes are invalid.');
  }
  const seen = flag(log.seen);
  const recovered = flag(log.recovered);
  if (recovered && !seen) throw new Error('The discovery record is invalid.');
  const approachShown = log.approachShown === undefined ? undefined : flag(log.approachShown);
  const wreckSurveyPending = log.wreckSurveyPending === undefined ? undefined : flag(log.wreckSurveyPending);
  if (wreckSurveyPending && (!seen || approachShown)) throw new Error('The wreck survey record is invalid.');
  const flowersShown = log.flowersShown === undefined ? undefined : flag(log.flowersShown);
  const wormsShown = log.wormsShown === undefined ? undefined : flag(log.wormsShown);
  const flowerSurveyPending = log.flowerSurveyPending === undefined ? undefined : number(log.flowerSurveyPending, 0, 3);
  const wormSurveyPending = log.wormSurveyPending === undefined ? undefined : flag(log.wormSurveyPending);
  if (flowerSurveyPending !== undefined && (!Number.isInteger(flowerSurveyPending) || flowersShown) ||
      wormSurveyPending && wormsShown) throw new Error('The wildlife survey record is invalid.');
  const savedCondition = log.condition === undefined
    // Versions before the goggles had no equipment record. Preserve their recovered gear.
    ? recovered ? { ...condition({ seen, recovered, notes: '' }), goggles: 'broken' as const } : undefined
    : readCondition(log.condition, recovered);
  const ids = new Set<number>();
  const pins = log.pins === undefined ? undefined : array(log.pins, MAX_WAYPOINTS).map(value => {
    const pin = object(value);
    const id = number(pin.id, 1, MAX_WAYPOINTS);
    if (!Number.isInteger(id) || ids.has(id)
      || typeof pin.name !== 'string' || !pin.name.trim() || pin.name.length > MAX_WAYPOINT_NAME
      || /[\u0000-\u001f\u007f]/.test(pin.name)
      || typeof pin.notes !== 'string' || pin.notes.length > MAX_WAYPOINT_NOTES) {
      throw new Error('A marked waypoint is invalid.');
    }
    ids.add(id);
    return { ...point(pin), id, name: pin.name.trim(), notes: pin.notes };
  });
  const samples = log.samples === undefined ? undefined : array(log.samples, 3).map((item): NonNullable<FieldLog['samples']>[number] => {
    if (item !== 'glass' && item !== 'flower' && item !== 'worm') throw new Error('Unknown specimen.');
    return item;
  });
  if (samples && new Set(samples).size !== samples.length) throw new Error('Duplicate specimen.');
  const waypoint = log.waypoint;
  if (waypoint === 'ridge' && !recovered) throw new Error('Missing survey page.');
  if (waypoint !== undefined && !isWaypoint(waypoint, pins)) throw new Error('The survey waypoint is invalid.');
  return {
    seen, recovered, notes: log.notes,
    ...(samples ? { samples } : {}),
    ...(savedCondition ? { condition: savedCondition } : {}),
    ...(log.cruiseSeconds === undefined ? {} : { cruiseSeconds: number(log.cruiseSeconds, 0, 60) }),
    ...(log.journeySeconds === undefined ? {} : { journeySeconds: number(log.journeySeconds, 0, Number.MAX_SAFE_INTEGER) }),
    ...(pins === undefined ? {} : { pins }),
    ...(waypoint === undefined ? {} : { waypoint }),
    ...(approachShown === undefined ? {} : { approachShown }),
    ...(wreckSurveyPending === undefined ? {} : { wreckSurveyPending }),
    ...(flowersShown === undefined ? {} : { flowersShown }),
    ...(wormsShown === undefined ? {} : { wormsShown }),
    ...(flowerSurveyPending === undefined ? {} : { flowerSurveyPending }),
    ...(wormSurveyPending === undefined ? {} : { wormSurveyPending }),
    ...(seen && log.seenHour !== undefined ? { seenHour: number(log.seenHour, 0, 24) } : {}),
    ...(recovered && log.recoveredHour !== undefined ? { recoveredHour: number(log.recoveredHour, 0, 24) } : {}),
  };
}

function heading(value: unknown) {
  return number(value, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) % headingLimit;
}

function array(value: unknown, max: number) {
  if (!Array.isArray(value) || value.length > max) throw new Error('The journey route is invalid.');
  return value as unknown[];
}

function point(value: unknown) {
  const p = object(value);
  return {
    x: number(p.x, -worldLimit, worldLimit),
    z: number(p.z, -worldLimit, worldLimit),
  };
}

function readSlot(value: unknown): Slot {
  const slot = object(value);
  if (slot.version !== 1) throw new Error('This save version is unsupported.');
  if (typeof slot.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(slot.id)) {
    throw new Error('The journey ID is invalid.');
  }
  if (typeof slot.name !== 'string' || slot.name.length > MAX_SAVE_NAME ||
      !slot.name.trim() || /[\u0000-\u001f\u007f]/.test(slot.name)) {
    throw new Error('The journey name is invalid.');
  }
  const journey = object(slot.journey);
  const pose = object(journey.pose);
  const radio = object(journey.radio);
  return {
    version: 1,
    id: slot.id,
    name: slot.name.trim(),
    savedAt: number(slot.savedAt, 0, 8.64e15),
    journey: {
      pose: { ...point(pose), yaw: heading(pose.yaw) },
      distance: number(journey.distance, 0, Number.MAX_SAFE_INTEGER),
      throttle: number(journey.throttle, 0, 1),
      arrived: flag(journey.arrived),
      stable: flag(journey.stable),
      cabinLights: flag(journey.cabinLights),
      hour: number(journey.hour, 0, 24),
      flow: flag(journey.flow),
      storm: number(journey.storm, 0, 1),
      headlights: number(journey.headlights, 0, 1),
      battery: number(journey.battery, 0, 1),
      radio: {
        live: flag(radio.live),
        tune: number(radio.tune, 1, 3),
        volume: number(radio.volume, 0, 100),
      },
      route: array(journey.route, 1200).map(point),
      ...(journey.fieldLog === undefined ? {} : { fieldLog: readFieldLog(journey.fieldLog) }),
      prints: array(journey.prints, 96).map(value => {
        const p = object(value);
        const id = number(p.id, 0, Number.MAX_SAFE_INTEGER);
        if (!Number.isInteger(id)) throw new Error('A footprint ID is invalid.');
        return {
          id, worldX: number(p.worldX, -worldLimit, worldLimit),
          worldZ: number(p.worldZ, -worldLimit, worldLimit),
          yaw: heading(p.yaw),
        };
      }),
    },
  };
}

export function parseSave(text: string): Slot {
  if (text.length > MAX_SAVE_BYTES || new TextEncoder().encode(text).byteLength > MAX_SAVE_BYTES) {
    throw new Error('This journey file is too large.');
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a journey save.');
  }
  return readSlot(data);
}

function readSaves(): Slot[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw || raw.length > MAX_SAVES * MAX_SAVE_BYTES) return [];
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  const slots: Slot[] = [];
  for (const item of saved.slice(0, MAX_SAVES)) {
    try {
      const slot = readSlot(item);
      if (!slots.some(existing => existing.id === slot.id)) slots.push(slot);
    } catch {
      // A damaged slot should not hide other journeys.
    }
  }
  return slots.sort((a, b) => b.savedAt - a.savedAt);
}

export function listSaves(): Slot[] {
  try {
    return readSaves();
  } catch {
    return [];
  }
}

export function writeSave(slot: Slot): void {
  const validated = readSlot(slot);
  const saves = readSaves().filter(existing => existing.id !== validated.id);
  if (saves.length >= MAX_SAVES) throw new Error('All journey slots are in use.');
  saves.push(validated);
  localStorage.setItem(storageKey, JSON.stringify(saves));
}

export function removeSave(id: string): void {
  const saves = readSaves();
  const remaining = saves.filter(slot => slot.id !== id);
  if (remaining.length !== saves.length) localStorage.setItem(storageKey, JSON.stringify(remaining));
}

export function storageAvailable(): boolean {
  try {
    const key = storageKey + '.probe';
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
