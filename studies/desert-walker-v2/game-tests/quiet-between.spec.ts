import { test, expect } from '@playwright/test';
import { groveAt, gustAt } from '../src/quiet-between';
import type { FieldLog } from '../src/discovery';

test('the gust envelope has quiet gaps, bounded peaks and no frame jumps', () => {
  let loud = 0, calm = 0;
  for (let frame = 1; frame <= 60 * 180; frame++) {
    const level = gustAt(frame / 60);
    if (level > .8) loud++;
    if (level === 0) calm++;
    if (level < 0 || level > 1 || Math.abs(level - gustAt((frame - 1) / 60)) > .02) throw Error('gust discontinuity');
  }
  expect(loud).toBeGreaterThan(60);
  expect(calm).toBeGreaterThan(4500);
});

test('only nearby mature Gardener plantings support life, including archived groves', () => {
  const log: FieldLog = { seen: true, recovered: true, notes: '', journeySeconds: 15,
    chapter: { visited: [], papers: [], surveyed: [], culture: { trail: [{ worldX: 0, worldZ: 0, yaw: 0, at: 0 }] } } };
  const culture = log.chapter!.culture!;
  expect(groveAt(log, 0, 0)).toBe(0);
  culture.gardenerFrom = 0;
  expect(groveAt(log, 0, 0)).toBe(0);
  log.journeySeconds = 80;
  expect(groveAt(log, 0, 0)).toBe(1);
  expect(groveAt(log, 23, 0)).toBeCloseTo(.5);
  expect(groveAt(log, 36, 0)).toBe(0);
  culture.gardenerFrom = 1;
  expect(groveAt(log, 0, 0)).toBe(0);
  culture.groves = [[110, 0, 0, 10, 8]];
  culture.discardedSteps = 24;
  expect(groveAt(log, 110, 0)).toBe(1);
  log.grafted = true;
  expect(groveAt(log, 110, 0)).toBe(0);
});
