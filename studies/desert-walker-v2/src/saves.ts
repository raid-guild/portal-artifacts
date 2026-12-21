import { condition, faultIds, fullThrottleSeconds, stormDamageSeconds, stormSheltered, type Condition, type Fault } from './condition';
import { fixedFlowerIds, fixedSite, fixedSiteIds, fixedWellIds, sampleIds, seededSiteIds, seededWellCatalogue,
  type Chapter, type SampleId, type SiteId, type WellId } from './chapter';
import { cultureBatchSteps, cultureTrailSteps, legacyCultureContacts, maxCultureContacts, type Culture } from './culture';
import { gardenerReady, graftReady, intakeComparisonAvailable } from './research';
import { maxArchivedGroves, type GroveAnchor } from './gardener-history';
import { harvestedTotals } from './harvest';
import type { Layout } from './well-layout';
import { availableSites, isWaypoint, MAX_FIELD_NOTES, MAX_WAYPOINT_NAME, MAX_WAYPOINT_NOTES, MAX_WAYPOINTS, type FieldLog } from './discovery';

export type Journey = {
  basinVersion?: 2;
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
  checkpointFor?: string;
  checkpointKind?: 'graft';
  journey: Journey;
};

export const MAX_SAVES = 12;
export const MAX_SAVE_NAME = 48;
// Allow an indented export with a full route, footprints, notes and growth map.
export const MAX_SAVE_BYTES = 512 * 1024;
const storageKey = 'the-long-crossing.journeys.v1';
const worldLimit = 1_000_000;
const headingLimit = Math.PI * 2;
const maxPrints = 96;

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

function readLayout(value: unknown): Layout {
  const layout = object(value);
  if (layout.version !== 1) throw new Error('This survey layout is unsupported.');
  const seed = number(layout.seed, 0, 0xffffffff);
  if (!Number.isInteger(seed)) throw new Error('The survey seed is invalid.');
  return { version: 1, seed };
}

