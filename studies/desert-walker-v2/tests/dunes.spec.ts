import { expect, test } from '@playwright/test';
import { aimForStairs, canBoard, dustAt, outsideObstacles, stairLanding, walkOutside, walkRadius } from '../src/outside';
import { approachGap, oasisX, oasisZ, parkClearance, shoreDistance, shorePoint, shoreProps, shoreWalkable, waterClearance } from '../src/shore';

test('dune pilot can throttle with lever, slider and keys and leaves a trail on both grades', async ({ page }) => {
  test.setTimeout(110_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?pilot&dunes&measure&export');
  const canvas = page.locator('#walker');
  const throttle = page.getByRole('slider', { name: /Throttle/ });
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(canvas).toHaveAttribute('data-camera', 'cockpit');
  await expect(throttle).toHaveValue('29');
  await throttle.focus();
  await page.keyboard.press('e');
  await expect(throttle).toHaveValue('39');
  await page.keyboard.press('q');
  await expect(throttle).toHaveValue('29');

  // Drag the rendered shift knob. Its projected position moves with hull pitch.
  const handle = await page.evaluate(() => {
    const gait = window.walkerGait!;
    const lever = window.walkerModel!.getObjectByName('Throttle lever')!;
    const world = lever.localToWorld(lever.position.clone().set(-.07, .255, -.053));
    const screen = world.project(gait.camera);
    const rect = gait.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (screen.x + 1) * rect.width / 2,
      y: rect.top + (1 - screen.y) * rect.height / 2 };
  });
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x, handle.y - 90, { steps: 2 });
  await page.mouse.up();
  expect(Number(await throttle.inputValue())).toBeGreaterThan(75);

  // Advance the live RAF clock while preserving the real Walk and Park handlers.
  await page.evaluate(() => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    window.requestAnimationFrame = (callback) => {
      callbacks.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = (id) => { callbacks.delete(id); };
    document.addEventListener('test-pilot-frame', (event) => {
      now = Math.max(now, performance.now()) + Number((event as CustomEvent).detail) * 1000;
      const ready = [...callbacks.values()];
      callbacks.clear();
      ready.forEach((callback) => callback(now));
    });
  });
  await throttle.focus();
  await page.keyboard.press('Home');
  await expect(throttle).toHaveValue('0');
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await advance(8);
  const slow = Number(await canvas.getAttribute('data-speed'));
  await page.keyboard.press('End');
  await expect(throttle).toHaveValue('100');
  await advance(5);
  const fast = Number(await canvas.getAttribute('data-speed'));
  expect(slow).toBeGreaterThan(.08);
  expect(fast).toBeGreaterThan(slow * 2);
  await page.keyboard.press('s');
  await advance(7);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(page.getByRole('button', { name: 'Stand up' })).toBeEnabled();

  const observations = await page.evaluate(() =>
    [0, 28, 58, 88, 110].map((seconds, i) => {
      const state = window.walkerGait!.sample(seconds, false, Infinity, 0, 1);
      const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
      return { grade: state.grade, elevation: state.elevation, footprints: Number(canvas.dataset.footprints), i };
    }));
  expect(Math.max(...observations.map((item) => item.grade))).toBeGreaterThan(.04);
  expect(Math.min(...observations.map((item) => item.grade))).toBeLessThan(-.04);
  const heights = observations.map((item) => item.elevation);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(.5);
  expect(observations.at(-1)!.footprints).toBeGreaterThan(30);
  const readings = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#walker')!;
    return [[.14, .5], [.27, .5], [2, .1], [3.1, 1], [12, 1]].map(([t, throttle]) => {
      window.walkerGait!.sample(t, t === 3.1, 4, 0, throttle);
      return { intensity: Number(canvas.dataset.plasma), ...JSON.parse(canvas.dataset.frameMetrics!) };
    });
  });
  expect(readings[0].intensity).toBeGreaterThan(readings[1].intensity);
  expect(readings[3].intensity).toBeGreaterThan(readings[2].intensity);
  expect(readings[3].drawCalls).toBeLessThanOrEqual(400);
  expect(readings[3].triangles).toBeLessThanOrEqual(690_000);
  expect(readings[4].intensity).toBe(0);
  expect(errors).toEqual([]);

  async function advance(seconds: number) {
    await page.evaluate((detail) => document.dispatchEvent(new CustomEvent('test-pilot-frame', { detail })), seconds);
  }
});

