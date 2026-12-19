import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { armPropagation, canCalibrate, canPropagate, completeCulture, cultureTrailSteps, maxCultureContacts,
  observe, plantContact, propagationStatus } from '../src/culture';
import { copyFieldLog, MAX_FIELD_NOTES, MAX_WAYPOINT_NAME, MAX_WAYPOINT_NOTES, MAX_WAYPOINTS } from '../src/discovery';
import { collectHarvest, harvestRemaining, vatTotals } from '../src/harvest';
import { listSaves, MAX_SAVE_BYTES, MAX_SAVE_NAME, MAX_SAVES, parseSave, writeSave } from '../src/saves';

const oldSave = () => parseSave(readFileSync('game-tests/fixtures/Walker-8-Seeded-Wells.json', 'utf8'));
const reimport = (save: ReturnType<typeof oldSave>) => parseSave(JSON.stringify(save));

test('old journeys need specimens and observations before calibration', () => {
  const log = oldSave().journey.fieldLog!;
  expect(log.chapter?.culture).toBeUndefined();
  expect(observe(log, 'flower')).toBe(false);
  expect(observe(log, 'worm')).toBe(false);
  expect(completeCulture(log)).toBe(false);
  expect(log.chapter?.culture).toBeUndefined();

  log.samples!.push('flower');
  expect(observe(log, 'flower')).toBe(true);
  expect(observe(log, 'worm')).toBe(false);
  expect(canCalibrate(log)).toBe(false);
  log.samples!.push('worm');
  expect(canCalibrate(log)).toBe(false);
});

for (const [first, second] of [['flower', 'worm'], ['worm', 'flower']] as const) {
  test(`a ${first} observation survives import and combines once with ${second}`, () => {
    const save = oldSave();
    const log = save.journey.fieldLog!;
    log.samples!.push(first, second);
    expect(observe(log, first)).toBe(true);
    expect(observe(log, first)).toBe(false);
    expect(completeCulture(log)).toBe(false);
    const restored = reimport(save);
    const restoredLog = restored.journey.fieldLog!;
    expect(restoredLog.chapter?.culture).toEqual({ [first]: true });
    expect(observe(restoredLog, second)).toBe(true);
    expect(canCalibrate(restoredLog)).toBe(true);
    expect(completeCulture(restoredLog)).toBe(true);
    expect(completeCulture(restoredLog)).toBe(false);
    expect(reimport(restored).journey.fieldLog!.samples).toEqual(['glass', 'mineral', first, second]);
    expect(reimport(restored).journey.fieldLog!.chapter?.culture).toEqual({ flower: true, worm: true, shoot: true });

    const culture = restoredLog.chapter!.culture!;
    const contact = { worldX: -183.14, worldZ: 46.26, yaw: -.2, at: 12.5 };
    culture.trial = true;
    culture.trail = [{ ...contact }];
    const snapshot = copyFieldLog(restoredLog);
    const reloaded = reimport(restored);
    culture.trail[0].at = 13;
    expect(snapshot.chapter?.culture?.trail).toEqual([contact]);
    expect(reloaded.journey.fieldLog?.chapter?.culture?.trail).toEqual([contact]);
  });
}

test('journey import rejects impossible culture records', () => {
  const save = oldSave();
  const log = save.journey.fieldLog!;
  const read = (culture: unknown, specimens: unknown[] = ['flower', 'worm']) =>
    JSON.stringify({ ...save, journey: { ...save.journey, fieldLog: {
      ...log, samples: specimens, chapter: { ...log.chapter, culture },
    } } });

  const contact = { worldX: -183.14, worldZ: 46.26, yaw: -.2, at: 12.5 };
  const trial = { flower: true, worm: true, shoot: true, trial: true };
  for (const malformed of [
    null, [], { flower: false }, { worm: 'true' }, { flower: true, shoot: true },
    { trial: true }, { flower: true, worm: true, shoot: true, trail: [contact] },
    { ...trial, trail: null }, { ...trial, trail: Array(25).fill(contact) },
    { ...trial, trail: [{ ...contact, worldX: 1_000_001 }] },
    { ...trial, trail: [{ ...contact, worldZ: '0' }] },
    { ...trial, trail: [{ ...contact, yaw: '0' }] },
    ...[-1, 15.01, '1'].map(at => ({ ...trial, trail: [{ ...contact, at }] })),
  ]) expect(() => parseSave(read(malformed))).toThrow();

  expect(() => parseSave(read({ flower: true }, ['worm']))).toThrow();
  expect(() => parseSave(read({ worm: true }, ['flower']))).toThrow();
});

