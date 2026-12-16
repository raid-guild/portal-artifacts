import { MathUtils } from 'three';

interface FloorObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const radius = .15;
const walkingSpeed = .96;

export const standingHeight = 1.08;
export const entry = { x: -2.36, z: -.10 };
export const aftWalkLimit = 1.85;
export function walk(x: number, z: number, forward: number, strafe: number, yaw: number,
  seconds: number, obstacles: readonly FloorObstacle[]) {
  const distance = walkingSpeed * seconds / Math.max(1, Math.hypot(forward, strafe));
  const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * strafe) * distance;
  const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * strafe) * distance;

  function obstructed(nextX: number, nextZ: number) {
    return obstacles.some(({ minX, maxX, minZ, maxZ }) => {
      const nearestX = MathUtils.clamp(nextX, minX, maxX);
      const nearestZ = MathUtils.clamp(nextZ, minZ, maxZ);
      return (nextX - nearestX) ** 2 + (nextZ - nearestZ) ** 2 < radius ** 2;
    });
  }

  const nextX = MathUtils.clamp(x + dx, -2.49, aftWalkLimit);
  if (!obstructed(nextX, z)) x = nextX;
  const nextZ = MathUtils.clamp(z + dz, -.78, .78);
  if (!obstructed(x, nextZ)) z = nextZ;
  return { x, z };
}