function readCulture(value: unknown, journeySeconds: number, samples?: SampleId[]): Culture {
  const source = object(value);
  const culture: Culture = {};
  const legacy = source.ledger === undefined;
  if (!legacy && source.ledger !== 2 || legacy && (source.legacyPairsUsed !== undefined || source.discardedSteps !== undefined)) {
    throw new Error('The culture ledger version is invalid.');
  }
  for (const key of ['flower', 'worm', 'shoot', 'trial', 'armed', 'intakeCompared'] as const) {
    if (source[key] === undefined) continue;
    if (source[key] !== true) throw new Error('The culture record is invalid.');
    culture[key] = true;
  }
  if ((culture.flower && !samples?.includes('flower')) ||
      (culture.worm && !samples?.includes('worm')) ||
      (culture.shoot && !(culture.flower && culture.worm)) ||
      ((culture.trial || culture.armed) && !culture.shoot)) throw new Error('The culture record is incomplete.');
  if (source.pairsUsed !== undefined) {
    const maximum = legacy ? legacyCultureContacts / cultureBatchSteps : Math.floor(Number.MAX_SAFE_INTEGER / cultureTrailSteps);
    culture.pairsUsed = number(source.pairsUsed, 1, maximum);
    if (!culture.shoot || !Number.isInteger(culture.pairsUsed)) throw new Error('The vat ledger is invalid.');
  }
  const pairs = culture.pairsUsed ?? 0;
  const oldPairs = legacy ? pairs : source.legacyPairsUsed === undefined
    ? 0 : number(source.legacyPairsUsed, 1, Math.min(pairs, legacyCultureContacts / cultureBatchSteps));
  if (!Number.isInteger(oldPairs)) throw new Error('The legacy vat ledger is invalid.');
  if (oldPairs) culture.legacyPairsUsed = oldPairs;
  if (source.remaining !== undefined) {
    const batch = pairs === oldPairs ? cultureBatchSteps : cultureTrailSteps;
    culture.remaining = number(source.remaining, 1, batch - 1);
    if (!pairs || (legacy && culture.armed) || !Number.isInteger(culture.remaining)) {
      throw new Error('The Propagation charge is invalid.');
    }
  }
  const maxContacts = legacy ? legacyCultureContacts : maxCultureContacts;
  if (source.trail !== undefined) {
    if (!culture.trial && !culture.pairsUsed) throw new Error('The culture trail is invalid.');
    let lastPlanting = 0;
    culture.trail = array(source.trail, maxContacts).map(value => {
      const contact = !legacy && Array.isArray(value) && value.length === 4
        ? { worldX: value[0], worldZ: value[1], yaw: value[2], at: value[3] }
        : object(value);
      const at = number(contact.at, lastPlanting, journeySeconds);
      lastPlanting = at;
      return {
        worldX: number(contact.worldX, -worldLimit, worldLimit),
        worldZ: number(contact.worldZ, -worldLimit, worldLimit),
        yaw: heading(contact.yaw),
        at,
      };
    });
  }
  const contacts = culture.trail?.length ?? 0;
  if (source.discardedSteps !== undefined) {
    culture.discardedSteps = number(source.discardedSteps, cultureBatchSteps, Number.MAX_SAFE_INTEGER - maxCultureContacts);
    if (culture.discardedSteps % cultureBatchSteps || contacts <= maxContacts - cultureBatchSteps) {
      throw new Error('The retained Propagation trail is invalid.');
    }
  }
  const lifetimeContacts = contacts + (culture.discardedSteps ?? 0);
  const planted = oldPairs * cultureBatchSteps + (pairs - oldPairs) * cultureTrailSteps - (culture.remaining ?? 0);
  if (lifetimeContacts < planted || lifetimeContacts - planted > (culture.trial ? cultureBatchSteps : 0) ||
      (legacy && (contacts + (culture.remaining ?? 0) > maxContacts ||
        culture.armed && contacts + cultureBatchSteps > maxContacts))) {
    throw new Error('The culture trail does not match the Propagation charge.');
  }
  if (source.gardenerFrom !== undefined) {
    const start = number(source.gardenerFrom, 0, lifetimeContacts);
    if (legacy || !Number.isSafeInteger(start)) throw new Error('The Gardener retrofit record is invalid.');
    culture.gardenerFrom = start;
  }
  if (source.groves !== undefined) {
    if (culture.gardenerFrom === undefined || culture.discardedSteps === undefined) {
      throw new Error('The Gardener grove history has no corresponding trail.');
    }
    const discarded = culture.discardedSteps;
    const lastTime = culture.trail?.[0]?.at ?? journeySeconds;
    let previousSeed = culture.gardenerFrom;
    let previousTime = 0;
    culture.groves = array(source.groves, maxArchivedGroves).map(value => {
      if (!Array.isArray(value) || value.length !== 5) throw new Error('A Gardener grove anchor is malformed.');
      const [x, z, yaw, at, seed] = value;
      const start = number(at, previousTime, lastTime);
      const index = number(seed, previousSeed + 1, discarded);
      if (!Number.isSafeInteger(index)) throw new Error('A Gardener grove anchor has an invalid index.');
      previousTime = start;
      previousSeed = index;
      return [number(x, -worldLimit, worldLimit), number(z, -worldLimit, worldLimit), heading(yaw), start, index] satisfies GroveAnchor;
    });
  }
  if (!legacy || culture.armed || pairs) culture.ledger = 2;
  if (legacy && culture.remaining) culture.armed = true;
  return culture;
}

