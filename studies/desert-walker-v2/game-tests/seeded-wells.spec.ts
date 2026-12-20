import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { activateLayout, fixedSiteIds, fixedWellIds, flowerIds, nearestWell, siteIds, sites, wellIds, wormIds } from '../src/chapter';
import { availableSites, copyFieldLog, targetFor, WRECK } from '../src/discovery';
import { nextSurvey, withinSite } from '../src/expedition';
import { collectHarvest, harvestRemaining, ripe, vatTotals } from '../src/harvest';
import { parseSave } from '../src/saves';
import { wellLayout, type SeededWellId } from '../src/well-layout';

const seeded = () => parseSave(readFileSync('game-tests/fixtures/Walker-8-Seeded-Wells.json', 'utf8'));
const approach = () => parseSave(readFileSync('game-tests/fixtures/Walker-8-Seeded-Approach.json', 'utf8'));
const legacy = () => parseSave(readFileSync('game-tests/fixtures/Walker-8-Crosswind.json', 'utf8'));
const roundTrip = (slot: ReturnType<typeof seeded>) => parseSave(JSON.stringify(slot));
const gap = (a: {x: number; z: number}, b: {x: number; z: number}) => Math.hypot(a.x - b.x, a.z - b.z);

test.afterEach(() => activateLayout());

test('seeded troughs vary between journeys and stay clear of the direct route and known sites', () => {
  const first = wellLayout(141217);
  expect(wellLayout(141217)).toEqual(first);
  expect(wellLayout(0)).not.toEqual(first);
  expect(wellLayout(0xffffffff)).not.toEqual(wellLayout(0));
  const candidates = new Map<SeededWellId, Map<string, {x: number; z: number}>>();
  const clearanceViolations: { seed: number; id: SeededWellId }[] = [];
  for (let seed = 0; seed < 512; seed++) {
    const wells = wellLayout(seed).slice(0, 4);
    for (const well of wells) {
      const known = candidates.get(well.id) ?? new Map();
      known.set(well.x + ',' + well.z, well);
      candidates.set(well.id, known);
      const directZ = well.x * sites.oasis.z / sites.oasis.x;
      if (gap(well, WRECK) <= 47 || gap(well, sites.oasis) <= 74 ||
          fixedSiteIds.some(id => gap(well, sites[id]) <= sites[id].radius + 29) ||
          Math.abs(well.z - directZ) <= 35 ||
          wells.some(other => other.id !== well.id && gap(well, other) <= 50)) {
        clearanceViolations.push({ seed, id: well.id });
      }
    }
  }
  expect(clearanceViolations).toEqual([]);
  for (const known of candidates.values()) {
    expect(known.size).toBe(6);
    const distinct: {x: number; z: number}[] = [];
    for (const point of known.values()) {
      if (distinct.every(other => gap(point, other) > 45)) distinct.push(point);
    }
    expect(distinct).toHaveLength(3);
  }
});

test('seeded roadside beds are spread along the major crossings while keeping clear of their approaches', () => {
  const landing = { x: 0, z: 0 };
  const { archive, greenhouse, hollow, oasis, pump, relay, ridge, watchtower } = sites;
  const legs = [
    [landing, oasis], [landing, WRECK], [WRECK, ridge], [ridge, pump],
    [pump, hollow], [hollow, archive], [pump, archive], [archive, greenhouse],
    [greenhouse, relay], [relay, watchtower], [oasis, archive], [oasis, watchtower],
  ];
  const violations: string[] = [];
  for (const seed of [...Array.from({ length: 512 }, (_, index) => index), 141217, 0xffffffff]) {
    const wells = wellLayout(seed);
    const roadside = wells.slice(4);
    for (const well of roadside) {
      if (gap(well, WRECK) < 47 || fixedSiteIds.some(id => gap(well, sites[id]) < sites[id].radius + 22) ||
          wells.some(other => other !== well && gap(well, other) < 27)) {
        violations.push(`${seed} ${well.id} clearance`);
      }
    }
    for (const [from, to] of legs) {
      const dx = to.x - from.x, dz = to.z - from.z;
      const length = Math.hypot(dx, dz);
      const positions = roadside.flatMap(well => {
        const x = well.x - from.x, z = well.z - from.z;
        const along = (x * dx + z * dz) / length;
        const sideways = Math.abs(x * dz - z * dx) / length;
        return along > 0 && along < length && sideways >= 16 && sideways <= 42 ? [along] : [];
      }).sort((a, b) => a - b);
      const samples = [0, ...positions, length];
      if (!positions.length || samples.some((point, index) => index > 0 && point - samples[index - 1] > 165)) {
        violations.push(`${seed} leg ${from.x},${from.z} to ${to.x},${to.z}`);
      }
    }
  }
  expect(violations.slice(0, 20)).toEqual([]);
});

test('opening another save for validation leaves the active campaign and legacy catalogue intact', () => {
  const slot = seeded();
  const log = slot.journey.fieldLog!;
  expect(log.chapter?.layout).toEqual({ version: 1, seed: 141217 });
  expect(wellIds).toEqual(fixedWellIds);
  expect(roundTrip(slot).journey.fieldLog).toEqual(log);
  activateLayout(log.chapter?.layout);
  const active = sites.flower5;
  expect(active).toMatchObject({ x: -221, z: -42, kind: 'flower' });
  expect(flowerIds.slice(4, 6)).toEqual(['flower5', 'flower6']);
  expect(wormIds.slice(3, 5)).toEqual(['worm3', 'worm4']);
  expect(nearestWell(active.x, active.z)).toBe('flower5');

  const other = seeded();
  other.journey.fieldLog!.chapter!.layout!.seed = 0xffffffff;
  expect(roundTrip(other).journey.fieldLog?.chapter?.layout?.seed).toBe(0xffffffff);
  expect(sites.flower5).toBe(active);
  expect(legacy().journey.fieldLog!.chapter?.layout).toBeUndefined();
  const oldRidge = sites.ridge;
  activateLayout();
  expect(siteIds).toEqual(fixedSiteIds);
  expect(wellIds).toEqual(fixedWellIds);
  expect(sites.ridge).toBe(oldRidge);
  expect(Object.hasOwn(sites, 'flower5')).toBe(false);
});

