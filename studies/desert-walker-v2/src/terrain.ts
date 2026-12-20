import { landmarkIds, sites, wellIds, type Site } from './chapter';

const wellReach = 37;
let indexedLastWell: Site | undefined;
const wellBands = new Map<number, Site[]>();

function wellsAt(x: number) {
  // Reactivating a seeded basin replaces its last well object, including on
  // reload. Index the well sinks along x once per active layout.
  const lastWell = sites[wellIds[wellIds.length - 1]];
  if (indexedLastWell !== lastWell) {
    indexedLastWell = lastWell;
    wellBands.clear();
    for (const id of wellIds) {
      const site = sites[id];
      const start = Math.floor((site.x - wellReach) / wellReach);
      const end = Math.floor((site.x + wellReach) / wellReach);
      for (let band = start; band <= end; band++) {
        const members = wellBands.get(band) ?? [];
        if (!members.length) wellBands.set(band, members);
        members.push(site);
      }
    }
  }
  return wellBands.get(Math.floor(x / wellReach));
}

// Basin coordinates are measured from the Walker's departure point.
export function heightAt(x: number, z: number) {
  const downwind = -x + 1.6 * Math.sin(z * .17) + .65 * Math.sin(z * .39);
  const longRidges = downwind > 77 && downwind < 388 ? crossingRidges(downwind, z) : 0;
  const nearRidges = longRidges + ridge(downwind, 12, 8.7, 10.3, 1.44) * (.88 + .12 * Math.cos(z * .13))
    + ridge(downwind, 34 + 3 * Math.cos(z * .08), 16.5, 13.6, 2.25)
    + ridge(downwind, 61 + 4.2 * Math.sin(z * .09), 17.4, 18.6, 2.8)
    + ridge(-downwind, 27 + 3.8 * Math.cos(z * .12), 13.2, 16.2, 1.84);
  if (typeof __GAME__ === 'undefined' || !__GAME__) return nearRidges;
  let height = nearRidges;
  if (downwind > farRidges[0][0] - farDuneReach && downwind < farRidges[farRidges.length - 1][0] + farDuneReach) {
    for (const [crest, rise] of farRidges) {
      if (Math.abs(downwind - crest) >= farDuneReach) continue;
      const shift = 14 * Math.sin(z * .024 + crest * .147) + 5 * Math.sin(z * .041);
      height += ridge(downwind, crest + shift, 25, 23, rise);
    }
  }
  // Lower the yards, lake and wells into local hollows. Soften the outer slope
  // so vehicles can leave a site from a different direction without a sharp lip.
  if (height > 0) {
    const shore = sites.oasis;
    const dx = x - shore.x;
    const dz = z - shore.z;
    height *= padSlope(dx, dz, 35, 64);
    for (const id of landmarkIds) {
      const spot = sites[id];
      height *= padSlope(x - spot.x, z - spot.z, id === 'lab' ? 23 : 12, id === 'lab' ? 48 : 42);
    }
    const wells = wellsAt(x);
    if (wells) for (const spot of wells) {
      height *= padSlope(x - spot.x, z - spot.z, 9, wellReach);
    }
  }
  return height;
}

const farRidges = [
  [401, 5.8], [456, 5.1], [514, 6.3], [563, 4.1],
  [604, 5.7], [654, 4.8], [709, 5.6], [765, 4.4], [822, 5.0],
];
// The widest face plus the largest combined shift. Cull only beyond the dune's reach.
const farDuneReach = 25 + 14 + 5;

function padSlope(x: number, z: number, inner: number, outer: number) {
  const r2 = x * x + z * z;
  if (r2 >= outer * outer) return 1;
  if (r2 <= inner * inner) return 0;
  const t = (Math.sqrt(r2) - inner) / (outer - inner);
  return t * t * (3 - 2 * t);
}

const crossing = [
  [110, 20, 17, 3.3], [149, 15, 21, 2.2], [194, 27, 20, 4.1],
  [248, 30, 24, 4.8], [305, 25, 21, 3.4], [353, 26, 27, 4.1],
];

function crossingRidges(downwind: number, z: number) {
  let height = 0;
  for (const [crest, upwind, lee, rise] of crossing) {
    const shift = 5 * Math.sin(crest * .06 + z * .037);
    height += ridge(downwind, crest + shift, upwind, lee, rise);
  }
  return height;
}

function ridge(position: number, crest: number, upwind: number, lee: number, height: number) {
  const offset = position - crest;
  const face = Math.abs(offset) / (offset < 0 ? upwind : lee);
  return face < 1 ? height * (.5 + .5 * Math.cos(Math.PI * face)) : 0;
}

// Bound the floor shader's search, including when a drone overlooks several beds.
export const stainLimit = 8;

export function updateNearbyStains<T>(entries: readonly T[], coordinates: (entry: T) => {x: number; z: number},
  replace: (entry: T, index: number) => void) {
  if (entries.length <= stainLimit) return () => {};
  const ranked = entries.map(entry => ({ entry, ...coordinates(entry), distance: 0 }));
  let previousX = Infinity;
  let previousZ = Infinity;
  return (x: number, z: number) => {
    if ((x - previousX) ** 2 + (z - previousZ) ** 2 < 64) return;
    previousX = x;
    previousZ = z;
    for (const item of ranked) item.distance = (x - item.x) ** 2 + (z - item.z) ** 2;
    ranked.sort((a, b) => a.distance - b.distance);
    for (let index = 0; index < stainLimit; index++) replace(ranked[index].entry, index);
  };
}
