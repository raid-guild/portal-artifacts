export const fossilSite = { x: -887, z: -360, yaw: -.47 };
export const fossilRibs = 10;
const cosine = Math.cos(fossilSite.yaw);
const sine = Math.sin(fossilSite.yaw);

export function fossilPoint(x: number, z: number) {
  return { x: fossilSite.x + x * cosine + z * sine, z: fossilSite.z - x * sine + z * cosine };
}

export function ribBase(index: number) {
  return { x: -15 + index * 2.72, z: Math.sin(index * .37) * 1.55 };
}

export function ribSpread(index: number, side: number) {
  return (4.2 + Math.sin((index + .65) / 11 * Math.PI) * 4.6) * (side > 0 ? 1 : .82);
}

export function neckBase(index: number) {
  return { x: 10.72 + index * 1.52, z: -index * .15 };
}

function buildFossilSolids() {
  const solids = [
    { ...fossilPoint(18, .15), radius: 4.4 },
    { ...fossilPoint(23, .55), radius: 2.5 },
  ];
  for (let index = 0; index < fossilRibs; index++) {
    const { x, z } = ribBase(index);
    solids.push({ ...fossilPoint(x, z), radius: .96 });
    for (const side of [-1, 1]) {
      const spread = ribSpread(index, side);
      // Approximate each exposed arch with narrow contacts, leaving the paths between ribs open.
      for (const across of [.42, .76]) {
        solids.push({
          ...fossilPoint(x - across * (side > 0 ? 3.05 : 1.7), z + side * spread * across),
          radius: .76,
        });
      }
    }
  }
  for (let index = 1; index <= 6; index++) {
    solids.push({ ...fossilPoint(-15 - index * 1.62, -index * index * .16), radius: .62 });
  }
  for (let index = 0; index < 5; index++) {
    const { x, z } = neckBase(index);
    solids.push({ ...fossilPoint(x, z), radius: .73 });
  }
  return solids;
}

export const fossilSolids = (typeof __GAME__ === 'undefined' || __GAME__) ? buildFossilSolids() : [];
