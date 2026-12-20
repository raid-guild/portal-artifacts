import { expect, test } from '@playwright/test';
import { fixedSites } from '../src/chapter';
import { bypassSide, bypassWalker, roamingPeriod, roamingPose, roamingTrackFade, trackLifetime } from '../src/roaming-route';
import { wellLayout } from '../src/well-layout';

const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test('roaming Walker crosses the basin, turns during a pause and heads back on the journey clock', () => {
  const half = roamingPeriod / 2;
  const first = roamingPose(0);
  const last = roamingPose(half);
  expect(gap(first, last)).toBeGreaterThan(900);
  for (const stop of [0, half]) {
    const before = roamingPose(stop + 2), after = roamingPose(stop + 15);
    expect(before.stopped && after.stopped).toBe(true);
    expect(gap(before, after)).toBeLessThan(.001);
    expect(Math.abs(before.yaw - after.yaw)).toBeCloseTo(Math.PI);
    const travel = roamingPose(stop + 25);
    expect(travel.stopped).toBe(false);
    expect(travel.speed).toBeCloseTo(1.35);
    expect(gap(roamingPose(stop - .01), roamingPose(stop + .01))).toBeLessThan(.001);
  }

  expect(gap(roamingPose(90, 42), roamingPose(90, 123456))).toBeGreaterThan(100);
  for (const seed of [0, 42, 0xabcdef01]) {
    const saved = JSON.parse(JSON.stringify({ time: 300.37, seed }));
    expect(roamingPose(saved.time, saved.seed)).toEqual(roamingPose(300.37, seed));
    expect(gap(roamingPose(saved.time + roamingPeriod, saved.seed), roamingPose(300.37, seed))).toBeLessThan(.001);
  }
});

test('the route clears landmarks and the original seeded harvesting wells', () => {
  const sites = [
    ...Object.values(fixedSites),
    ...Array.from({ length: 48 }, (_, seed) => wellLayout(seed).slice(0, 4)).flat().map(site => ({ ...site, radius: 14 })),
  ];
  for (let seconds = 0; seconds <= roamingPeriod / 2; seconds += 2) {
    const pose = roamingPose(seconds);
    const clearance = Math.min(...sites.map(site => gap(pose, site) - site.radius));
    expect(clearance).toBeGreaterThan(24);
  }
});

test('the Walker detours around a parked vehicle and the trail fades with age', () => {
  const obstacle = roamingPose(210);
  const side = bypassSide(roamingPose(179), obstacle);
  for (let time = 174; time < 245; time += .4) {
    const pose = roamingPose(time);
    expect(gap(bypassWalker(pose, obstacle, side, 12), obstacle)).toBeGreaterThan(12);
  }
  expect(bypassWalker(roamingPose(100), obstacle, side, 12)).toEqual(roamingPose(100));
  expect(roamingTrackFade(0)).toBe(1);
  expect(roamingTrackFade(22)).toBeGreaterThan(roamingTrackFade(33));
  expect(roamingTrackFade(trackLifetime)).toBe(0);
});
