// Each well has candidate centers in separated dune troughs. Keep the version 1
// coordinates and selection stable so old waypoints still lead to their beds.
const originalTroughs = {
  flower5: [[-221, -42], [-222, -48], [-217, 41], [-217, 45], [-276, 49], [-274, 51]],
  flower6: [[-680, 145], [-680, 163], [-635, 209], [-633, 205], [-744, 96], [-742, 100]],
  worm3: [[-329, -132], [-323, -140], [-415, -201], [-417, -199], [-326, -128], [-378, -243]],
  worm4: [[-779, -301], [-779, -287], [-751, -424], [-749, -426], [-695, -325], [-695, -321]],
} as const;

// Centers alongside the bearings between landmarks. Seeded offsets leave the
// travel lanes open while putting a stain within sight on each long crossing.
const roadsideTroughs = {
  // Landing to Sirocco.
  flower7: [-83, 29],
  worm5: [-175, -26],
  flower8: [-253, 25],
  worm6: [-339, -34],
  flower9: [-430, 21],
  worm7: [-519, -38],
  // The approach to Walker 17, then White Ridge, Pump House Six and Black Hollow.
  worm16: [-59, -59],
  worm8: [-186, -107],
  flower10: [-350, -219],
  worm9: [-526, -345],
  // Both approaches to the Survey Archive.
  flower11: [-679, -260],
  worm10: [-624, -256],
  // The perimeter route.
  worm11: [-841, -254],
  flower12: [-1015, -203],
  worm12: [-1140, -193],
  // Sirocco across to the Watchtower, with a fork toward the archive.
  flower13: [-736, -29],
  worm13: [-820, -54],
  flower14: [-928, -144],
  worm14: [-1060, -193],
  flower15: [-1165, -165],
  worm15: [-682, -123],
} as const;

export type Layout = { version: 1; seed: number };
type OriginalWellId = keyof typeof originalTroughs;
export type SeededWellId = OriginalWellId | keyof typeof roadsideTroughs;

const originalIds = Object.keys(originalTroughs) as OriginalWellId[];
const roadsideIds = Object.keys(roadsideTroughs) as (keyof typeof roadsideTroughs)[];
export const seededWellIds: readonly SeededWellId[] = [...originalIds, ...roadsideIds];

function mixSeed(seed: number, index: number) {
  let mixed = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x21f0aaad);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

export function wellLayout(seed: number) {
  return seededWellIds.map((id, index) => {
    const mixed = mixSeed(seed, index);
    if (id in originalTroughs) {
      const choices = originalTroughs[id as OriginalWellId];
      const [x, z] = choices[mixed % choices.length];
      return { id, x, z };
    }
    const [x, z] = roadsideTroughs[id as keyof typeof roadsideTroughs];
    return { id, x: x + mixed % 9 - 4, z: z + (mixed >>> 8) % 9 - 4 };
  });
}
