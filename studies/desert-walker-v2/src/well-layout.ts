// Each well has candidate centers in separated dune troughs. Keep the version 1
// coordinates and selection stable so old waypoints still lead to their beds.
const troughs = {
  flower5: [[-221, -42], [-222, -48], [-217, 41], [-217, 45], [-276, 49], [-274, 51]],
  flower6: [[-680, 145], [-680, 163], [-635, 209], [-633, 205], [-744, 96], [-742, 100]],
  worm3: [[-329, -132], [-323, -140], [-415, -201], [-417, -199], [-326, -128], [-378, -243]],
  worm4: [[-779, -301], [-779, -287], [-751, -424], [-749, -426], [-695, -325], [-695, -321]],
} as const;

export type Layout = { version: 1; seed: number };
export type SeededWellId = keyof typeof troughs;

export const seededWellIds = Object.keys(troughs) as SeededWellId[];

export function wellLayout(seed: number) {
  return seededWellIds.map((id, index) => {
    const choices = troughs[id];
    let mixed = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
    mixed = Math.imul(mixed ^ (mixed >>> 16), 0x21f0aaad);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
    const [x, z] = choices[((mixed ^ (mixed >>> 15)) >>> 0) % choices.length];
    return { id, x, z };
  });
}
