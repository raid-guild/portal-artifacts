import { sites } from './chapter';

const extendedBasin = typeof __GAME__ !== 'undefined' && __GAME__;
export const oasisX = extendedBasin ? sites.oasis.x : -443;
export const oasisZ = extendedBasin ? sites.oasis.z : -12;
export const parkClearance = 14;
export const waterClearance = .26;

function shoreRadius(angle: number) {
  const ellipse = 1 / Math.hypot(Math.cos(angle) / 22, Math.sin(angle) / 28);
  return ellipse * (1 + .028 * Math.sin(3 * angle + .4) + .018 * Math.sin(5 * angle - .8));
}

// Points for the oasis mesh and prop placements are relative to the lake center.
export function shorePoint(angle: number, offset = 0) {
  const radius = shoreRadius(angle) + offset;
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
}

export function shoreDistance(x: number, z: number) {
  const dx = x - oasisX;
  const dz = z - oasisZ;
  return Math.hypot(dx, dz) - shoreRadius(Math.atan2(dz, dx));
}

type PropKind = 'palm' | 'rock' | 'camp' | 'pump' | 'beacon';

function prop(kind: PropKind, angle: number, offset: number, r: number) {
  return { kind, angle, r, ...shorePoint(angle, offset) };
}

const groves = [-.77, -1.29, -1.91, -2.54, 3.08, 2.44, 1.68, 1.13, .85, .03];
export const shoreProps = [
  prop('camp', -.25, 6.2, 1.42),
  prop('pump', -1.76, 6.4, 1.28),
  prop('beacon', 2.08, 6.3, 1.32),
  ...groves.flatMap((angle, i) => [
    prop('palm', angle - .058, .87, .44),
    prop('palm', angle + .052, .63, .35),
    prop('palm', angle + .009, 5.94, .50),
    prop('palm', angle + .102, 7.29, .31),
    prop('rock', angle + .175, .84, .49),
    prop('rock', angle - .106, 6.68 + i % 3 * .3, .93),
  ]),
];

export function approachGap(x: number, z: number) {
  const dx = x - oasisX;
  const dz = z - oasisZ;
  let gap = shoreDistance(x, z) - parkClearance;
  // Allow room for the body and planted steps, plus braking and the hatch landing.
  for (const prop of shoreProps) {
    gap = Math.min(gap, Math.hypot(dx - prop.x, dz - prop.z) - prop.r - 6.4);
  }
  return gap;
}

export function shoreWalkable(x: number, z: number) {
  if (shoreDistance(x, z) < waterClearance) return false;
  const dx = x - oasisX;
  const dz = z - oasisZ;
  return !shoreProps.some(prop => (dx - prop.x) ** 2 + (dz - prop.z) ** 2 < (prop.r + .15) ** 2);
}
