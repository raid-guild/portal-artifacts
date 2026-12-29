import type { LevelDefinition } from "./levels";

// Authored finale from chapter-14-1 and chapter-14-2, kept independent of live authoring.
export const legacyWaterfallFinale: LevelDefinition = {
  id: 'restoreTheCascade',
  destination: 'restoreTheCascade',
  chapter: 'waterfall',
  title: 'RESTORE THE CASCADE',
  seed: 13103,
  moves: 24,
  boardLayout: [
    '.#######.', '.#######.',
    '.########', '#########',
    '#########', '#########',
    '#########', '#########',
    '#########'
  ],
  symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
  lesson: 'practice',
  squareMatches: true,
  goals: { water: 40, leaf: 0, crate: 3, crust: 5 },
  currents: [
    {
      id: 'drop0',
      closure: 'edgeWrap',
      entry: 'top',
      exit: 'bottom',
      cells: [
        { row: 0, col: 3 },
        { row: 1, col: 3 },
        { row: 2, col: 3 },
        { row: 2, col: 2 },
        { row: 3, col: 2 },
        { row: 4, col: 2 },
        { row: 5, col: 2 },
        { row: 5, col: 3 },
        { row: 6, col: 3 },
        { row: 7, col: 3 },
        { row: 8, col: 3 }
      ]
    },
    {
      id: 'drop1',
      closure: 'edgeWrap',
      entry: 'top',
      exit: 'bottom',
      cells: [
        { row: 0, col: 5 },
        { row: 1, col: 5 },
        { row: 2, col: 5 },
        { row: 2, col: 6 },
        { row: 3, col: 6 },
        { row: 4, col: 6 },
        { row: 5, col: 6 },
        { row: 5, col: 5 },
        { row: 6, col: 5 },
        { row: 7, col: 5 },
        { row: 8, col: 5 }
      ]
    }
  ],
  crates: [ { row: 2, col: 1 }, { row: 2, col: 4 }, { row: 2, col: 7 } ],
  relays: [
    { switch: { row: 3, col: 1 }, gate: { row: 6, col: 1 } },
    { switch: { row: 4, col: 4 }, gate: { row: 6, col: 4 } },
    { switch: { row: 3, col: 7 }, gate: { row: 6, col: 7 } }
  ],
  crust: [
    { row: 3, col: 2, hp: 2 },
    { row: 3, col: 6, hp: 2 },
    { row: 5, col: 1, hp: 1 },
    { row: 5, col: 7, hp: 1 },
    { row: 7, col: 4, hp: 1 }
  ],
  seedpods: [],
  briefing: 'The water is ready. Free both channels, open the spillways and send the last repair crates down.',
  victoryEyebrow: 'WATERFALL',
  victoryTitle: 'Restore the Cascade',
  victoryMessage: 'The waterfall roars back to life. Through the rising spray, a pair of enormous gates emerges from the rock.'
};
