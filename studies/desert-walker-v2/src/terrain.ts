// Basin coordinates are measured from the Walker's departure point.
export function heightAt(x: number, z: number) {
  const downwind = -x + 1.6 * Math.sin(z * .17) + .65 * Math.sin(z * .39);
  const longRidges = downwind > 77 && downwind < 388 ? crossingRidges(downwind, z) : 0;
  return longRidges + ridge(downwind, 12, 8.7, 10.3, 1.44) * (.88 + .12 * Math.cos(z * .13))
    + ridge(downwind, 34 + 3 * Math.cos(z * .08), 16.5, 13.6, 2.25)
    + ridge(downwind, 61 + 4.2 * Math.sin(z * .09), 17.4, 18.6, 2.8)
    + ridge(-downwind, 27 + 3.8 * Math.cos(z * .12), 13.2, 16.2, 1.84);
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
