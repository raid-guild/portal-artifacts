import type { CultureContact } from './culture';

export type Grove = CultureContact & { seed: number };
export type GroveAnchor = readonly [worldX: number, worldZ: number, yaw: number, at: number, seed: number];

export const maxArchivedGroves = 900;
const rootSpacing = 5.6;

const cellKey = (x: number, z: number) => x + '/' + z;

export function collectGroves(trail: readonly CultureContact[], first: number, discarded: number,
    archive: readonly GroveAnchor[] = []): Grove[] {
  const groves: Grove[] = [];
  const occupied = new Map<string, Grove>();

  function place(grove: Grove) {
    groves.push(grove);
    occupied.set(cellKey(Math.floor(grove.worldX / rootSpacing), Math.floor(grove.worldZ / rootSpacing)), grove);
  }

  for (const [worldX, worldZ, yaw, at, seed] of archive) {
    place({ worldX, worldZ, yaw, at, seed });
  }
  for (let i = Math.max(0, first - discarded); i < trail.length; i++) {
    const point = trail[i];
    const x = Math.floor(point.worldX / rootSpacing);
    const z = Math.floor(point.worldZ / rootSpacing);
    let occupiedNearby = false;
    for (let dx = -1; dx <= 1 && !occupiedNearby; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const other = occupied.get(cellKey(x + dx, z + dz));
        if (other && ((dx === 0 && dz === 0) ||
            Math.hypot(other.worldX - point.worldX, other.worldZ - point.worldZ) < rootSpacing)) {
          occupiedNearby = true;
          break;
        }
      }
    }
    if (!occupiedNearby) place({ ...point, seed: discarded + i + 1 });
  }
  return groves;
}

export function archiveGroves(removed: readonly CultureContact[], first: number, discarded: number,
    archive: readonly GroveAnchor[] = []): readonly GroveAnchor[] {
  const groves = collectGroves(removed, first, discarded, archive);
  if (groves.length === archive.length) return archive;
  const added = groves.slice(archive.length).map(({ worldX, worldZ, yaw, at, seed }): GroveAnchor =>
    [worldX, worldZ, yaw, at, seed]);
  // Replace the readonly list so saved snapshots can safely share previous archives.
  return [...archive, ...added].slice(-maxArchivedGroves);
}
