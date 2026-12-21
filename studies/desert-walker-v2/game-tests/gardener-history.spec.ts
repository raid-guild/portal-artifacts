import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { armPropagation, cultureBatchSteps, maxCultureContacts, plantContact } from '../src/culture';
import { copyFieldLog } from '../src/discovery';
import { archiveGroves, collectGroves, maxArchivedGroves } from '../src/gardener-history';
import { fitGardener, recordIntakeComparison } from '../src/research';
import { parseSave } from '../src/saves';

function fieldTrial() {
  const slot = parseSave(readFileSync('game-tests/fixtures/Walker-88-Research.json', 'utf8'));
  const log = slot.journey.fieldLog!;
  const chapter = log.chapter!;
  chapter.harvests!.ridge!.count = 10;
  chapter.harvests!.hollow!.count = 10;
  expect(recordIntakeComparison(log)).toBe(true);
  expect(fitGardener(log)).toBe(true);
  expect(armPropagation(log)).toBe(true);
  const culture = chapter.culture!;
  const start = culture.gardenerFrom!;
  const point = (index: number) => ({ worldX: index * .9, worldZ: 2 * Math.sin(index / 10), yaw: 0, at: 11000 });
  function extend(before: number, through: number) {
    for (let i = before; i < through; i++) expect(plantContact(log, point(i))).toBe(true);
  }
  return { slot, log, culture, start, extend };
}

test('rollover retains deterministic groves and excludes ordinary propagation from the archive', () => {
  const { slot, log, culture, start, extend } = fieldTrial();
  const full = maxCultureContacts - start;
  extend(0, full);
  const before = collectGroves(culture.trail!, start, 0);

  // The first batch predates the retrofit. The next two include grove anchors.
  extend(full, full + 2 * cultureBatchSteps + 1);
  expect(culture.discardedSteps).toBe(3 * cultureBatchSteps);
  expect(culture.groves?.[0]?.[4]).toBe(start + 1);
  const retained = collectGroves(culture.trail!, start, culture.discardedSteps!, culture.groves);
  expect(retained.slice(0, before.length)).toEqual(before);

  const restored = parseSave(JSON.stringify(slot, null, 2)).journey.fieldLog!.chapter!.culture!;
  expect(restored.groves).toEqual(culture.groves);
  expect(collectGroves(restored.trail!, restored.gardenerFrom!, restored.discardedSteps!, restored.groves)).toEqual(retained);

  const snapshot = copyFieldLog(log);
  const savedGroves = snapshot.chapter!.culture!.groves!.length;
  extend(full + 2 * cultureBatchSteps + 1, full + 4 * cultureBatchSteps + 1);
  expect(culture.groves!.length).toBeGreaterThan(savedGroves);
  expect(snapshot.chapter!.culture!.groves).toHaveLength(savedGroves);
});

test('grove archives keep the newest anchors within their fixed limit', () => {
  const contact = (index: number) => ({ worldX: index * 6, worldZ: 0, yaw: 0, at: index });
  const removed = Array.from({ length: maxArchivedGroves }, (_, i) => contact(i));
  const full = archiveGroves(removed, 0, 0);
  const next = archiveGroves([contact(maxArchivedGroves)], 0, maxArchivedGroves, full);
  expect(full).toHaveLength(maxArchivedGroves);
  expect(full[0][4]).toBe(1);
  expect(next).toHaveLength(maxArchivedGroves);
  expect(next[0][4]).toBe(2);
  expect(next.at(-1)?.[4]).toBe(maxArchivedGroves + 1);
});

test('grove archives must belong to the retired Gardener trail', () => {
  const { slot, culture, start, extend } = fieldTrial();
  extend(0, maxCultureContacts - start + cultureBatchSteps + 1);
  const valid = culture.groves!;
  expect(valid.length).toBeGreaterThan(1);
  const first = valid[0];
  for (const invalid of [
    [[...first.slice(0, 4), start]],
    [[...first.slice(0, 4), culture.discardedSteps! + 1]],
    [[first[0], first[1], first[2], 11001, first[4]]],
    [[1e8, ...first.slice(1)]],
    [first, first],
    Array.from({ length: maxArchivedGroves + 1 }, () => first),
  ]) {
    culture.groves = invalid as typeof valid;
    expect(() => parseSave(JSON.stringify(slot))).toThrow();
  }
  culture.groves = valid;
  delete culture.gardenerFrom;
  expect(() => parseSave(JSON.stringify(slot))).toThrow(/Gardener grove history/);
});