function matureSave() {
  const save = oldSave();
  const log = save.journey.fieldLog!;
  log.samples!.push('flower', 'worm');
  observe(log, 'flower');
  observe(log, 'worm');
  completeCulture(log);
  return save;
}

function track(step: number, at = 15) {
  return { worldX: -60 - step, worldZ: 22, yaw: 0, at };
}

test('Propagation uses vats after the shoot and charges only one load each for a full batch', () => {
  const save = matureSave();
  const log = save.journey.fieldLog!;
  const chapter = log.chapter!;
  const culture = chapter.culture!;
  delete chapter.harvester;
  expect(armPropagation(log)).toBe(false);
  expect(propagationStatus(log)).toContain('Pump House Six');
  chapter.harvester = true;
  expect(collectHarvest(log, 'flower5')).toBe(true);
  expect(propagationStatus(log)).toBe('Harvest a black load');
  expect(collectHarvest(log, 'hollow')).toBe(true);
  expect(canPropagate(log)).toBe(true);
  expect(armPropagation(log)).toBe(true);
  expect(armPropagation(log)).toBe(false);
  expect(reimport(save).journey.fieldLog!.chapter!.culture!.armed).toBe(true);
  expect(vatTotals(log)).toEqual({ flower: 1, worm: 1 });
  expect(plantContact(log, track(0))).toBe(true);
  expect(plantContact(log, track(0))).toBe(false);
  expect(plantContact(log, { ...track(0), worldX: -60.1 })).toBe(false);
  expect(culture.remaining).toBe(cultureTrailSteps - 1);
  expect(vatTotals(log)).toEqual({ flower: 0, worm: 0 });
  expect(harvestRemaining(log, 'flower5')).toBe(1200);
  expect(chapter.harvests!.flower5!.count).toBe(1);

  const restored = reimport(save);
  const restoredLog = restored.journey.fieldLog!;
  expect(restoredLog.chapter!.culture!.remaining).toBe(cultureTrailSteps - 1);
  for (let i = 1; i < cultureTrailSteps; i++) expect(plantContact(restoredLog, track(i))).toBe(true);
  expect(plantContact(restoredLog, track(24))).toBe(false);
  expect(armPropagation(restoredLog)).toBe(false);
  expect(collectHarvest(restoredLog, 'ridge')).toBe(true);
  expect(collectHarvest(restoredLog, 'worm1')).toBe(true);
  expect(armPropagation(restoredLog)).toBe(true);
  expect(plantContact(restoredLog, track(24))).toBe(true);
  expect(restoredLog.chapter!.culture!.pairsUsed).toBe(2);
  expect(reimport(restored).journey.fieldLog!.chapter!.culture!.trail).toHaveLength(25);
  expect(restoredLog.samples).toEqual(['glass', 'mineral', 'flower', 'worm']);
});

test('legacy growth is preserved and does not power new contacts', () => {
  const save = matureSave();
  const log = save.journey.fieldLog!;
  log.chapter!.culture!.trial = true;
  log.chapter!.culture!.trail = [track(0)];
  expect(plantContact(log, track(1))).toBe(false);
  expect(collectHarvest(log, 'ridge')).toBe(true);
  expect(collectHarvest(log, 'hollow')).toBe(true);
  const restored = reimport(save);
  const restoredLog = restored.journey.fieldLog!;
  expect(armPropagation(restoredLog)).toBe(true);
  expect(plantContact(restoredLog, track(0))).toBe(false);
  expect(plantContact(restoredLog, track(1))).toBe(true);
  expect(reimport(restored).journey.fieldLog!.chapter!.culture!.trail).toEqual([track(0), track(1)]);
});

test('Propagation rejects incomplete and inconsistent saved batches', () => {
  const save = matureSave();
  const log = save.journey.fieldLog!;
  const culture = log.chapter!.culture!;
  culture.armed = true;
  expect(() => reimport(save)).toThrow();
  collectHarvest(log, 'ridge');
  collectHarvest(log, 'hollow');
  plantContact(log, track(0));
  culture.pairsUsed = 2;
  expect(() => reimport(save)).toThrow();
  culture.pairsUsed = 1;
  culture.remaining = 22;
  expect(() => reimport(save)).toThrow();
  culture.trail!.push(track(1, 10));
  expect(() => reimport(save)).toThrow();
  culture.trail![1].at = 15;
  expect(reimport(save).journey.fieldLog!.chapter!.culture!.remaining).toBe(22);
  culture.armed = true;
  expect(() => reimport(save)).toThrow();
});

