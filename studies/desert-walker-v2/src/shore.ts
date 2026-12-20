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

// Treat the safe side of a clamped step as touching the berth.
export const berthContact = .025;
export const departureClearance = 4;

export function restrictShoreDrive(start: { x: number; z: number }, next: { x: number; z: number }) {
  if (Math.abs(next.x - oasisX) > 51 || Math.abs(next.z - oasisZ) > 56) return;
  const endGap = approachGap(next.x, next.z);
  if (endGap >= 0) return;
  const startGap = approachGap(start.x, start.z);
  // Older saves can sit slightly inside the berth. Allow them to leave
  // that overlap, but do not move a turning chassis or its future feet deeper.
  if (endGap >= startGap) return;
  const dx = next.x - start.x, dz = next.z - start.z;
  let clear = 0, blocked = 1;
  for (let sample = 0; startGap > 0 && sample < 8; sample++) {
    const middle = (clear + blocked) / 2;
    if (approachGap(start.x + dx * middle, start.z + dz * middle) >= 0) clear = middle;
    else blocked = middle;
  }
  next.x = start.x + dx * clear;
  next.z = start.z + dz * clear;
}

export function departureSteer({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  const bearing = Math.atan2(z - oasisZ, oasisX - x);
  const turn = bearing - yaw;
  return Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(turn), Math.cos(turn))));
}

export function shoreWalkable(x: number, z: number) {
  if (shoreDistance(x, z) < waterClearance) return false;
  const dx = x - oasisX;
  const dz = z - oasisZ;
  return !shoreProps.some(prop => (dx - prop.x) ** 2 + (dz - prop.z) ** 2 < (prop.r + .15) ** 2);
}