test('import rejects invalid layout seeds and foreign site references', () => {
  activateLayout({ version: 1, seed: 141217 });
  for (const layout of [{ version: 2, seed: 1 }, { version: 1, seed: -1 },
    { version: 1, seed: 0xffffffff + 1 }, { version: 1, seed: 5.2 }, { version: 1, seed: '0' }, null]) {
    const slot = seeded();
    Object.assign(slot.journey.fieldLog!.chapter!, { layout });
    expect(() => roundTrip(slot)).toThrow();
  }
  const illegal = [
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.chapter!.visited.push('flower5'); },
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.chapter!.surveyed.push('worm4'); },
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.chapter!.pending = 'flower6'; },
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.waypoint = 'flower5'; },
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.pins = [{ id: 1, x: -221, z: -42, name: 'Well', notes: '', wellId: 'flower5' }]; },
    (slot: ReturnType<typeof seeded>) => { slot.journey.fieldLog!.chapter!.harvests = { worm3: { at: 0, count: 1 } }; },
  ];
  for (const alter of illegal) {
    const slot = legacy();
    alter(slot);
    expect(() => roundTrip(slot)).toThrow();
  }
  const noPaper = seeded();
  noPaper.journey.fieldLog!.chapter!.papers.push('flower5');
  expect(() => roundTrip(noPaper)).toThrow(/field paper/);
});

test('first unnamed sites can trigger a flyby and then leave later beds for optional surveys', () => {
  const slot = approach();
  const log = slot.journey.fieldLog!;
  activateLayout(log.chapter?.layout);
  const pose = (id: typeof siteIds[number]) => ({ ...sites[id], yaw: 0 });
  expect(availableSites(log)).not.toContain('flower5');
  expect(nextSurvey(log, pose('flower5')).target).toBe('flower5');
  log.chapter!.pending = 'flower5';
  expect(roundTrip(slot).journey.fieldLog?.chapter?.pending).toBe('flower5');
  delete log.chapter!.pending;
  log.chapter!.visited.push('flower5');
  log.chapter!.surveyed.push('flower5');
  log.flowersShown = true;
  expect(nextSurvey(log, pose('flower6')).target).not.toBe('flower6');
  expect(withinSite(sites.flower6.x, sites.flower6.z)).toBe('flower6');
  expect(availableSites(log)).toContain('flower5');
  expect(availableSites(log)).not.toContain('flower6');

  expect(nextSurvey(log, pose('worm3')).target).toBe('worm3');
  log.wormsShown = true;
  log.chapter!.surveyed.push('worm3');
  expect(nextSurvey(log, pose('worm4')).target).not.toBe('worm4');
  expect(nextSurvey(log, pose('hollow')).target).toBe('hollow');

  const roadside = pose('worm6');
  expect(nextSurvey(log, roadside, true).target).not.toBe('worm6');
  log.chapter!.surveyed.push(...fixedSiteIds);
  expect(nextSurvey(log, roadside, true).clearance).toBeGreaterThan(20);
});

test('a linked pin and independently timed harvests survive an export and return', () => {
  const slot = seeded();
  const log = slot.journey.fieldLog!;
  activateLayout(log.chapter?.layout);
  const { x, z } = sites.flower5;
  log.pins = [{ id: 1, x, z, name: 'Rust on the lee', notes: 'Return when the stain blooms again.', wellId: 'flower5' }];
  log.waypoint = 'pin:1';
  const copy = copyFieldLog(log);
  expect(copy.chapter?.layout).toEqual(log.chapter?.layout);
  expect(copy.chapter?.layout).not.toBe(log.chapter?.layout);
  log.journeySeconds = 0;
  expect(collectHarvest(log, 'flower5')).toBe(true);
  expect(collectHarvest(log, 'flower5')).toBe(false);
  log.journeySeconds = 300;
  expect(collectHarvest(log, 'worm4')).toBe(true);
  const restored = roundTrip(slot).journey.fieldLog!;
  expect(targetFor(restored)).toEqual(log.pins[0]);
  expect(restored.chapter?.layout).toEqual(log.chapter?.layout);
  expect(vatTotals(restored)).toEqual({ flower: 1, worm: 1 });
  restored.journeySeconds = 1200;
  expect(ripe(restored, 'flower5')).toBe(true);
  expect(harvestRemaining(restored, 'worm4')).toBe(300);
  restored.journeySeconds = 1500;
  expect(ripe(restored, 'worm4')).toBe(true);
});

test('roadside records and linked pins survive save validation', () => {
  const slot = seeded();
  const log = slot.journey.fieldLog!;
  activateLayout(log.chapter?.layout);
  log.chapter!.visited.push('worm16');
  log.chapter!.surveyed.push('worm16');
  expect(collectHarvest(log, 'worm16')).toBe(true);
  const { x, z } = sites.worm16;
  log.pins = [{ id: 1, x, z, name: 'Black sand on the shoulder', notes: '', wellId: 'worm16' }];
  expect(roundTrip(slot).journey.fieldLog).toEqual(log);
});
