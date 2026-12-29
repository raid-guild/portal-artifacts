import type { PlayableLevelDefinition } from "../levels";

export const SCARAB_EXPERIMENT = "chapter-11-scarab-v1";

export const SCARAB_LEVEL: PlayableLevelDefinition = {
  id: SCARAB_EXPERIMENT,
  title: "SKY POINT CASTLE",
  chapter: "raida",
  seed: 1124,
  moves: 24,
  goals: { water: 26, leaf: 0, crate: 1 },
  symbols: ["water", "gear", "leaf", "pennant", "key"],
  squareMatches: true,
  lesson: "practice",
  opening: [{ row: 4, col: 5 }, { row: 4, col: 4 }],
  keeperTarget: Number.MAX_SAFE_INTEGER,
  crates: [{ row: 5, col: 6 }],
  currents: [{
    id: "east",
    closure: "edgeWrap",
    entry: "left",
    exit: "right",
    cells: Array.from({ length: 9 }, (_, col) => ({ row: 4, col })),
  }],
  briefing: "Make a 2 × 2 square of matching symbols to build a Scarab. Swap or double-tap it to strike two tiles.",
  victoryEyebrow: "SKY POINT CASTLE",
  victoryTitle: "Delivery complete",
  victoryMessage: "Water collected and cargo delivered.",
};

type ScarabBoard = {
  number: string;
  name: string;
  level: PlayableLevelDefinition;
  briefing: string;
  hint: string;
  victory: string;
};

const laterBoardRules = {
  chapter: SCARAB_LEVEL.chapter,
  symbols: SCARAB_LEVEL.symbols,
  squareMatches: true,
  lesson: "practice",
  keeperTarget: Number.MAX_SAFE_INTEGER,
} as const;

const twinDispatches: PlayableLevelDefinition = {
  ...laterBoardRules,
  id: "scarab-twin-dispatches",
  title: "TWIN DISPATCHES",
  seed: 11020,
  moves: 24,
  goals: { water: 30, leaf: 0, crate: 2 },
  boardLayout: ["..#####..", ".#######.", "#########", "#########", "#########", "#########", ".#######.", ".#######.", ".#######."],
  crates: [{ row: 3, col: 2 }, { row: 3, col: 6 }],
  currents: [{
    id: "dispatch-loop",
    closure: "loop",
    cells: [
      { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }, { row: 2, col: 5 },
      { row: 2, col: 6 }, { row: 3, col: 6 }, { row: 4, col: 6 }, { row: 4, col: 5 },
      { row: 4, col: 4 }, { row: 4, col: 3 }, { row: 4, col: 2 }, { row: 3, col: 2 },
    ],
  }],
  opening: [{ row: 6, col: 3 }, { row: 6, col: 4 }],
  briefing: "Two dispatches tell different stories. Bring both records down so Raida can compare them.",
  victoryEyebrow: "SKY POINT CASTLE",
  victoryTitle: "Dispatches delivered",
  victoryMessage: "The records agree on one point. The fault lies farther up the tower.",
};

const brassArray: PlayableLevelDefinition = {
  ...laterBoardRules,
  id: "scarab-brass-array",
  title: "THE BRASS ARRAY",
  seed: 11118,
  moves: 25,
  goals: { water: 36, leaf: 0, crust: 4 },
  boardLayout: ["##.###.##", "#########", "#########", ".#######.", "#########", "#########", "#########", ".#######.", "..#####.."],
  crust: [{ row: 2, col: 1, hp: 1 }, { row: 2, col: 7, hp: 1 }, { row: 6, col: 1, hp: 1 }, { row: 6, col: 7, hp: 1 }],
  currents: [{
    id: "west",
    closure: "edgeWrap",
    entry: "right",
    exit: "left",
    cells: Array.from({ length: 9 }, (_, index) => ({ row: 4, col: 8 - index })),
  }],
  opening: [{ row: 1, col: 2 }, { row: 1, col: 3 }],
  briefing: "The dispatches point to the brass array. Pair a Scarab with a Jet to reach distant sections.",
  victoryEyebrow: "SKY POINT CASTLE",
  victoryTitle: "Array restored",
  victoryMessage: "The array is listening again. Raida can trace the interruption.",
};

export const SCARAB_BOARDS = [
  {
    number: "11.1",
    name: "Winged Signal",
    level: SCARAB_LEVEL,
    briefing: "Raida has found a missing signal. Make a 2×2 square to wake a Sky Scarab, then swap or double-tap it to strike two tiles.",
    hint: "Make a 2 × 2 square of matching symbols to build a Scarab.",
    victory: "The first signal is through.",
  },
  {
    number: "11.2",
    name: "Twin Dispatches",
    level: twinDispatches,
    briefing: twinDispatches.briefing,
    hint: "Clear tiles below a crate to send it down. Which will you release first?",
    victory: twinDispatches.victoryMessage,
  },
  {
    number: "11.3",
    name: "The Brass Array",
    level: brassArray,
    briefing: brassArray.briefing,
    hint: "Build a Scarab. Swap it with a Jet to carry its beam across the board.",
    victory: brassArray.victoryMessage,
  },
] as const satisfies readonly ScarabBoard[];
