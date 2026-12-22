import { expect, test } from '@playwright/test';
import { fixedSites } from '../src/chapter';
import { WRECK, type FieldLog } from '../src/discovery';
import { discoveryHush, strongestSite } from '../src/quiet-audio';
import { createReceiverGhost, localInterference, protectedSignal } from '../src/quiet-radio';

test('landmarks have distinct sound beds and distant crossings fall quiet', () => {
  for (const name of ['ridge', 'pump', 'hollow', 'greenhouse', 'watchtower', 'lab', 'oasis'] as const) {
    const point = fixedSites[name];
    expect(strongestSite(point.x, point.z)).toMatchObject({ site: { name }, weight: 1 });
  }
  expect(strongestSite(WRECK.x, WRECK.z).site?.name).toBe('wreck');
  expect(strongestSite(0, 0).site).toBeUndefined();
  const near = strongestSite(WRECK.x + 14, WRECK.z);
  const far = strongestSite(WRECK.x + 32, WRECK.z);
  expect(near.weight).toBeGreaterThan(far.weight);
  expect(far.weight).toBeGreaterThan(0);
});

test('the approach hush releases after a survey and never changes the Graft mix', () => {
  const log: FieldLog = { seen: true, recovered: false, notes: '' };
  expect(discoveryHush(log, WRECK)).toBeGreaterThan(.5);
  expect(discoveryHush(log, { x: 0, z: 0 })).toBe(0);
  log.approachShown = true;
  expect(discoveryHush(log, WRECK)).toBe(0);
  expect(discoveryHush(log, fixedSites.lab)).toBeGreaterThan(.5);
  log.chapter = { surveyed: ['lab'], visited: ['lab'], papers: [] };
  expect(discoveryHush(log, fixedSites.lab)).toBe(0);
  log.grafted = true;
  expect(discoveryHush(log, fixedSites.oasis)).toBe(0);
});

test('contextual interference is intermittent, falls off and defers to a transmission', () => {
  const { lab } = fixedSites;
  const pulse = Array.from({ length: 50 }, (_, i) => localInterference(lab, i / 2));
  expect(Math.max(...pulse)).toBeGreaterThan(.2);
  expect(pulse.filter(level => level === 0).length).toBeGreaterThan(25);
  expect(localInterference({ x: 0, z: 0 }, 1.5)).toBe(0);
  expect(localInterference(lab, 1.5, true)).toBe(0);
  const canvas = { dataset: {} } as HTMLCanvasElement;
  expect(protectedSignal({ canvas })).toBe(false);
  expect(protectedSignal({ canvas, radioDuck: .12 })).toBe(true);
  canvas.dataset.wreckScene = 'playing';
  expect(protectedSignal({ canvas })).toBe(true);
  canvas.dataset.wreckScene = 'complete';
  expect(protectedSignal({ canvas })).toBe(false);
});

test('the quiet receiver uses one cached sample and interrupts a fragment for dialogue', () => {
  let allocated = 0;
  let started = 0;
  let stopped = 0;
  const context = {
    currentTime: 0,
    state: 'running',
    createGain: () => ({ connect() {}, gain: { value: 0 } }),
    createBuffer: (_channels: number, length: number) => {
      allocated++;
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource: () => ({
      connect() {},
      start() { started++; },
      stop() { stopped++; },
    }),
  };
  const ghost = createReceiverGhost(context as unknown as AudioContext, {} as AudioNode);
  ghost(.1, 1);
  expect(allocated).toBe(0);
  ghost(.4, 1);
  ghost(.4, 1);
  expect([allocated, started]).toEqual([1, 1]);
  ghost(.4, 0);
  expect(stopped).toBe(1);
  context.currentTime = 19;
  ghost(.4, 1);
  expect([allocated, started]).toEqual([1, 2]);
});
