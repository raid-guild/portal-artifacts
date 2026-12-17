import { MathUtils } from 'three';
import { standingHeight } from './deck-nav';
import { landmarkWalkingBounds, WRECK, wreckWalkingBounds } from './discovery';
import { landmarkIds, sites, wellIds } from './chapter';
import { oasisX, oasisZ, shoreDistance, shorePoint, shoreWalkable } from './shore';

type Position = { x: number; z: number };
type Point = Position & { y: number };
type Obstacle = { minX: number; maxX: number; minZ: number; maxZ: number };
type Walkable = (x: number, z: number) => boolean;
export type ShoreFrame = {
  toBasin(x: number, z: number): Position;
  fromBasin(x: number, z: number): Position;
};

export const stairLanding = { x: -.30, y: standingHeight, z: -3.35 };
export const stairTop = { x: -.30, y: 2.66 + standingHeight, z: -.10 };
const sill: Point = { x: -.30, y: stairTop.y, z: -1.06 };
const stairEnd: Point = { x: -.30, y: standingHeight, z: -2.93 };

export const dustStart = 10;
export const walkRadius = 16;
const walkSpeed = 2.0;

// Each foot and shin share one ground-level footprint with room for the walker.
const obstacles = [
  { minX: -3.57, maxX: -2.38, minZ: 1.40, maxZ: 2.55 },
  { minX: -3.57, maxX: -2.38, minZ: -2.55, maxZ: -1.40 },
  { minX: 2.02, maxX: 3.38, minZ: 1.40, maxZ: 2.55 },
  { minX: 2.02, maxX: 3.38, minZ: -2.55, maxZ: -1.40 },
];
const flatStairs = { minX: -.71, maxX: .11, minZ: -3.10, maxZ: -1.21 };

function shelterDistance(x: number, z: number, shore?: ShoreFrame, wreck?: ShoreFrame) {
  let distance = Math.hypot(x, z);
  if (shore) {
    const point = shore.toBasin(x, z);
    distance = Math.min(distance, Math.max(0, shoreDistance(point.x, point.z)));
  }
  if (wreck) {
    const point = wreck.toBasin(x, z);
    distance = Math.min(distance, Math.hypot(point.x - WRECK.x, point.z - WRECK.z));
    if (typeof __GAME__ !== 'undefined' && __GAME__) {
      for (const id of landmarkIds) {
        distance = Math.min(distance, Math.max(0, Math.hypot(point.x - sites[id].x, point.z - sites[id].z) - 7));
      }
      for (const id of wellIds) {
        distance = Math.min(distance, Math.max(0, Math.hypot(point.x - sites[id].x, point.z - sites[id].z) - 4));
      }
    }
  }
  return distance;
}

export function dustAt(x: number, z: number, shore?: ShoreFrame, wreck?: ShoreFrame) {
  return MathUtils.smoothstep(shelterDistance(x, z, shore, wreck), dustStart, walkRadius);
}

function clearSand(x: number, z: number, shore?: ShoreFrame, wreck?: ShoreFrame, walkable?: Walkable) {
  if (walkable && !walkable(x, z)) return false;
  if ((shore || wreck) && shelterDistance(x, z, shore, wreck) > walkRadius) return false;
  if (!shore) return true;
  const point = shore.toBasin(x, z);
  return shoreWalkable(point.x, point.z);
}

export function outsideObstacles(stairs = flatStairs): Obstacle[] {
  return [...obstacles, stairs];
}

export function walkOutside(
  x: number, z: number, forward: number, strafe: number, yaw: number, seconds: number,
  blocked: Obstacle[], shore?: ShoreFrame, walkable?: Walkable, wreck?: ShoreFrame,
): Position {
  const distance = walkSpeed * (1 - .45 * dustAt(x, z, shore, wreck)) * seconds / Math.max(1, Math.hypot(forward, strafe));
  const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * strafe) * distance;
  const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * strafe) * distance;

  let nextX = x + dx;
  let nextZ = z + dz;
  const radius = Math.hypot(nextX, nextZ);
  if (!shore && !wreck && radius > walkRadius) {
    nextX *= walkRadius / radius;
    nextZ *= walkRadius / radius;
  }
  const clear = (px: number, pz: number) => {
    if (blocked.some(({ minX, maxX, minZ, maxZ }) => px > minX && px < maxX && pz > minZ && pz < maxZ)) return false;
    return clearSand(px, pz, shore, wreck, walkable);
  };
  if ((shore || wreck) && clear(nextX, nextZ)) return { x: nextX, z: nextZ };
  if (clear(nextX, z)) x = nextX;
  if (clear(x, nextZ)) z = nextZ;
  return { x, z };
}

// Segment/rectangle intersection keeps guidance and climb approaches out of geometry.
function clearRoute(a: Position, b: Position, obstacles: Obstacle[], shore?: ShoreFrame, wreck?: ShoreFrame, walkable?: Walkable) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const blocked = obstacles.some(({ minX, maxX, minZ, maxZ }) => {
    if (dx === 0 && (a.x <= minX || a.x >= maxX)) return false;
    if (dz === 0 && (a.z <= minZ || a.z >= maxZ)) return false;
    const tx0 = dx === 0 ? -Infinity : (minX - a.x) / dx;
    const tx1 = dx === 0 ? Infinity : (maxX - a.x) / dx;
    const tz0 = dz === 0 ? -Infinity : (minZ - a.z) / dz;
    const tz1 = dz === 0 ? Infinity : (maxZ - a.z) / dz;
    return Math.max(0, Math.min(tx0, tx1), Math.min(tz0, tz1))
      < Math.min(1, Math.max(tx0, tx1), Math.max(tz0, tz1));
  });
  if (blocked) return false;
  if (shore || wreck || walkable) {
    const steps = Math.ceil(Math.hypot(dx, dz) / .23);
    for (let i = 1; i < steps; i++) {
      if (!clearSand(a.x + dx * i / steps, a.z + dz * i / steps, shore, wreck, walkable)) return false;
    }
  }
  return true;
}

