import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { chapterSampleSites, sampleIds, sites } from '../src/chapter';
import { stormAt } from '../src/condition';
import { availableSites, avoidLandmarks, avoidWreck, canWalkPastLandmarks, WRECK, type FieldLog } from '../src/discovery';
import { nextSurvey, surveyKind } from '../src/expedition';
import { aimForStairs } from '../src/outside';
import { parseSave } from '../src/saves';

test('filed papers reveal one bearing while visual discoveries remain independent', () => {
  const log: FieldLog = { seen: false, recovered: false, notes: '', chapter: {
    visited: [], surveyed: [], papers: [],
  } };
  expect(availableSites(log)).toEqual(['oasis']);
  const steps = [['archive', 'greenhouse'], ['greenhouse', 'relay'], ['relay', 'watchtower'], ['watchtower', 'lab']] as const;
  for (const [id, lead] of steps) {
    expect(availableSites(log)).not.toContain(lead);
    log.chapter!.papers.push(id);
    expect(availableSites(log)).toContain(lead);
  }
  const tower = sites.watchtower;
  expect(nextSurvey({ seen: false, recovered: false, notes: '' }, {
    x: tower.x + 22, z: tower.z, yaw: 0,
  }).target).toBe('watchtower');
  expect(surveyKind('watchtower')).toBe('watchtower');
  expect(surveyKind('lab')).toBe('lab');
  expect(nextSurvey({ seen: false, recovered: false, notes: '' }, {
    x: sites.lab.x, z: sites.lab.z + 27, yaw: -Math.PI / 2,
  }).target).toBe('lab');
});

test('the greenhouse door and abandoned relay grounds are walkable around solid structures', () => {
  const greenhouse = sites.greenhouse;
  for (const [x, z] of [[0, 6.5], [0, 4], [0, -2]]) {
    expect(canWalkPastLandmarks(greenhouse.x + x, greenhouse.z + z)).toBe(true);
  }
  expect(canWalkPastLandmarks(greenhouse.x + 6.5, greenhouse.z)).toBe(false);
  expect(canWalkPastLandmarks(greenhouse.x, greenhouse.z - 6.5)).toBe(false);
  const relay = sites.relay;
  expect(canWalkPastLandmarks(relay.x, relay.z)).toBe(true);
  expect(canWalkPastLandmarks(relay.x, relay.z + 9.9)).toBe(true);
  expect(canWalkPastLandmarks(relay.x, relay.z + 10.7)).toBe(false);
  expect(canWalkPastLandmarks(relay.x + 4.14, relay.z - 8.83)).toBe(false);
  expect(canWalkPastLandmarks(relay.x - 7.5, relay.z - 6.65)).toBe(false);
  expect(canWalkPastLandmarks(relay.x, relay.z + 11.5)).toBe(true);
  for (const [id, radius] of [['greenhouse', 16], ['relay', 16], ['watchtower', 11.5]] as const) {
    const site = sites[id];
    const next = avoidLandmarks({ x: site.x + 30, z: site.z }, { x: site.x - 30, z: site.z });
    expect(next.x - site.x).toBeCloseTo(radius, 8);
  }
});

test('stairs guidance leaves the greenhouse through the open door', () => {
  // The player entered via the door then walked around to the opposite side.
  // A direct line back to the parked Walker would cross the greenhouse wall.
  const flag = Object.getOwnPropertyDescriptor(globalThis, '__GAME__');
  Reflect.set(globalThis, '__GAME__', true);
  try {
    const { x, z } = sites.greenhouse;
    const frame = {
      toBasin: (localX: number, localZ: number) => ({ x: x + localX, z: z - 16 + localZ }),
      fromBasin: (basinX: number, basinZ: number) => ({ x: basinX - x, z: basinZ - (z - 16) }),
    };
    const landing = { x: 0, z: 1 };
    const doorway = aimForStairs(0, 14, landing, [], undefined, frame,
      (localX, localZ) => {
        const point = frame.toBasin(localX, localZ);
        return canWalkPastLandmarks(point.x, point.z);
      });
    expect(doorway.x).toBeCloseTo(0);
    expect(doorway.z).toBeGreaterThan(21.5);
  } finally {
    if (flag) Object.defineProperty(globalThis, '__GAME__', flag);
    else Reflect.deleteProperty(globalThis, '__GAME__');
  }
});