function readChapter(value: unknown, journeySeconds: number, samples?: SampleId[]): Chapter {
  const source = object(value);
  const layout = source.layout === undefined ? undefined : readLayout(source.layout);
  const siteIds: readonly SiteId[] = layout ? seededSiteIds : fixedSiteIds;
  const wellIds: readonly WellId[] = layout ? seededWellCatalogue : fixedWellIds;
  function list(values: unknown) {
    const ids = array(values, siteIds.length).map(value => {
      if (!siteIds.includes(value as SiteId)) throw new Error('Unknown chapter site.');
      return value as SiteId;
    });
    if (new Set(ids).size !== ids.length) throw new Error('Duplicate chapter site.');
    return ids;
  }
  const visited = list(source.visited);
  const surveyed = list(source.surveyed);
  const papers = list(source.papers);
  const pending = source.pending as SiteId | undefined;
  if (pending !== undefined && (!siteIds.includes(pending) || surveyed.includes(pending))) {
    throw new Error('The pending chapter survey is invalid.');
  }
  if (papers.some(id => !fixedSite(id)?.note)) throw new Error('The field paper is unknown.');
  if (source.harvester !== undefined && source.harvester !== true ||
      source.pumpLead !== undefined && source.pumpLead !== true) {
    throw new Error('The chapter equipment or leads are invalid.');
  }
  const harvests: NonNullable<Chapter['harvests']> = {};
  if (source.harvests !== undefined) {
    if (!source.harvester) throw new Error('Missing survey harvester.');
    for (const [key, value] of Object.entries(object(source.harvests))) {
      const id = key as WellId;
      if (!wellIds.includes(id)) throw new Error('Unknown harvest well.');
      const record = object(value);
      const count = number(record.count, 1, Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(count)) throw new Error('Invalid harvest count.');
      harvests[id] = { at: number(record.at, 0, journeySeconds), count };
    }
  }
  const paperTimes: NonNullable<Chapter['paperTimes']> = {};
  if (source.paperTimes !== undefined) {
    for (const [key, value] of Object.entries(object(source.paperTimes))) {
      const id = key as SiteId;
      if (!papers.includes(id)) throw new Error('Unknown dated field paper.');
      paperTimes[id] = number(value, 0, journeySeconds);
    }
  }
  const culture = source.culture === undefined ? undefined : readCulture(source.culture, journeySeconds, samples);
  const chapter: Chapter = {
    visited, surveyed, papers,
    ...(layout === undefined ? {} : { layout }),
    ...(pending === undefined ? {} : { pending }),
    ...(source.harvester ? { harvester: true } : {}),
    ...(source.pumpLead ? { pumpLead: true } : {}),
    ...(source.harvests === undefined ? {} : { harvests }),
    ...(source.paperTimes === undefined ? {} : { paperTimes }),
    ...(culture === undefined ? {} : { culture }),
  };
  if (culture?.intakeCompared && !intakeComparisonAvailable({ chapter, samples })) {
    throw new Error('The intake comparison needs the Sirocco log, water specimen and cultivated shoot.');
  }
  if (culture?.gardenerFrom !== undefined && !gardenerReady({ chapter, samples })) {
    throw new Error('The Gardener retrofit needs completed agricultural research.');
  }
  if (culture?.armed || culture?.pairsUsed) {
    const loads = harvestedTotals(chapter);
    // A legacy armed batch reserved one pair. Current saves can wait with empty vats.
    const legacyArmed = object(source.culture).ledger === undefined && object(source.culture).armed === true;
    const required = (culture.pairsUsed ?? 0) + (legacyArmed ? 1 : 0);
    if (!chapter.harvester || loads.flower < required || loads.worm < required) {
      throw new Error('The Propagation charge needs material from both vats.');
    }
  }
  return chapter;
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
  const journeySeconds = log.journeySeconds === undefined ? undefined : number(log.journeySeconds, 0, Number.MAX_SAFE_INTEGER);
  const samples = log.samples === undefined ? undefined : array(log.samples, sampleIds.length).map(item => {
    if (!sampleIds.includes(item as SampleId)) throw new Error('Unknown specimen.');
    return item as SampleId;
  });
  if (samples && new Set(samples).size !== samples.length) throw new Error('Duplicate specimen.');
  const chapter = log.chapter === undefined ? undefined : readChapter(log.chapter, journeySeconds ?? 0, samples);
  if (log.contractFulfilled !== undefined && (log.contractFulfilled !== true || !chapter?.papers.includes('oasis'))) {
    throw new Error('The contract completion record requires the Sirocco intake log.');
  }
  const grafted = log.grafted === true;
  if (log.grafted !== undefined && (!grafted || chapter?.culture?.gardenerFrom === undefined ||
      chapter.culture.armed || !graftReady({
        chapter, samples, labShutdown: log.labShutdown === true, graftSeen: log.graftSeen === true,
      }))) {
    throw new Error('The Graft record requires the Gardener and the Lab 7 evidence.');
  }
  if (!grafted && log.graftTrail !== undefined) throw new Error('The Graft trail requires a merged Walker.');
  const graftTrail = log.graftTrail === undefined ? undefined : array(log.graftTrail, 512).map(point);
  const siteIds: readonly SiteId[] = chapter?.layout ? seededSiteIds : fixedSiteIds;
  const wellIds: readonly WellId[] = chapter?.layout ? seededWellCatalogue : fixedWellIds;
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
    const wellId = pin.wellId as WellId | undefined;
    if (wellId !== undefined && !wellIds.includes(wellId)) throw new Error('The marked well is invalid.');
    return { ...point(pin), id, name: pin.name.trim(), notes: pin.notes, ...(wellId === undefined ? {} : { wellId }) };
  });
  const waypoint = log.waypoint;
  if (chapter?.pumpLead && !recovered) throw new Error('Missing survey page.');
  if (waypoint !== undefined && (!isWaypoint(waypoint, pins, siteIds) ||
      (siteIds.includes(waypoint as SiteId) && !availableSites({ seen, recovered, notes: '', chapter }).includes(waypoint as SiteId)))) {
    throw new Error('The survey waypoint is invalid.');
  }
  return {
    seen, recovered, notes: log.notes,
    ...(chapter === undefined ? {} : { chapter }),
    ...(samples ? { samples } : {}),
    ...(savedCondition ? { condition: savedCondition } : {}),
    ...(log.cruiseSeconds === undefined ? {} : { cruiseSeconds: number(log.cruiseSeconds, 0, 60) }),
    ...(journeySeconds === undefined ? {} : { journeySeconds }),
    ...(log.relayReceived === undefined ? {} : { relayReceived: flag(log.relayReceived) }),
    ...(log.roamerSurveyed === undefined ? {} : { roamerSurveyed: flag(log.roamerSurveyed) }),
    ...(log.roamerRead === undefined ? {} : { roamerRead: flag(log.roamerRead) }),
    ...(log.labRecording === undefined ? {} : { labRecording: flag(log.labRecording) }),
    ...(log.labPhoto === undefined ? {} : { labPhoto: flag(log.labPhoto) }),
    ...(log.labShutdown === undefined ? {} : { labShutdown: flag(log.labShutdown) }),
    ...(log.graftSeen === undefined ? {} : { graftSeen: flag(log.graftSeen) }),
    ...(grafted ? { grafted: true as const } : {}),
    ...(graftTrail === undefined ? {} : { graftTrail }),
    ...(log.contractFulfilled === true ? { contractFulfilled: true as const } : {}),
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

type BasinPoint = { x: number; z: number };
const legacyAnchors: { id?: WellId | 'oasis'; old: BasinPoint; range: number }[] = [
  { id: 'oasis', old: { x: -443, z: -12 }, range: 72 },
  { id: 'ridge', old: { x: -169, z: -55 }, range: 21 },
  { id: 'flower2', old: { x: -128, z: 76 }, range: 22 },
  { id: 'flower3', old: { x: -274, z: 78 }, range: 22 },
  { id: 'flower4', old: { x: -327, z: -78 }, range: 22 },
  { id: 'worm1', old: { x: -154, z: -41 }, range: 16 },
  { old: { x: -128, z: -60 }, range: 24 },
];

export function migratedPoint<T extends BasinPoint>(point: T, arrival = false, linkWell = false): T {
  let local = arrival ? legacyAnchors[0] : undefined;
  if (!local) {
    let distance = Infinity;
    for (const anchor of legacyAnchors) {
      const gap = Math.hypot(point.x - anchor.old.x, point.z - anchor.old.z);
      if (gap <= anchor.range && gap < distance) {
        local = anchor;
        distance = gap;
      }
    }
  }
  if (!local?.id) return point;
  const target = fixedSite(local.id)!;
  return {
    ...point, x: point.x + target.x - local.old.x, z: point.z + target.z - local.old.z,
    ...(linkWell && local.id !== 'oasis' ? { wellId: local.id } : {}),
  };
}

function migrateBasin(journey: Journey) {
  if (journey.basinVersion === 2) return journey;
  const { fieldLog, arrived } = journey;
  const chapter = fieldLog?.chapter;
  if (fieldLog && !chapter && (fieldLog.flowerSurveyPending !== undefined || fieldLog.wormSurveyPending)) {
    fieldLog.chapter = {
      visited: [], surveyed: [], papers: [],
      pending: fieldLog.wormSurveyPending ? 'worm1' : fixedFlowerIds[fieldLog.flowerSurveyPending!],
    };
  }
  journey.pose = migratedPoint(journey.pose, arrived);
  journey.route = journey.route.map(value => migratedPoint(value));
  journey.prints = journey.prints.map(({ worldX, worldZ, ...print }) => {
    const point = migratedPoint({ x: worldX, z: worldZ });
    return { ...print, worldX: point.x, worldZ: point.z };
  });
  if (fieldLog) {
    delete fieldLog.flowerSurveyPending;
    delete fieldLog.wormSurveyPending;
  }
  if (fieldLog?.pins) fieldLog.pins = fieldLog.pins.map(pin => migratedPoint(pin, false, true));
  journey.basinVersion = 2;
  return journey;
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
  const parent = slot.checkpointFor;
  if (parent !== undefined && (typeof parent !== 'string' ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(parent) || parent === slot.id)) {
    throw new Error('The parent journey ID is invalid.');
  }
  if (slot.checkpointKind !== undefined && (slot.checkpointKind !== 'graft' || parent === undefined)) {
    throw new Error('The checkpoint type is invalid.');
  }
  const journey = object(slot.journey);
  const pose = object(journey.pose);
  const radio = object(journey.radio);
  if (journey.basinVersion !== undefined && journey.basinVersion !== 2) {
    throw new Error('This survey chart is unsupported.');
  }
  const fieldLog = journey.fieldLog === undefined ? undefined : readFieldLog(journey.fieldLog);
  const storm = number(journey.storm, 0, 1);
  return {
    version: 1,
    id: slot.id,
    name: slot.name.trim(),
    savedAt: number(slot.savedAt, 0, 8.64e15),
    ...(typeof parent === 'string' ? { checkpointFor: parent } : {}),
    ...(slot.checkpointKind === 'graft' ? { checkpointKind: 'graft' as const } : {}),
    journey: migrateBasin({
      ...(journey.basinVersion === 2 ? { basinVersion: 2 } : {}),
      pose: { ...point(pose), yaw: heading(pose.yaw) },
      distance: number(journey.distance, 0, Number.MAX_SAFE_INTEGER),
      throttle: number(journey.throttle, 0, 1),
      arrived: flag(journey.arrived),
      stable: flag(journey.stable),
      cabinLights: flag(journey.cabinLights),
      hour: number(journey.hour, 0, 24),
      flow: flag(journey.flow),
      storm: stormSheltered(fieldLog) ? 0 : storm,
      headlights: number(journey.headlights, 0, 1),
      battery: number(journey.battery, 0, 1),
      radio: {
        live: flag(radio.live),
        tune: number(radio.tune, 1, 3),
        volume: number(radio.volume, 0, 100),
      },
      route: array(journey.route, 1200).map(point),
      ...(fieldLog ? { fieldLog } : {}),
      prints: array(journey.prints, maxPrints).map(value => {
        const p = object(value);
        const id = number(p.id, 0, Number.MAX_SAFE_INTEGER);
        if (!Number.isInteger(id)) throw new Error('A footprint ID is invalid.');
        return {
          id, worldX: number(p.worldX, -worldLimit, worldLimit),
          worldZ: number(p.worldZ, -worldLimit, worldLimit),
          yaw: heading(p.yaw),
        };
      }),
    }),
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

function storeSaves(saves: readonly Slot[]) {
  const packed = saves.map(slot => {
    const log = slot.journey.fieldLog;
    const chapter = log?.chapter;
    const culture = chapter?.culture;
    if (culture?.ledger !== 2 || !culture.trail) return slot;
    // Local storage uses UTF-16. Keep the object keys in exported files, while
    // packing repeated contact fields in the browser's save collection.
    const trail = culture.trail.map(({ worldX, worldZ, yaw, at }) => [worldX, worldZ, yaw, at]);
    return { ...slot, journey: { ...slot.journey, fieldLog: { ...log, chapter: {
      ...chapter, culture: { ...culture, trail },
    } } } };
  });
  localStorage.setItem(storageKey, JSON.stringify(packed));
}

export function writeSave(slot: Slot): void {
  const validated = readSlot(slot);
  const saves = readSaves().filter(existing => existing.id !== validated.id);
  if (saves.length >= MAX_SAVES) throw new Error('All journey slots are in use.');
  saves.push(validated);
  storeSaves(saves);
}

export function removeSave(id: string): void {
  const saves = readSaves();
  const remaining = saves.filter(slot => slot.id !== id);
  if (remaining.length !== saves.length) storeSaves(remaining);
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