test('The long crossing topples a stake and parks at Sirocco under course hold', async ({ page }) => {
  await page.setViewportSize({ width: 790, height: 650 });
  await page.goto('/?pilot&dunes&measure&export');
  const canvas = page.locator('#walker');
  const walk = page.locator('#walk-toggle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    window.requestAnimationFrame = (callback) => {
      callbacks.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = (id) => { callbacks.delete(id); };
    document.addEventListener('test-sirocco-frame', (event) => {
      now = Math.max(now, performance.now()) + Number((event as CustomEvent).detail) * 1000;
      const ready = [...callbacks.values()];
      callbacks.clear();
      ready.forEach((callback) => callback(now));
    });
  });
  const advance = (seconds: number) => page.evaluate((detail) =>
    document.dispatchEvent(new CustomEvent('test-sirocco-frame', { detail })), seconds);
  const fallen = () => page.evaluate(() => window.walkerModel!.parent!
    .getObjectByName('Weathered survey stake and salt chips')!.userData.fallenStakes ?? 0);
  const world = async () => ({
    x: Number(await canvas.getAttribute('data-world-x')),
    z: Number(await canvas.getAttribute('data-world-z')),
  });

  await page.keyboard.press('w');
  await page.locator('#stand').click();
  await expect(canvas).toHaveAttribute('data-autopilot', 'on');
  await advance(60);
  expect(await fallen()).toBe(0);
  await advance(12);
  await expect.poll(async () => {
    await advance(.05);
    return fallen();
  }).toBe(1);

  // The old 132 m destination is now open desert.
  await advance(380);
  expect((await world()).x).toBeLessThan(-132);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(canvas).not.toHaveAttribute('data-arrived', 'true');

  await page.locator('#sit').click();
  const throttle = page.getByRole('slider', { name: /Throttle/ });
  await throttle.focus();
  await page.keyboard.press('End');
  await expect(throttle).toHaveValue('100');
  await page.locator('#stand').click();
  await expect(canvas).toHaveAttribute('data-autopilot', 'on');

  // A single delayed frame is long enough to pass clear through the oasis.
  await advance(1000);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await advance(8);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(canvas).toHaveAttribute('data-autopilot', 'off');
  expect(await fallen()).toBe(1);
  const parked = await world();
  const bankClearance = shoreDistance(parked.x / 1.5, parked.z / 1.5);
  expect(bankClearance).toBeLessThan(parkClearance + .5);
  expect(bankClearance).toBeGreaterThan(parkClearance - 2);

  await page.locator('#sit').click();
  await expect(walk).toBeDisabled();
  await page.keyboard.press('w');
  await advance(30);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  expect(await world()).toEqual(parked);
  await expect(page.locator('#stabilize')).toBeEnabled();
  await page.locator('#stabilize').click();
  await page.locator('#stand').click();
  await advance(.4);
  await canvas.focus();
  await page.keyboard.down('w');
  try {
    for (let i = 0; i < 11; i++) await advance(.22);
  } finally {
    await page.keyboard.up('w');
  }
  await expect(page.locator('#hatch-toggle')).toBeVisible();
  await expect(page.locator('#hatch-toggle')).toBeEnabled();
  const metrics = JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  expect(metrics.drawCalls).toBeLessThanOrEqual(400);
  expect(metrics.triangles).toBeLessThanOrEqual(690_000);
});

for (const { kind, turn } of [
  { kind: 'camp', turn: .05 },
  { kind: 'pump', turn: -.10 },
  { kind: 'beacon', turn: .20 },
] as const) {
  test(`The oblique ${kind} approach brakes clear of solids`, () => {
    const prop = shoreProps.find(prop => prop.kind === kind)!;
    const angle = prop.angle + turn;
    const point = (distance: number) => ({
      x: oasisX + prop.x + Math.cos(angle) * distance,
      z: oasisZ + prop.z + Math.sin(angle) * distance,
    });
    const boundary = prop.r + 6.4;
    const approach = point(boundary + .08);
    const trigger = point(boundary - .01);
    expect(approachGap(approach.x, approach.z)).toBeGreaterThan(0);
    expect(shoreDistance(trigger.x, trigger.z)).toBeGreaterThan(parkClearance);
    expect(approachGap(trigger.x, trigger.z)).toBeLessThan(0);

    // Leave room for a late sample and the remaining braking travel.
    const parked = point(boundary - .19);
    for (const solid of shoreProps) {
      const clearance = Math.hypot(parked.x - oasisX - solid.x, parked.z - oasisZ - solid.z) - solid.r;
      expect(clearance).toBeGreaterThan(6.15);
    }
  });
}