test('the eight specimens and site records fit in a portable journey', () => {
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-8-Archive.json', 'utf8'));
  const log = slot.journey.fieldLog!;
  log.samples = [...sampleIds];
  log.chapter = {
    visited: ['archive', 'greenhouse', 'relay', 'watchtower'],
    surveyed: ['greenhouse', 'relay'],
    papers: ['archive', 'greenhouse', 'relay'],
    pending: 'watchtower',
    paperTimes: { relay: 8 },
  };
  log.waypoint = 'watchtower';
  const imported = parseSave(JSON.stringify(slot));
  expect(imported.journey.fieldLog).toEqual(log);
  expect(availableSites(imported.journey.fieldLog)).toContain('watchtower');
  log.chapter.papers = [];
  log.chapter.visited = [];
  delete log.chapter.paperTimes;
  expect(() => parseSave(JSON.stringify(slot))).toThrow('The survey waypoint is invalid.');
});

test('the archive and perimeter fixtures already have the plume dispatch on file', () => {
  for (const name of ['8-Archive', '84-Greenhouse', '84-Relay', '84-Watchtower']) {
    const slot = parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));
    expect(slot.journey.fieldLog?.relayReceived, name).toBe(true);
  }
});

test('the four approach saves continue the same travelled route and filing history', () => {
  const approaches = [
    ['8-Archive', 'archive'],
    ['84-Greenhouse', 'greenhouse'],
    ['84-Relay', 'relay'],
    ['84-Watchtower', 'watchtower'],
  ] as const;
  const history = ['ridge', 'pump', 'hollow', 'archive', 'greenhouse', 'relay'] as const;
  let prior: ReturnType<typeof parseSave>['journey'] | undefined;
  for (const [index, [name, site]] of approaches.entries()) {
    const { journey } = parseSave(readFileSync('game-tests/fixtures/Walker-' + name + '.json', 'utf8'));
    const { fieldLog, route, pose, prints } = journey;
    const { chapter, journeySeconds } = fieldLog!;
    expect(chapter?.layout).toEqual({ version: 1, seed: 0 });
    expect(fieldLog?.waypoint).toBe(site);
    expect(route[0]).toEqual({ x: 0, z: 0 });
    expect(route.at(-1)).toEqual({ x: pose.x, z: pose.z });
    expect(prints.length).toBeGreaterThan(0);
    expect(prints.every(print => Math.hypot(print.worldX - pose.x, print.worldZ - pose.z) < 24)).toBe(true);
    if (prior) {
      expect(route.slice(0, prior.route.length)).toEqual(prior.route);
      expect(journeySeconds!).toBeGreaterThan(prior.fieldLog!.journeySeconds!);
    }
    let length = 0;
    for (let i = 1; i < route.length; i++) {
      const start = route[i - 1], end = route[i];
      const gap = Math.hypot(start.x - end.x, start.z - end.z);
      expect(gap).toBeLessThan(12.01);
      expect(avoidLandmarks(start, avoidWreck(start, { ...end }))).toEqual(end);
      length += gap;
    }
    expect(journey.distance).toBeCloseTo(length, 1);
    expect(journeySeconds!).toBeGreaterThan(length * 2);
    for (let step = 0; step <= 100; step += 5) expect(stormAt(journeySeconds! + step)).toBe(0);
    expect(route.some(({ x, z }) => Math.hypot(x - WRECK.x, z - WRECK.z) < 17)).toBe(true);
    const papers = history.slice(0, index + 3);
    expect(chapter!.papers).toEqual(papers);
    expect(chapter!.visited).toEqual(papers);
    expect(chapter!.surveyed).toEqual(papers);
    let previousTime = 0;
    for (const id of papers) {
      const filed = chapter!.paperTimes![id]!;
      expect(filed).toBeGreaterThan(previousTime);
      expect(filed).toBeLessThan(journeySeconds!);
      expect(route.some(({ x, z }) => Math.hypot(x - sites[id].x, z - sites[id].z) <= sites[id].radius)).toBe(true);
      const sample = id === 'ridge' ? 'flower' : id === 'hollow' ? 'worm' : chapterSampleSites[id];
      expect(fieldLog!.samples).toContain(sample);
      previousTime = filed;
    }
    prior = journey;
  }
});