export function canBoard(x: number, z: number, landing: Position, obstacles: Obstacle[],
  shore?: ShoreFrame, wreck?: ShoreFrame, walkable?: Walkable) {
  return Math.hypot(x - landing.x, z - landing.z) <= 1.1 && clearRoute({ x, z }, landing, obstacles, shore, wreck, walkable);
}

function obstacleCorners({ minX, maxX, minZ, maxZ }: Obstacle) {
  return [
    { x: minX - .13, z: minZ - .13 }, { x: minX - .13, z: maxZ + .13 },
    { x: maxX + .13, z: minZ - .13 }, { x: maxX + .13, z: maxZ + .13 },
  ];
}

export function aimForStairs(x: number, z: number, landing: Position, obstacles: Obstacle[],
  shore?: ShoreFrame, wreck?: ShoreFrame, walkable?: Walkable) {
  const position = { x, z };
  if (clearRoute(position, landing, obstacles, shore, wreck, walkable)) return landing;

  // Search back from the stairs. Every corner sits clear of the solid footprint.
  const corners = obstacles.flatMap(obstacleCorners);
  if (wreck) {
    for (const point of wreckWalkingBounds.flatMap(obstacleCorners)) {
      const corner = wreck.fromBasin(WRECK.x + point.x, WRECK.z + point.z);
      if (!walkable || walkable(corner.x, corner.z)) corners.push(corner);
    }
    if (typeof __GAME__ !== 'undefined' && __GAME__) {
      const basin = wreck.toBasin(x, z);
      for (const id of landmarkIds) {
        const { x: centerX, z: centerZ } = sites[id];
        if (Math.hypot(basin.x - centerX, basin.z - centerZ) > 35) continue;
        const bounds = landmarkWalkingBounds[id];
        const shoulder = .27;
        for (const point of obstacleCorners({
          minX: bounds.minX - shoulder, maxX: bounds.maxX + shoulder,
          minZ: bounds.minZ - shoulder, maxZ: bounds.maxZ + shoulder,
        })) {
          const corner = wreck.fromBasin(centerX + point.x, centerZ + point.z);
          if (!walkable || walkable(corner.x, corner.z)) corners.push(corner);
        }
      }
    }
  }
  const ring = shore ? Array.from({ length: 48 }, (_, i) => {
    const point = shorePoint(i * Math.PI / 24, 2.65);
    return shore.fromBasin(oasisX + point.x, oasisZ + point.z);
  }) : [];
  const nodes = [landing, ...corners, ...ring, position];
  const distances = nodes.map((_, index) => index === 0 ? 0 : Infinity);
  const previous = nodes.map(() => -1);
  const visited = nodes.map(() => false);
  const start = nodes.length - 1;

  for (let attempt = 0; attempt < nodes.length; attempt++) {
    let closest = -1;
    for (let index = 0; index < nodes.length; index++) {
      if (!visited[index] && distances[index] < (closest < 0 ? Infinity : distances[closest])) closest = index;
    }
    if (closest < 0) break;
    if (closest === start) return nodes[previous[start]];
    visited[closest] = true;
    const a = nodes[closest];
    nodes.forEach((b, index) => {
      if (visited[index]) return;
      const distance = distances[closest] + Math.hypot(b.x - a.x, b.z - a.z);
      // Neighbors follow the shore. Limit longer links to arrivals and obstacles.
      const ringStart = corners.length + 1;
      const ringEnd = ringStart + ring.length;
      if (closest >= ringStart && closest < ringEnd && index >= ringStart && index < ringEnd) {
        const gap = Math.abs(closest - index);
        if (gap > 2 && gap < ring.length - 2) return;
      }
      if (distance >= distances[index] || !clearRoute(a, b, obstacles, shore, wreck, walkable)) return;
      distances[index] = distance;
      previous[index] = closest;
    });
  }
  return landing;
}

export function stairPath(start: Point, climbing: boolean) {
  const stairs = [stairTop, sill, stairEnd, stairLanding];
  const ordered = climbing ? stairs.reverse() : stairs;
  return [start, ...ordered];
}

export function advanceOnPath(points: Point[], progress: number): Point {
  const segments = points.slice(1).map((point, index) => {
    const before = points[index];
    return Math.hypot(point.x - before.x, point.y - before.y, point.z - before.z);
  });
  let distance = segments.reduce((total, length) => total + length, 0) * progress;
  for (let index = 0; index < segments.length; index++) {
    const length = segments[index];
    if (distance <= length || index === segments.length - 1) {
      const t = length > 0 ? MathUtils.clamp(distance / length, 0, 1) : 0;
      const a = points[index];
      const b = points[index + 1];
      return { x: MathUtils.lerp(a.x, b.x, t), y: MathUtils.lerp(a.y, b.y, t), z: MathUtils.lerp(a.z, b.z, t) };
    }
    distance -= length;
  }
  return points[points.length - 1];
}
