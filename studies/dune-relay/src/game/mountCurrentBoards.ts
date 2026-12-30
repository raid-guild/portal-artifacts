import type { CurrentRoute } from "./core";
import { mountCell, mountLevel } from "./mountMolochBoard";

const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
const rectangle = (top: number, left: number, bottom: number, right: number) =>
  range(top, bottom).flatMap(row => range(left, right).map(col => 10 * row + col));
const salt = (positions: number[], hp = 1) => positions.map(position => ({ ...mountCell(position), hp }));

function loop(id: string, top: number, left: number, bottom: number, right: number, clockwise = true): CurrentRoute {
  const positions = [
    ...range(left, right).map(col => 10 * top + col),
    ...range(top + 1, bottom).map(row => 10 * row + right),
    ...range(left, right - 1).reverse().map(col => 10 * bottom + col),
    ...range(top + 1, bottom - 1).reverse().map(row => 10 * row + left),
  ];
  return {
    id, closure: "loop",
    cells: (clockwise ? positions : [positions[0], ...positions.slice(1).reverse()]).map(mountCell),
  };
}

const eyeInlets = [35, 53, 57, 75];
const eyeCollectors = rectangle(4, 4, 6, 6);
const twinInlets = [32, 78];
const twinCore = [...rectangle(4, 2, 6, 3), ...rectangle(4, 7, 6, 8)];

export const MOUNT_CURRENT_BOARDS = {
  eyeOfMountain: mountLevel("eyeOfMountain", {
    molochMark: { starting: 1, refillDenominator: 85, maxConcurrent: 3, maxSpawned: 6 },
    title: "EYE OF THE MOUNTAIN",
    seed: 15227,
    moves: 28,
    goals: { water: 0, leaf: 0, key: 42, crust: 4, condensation: 9 },
    currents: [loop("eyeLoop", 2, 2, 8, 8)],
    crust: salt([25, 52, 58, 85], 2),
    condensation: { collectors: [...eyeCollectors, ...eyeInlets].map(mountCell), wet: eyeInlets.map(mountCell) },
    briefing: "Break the four ice seals to restart the ring. Collect the keys and carry the moisture into the central court.",
    victoryTitle: "Eye of the Mountain",
    victoryMessage: "The ring carries the meltwater around the court. One by one, the old keys turn in their locks.",
  }),
  lavaRising: mountLevel("lavaRising", {
    molochMark: { starting: 1, refillDenominator: 65, maxConcurrent: 4, maxSpawned: 6 },
    title: "LAVA RISING",
    seed: 15445,
    moves: 30,
    goals: { water: 0, leaf: 0, key: 50, crate: 2, crust: 6 },
    currents: range(3, 7).map(col => ({
      id: `rise${col - 3}`, closure: "edgeWrap", entry: "bottom", exit: "top",
      cells: range(1, 9).reverse().map(row => mountCell(10 * row + col)),
    })),
    crust: [...salt([34, 36, 74, 76]), ...salt([54, 56], 2)],
    crates: [12, 18].map(mountCell),
    briefing: "The mountain drives all five streams uphill. Thaw the blocked streams, gather the keys and deliver both crates along the banks.",
    victoryTitle: "Lava Rising",
    victoryMessage: "The last seal breaks. Five streams climb together, lifting the counterweights for the ascent.",
  }),
  twinCrucibles: mountLevel("twinCrucibles", {
    molochMark: { starting: 2, refillDenominator: 60, maxConcurrent: 4, maxSpawned: 6 },
    title: "TWIN CRUCIBLES",
    seed: 15558,
    moves: 32,
    goals: { water: 0, leaf: 0, key: 44, crust: 14, condensation: 12 },
    currents: [loop("westCrucible", 2, 1, 8, 4), loop("eastCrucible", 2, 6, 8, 9, false)],
    crust: [...salt(twinCore, 2), ...salt([22, 88])],
    condensation: { collectors: [...twinCore, ...twinInlets].map(mountCell), wet: twinInlets.map(mountCell) },
    briefing: "The rings turn in opposite directions. Build powers in the still center, then thaw both cores so the moisture can spread.",
    victoryTitle: "Twin Crucibles",
    victoryMessage: "The two rings find their old rhythm. Moisture spreads through both cores, and the passage above opens.",
  }),
};
