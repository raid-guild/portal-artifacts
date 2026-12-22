import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { condition, fault, firstStorm, fullThrottleSeconds, radioStormInterference, repair, stormAt, tickCondition } from '../src/condition';
import { sites } from '../src/chapter';
import { perimeterAdvice, perimeterCaption } from '../src/advisory';
import { labCircuit, labHazeAt } from '../src/lab-conditions';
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

test('dense dust injures an exposed pilot between fronts without damaging the Walker', () => {
  const { voyage, log, advance } = crossing(.6);
  voyage.drive = 'parked';
  voyage.canvas.dataset.dust = '1';
  advance(10);
  expect(condition(log).exposure).toBe(0);
  voyage.canvas.dataset.camera = 'outside';
  advance(9);
  expect(condition(log).exposure).toBeCloseTo(.9);
  expect(fault(log, 'health')).toBe(false);
  advance(1);
  expect(voyage.storm).toBe(0);
  expect(condition(log).faults).toEqual(['health']);
  voyage.canvas.dataset.dust = '0';
  advance(10);
  expect(fault(log, 'health')).toBe(true);
  expect(repair(log, 'health')).toBe(true);
  expect(condition(log).exposure).toBe(0);
});

test('Lab 7 clears storms on approach and shelter keeps the weather clock running', () => {
  const { voyage, log, advance } = crossing(.6);
  const { x, z } = sites.lab;
  voyage.pose = { x, z: z + 72, yaw: 0 };
  log.journeySeconds = firstStorm + 29;
  advance(1);
  expect(voyage.storm).toBeCloseTo(1 - labHazeAt(voyage.pose));
  expect(voyage.storm).toBeLessThan(.55);
  voyage.pose.z = z + 26;
  voyage.drive = 'parked';
  voyage.canvas.dataset.camera = 'outside';
  advance(23);
  expect(voyage.storm).toBe(0);
  expect(voyage.canvas.dataset.stormStage).toBe('clear');
  expect(condition(log).faults).toEqual([]);
  expect(condition(log).exposure).toBe(0);
  expect(condition(log).stormRisk).toBe(0);
  expect(radioStormInterference(voyage.storm, 3)).toBe(0);
  voyage.pose.z = z + 113;
  advance(1);
  expect(voyage.storm).toBe(stormAt(log.journeySeconds!));
  expect(voyage.storm).toBe(1);
});

test('weather remains after Contract Fulfilled and ends when the Gardener is fitted', () => {
  const saved = parseSave(readFileSync('game-tests/fixtures/Walker-91-Graft.json', 'utf8'));
  const original = saved.journey.fieldLog!;
  saved.journey.storm = 1;
  expect(parseSave(JSON.stringify(saved)).journey.storm).toBe(0);
  delete original.grafted;
  delete original.graftTrail;
  expect(parseSave(JSON.stringify(saved)).journey.storm).toBe(0);
  const { voyage, log, advance } = crossing(.6);
  log.chapter = original.chapter;
  log.journeySeconds = firstStorm + 32;
  voyage.storm = voyage.manualStorm = 1;
  advance(25);
  expect(voyage.storm).toBe(0);
  expect(voyage.manualStorm).toBe(0);
  expect(voyage.canvas.dataset.stormStage).toBe('clear');
  expect(condition(log).faults).toEqual([]);

  const contract = crossing(.6);
  contract.log.contractFulfilled = true;
  contract.log.journeySeconds = firstStorm + 490 + 32;
  contract.advance(25);
  expect(contract.voyage.storm).toBe(1);
  expect(contract.voyage.canvas.dataset.stormStage).toBe('peak');
  expect(condition(contract.log).faults).toEqual(['drone']);
});

test('Graft ignores human fault state and exposure at the survey perimeter', () => {
  const { voyage, log, advance } = crossing();
  log.grafted = true;
  log.journeySeconds = firstStorm + 32;
  const status = condition(log);
  status.faults = ['throttle', 'health'];
  status.exposure = 1;
  status.wear = fullThrottleSeconds;
  voyage.pose = { x: 520, z: 0, yaw: 0 };
  voyage.storm = voyage.manualStorm = 1;
  voyage.canvas.dataset.faults = 'throttle health';
  advance(45, false, true);
  expect(voyage.storm).toBe(0);
  expect(voyage.canvas.dataset.faults).toBeUndefined();
  expect(voyage.canvas.dataset.healthExposure).toBeUndefined();
  expect(status).toMatchObject({ faults: ['throttle', 'health'], exposure: 1, wear: fullThrottleSeconds });
});

test('the perimeter storm increases on departure and eases once the return course is set', () => {
  const { voyage, log, advance } = crossing(.6);
  const state = voyage.canvas.dataset;
  voyage.pose = { x: 490, z: 0, yaw: 0 };
  state.perimeter = 'warning';
  advance(1);
  expect(voyage.storm).toBeGreaterThan(0);
  expect(voyage.storm).toBeLessThan(.76);
  expect(state.stormStage).toBe('warning');
  voyage.pose.x = 516;
  state.perimeter = 'turning';
  advance(40);
  expect(voyage.storm).toBe(1);
  expect(state.stormStage).toBe('peak');
  expect(radioStormInterference(voyage.storm, 4)).toBeGreaterThan(0);

  state.perimeter = 'parked';
  voyage.drive = 'parked';
  advance(1);
  expect(voyage.storm).toBe(.60);
  state.perimeter = 'returning';
  voyage.drive = 'walking';
  advance(1);
  expect(voyage.storm).toBe(.60);
  expect(condition(log).faults).toEqual([]);
  expect(condition(log).stormRisk).toBe(0);

  voyage.pose.x = 460;
  delete state.perimeter;
  advance(1);
  expect(voyage.storm).toBe(0);
  expect(state.stormStage).toBe('clear');
});

test('boundary visibility never turns a natural warning or fading front into a damage strike', () => {
  const { voyage, log, advance } = crossing(.6);
  voyage.pose = { x: 516, z: 0, yaw: 0 };
  voyage.canvas.dataset.perimeter = 'turning';
  log.journeySeconds = firstStorm;
  advance(29);
  expect(voyage.storm).toBe(1);
  expect(condition(log).stormRisk).toBe(0);
  log.journeySeconds = firstStorm + 90;
  advance(19);
  expect(voyage.storm).toBe(1);
  expect(condition(log).lastStrike).toBe(-1);
  expect(condition(log).faults).toEqual([]);

  log.journeySeconds = firstStorm + 30;
  voyage.canvas.dataset.perimeter = 'returning';
  advance(23);
  expect(voyage.storm).toBe(1);
  expect(condition(log).faults).toEqual(['scope']);
});

test('the perimeter caption gives the pilot a muted return instruction', () => {
  const state = { perimeter: 'parked', returnBearing: '7' };
  expect(perimeterAdvice(state)?.bearing).toBe('Return bearing 007°.');
  expect(perimeterCaption(state)).toContain('Press Walk to return to charted ground.');
  expect(perimeterCaption({ ...state, perimeter: 'turning' })).not.toContain('Press Walk');
  expect(perimeterCaption({ ...state, perimeter: 'turning', drive: 'parked' })).toContain('Press Walk to finish the turn.');
  expect(perimeterCaption({})).toBe('');
});

test('Lab 7 electrical faults vary in time and stay steady with reduced motion', () => {
  const moments = [.1, .2, .4, .6, 3, 5];
  expect(new Set(moments.map(time => labCircuit(time, false, 1))).size).toBeGreaterThan(1);
  expect(moments.map(time => labCircuit(time, true, 1))).toEqual(moments.map(() => 1));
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