test('Propagation stores a bounded persistent map without spending a load beyond its scope', () => {
  const save = matureSave();
  const log = save.journey.fieldLog!;
  log.chapter!.harvests = { ridge: { at: 15, count: 21 }, hollow: { at: 15, count: 21 } };
  for (let step = 0; step < maxCultureContacts; step++) {
    if (step % cultureTrailSteps === 0) expect(armPropagation(log)).toBe(true);
    expect(plantContact(log, track(step))).toBe(true);
  }
  expect(vatTotals(log)).toEqual({ flower: 1, worm: 1 });
  expect(armPropagation(log)).toBe(false);
  expect(plantContact(log, track(maxCultureContacts))).toBe(false);
  expect(reimport(save).journey.fieldLog!.chapter!.culture!.trail).toHaveLength(maxCultureContacts);
});

function fullChartSave() {
  const save = matureSave();
  const log = save.journey.fieldLog!;
  const chapter = log.chapter!;
  const culture = chapter.culture!;
  const loads = maxCultureContacts / cultureTrailSteps;
  const precise = -.0000012345678912345678;
  chapter.harvests = { ridge: { at: 15, count: loads }, hollow: { at: 15, count: loads } };
  culture.pairsUsed = loads;
  culture.trail = Array.from({ length: maxCultureContacts }, (_, i) => ({
    worldX: precise - i, worldZ: precise + i, yaw: precise, at: -precise,
  }));
  save.journey.route = Array.from({ length: 1200 }, (_, i) => ({ x: precise - i, z: precise + i }));
  save.journey.prints = Array.from({ length: 96 }, (_, i) => ({
    id: Number.MAX_SAFE_INTEGER - i, worldX: precise - i, worldZ: precise + i, yaw: precise,
  }));
  log.notes = '\u0001'.repeat(MAX_FIELD_NOTES);
  log.pins = Array.from({ length: MAX_WAYPOINTS }, (_, i) => ({
    id: i + 1, x: precise, z: precise, name: '界'.repeat(MAX_WAYPOINT_NAME), notes: '\u0001'.repeat(MAX_WAYPOINT_NOTES),
  }));
  return save;
}

test('a full chart, footfall history and Propagation map fit the portable save format', () => {
  const save = fullChartSave();
  const bytes = JSON.stringify(save, null, 2);
  expect(new TextEncoder().encode(bytes).byteLength).toBeLessThan(MAX_SAVE_BYTES);
  const restored = parseSave(bytes);
  expect(restored.journey.route).toHaveLength(1200);
  expect(restored.journey.prints).toHaveLength(96);
  expect(restored.journey.fieldLog!.chapter!.culture!.trail).toHaveLength(maxCultureContacts);
});

test('twelve full journeys fit the browser quota and an exhausted quota leaves them intact', () => {
  const quota = 5 * 1024 * 1024;
  const data = new Map<string, string>();
  const usage = () => 2 * Array.from(data, ([key, value]) => key.length + value.length).reduce((sum, n) => sum + n, 0);
  const storage = {
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      const prior = data.get(key);
      const added = prior === undefined ? key.length + value.length : value.length - prior.length;
      if (usage() + 2 * added > quota) throw new DOMException('Storage quota exhausted', 'QuotaExceededError');
      data.set(key, value);
    },
  };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try {
    const save = fullChartSave();
    for (let i = 0; i < MAX_SAVES; i++) {
      const id = `full-${i}`.padEnd(80, 'x');
      writeSave({ ...save, id, name: '界'.repeat(MAX_SAVE_NAME) });
    }
    const original = listSaves();
    expect(original).toHaveLength(MAX_SAVES);
    expect(usage()).toBeLessThan(quota);
    console.log('Full save collection UTF-16 bytes:', usage());

    const otherKey = 'other-feature';
    const spare = (quota - usage()) / 2 - otherKey.length;
    storage.setItem(otherKey, 'x'.repeat(spare));
    expect(() => writeSave({ ...original[0], checkpointFor: 'test-parent' })).toThrow('Storage quota exhausted');
    expect(listSaves()).toEqual(original);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
