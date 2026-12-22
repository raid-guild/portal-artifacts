import { expect, test } from '@playwright/test';
import { chapterFor, nearestWell, sites } from '../src/chapter';
import { availableSites, avoidLandmarks, bearingTo, canWalkPastLandmarks, copyFieldLog, targetFor, type FieldLog } from '../src/discovery';
import { parseSave, type Slot } from '../src/saves';

function journey(x: number, z: number): Slot {
  return {
    version: 1, id: 'chapter-chart', name: 'Basin survey', savedAt: 0,
    journey: {
      pose: { x, z, yaw: .3 }, distance: 18, throttle: .29, arrived: false,
      stable: true, cabinLights: true, hour: 16, flow: true, storm: 0, headlights: 0, battery: .76,
      radio: { live: false, tune: 1, volume: 50 },
      route: [{ x: 0, z: 0 }, { x, z }],
      prints: [{ id: 1, worldX: x + 1, worldZ: z - 1, yaw: .3 }],
    },
  };
}

function importJourney(save: Slot) { return parseSave(JSON.stringify(save)); }

test('legacy lake arrivals keep their safe offset, tracks and survey pin on the new chart', () => {
  const save = journey(-407, -13);
  save.journey.arrived = true;
  save.journey.fieldLog = {
    seen: false, recovered: false, notes: '', waypoint: 'pin:1',
    pins: [{ id: 1, x: -407, z: -13, name: 'Arrival', notes: 'Lake ahead' }],
  };
  const imported = importJourney(save);
  const x = sites.oasis.x + 36;
  expect(imported.id).toBe(save.id);
  expect(imported.journey.basinVersion).toBe(2);
  expect(imported.journey.pose).toEqual({ x, z: -13, yaw: .3 });
  expect(imported.journey.route).toEqual([{ x: 0, z: 0 }, { x, z: -13 }]);
  expect(imported.journey.prints[0]).toEqual({ id: 1, worldX: x + 1, worldZ: -14, yaw: .3 });
  expect(targetFor(imported.journey.fieldLog)).toMatchObject({ x, z: -13, name: 'Arrival' });
  expect(importJourney(imported)).toEqual(imported);
});

test('legacy grounded wildlife surveys migrate into named chapter sites', () => {
  const save = journey(-164, -55);
  save.journey.fieldLog = {
    seen: true, recovered: true, notes: '', flowerSurveyPending: 0,
    pins: [{ x: -169, z: -55, id: 2, notes: 'Blooms', name: 'The lee' }],
  };
  const imported = importJourney(save).journey;
  expect(imported.fieldLog?.flowerSurveyPending).toBeUndefined();
  expect(imported.fieldLog?.chapter?.pending).toBe('ridge');
  expect(imported.fieldLog?.pins?.[0]).toMatchObject({ x: sites.ridge.x, z: sites.ridge.z, wellId: 'ridge' });
  expect(imported.pose).toMatchObject({ x: sites.ridge.x + 5, z: sites.ridge.z });
  const atWreck = importJourney(journey(-112, -60)).journey;
  expect(atWreck.pose).toEqual({ x: -112, z: -60, yaw: .3 });
});

test('filed leads and direct visits share a route and keep a portable independent record', () => {
  const log: FieldLog = { seen: true, recovered: true, notes: '', journeySeconds: 1250 };
  expect(availableSites(log)).toEqual(['oasis', 'ridge']);
  const chapter = chapterFor(log);
  chapter.pumpLead = true;
  chapter.visited.push('archive');
  chapter.papers.push('pump');
  chapter.paperTimes = { pump: 360 };
  chapter.harvester = true;
  chapter.harvests = { ridge: { at: 0, count: 2 }, worm2: { at: 1220, count: 1 } };
  log.samples = ['glass', 'flower', 'worm', 'foil', 'mineral', 'water'];
  log.waypoint = 'hollow';
  expect(availableSites(log)).toEqual(['oasis', 'ridge', 'pump', 'archive', 'hollow']);
  expect(targetFor(log)).toEqual(sites.hollow);
  expect(bearingTo(sites.pump, targetFor(log)!)).toBe(37);
  const save = journey(-112, -60);
  save.journey.fieldLog = log;
  expect(importJourney(save).journey.fieldLog).toMatchObject(log);
  const copy = copyFieldLog(log);
  copy.chapter!.harvests!.ridge!.count++;
  copy.chapter!.papers.pop();
  expect(chapter.papers).toEqual(['pump']);
  expect(chapter.harvests.ridge?.count).toBe(2);
  chapter.harvests.worm2!.at = 1251;
  expect(() => importJourney(save)).toThrow();
  chapter.harvests.worm2!.at = 1220;
  chapter.harvests.worm2!.count = 1.5;
  expect(() => importJourney(save)).toThrow();
  chapter.harvests.worm2!.count = 1;
  chapter.papers = [];
  chapter.paperTimes = {};
  expect(() => importJourney(save)).toThrow('The survey waypoint is invalid.');
});

test('the extended route separates the named sites, keeps a direct corridor and respects built walls', () => {
  const regularSpeed = 1.04 / 4.8;
  expect(Math.abs(sites.oasis.x) / regularSpeed / 60).toBeLessThan(50);
  expect((Math.abs(sites.oasis.x) - sites.oasis.radius) / regularSpeed / 60).toBeGreaterThan(40);
  const detour = (Math.hypot(sites.pump.x + 128, sites.pump.z + 60) - sites.pump.radius) / regularSpeed / 60;
  expect(detour).toBeGreaterThan(25);
  expect(detour).toBeLessThan(35);
  const hollow = Math.hypot(sites.pump.x - sites.hollow.x, sites.pump.z - sites.hollow.z) / regularSpeed / 60;
  expect(hollow).toBeGreaterThan(12);
  expect(hollow).toBeLessThan(18);

  const clear = avoidLandmarks({ x: 0, z: 0 }, { x: sites.oasis.x + sites.oasis.radius, z: sites.oasis.z });
  expect(clear).toEqual({ x: sites.oasis.x + sites.oasis.radius, z: sites.oasis.z });
  const { x, z } = sites.pump;
  expect(canWalkPastLandmarks(x - 2, z)).toBe(false); // flywheel guard
  expect(canWalkPastLandmarks(x, z + 1.35)).toBe(true);
  const glancing = avoidLandmarks({ x: x + 31, z: z + 7 }, { x: x - 28, z: z + 7 });
  expect(Math.hypot(glancing.x - x, glancing.z - z)).toBeGreaterThan(11.5);
  expect(glancing.z - z).toBeGreaterThan(7);
  expect(avoidLandmarks({ x, z }, { x: x + 20, z })).toEqual({ x: x + 20, z });
  expect(nearestWell(sites.hollow.x, sites.hollow.z, 'worm')).toBe('hollow');
});
