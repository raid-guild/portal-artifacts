import { mountCell, mountLevel } from "./mountMolochBoard";

const axis = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const fullBoard = axis.map(() => "#########");
const coordinates = (rows: number[], columns: number[]) =>
  rows.flatMap(row => columns.map(col => row * 10 + col));
const ice = (positions: number[], reinforced: number[], thick: number[] = []) =>
  positions.map(position => ({ ...mountCell(position), hp: thick.includes(position) ? 3 : reinforced.includes(position) ? 2 : 1 }));
const collectors = (positions: number[], wet: number[]) =>
  ({ collectors: positions.map(mountCell), wet: wet.map(mountCell) });

export const MOUNT_ICE_BOARDS = {
  frozenDescent: mountLevel("frozenDescent", {
    molochMark: { starting: 1, refillDenominator: 100, maxConcurrent: 3, maxSpawned: 6 },
    title: "FROZEN DESCENT", seed: 15117, moves: 36, boardLayout: fullBoard,
    goals: { water: 0, leaf: 0, crust: 54, condensation: 7 },
    crust: ice(coordinates(axis.slice(3), axis), [82, 85, 88, 93, 94, 96, 97], [95]),
    condensation: collectors([33, 37, 43, 44, 45, 46, 47, 55, 65], [33, 37]),
    briefing: "Only the upper terrace has thawed. Break down through the ice and connect the two springs to the lower collector path.",
    victoryTitle: "Frozen Descent",
    victoryMessage: "The meltwater reaches the lower terraces. A channel opens into the mountain.",
  }),
  buriedGarden: mountLevel("buriedGarden", {
    molochMark: { starting: 1, refillDenominator: 75, maxConcurrent: 3, maxSpawned: 6 },
    title: "BURIED GARDEN", seed: 15332, moves: 32, boardLayout: fullBoard,
    goals: { water: 0, leaf: 0, seedpod: 6, crust: 18, condensation: 15 },
    seedpods: [22, 25, 28, 62, 65, 68].map(position => ({ ...mountCell(position), hp: 2 })),
    crust: ice(coordinates([4, 7], axis), coordinates([4, 7], [2, 5, 8])),
    condensation: collectors(coordinates([3, 4, 5, 6, 7, 8], [2, 5, 8]), [32, 35, 38]),
    briefing: "Six seed pods survived between the ice shelves. Thaw the shelves and carry water down all three collector strips.",
    victoryTitle: "Buried Garden",
    victoryMessage: "The seed pods open and the lower beds drink again.",
  }),
  lastEmber: mountLevel("lastEmber", {
    molochMark: { starting: 0, refillDenominator: 80, maxConcurrent: 3, maxSpawned: 10, startAfterAccessible: 24 },
    title: "LAST EMBER", seed: 15824, moves: 38, boardLayout: fullBoard,
    goals: { water: 0, leaf: 0, crust: 69, condensation: 8 },
    crust: ice(axis.flatMap(row => coordinates([row], row < 7 ? axis : axis.slice(4))),
      [15, 16, 17, 18, 19, 29, 39, 49, 59]),
    condensation: collectors([72, 74, 62, 63, 64, 54, 44, 34, 24, 14], [72, 74]),
    briefing: "The last warm patch lies below the ice. Build a power in the clearing and work back toward the frozen collectors.",
    victoryTitle: "Last Ember",
    victoryMessage: "Water reaches the upper rim. Beyond it, the mountain's old switchboard wakes.",
  }),
};
