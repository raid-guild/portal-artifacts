import { mountCell, mountLevel } from "./mountMolochBoard";

function frozenShelf(row: number, hp: number) {
  return Array.from({ length: 9 }, (_, col) => ({ ...mountCell(row * 10 + col + 1), hp }));
}

export const MOUNT_CARGO_BOARDS = {
  // The middle springs feed collectors across both frozen shelves.
  brokenStair: mountLevel("brokenStair", {
    molochMark: { starting: 2, refillDenominator: 55, maxConcurrent: 4, maxSpawned: 10 },
    title: "THE BROKEN STAIR",
    seed: 15661,
    moves: 34,
    goals: { water: 0, leaf: 0, key: 26, crust: 18, crate: 3, condensation: 10 },
    crates: [12, 15, 18].map(mountCell),
    crust: [...frozenShelf(3, 1), ...frozenShelf(6, 2)],
    condensation: {
      collectors: [42, 45, 48, 52, 55, 58, 32, 35, 38, 62, 65, 68, 43, 44, 56, 57].map(mountCell),
      wet: [42, 45, 48, 52, 55, 58].map(mountCell),
    },
    briefing: "Open the two frozen shelves. Carry water from the middle springs into both terraces as the crates descend.",
    victoryTitle: "The stair is clear!",
    victoryMessage: "All three crates reach the foot of the stair. The Warden carries the first supplies up the repaired road.",
  }),
  greatSwitchboard: mountLevel("greatSwitchboard", {
    molochMark: { starting: 3, refillDenominator: 45, maxConcurrent: 5, maxSpawned: 10 },
    title: "THE GREAT SWITCHBOARD",
    seed: 15881,
    moves: 34,
    goals: { water: 40, leaf: 0, crate: 4 },
    crates: [12, 14, 16, 18].map(mountCell),
    relayGroups: [
      { mode: "and", gate: mountCell(72), inputs: [31, 52].map(mountCell) },
      { mode: "or", gate: mountCell(74), inputs: [33, 54].map(mountCell) },
      { mode: "xor", gate: mountCell(76), inputs: [36, 55].map(mountCell) },
      { mode: "or", gate: mountCell(78), inputs: [39, 58].map(mountCell), reversible: true },
    ],
    briefing: "Four crates, four circuits. Trace each shaft to its gate. Keep either switch lit on the spring-loaded right gate until its crate passes.",
    victoryTitle: "All four shafts are clear!",
    victoryMessage: "The great board answers in lights from left to right, and the last crate clears the lower watch.",
  }),
  lockdown: mountLevel("lockdown", {
    molochMark: { starting: 2, refillDenominator: 50, maxConcurrent: 5, maxSpawned: 10 },
    title: "LOCKDOWN",
    seed: 15991,
    moves: 36,
    goals: { water: 40, leaf: 0, crate: 3 },
    crates: [22, 25, 28].map(mountCell),
    relayGroups: [
      { mode: "and", gate: mountCell(72), inputs: [31, 53].map(mountCell) },
      { mode: "and", gate: mountCell(75), inputs: [44, 46].map(mountCell) },
      { mode: "xor", gate: mountCell(78), inputs: [37, 59].map(mountCell), reversible: true },
    ],
    stage: { kind: "lockdown", bankOrder: [0, 1, 2] },
    briefing: "Each gate brings the next bank of switches online. Keep exactly one light on the final gate to let the last crate pass.",
    victoryTitle: "The lockdown is lifted!",
    victoryMessage: "The convoy clears the last shutter. Beyond it, the Warden sees the first light of the Heart.",
  }),
};
