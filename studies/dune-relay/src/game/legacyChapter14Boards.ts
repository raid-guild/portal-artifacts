import type { LevelDefinition } from "./levels";

// Full authored definitions for prepared attempts that predate the reversible gates.
// The two Gates boards are shared by chapter-14-1, chapter-14-2, and chapter-14-3.
// The five-lane finale is exclusive to chapter-14-3.
export const legacyChapter14Boards = {
  restoreTheCascade: {
    id: 'restoreTheCascade',
    destination: 'restoreTheCascade',
    chapter: 'waterfall',
    title: 'RESTORE THE CASCADE',
    seed: 13191,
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
          { row: 0, col: 2 },
          { row: 1, col: 2 },
          { row: 2, col: 2 },
          { row: 3, col: 2 },
          { row: 4, col: 2 },
          { row: 5, col: 2 },
          { row: 6, col: 2 },
          { row: 7, col: 2 },
          { row: 8, col: 2 }
        ]
      },
      {
        id: 'drop1',
        closure: 'edgeWrap',
        entry: 'top',
        exit: 'bottom',
        cells: [
          { row: 0, col: 3 },
          { row: 1, col: 3 },
          { row: 2, col: 3 },
          { row: 3, col: 3 },
          { row: 4, col: 3 },
          { row: 5, col: 3 },
          { row: 6, col: 3 },
          { row: 7, col: 3 },
          { row: 8, col: 3 }
        ]
      },
      {
        id: 'drop2',
        closure: 'edgeWrap',
        entry: 'top',
        exit: 'bottom',
        cells: [
          { row: 0, col: 4 },
          { row: 1, col: 4 },
          { row: 2, col: 4 },
          { row: 3, col: 4 },
          { row: 4, col: 4 },
          { row: 5, col: 4 },
          { row: 6, col: 4 },
          { row: 7, col: 4 },
          { row: 8, col: 4 }
        ]
      },
      {
        id: 'drop3',
        closure: 'edgeWrap',
        entry: 'top',
        exit: 'bottom',
        cells: [
          { row: 0, col: 5 },
          { row: 1, col: 5 },
          { row: 2, col: 5 },
          { row: 3, col: 5 },
          { row: 4, col: 5 },
          { row: 5, col: 5 },
          { row: 6, col: 5 },
          { row: 7, col: 5 },
          { row: 8, col: 5 }
        ]
      },
      {
        id: 'drop4',
        closure: 'edgeWrap',
        entry: 'top',
        exit: 'bottom',
        cells: [
          { row: 0, col: 6 },
          { row: 1, col: 6 },
          { row: 2, col: 6 },
          { row: 3, col: 6 },
          { row: 4, col: 6 },
          { row: 5, col: 6 },
          { row: 6, col: 6 },
          { row: 7, col: 6 },
          { row: 8, col: 6 }
        ]
      }
    ],
    crates: [ { row: 2, col: 1 }, { row: 2, col: 7 }, { row: 2, col: 8 } ],
    relays: [
      { switch: { row: 3, col: 1 }, gate: { row: 6, col: 1 } },
      { switch: { row: 3, col: 7 }, gate: { row: 6, col: 7 } },
      { switch: { row: 4, col: 8 }, gate: { row: 6, col: 8 } }
    ],
    crust: [
      { row: 3, col: 3, hp: 2 },
      { row: 4, col: 5, hp: 2 },
      { row: 5, col: 1, hp: 1 },
      { row: 5, col: 7, hp: 1 },
      { row: 7, col: 8, hp: 1 }
    ],
    seedpods: [],
    briefing: 'Five channels feed the falls. Break the ice on the two frozen streams and send the repair crates through all three spillways.',
    victoryEyebrow: 'WATERFALL',
    victoryTitle: 'Restore the Cascade',
    victoryMessage: 'The waterfall roars back to life. Through the rising spray, a pair of enormous gates emerges from the rock.'
  },
  doubleWatch: {
    id: 'doubleWatch',
    chapter: 'gatesOfMoloch',
    destination: 'doubleWatch',
    title: 'DOUBLE WATCH',
    seed: 14706,
    moves: 21,
    boardLayout: [
      '..#####..', '..#####..',
      '.#######.', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    lesson: 'practice',
    squareMatches: true,
    goals: { water: 0, leaf: 0, crate: 3 },
    relayGroups: [
      {
        mode: 'xor',
        gate: { row: 6, col: 2 },
        inputs: [ { row: 2, col: 1 }, { row: 2, col: 3 } ]
      },
      {
        mode: 'or',
        gate: { row: 6, col: 6 },
        inputs: [ { row: 1, col: 5 }, { row: 3, col: 7 } ]
      }
    ],
    crates: [ { row: 5, col: 2 }, { row: 4, col: 6 }, { row: 5, col: 6 } ],
    briefing: 'Crates are stacked in the supply hoist. Settle the competing orders at one gate and call either watch at the other.',
    victoryEyebrow: 'GATES OF MOLOCH',
    victoryTitle: 'Double Watch',
    victoryMessage: 'The hoist lowers its load. For the first time, both watches see which orders held it up.'
  },
  oldOrders: {
    id: 'oldOrders',
    chapter: 'gatesOfMoloch',
    destination: 'oldOrders',
    title: 'OLD ORDERS',
    seed: 14908,
    moves: 24,
    boardLayout: [
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    lesson: 'practice',
    squareMatches: true,
    goals: { water: 0, leaf: 0, crate: 3, crust: 4 },
    relayGroups: [
      {
        mode: 'and',
        gate: { row: 6, col: 1 },
        inputs: [ { row: 1, col: 2 }, { row: 3, col: 0 } ]
      },
      {
        mode: 'xor',
        gate: { row: 6, col: 5 },
        inputs: [ { row: 2, col: 4 }, { row: 2, col: 6 } ]
      }
    ],
    crates: [ { row: 4, col: 1 }, { row: 5, col: 1 }, { row: 5, col: 5 } ],
    crust: [
      { row: 3, col: 3, hp: 1 },
      { row: 3, col: 7, hp: 1 },
      { row: 7, col: 2, hp: 1 },
      { row: 7, col: 4, hp: 1 }
    ],
    briefing: 'The Warden recognizes orders from different generations. Both are still engaged, and the balance has held this shutter shut ever since.',
    victoryEyebrow: 'GATES OF MOLOCH',
    victoryTitle: 'Old Orders',
    victoryMessage: 'The balance tips. The Warden can finally read the dates on the orders that held it.'
  }
} satisfies Record<"restoreTheCascade" | "doubleWatch" | "oldOrders", LevelDefinition>;
