import { expect, test } from '@playwright/test';
import { fixedSites } from '../src/chapter';
import { createNavigation, type DrivePose } from '../src/navigation';
import { boundaryAt, createSurveyBoundary } from '../src/survey-boundary';

function receiver() {
  const canvas = Object.assign(new EventTarget(), { dataset: {} as DOMStringMap });
  const boundary = createSurveyBoundary(canvas as unknown as HTMLCanvasElement);
  const warnings: string[] = [];
  canvas.addEventListener('perimeter-warning', () => warnings.push(canvas.dataset.perimeter!));
  return { boundary, dataset: canvas.dataset, warnings };
}

test('survey weather leaves the full expedition open and builds across the outer band', () => {
  for (const site of Object.values(fixedSites)) expect(boundaryAt(site).storm).toBe(0);
  expect(boundaryAt({ x: 480, z: 0 })).toMatchObject({ storm: 0, bearing: 0 });
  expect(boundaryAt({ x: 492, z: 0 }).storm).toBeCloseTo(.5);
  expect(boundaryAt({ x: 504, z: 0 }).storm).toBe(1);
  expect(boundaryAt({ x: -1510, z: -375 }).distance).toBeCloseTo(50);
  expect(boundaryAt({ x: 0, z: 550 }).bearing).toBe(90);
});

test('a manual return clears the warning and re-arms it for a later excursion', () => {
  const { boundary, dataset, warnings } = receiver();
  boundary.update({ x: 481, z: 0, yaw: Math.PI }, 'walking');
  expect(dataset.perimeter).toBe('warning');
  expect(warnings).toEqual(['warning']);
  boundary.update({ x: 514, z: 0, yaw: 0 }, 'walking');
  expect(dataset.perimeter).toBe('returning');
  expect(boundary.turn).toBe(0);
  expect(boundary.readyToPark).toBe(false);
  boundary.update({ x: 475, z: 0, yaw: 0 }, 'walking');
  expect(dataset.perimeter).toBe('returning');
  boundary.update({ x: 469, z: 0, yaw: 0 }, 'walking');
  expect(dataset.perimeter).toBeUndefined();
  boundary.update({ x: 482, z: 0, yaw: Math.PI }, 'walking');
  expect(warnings).toEqual(['warning', 'warning']);
});

test('the automatic turn converges from a straight or sidelong approach and leaves an inland course', () => {
  for (const yaw of [Math.PI, -Math.PI, 1.65, -1.65]) {
    const { boundary, dataset, warnings } = receiver();
    const traveled = (t: number) => .20 * t;
    const nav = createNavigation(0, 1.2, 1.6, traveled);
    let pose: DrivePose = { x: 517, z: 0, yaw };
    nav.reset(pose);
    boundary.update(pose, 'walking');
    expect(dataset.perimeter).toBe('turning');
    const turn = boundary.turn;
    expect(Math.abs(turn)).toBe(1);
    let t = 0;
    for (; t < 100 && !boundary.readyToPark;) {
      t += .45;
      pose = nav.sample(t, Math.floor(t / 1.2), boundary.turn, traveled).pose;
      boundary.update(pose, 'walking');
      if (!boundary.readyToPark) expect(boundary.turn).toBe(turn);
    }
    expect(boundary.readyToPark).toBe(true);
    boundary.update(pose, 'parked');
    expect(dataset.perimeter).toBe('parked');
    const atPark = boundary.distance;
    boundary.update(pose, 'walking');
    expect(dataset.perimeter).toBe('returning');
    for (let run = 0; run < 5; run++) {
      t += 3;
      pose = nav.sample(t, Math.floor(t / 1.2), 0, traveled).pose;
      boundary.update(pose, 'walking');
      expect(boundary.turn).toBe(0);
      expect(boundary.readyToPark).toBe(false);
    }
    expect(boundary.distance).toBeLessThan(atPark - 2);
    expect(warnings).toHaveLength(1);
  }
});

test('reloading outward can recover on Walk and reloading inward can leave immediately', () => {
  const { boundary, dataset, warnings } = receiver();
  boundary.update({ x: 680, z: 0, yaw: Math.PI }, 'parked');
  expect(dataset.perimeter).toBe('warning');
  expect(warnings).toHaveLength(0);
  boundary.update({ x: 680, z: 0, yaw: Math.PI }, 'walking');
  expect(dataset.perimeter).toBe('turning');
  expect(warnings).toHaveLength(1);

  const restored = receiver();
  restored.boundary.update({ x: 680, z: 0, yaw: 0 }, 'parked');
  expect(restored.dataset.perimeter).toBe('parked');
  restored.boundary.update({ x: 680, z: 0, yaw: 0 }, 'walking');
  expect(restored.dataset.perimeter).toBe('returning');
  expect(restored.warnings).toHaveLength(0);
});
