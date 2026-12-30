import { mountCell, mountLevel } from "./mountMolochBoard";

const chamber = [44, 45, 46, 54, 55, 56, 64, 65, 66];
const shell = [33, 34, 36, 37, 43, 47, 63, 67, 73, 74, 76, 77];
const corners = [33, 37, 73, 77];
const shutters = [35, 53, 57, 75];
const inlets = [25, 52, 58, 85];

export const MOUNT_HEART_BOARD = {
  molochsHeart: mountLevel("molochsHeart", {
    molochMark: { starting: 1, refillDenominator: 65, maxConcurrent: 3, maxSpawned: 10, exteriorOnly: true, stopWhenRestored: true },
    title: "MOLOCH'S HEART",
    seed: 16001,
    moves: 42,
    boardLayout: Array.from({length: 9}, () => "#########"),
    goals: { water: 0, leaf: 0, crust: shell.length, condensation: chamber.length + shutters.length },
    crust: shell.map(position => ({ ...mountCell(position), hp: corners.includes(position) ? 3 : 2 })),
    relayGroups: [
      { mode: "and", inputs: [24, 26].map(mountCell), gate: mountCell(shutters[0]) },
      { mode: "or", inputs: [42, 62].map(mountCell), gate: mountCell(shutters[1]) },
      { mode: "xor", inputs: [48, 68].map(mountCell), gate: mountCell(shutters[2]) },
      { mode: "and", inputs: [84, 86].map(mountCell), gate: mountCell(shutters[3]) },
    ],
    condensation: { collectors: [...chamber, ...shutters, ...inlets].map(mountCell), wet: inlets.map(mountCell) },
    stage: { kind: "heart", chamber: chamber.map(mountCell), shell: shell.map(mountCell), shutterIndexes: [0, 1, 2, 3] },
    briefing: "Break the ice shell, then open all four shutters. Once the heart is exposed, carry water from the four inlets through the chamber.",
    victoryTitle: "Moloch's Heart",
    victoryMessage: "Water reaches the heart, and the mountain's pulse settles.",
  }),
};
