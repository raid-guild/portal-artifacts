import type { PlayableLevelDefinition } from "../levels";

// A memory-only Chapter 9 lesson. No campaign ID, cloud rules, or entitlement.
export const GLITCH_LEVEL: PlayableLevelDefinition = {
  id: "glitch-experiment",
  title: "SIGNAL DRIFT",
  chapter: "collection",
  seed: 19377,
  moves: 26,
  goals: { water: 0, leaf: 0, glitch: 8 },
  symbols: ["water", "gear", "leaf", "pennant", "key"],
  lesson: "practice",
  keeperTarget: 12,
  glitches: [
    { row: 0, col: 0 }, { row: 0, col: 4 }, { row: 1, col: 1 }, { row: 2, col: 1 },
    { row: 3, col: 0 }, { row: 4, col: 7 }, { row: 7, col: 4 }, { row: 8, col: 3 },
  ],
  briefing: "Marked tiles change between reeds and water every three moves. Match or blast them to clear the glitches.",
  victoryEyebrow: "BALLOON LANDING ZONE",
  victoryTitle: "Signal stabilized!",
  victoryMessage: "The landing zone can read the next transmission.",
};
