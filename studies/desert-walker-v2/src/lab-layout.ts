// All positions are in basin coordinates relative to Lab 7's root.
export const labUpper = { minX: -8, maxX: 8, minZ: -8, maxZ: 11, y: 2.6 };
export const labHangar = { minX: -9.1, maxX: 9.1, minZ: -20, maxZ: -8, y: .12 };
export const labFrontStair = { minX: -2.55, maxX: 2.55, minZ: 11, maxZ: 17.2 };
export const labRearStair = { minX: 5.25, maxX: 7.9, minZ: -12.1, maxZ: -8 };

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export type LabBlock = Bounds & { minY?: number };
const bounds = (minX: number, maxX: number, minZ: number, maxZ: number): Bounds => ({ minX, maxX, minZ, maxZ });
const holds = (r: Bounds, x: number, z: number) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

// Bounds are safe pedestrian envelopes, measured slightly inside visible collision surfaces.
export const labWalkBounds = [
  bounds(-8.3, -7.65, -8.35, 11.38),
  bounds(7.65, 8.3, -7.7, 11.38),
  bounds(-8.2, -1.38, 10.49, 11.1),
  bounds(1.38, 8.2, 10.49, 11.1),
  bounds(-8.2, 5.25, -8.32, -7.6),
  bounds(-9.42, -8.74, -20.35, -7.75),
  bounds(8.74, 9.42, -20.35, -7.75),
  bounds(-9.2, 9.2, -20.35, -19.62),
  bounds(-9.1, -7.9, -8.4, -7.73),
  bounds(7.9, 9.1, -8.4, -7.73),
  bounds(-2.72, -2.25, 11.1, 16.94),
  bounds(2.25, 2.72, 11.1, 16.94),
] satisfies Bounds[];

const interiorBlocks = [
  bounds(-7.58, -6.54, 4.98, 8.68), // Administration counter.
  bounds(2.78, 5.62, 3.35, 6.45), // Agriculture test plot.
  bounds(6.3, 7.64, -.68, 2.58), // Agriculture bench.
  bounds(-7.64, -4.21, -4.58, 1.42), // Containment tubes.
  bounds(-7.64, -5.92, -7.49, -5.01), // Terminal and operator.
  bounds(-5.8, 4.33, -18.34, -13.58), // Grafted Walker.
  bounds(7.18, 8.74, -18.6, -16.5), // Hangar instruments.
];

const stairHeight = (stair: Bounds, from: number, to: number, z: number) => {
  const fraction = Math.max(0, Math.min(1, (z - stair.minZ) / (stair.maxZ - stair.minZ)));
  return from + (to - from) * fraction;
};

export function labFloor(x: number, z: number, _previousHeight?: number): number | undefined {
  if (holds(labFrontStair, x, z)) return stairHeight(labFrontStair, labUpper.y, 0, z);
  if (holds(labRearStair, x, z)) return stairHeight(labRearStair, labHangar.y, labUpper.y, z);
  if (holds(labUpper, x, z)) return labUpper.y;
  if (holds(labHangar, x, z)) return labHangar.y;
  return undefined;
}

export function labWalkable(x: number, z: number, fromX?: number, fromZ?: number, previousHeight?: number) {
  if (labWalkBounds.some(rect => holds(rect, x, z)) || interiorBlocks.some(rect => holds(rect, x, z))) return false;
  const floor = labFloor(x, z, previousHeight);
  const current = fromX !== undefined && fromZ !== undefined ? labFloor(fromX, fromZ, previousHeight) : undefined;
  if (current !== undefined || floor !== undefined) {
    if (Math.abs((current ?? 0) - (floor ?? 0)) > .43) return false;
  }
  return true;
}
