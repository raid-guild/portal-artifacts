import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { condition, fault, firstStorm, fullThrottleSeconds, radioStormInterference, repair, stormAt, tickCondition } from '../src/condition';
import { copyFieldLog, type FieldLog } from '../src/discovery';
import { parseSave } from '../src/saves';
import type { Voyage } from '../src/voyage';

function crossing(throttle = 1, cruise = false) {
  const fieldLog: FieldLog = { seen: false, recovered: false, notes: '', journeySeconds: 0 };
  const voyage = {
    canvas: { dataset: { camera: 'cockpit', cruise: cruise ? 'active' : 'idle' } },
    fieldLog, storm: 0, time: 0, dt: 0, drive: 'walking', throttle,
  } as unknown as Voyage;
  function advance(seconds: number, stable = false, worms = false) {
    voyage.dt = seconds;
    fieldLog.journeySeconds! += seconds;
    tickCondition(voyage, stable, worms);
  }
  return { voyage, log: fieldLog, advance };
}

test('full throttle takes the same real time to wear at normal and accelerated cruise', () => {
  for (const cruise of [false, true]) {
    const { log, advance } = crossing(1, cruise);
    advance(fullThrottleSeconds - 1);
    expect(fault(log, 'throttle')).toBe(false);
    advance(1);
    expect(fault(log, 'throttle')).toBe(true);
    expect(repair(log, 'throttle')).toBe(true);
    expect(condition(log).wear).toBe(0);
  }
  const slow = crossing(.99);
  slow.advance(110);
  expect(condition(slow.log).wear).toBeCloseTo(49.5);
  const accelerated = crossing(.99, true);
  accelerated.advance(110);
  expect(condition(accelerated.log).wear).toBe(0);
  slow.voyage.throttle = .90;
  slow.advance(40);
  expect(condition(slow.log).wear).toBeCloseTo(29.5);
});

test('storms recur and cause one fault per event unless parked on stabilizers', () => {
  expect(stormAt(firstStorm - 1)).toBe(0);
  expect(stormAt(firstStorm + 20)).toBeGreaterThan(.4);
  expect(stormAt(firstStorm + 30)).toBe(1);
  expect(stormAt(firstStorm + 105)).toBeLessThan(.2);
  expect(stormAt(firstStorm + 110)).toBe(0);
  expect(stormAt(firstStorm + 490 + 40)).toBe(1);
  const exposed = crossing(.6);
  const sheltered = crossing(.6);
  sheltered.voyage.drive = 'parked';
  for (const run of [exposed, sheltered]) {
    run.log.journeySeconds = firstStorm + 30;
    run.advance(23, run === sheltered);
    run.advance(23, run === sheltered);
  }
  expect(condition(exposed.log).faults).toEqual(['scope']);
  expect(condition(sheltered.log).faults).toEqual([]);
  repair(exposed.log, 'scope');
  exposed.advance(1);
  expect(condition(exposed.log).faults).toEqual([]);
  expect(new Set([0, .4, .8, 1.2].map(time => radioStormInterference(1, time))).size).toBeGreaterThan(1);
  expect(radioStormInterference(0, 3)).toBe(0);
});

test('outdoor dust and worms cause persistent exposure that can be repaired separately', () => {
  const run = crossing(.20);
  run.voyage.drive = 'parked';
  run.voyage.canvas.dataset.camera = 'outside';
  run.log.journeySeconds = firstStorm + 30;
  run.advance(9, true);
  expect(fault(run.log, 'health')).toBe(false);
  run.advance(1, true);
  expect(fault(run.log, 'health')).toBe(true);
  run.log.journeySeconds = firstStorm + 110;
  run.voyage.canvas.dataset.camera = 'deck';
  run.advance(10, true);
  expect(fault(run.log, 'health')).toBe(true);
  condition(run.log).faults.push('scope');
  expect(repair(run.log, 'health')).toBe(true);
  expect(condition(run.log).faults).toEqual(['scope']);
  expect(condition(run.log).exposure).toBe(0);
  run.voyage.canvas.dataset.camera = 'outside';
  run.advance(2, true, true);
  expect(fault(run.log, 'health')).toBe(false);
  run.advance(1, true, true);
  expect(fault(run.log, 'health')).toBe(true);
});

test('journeys validate condition, keep old saves readable and copy mutable state', async () => {
  const save = parseSave(await readFile('game-tests/fixtures/Walker-17-Approach.json', 'utf8'));
  expect(save.journey.fieldLog?.condition).toBeUndefined();
  const log = save.journey.fieldLog ??= { seen: false, recovered: false, notes: '' };
  const entry = condition(log);
  entry.faults.push('scope', 'health');
  entry.exposure = 1;
  entry.lastStrike = 0;
  entry.goggles = 'broken';
  const copy = copyFieldLog(log);
  expect(fault(copy, 'goggles')).toBe(true);
  repair(copy, 'scope');
  repair(copy, 'goggles');
  expect(copy.condition!.goggles).toBe('stored');
  expect(entry.faults).toContain('scope');
  expect(entry.goggles).toBe('broken');
  expect(parseSave(JSON.stringify(save)).journey.fieldLog?.condition).toEqual(entry);
  for (const change of [
    { faults: ['hull'] }, { faults: ['scope', 'scope'] }, { wear: -1 },
    { exposure: 1.1 }, { stormRisk: 23 }, { lastStrike: .5 }, { goggles: 'lost' },
  ]) {
    log.condition = { ...entry, ...change } as typeof entry;
    expect(() => parseSave(JSON.stringify(save))).toThrow();
  }
});

test('campaign time is read-only and a scheduled storm disrupts the receiver until muted', async ({ page }) => {
  const save = parseSave(await readFile('game-tests/fixtures/Walker-75-Field-Trial.json', 'utf8'));
  save.journey.fieldLog!.journeySeconds = firstStorm + 34;
  save.journey.stable = true;
  save.journey.flow = false;
  await page.goto(pathToFileURL(resolve('dist-game/Walker-Game.html')).href);
  await page.click('#saved-journeys');
  await page.locator('#import-journey').setInputFiles({
    name: 'storm-clock.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save)),
  });
  await page.click('[data-save-action=load]');
  const walker = page.locator('#walker');
  await expect(walker).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(walker).toHaveAttribute('data-storm-stage', 'peak');
  await expect(walker).toHaveAttribute('data-radio', 'ch1');
  const interference = async () => Number(await walker.getAttribute('data-radio-interference'));
  await expect.poll(interference).toBeGreaterThan(0);
  await page.evaluate(() => (document.querySelector('#sound') as HTMLButtonElement).click());
  await expect(walker).toHaveAttribute('data-radio', 'off');
  await expect.poll(interference).toBe(0);
  await page.keyboard.press('t');
  const clock = page.locator('.chronometer');
  await expect(clock).toBeVisible();
  await expect(clock.locator('#hours, #flow, #storm')).toHaveCount(0);
  await expect(clock.locator('#beams')).toBeVisible();
  const hour = async () => Number(await walker.getAttribute('data-hour'));
  const before = await hour();
  await clock.locator('.chron-face svg').click({ position: { x: 25, y: 35 } });
  const after = await hour();
  expect(Math.abs(before - after)).toBeLessThan(.1);
  await expect.poll(hour).toBeGreaterThan(after);
});