test('The dry shore makes a full circuit with water and storm boundaries', () => {
  const obstacles = outsideObstacles();
  const approach = .45;
  const stop = shorePoint(approach, parkClearance - .6);
  const walker = { x: oasisX + stop.x, z: oasisZ + stop.z };
  // Basin heading differs from the settled Walker's local deck axes.
  const yaw = -.36;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const frame = {
    toBasin(x: number, z: number) {
      return { x: walker.x + x * cos + z * sin, z: walker.z - x * sin + z * cos };
    },
    fromBasin(x: number, z: number) {
      const dx = x - walker.x, dz = z - walker.z;
      return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
    },
  };
  const ring = (angle: number, offset = 2.8) => {
    const p = shorePoint(angle, offset);
    return frame.fromBasin(oasisX + p.x, oasisZ + p.z);
  };
  let position = { x: stairLanding.x, z: stairLanding.z };
  const dist = (a: typeof position, b: typeof position) => Math.hypot(a.x - b.x, a.z - b.z);
  const walkToward = (target: typeof position, frames = 240) => {
    for (let i = 0; i < frames && dist(position, target) > .07; i++) {
      const heading = Math.atan2(target.x - position.x, target.z - position.z);
      const dt = Math.min(.06, dist(position, target) / 2);
      position = walkOutside(position.x, position.z, 1, 0, heading, dt, obstacles, frame);
    }
  };
  const bankGap = () => {
    const { x, z } = frame.toBasin(position.x, position.z);
    return shoreDistance(x, z);
  };

  walkToward(ring(approach));
  expect(dist(position, ring(approach))).toBeLessThan(.1);
  for (let i = 1; i <= 96; i++) {
    const next = ring(approach + i * Math.PI / 48);
    walkToward(next);
    expect(dist(position, next), 'A dry circuit must have no dead ends').toBeLessThan(.1);
    const basin = frame.toBasin(position.x, position.z);
    expect(shoreWalkable(basin.x, basin.z)).toBe(true);
    expect(dustAt(position.x, position.z, frame)).toBe(0);
  }
  walkToward(stairLanding);
  expect(canBoard(position.x, position.z, stairLanding, obstacles, frame)).toBe(true);

  // A separate walker at the waterline cannot step into the lake.
  position = ring(Math.PI / 2);
  const center = frame.fromBasin(oasisX, oasisZ);
  walkToward(center);
  expect(bankGap()).toBeGreaterThanOrEqual(waterClearance);
  expect(bankGap()).toBeLessThan(.56);

  // On the far shore, shelter comes from the lake. The storm slows and stops
  // an outward walk, and walking back clears the dust.
  position = ring(Math.PI);
  expect(Math.hypot(position.x, position.z)).toBeGreaterThan(walkRadius);
  expect(dustAt(position.x, position.z, frame)).toBe(0);
  walkToward(ring(Math.PI, walkRadius + 9), 380);
  expect(bankGap()).toBeGreaterThan(walkRadius - .25);
  expect(bankGap()).toBeLessThanOrEqual(walkRadius);
  expect(dustAt(position.x, position.z, frame)).toBeGreaterThan(.98);
  walkToward(ring(Math.PI));
  expect(dustAt(position.x, position.z, frame)).toBe(0);
  const waypoint = aimForStairs(position.x, position.z, stairLanding, obstacles, frame);
  expect(dist(waypoint, stairLanding), 'Stair guidance goes around the lake').toBeGreaterThan(2);
  walkToward(waypoint, 1600);
  expect(dist(position, waypoint)).toBeLessThan(.1);
});
