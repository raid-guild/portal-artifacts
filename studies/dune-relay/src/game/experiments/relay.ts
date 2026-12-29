import type { PlayableLevelDefinition } from "../levels";

export const RELAY_LEVEL: PlayableLevelDefinition = {
  id: "chapter-12-relay-graybox",
  title: "Relay Graybox",
  seed: 13032,
  moves: 12,
  goals: { water: 0, leaf: 0, crate: 1 },
  symbols: ["water", "gear", "leaf", "pennant", "key"],
  squareMatches: true,
  lesson: "practice",
  opening: [{ row: 1, col: 2 }, { row: 2, col: 2 }],
  keeperTarget: Number.MAX_SAFE_INTEGER,
  crates: [{ row: 5, col: 6 }],
  relays: [{ switch: { row: 2, col: 2 }, gate: { row: 6, col: 6 } }],
  briefing: "Match across the relay switch or hit it with a power to open the cargo gate.",
  victoryEyebrow: "Relay Graybox",
  victoryTitle: "Delivery complete",
  victoryMessage: "The food crate reached the exit.",
};

export const CROSSED_RELAY_LEVEL: PlayableLevelDefinition = {
  ...RELAY_LEVEL,
  id: "chapter-12-crossed-circuits",
  title: "Crossed Circuits",
  seed: 13124,
  moves: 15,
  goals: { water: 0, leaf: 0, crate: 3 },
  opening: undefined,
  crates: [{ row: 5, col: 6 }, { row: 5, col: 2 }, { row: 5, col: 4 }],
  relays: [
    { switch: { row: 1, col: 1 }, gate: { row: 6, col: 6 } },
    { switch: { row: 2, col: 7 }, gate: { row: 6, col: 2 } },
    { switch: { row: 3, col: 0 }, gate: { row: 6, col: 4 } },
  ],
  briefing: "Match across a switch or hit it with a power to open its connected gate.",
  victoryEyebrow: "Crossed Circuits",
  victoryMessage: "All three food crates reached the exits.",
};

export const SIX_RELAY_LEVEL: PlayableLevelDefinition = {
  ...CROSSED_RELAY_LEVEL,
  id: "chapter-12-six-circuits",
  title: "Six Circuits",
  seed: 13290,
  moves: 18,
  opening: [{ row: 0, col: 6 }, { row: 1, col: 6 }],
  goals: { water: 0, leaf: 0, crate: 6 },
  crates: [
    { row: 5, col: 0 }, { row: 6, col: 1 }, { row: 5, col: 3 },
    { row: 5, col: 7 }, { row: 6, col: 5 }, { row: 5, col: 8 },
  ],
  relays: [
    { switch: { row: 1, col: 2 }, gate: { row: 6, col: 0 } },
    { switch: { row: 2, col: 0 }, gate: { row: 7, col: 1 } },
    { switch: { row: 3, col: 1 }, gate: { row: 6, col: 3 } },
    { switch: { row: 1, col: 6 }, gate: { row: 6, col: 7 } },
    { switch: { row: 2, col: 8 }, gate: { row: 7, col: 5 } },
    { switch: { row: 3, col: 7 }, gate: { row: 6, col: 8 } },
  ],
  victoryEyebrow: "Six Circuits",
  victoryMessage: "All six food crates reached the exits.",
};

const fullRow = "#########";

export const CHAPTER_12_OPENING_LEVELS: readonly PlayableLevelDefinition[] = [
  {
    ...RELAY_LEVEL,
    id: "chapter-12-silent-hoist",
    title: "Silent Hoist",
    seed: 12127,
    moves: 10,
    boardLayout: ["..#####..", ".#######.", ...Array<string>(7).fill(fullRow)],
    opening: [{ row: 2, col: 2 }, { row: 3, col: 2 }],
    crates: [{ row: 4, col: 6 }],
    relays: [{ switch: { row: 2, col: 2 }, gate: { row: 5, col: 6 } }],
    briefing: "That hoist still has power. Match over the lamp to release it.",
    victoryEyebrow: "Silent Hoist",
    victoryMessage: "The food crate reached the observatory floor.",
  },
  {
    ...RELAY_LEVEL,
    id: "chapter-12-twin-receivers",
    title: "Twin Receivers",
    seed: 12204,
    moves: 14,
    goals: { water: 0, leaf: 0, crate: 2 },
    boardLayout: [".###.###.", "####.####", ...Array<string>(7).fill(fullRow)],
    opening: undefined,
    crates: [{ row: 5, col: 5 }, { row: 4, col: 2 }],
    relays: [
      { switch: { row: 1, col: 1 }, gate: { row: 6, col: 5 } },
      { switch: { row: 3, col: 7 }, gate: { row: 5, col: 2 } },
    ],
    briefing: "The east receiver runs the west hoist. Follow the cables.",
    victoryEyebrow: "Twin Receivers",
    victoryMessage: "Both hoists have delivered their cargo.",
  },
  {
    ...RELAY_LEVEL,
    id: "chapter-12-upper-gantry",
    title: "Upper Gantry",
    seed: 12312,
    moves: 18,
    goals: { water: 0, leaf: 0, crate: 4 },
    boardLayout: [".#####...", ".#######.", "########.", ...Array<string>(6).fill(fullRow)],
    opening: undefined,
    crates: [{ row: 4, col: 4 }, { row: 5, col: 1 }, { row: 4, col: 7 }, { row: 5, col: 7 }],
    relays: [
      { switch: { row: 1, col: 1 }, gate: { row: 5, col: 4 } },
      { switch: { row: 2, col: 6 }, gate: { row: 6, col: 1 } },
      { switch: { row: 3, col: 2 }, gate: { row: 6, col: 7 } },
    ],
    briefing: "Two loads are waiting on the upper gantry. Get those shutters moving.",
    victoryEyebrow: "Upper Gantry",
    victoryMessage: "The receiver picks up a message from the Waterfall station. Its water still hasn’t arrived.",
  },
];
