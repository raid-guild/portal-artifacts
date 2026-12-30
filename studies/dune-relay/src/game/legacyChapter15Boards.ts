import type { LevelDefinition } from "./levels";

// Exact revised-art Chapter 15-1 authored board definitions.
export const legacyChapter15Boards = {
  frozenDescent: {
    title: 'FROZEN DESCENT',
    seed: 15117,
    moves: 36,
    boardLayout: [
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    goals: { water: 0, leaf: 0, crust: 54, condensation: 12 },
    crust: [
      { row: 3, col: 0, hp: 1 }, { row: 3, col: 1, hp: 1 },
      { row: 3, col: 2, hp: 1 }, { row: 3, col: 3, hp: 1 },
      { row: 3, col: 4, hp: 1 }, { row: 3, col: 5, hp: 1 },
      { row: 3, col: 6, hp: 1 }, { row: 3, col: 7, hp: 1 },
      { row: 3, col: 8, hp: 1 }, { row: 4, col: 0, hp: 1 },
      { row: 4, col: 1, hp: 1 }, { row: 4, col: 2, hp: 1 },
      { row: 4, col: 3, hp: 1 }, { row: 4, col: 4, hp: 1 },
      { row: 4, col: 5, hp: 1 }, { row: 4, col: 6, hp: 1 },
      { row: 4, col: 7, hp: 1 }, { row: 4, col: 8, hp: 1 },
      { row: 5, col: 0, hp: 1 }, { row: 5, col: 1, hp: 1 },
      { row: 5, col: 2, hp: 1 }, { row: 5, col: 3, hp: 1 },
      { row: 5, col: 4, hp: 1 }, { row: 5, col: 5, hp: 1 },
      { row: 5, col: 6, hp: 1 }, { row: 5, col: 7, hp: 1 },
      { row: 5, col: 8, hp: 1 }, { row: 6, col: 0, hp: 1 },
      { row: 6, col: 1, hp: 1 }, { row: 6, col: 2, hp: 1 },
      { row: 6, col: 3, hp: 1 }, { row: 6, col: 4, hp: 1 },
      { row: 6, col: 5, hp: 1 }, { row: 6, col: 6, hp: 1 },
      { row: 6, col: 7, hp: 1 }, { row: 6, col: 8, hp: 1 },
      { row: 7, col: 0, hp: 1 }, { row: 7, col: 1, hp: 2 },
      { row: 7, col: 2, hp: 1 }, { row: 7, col: 3, hp: 1 },
      { row: 7, col: 4, hp: 2 }, { row: 7, col: 5, hp: 1 },
      { row: 7, col: 6, hp: 1 }, { row: 7, col: 7, hp: 2 },
      { row: 7, col: 8, hp: 1 }, { row: 8, col: 0, hp: 1 },
      { row: 8, col: 1, hp: 1 }, { row: 8, col: 2, hp: 2 },
      { row: 8, col: 3, hp: 2 }, { row: 8, col: 4, hp: 3 },
      { row: 8, col: 5, hp: 2 }, { row: 8, col: 6, hp: 2 },
      { row: 8, col: 7, hp: 1 }, { row: 8, col: 8, hp: 1 }
    ],
    condensation: {
      collectors: [
        { row: 2, col: 2 },
        { row: 2, col: 6 },
        { row: 3, col: 2 },
        { row: 3, col: 6 },
        { row: 4, col: 2 },
        { row: 4, col: 6 },
        { row: 5, col: 2 },
        { row: 5, col: 6 },
        { row: 6, col: 2 },
        { row: 6, col: 6 },
        { row: 7, col: 2 },
        { row: 7, col: 6 },
        { row: 8, col: 2 },
        { row: 8, col: 6 }
      ],
      wet: [ { row: 2, col: 2 }, { row: 2, col: 6 } ]
    },
    briefing: 'Only the upper terrace has thawed. Break down through the ice and spread water along both collector rows.',
    victoryTitle: 'Frozen Descent',
    victoryMessage: 'The meltwater reaches the lower terraces. A channel opens into the mountain.',
    id: 'frozenDescent',
    chapter: 'mountMoloch',
    destination: 'frozenDescent',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  eyeOfMountain: {
    title: 'EYE OF THE MOUNTAIN',
    seed: 15227,
    moves: 28,
    goals: { water: 0, leaf: 0, key: 42, crust: 4, condensation: 9 },
    currents: [
      {
        id: 'eyeLoop',
        closure: 'loop',
        cells: [
          { row: 1, col: 1 }, { row: 1, col: 2 },
          { row: 1, col: 3 }, { row: 1, col: 4 },
          { row: 1, col: 5 }, { row: 1, col: 6 },
          { row: 1, col: 7 }, { row: 2, col: 7 },
          { row: 3, col: 7 }, { row: 4, col: 7 },
          { row: 5, col: 7 }, { row: 6, col: 7 },
          { row: 7, col: 7 }, { row: 7, col: 6 },
          { row: 7, col: 5 }, { row: 7, col: 4 },
          { row: 7, col: 3 }, { row: 7, col: 2 },
          { row: 7, col: 1 }, { row: 6, col: 1 },
          { row: 5, col: 1 }, { row: 4, col: 1 },
          { row: 3, col: 1 }, { row: 2, col: 1 }
        ]
      }
    ],
    crust: [
      { row: 1, col: 4, hp: 2 },
      { row: 4, col: 1, hp: 2 },
      { row: 4, col: 7, hp: 2 },
      { row: 7, col: 4, hp: 2 }
    ],
    condensation: {
      collectors: [
        { row: 3, col: 3 },
        { row: 3, col: 4 },
        { row: 3, col: 5 },
        { row: 4, col: 3 },
        { row: 4, col: 4 },
        { row: 4, col: 5 },
        { row: 5, col: 3 },
        { row: 5, col: 4 },
        { row: 5, col: 5 },
        { row: 2, col: 4 },
        { row: 4, col: 2 },
        { row: 4, col: 6 },
        { row: 6, col: 4 }
      ],
      wet: [ { row: 2, col: 4 }, { row: 4, col: 2 }, { row: 4, col: 6 }, { row: 6, col: 4 } ]
    },
    briefing: 'Break the four ice seals to restart the ring. Collect the keys and carry the moisture into the central court.',
    victoryTitle: 'Eye of the Mountain',
    victoryMessage: 'The ring carries the meltwater around the court. One by one, the old keys turn in their locks.',
    id: 'eyeOfMountain',
    chapter: 'mountMoloch',
    destination: 'eyeOfMountain',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  buriedGarden: {
    title: 'BURIED GARDEN',
    seed: 15332,
    moves: 32,
    boardLayout: [
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    goals: { water: 0, leaf: 0, seedpod: 6, crust: 18, condensation: 15 },
    seedpods: [
      { row: 1, col: 1, hp: 2 },
      { row: 1, col: 4, hp: 2 },
      { row: 1, col: 7, hp: 2 },
      { row: 5, col: 1, hp: 2 },
      { row: 5, col: 4, hp: 2 },
      { row: 5, col: 7, hp: 2 }
    ],
    crust: [
      { row: 3, col: 0, hp: 1 },
      { row: 3, col: 1, hp: 2 },
      { row: 3, col: 2, hp: 1 },
      { row: 3, col: 3, hp: 1 },
      { row: 3, col: 4, hp: 2 },
      { row: 3, col: 5, hp: 1 },
      { row: 3, col: 6, hp: 1 },
      { row: 3, col: 7, hp: 2 },
      { row: 3, col: 8, hp: 1 },
      { row: 6, col: 0, hp: 1 },
      { row: 6, col: 1, hp: 2 },
      { row: 6, col: 2, hp: 1 },
      { row: 6, col: 3, hp: 1 },
      { row: 6, col: 4, hp: 2 },
      { row: 6, col: 5, hp: 1 },
      { row: 6, col: 6, hp: 1 },
      { row: 6, col: 7, hp: 2 },
      { row: 6, col: 8, hp: 1 }
    ],
    condensation: {
      collectors: [
        { row: 2, col: 1 }, { row: 2, col: 4 },
        { row: 2, col: 7 }, { row: 3, col: 1 },
        { row: 3, col: 4 }, { row: 3, col: 7 },
        { row: 4, col: 1 }, { row: 4, col: 4 },
        { row: 4, col: 7 }, { row: 5, col: 1 },
        { row: 5, col: 4 }, { row: 5, col: 7 },
        { row: 6, col: 1 }, { row: 6, col: 4 },
        { row: 6, col: 7 }, { row: 7, col: 1 },
        { row: 7, col: 4 }, { row: 7, col: 7 }
      ],
      wet: [ { row: 2, col: 1 }, { row: 2, col: 4 }, { row: 2, col: 7 } ]
    },
    briefing: 'Six seed pods survived between the ice shelves. Thaw the shelves and carry water down all three collector strips.',
    victoryTitle: 'Buried Garden',
    victoryMessage: 'The seed pods open and the lower beds drink again.',
    id: 'buriedGarden',
    chapter: 'mountMoloch',
    destination: 'buriedGarden',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  lavaRising: {
    title: 'LAVA RISING',
    seed: 15445,
    moves: 30,
    goals: { water: 0, leaf: 0, key: 50, crate: 2, crust: 6 },
    currents: [
      {
        id: 'rise0',
        closure: 'edgeWrap',
        entry: 'bottom',
        exit: 'top',
        cells: [
          { row: 8, col: 2 },
          { row: 7, col: 2 },
          { row: 6, col: 2 },
          { row: 5, col: 2 },
          { row: 4, col: 2 },
          { row: 3, col: 2 },
          { row: 2, col: 2 },
          { row: 1, col: 2 },
          { row: 0, col: 2 }
        ]
      },
      {
        id: 'rise1',
        closure: 'edgeWrap',
        entry: 'bottom',
        exit: 'top',
        cells: [
          { row: 8, col: 3 },
          { row: 7, col: 3 },
          { row: 6, col: 3 },
          { row: 5, col: 3 },
          { row: 4, col: 3 },
          { row: 3, col: 3 },
          { row: 2, col: 3 },
          { row: 1, col: 3 },
          { row: 0, col: 3 }
        ]
      },
      {
        id: 'rise2',
        closure: 'edgeWrap',
        entry: 'bottom',
        exit: 'top',
        cells: [
          { row: 8, col: 4 },
          { row: 7, col: 4 },
          { row: 6, col: 4 },
          { row: 5, col: 4 },
          { row: 4, col: 4 },
          { row: 3, col: 4 },
          { row: 2, col: 4 },
          { row: 1, col: 4 },
          { row: 0, col: 4 }
        ]
      },
      {
        id: 'rise3',
        closure: 'edgeWrap',
        entry: 'bottom',
        exit: 'top',
        cells: [
          { row: 8, col: 5 },
          { row: 7, col: 5 },
          { row: 6, col: 5 },
          { row: 5, col: 5 },
          { row: 4, col: 5 },
          { row: 3, col: 5 },
          { row: 2, col: 5 },
          { row: 1, col: 5 },
          { row: 0, col: 5 }
        ]
      },
      {
        id: 'rise4',
        closure: 'edgeWrap',
        entry: 'bottom',
        exit: 'top',
        cells: [
          { row: 8, col: 6 },
          { row: 7, col: 6 },
          { row: 6, col: 6 },
          { row: 5, col: 6 },
          { row: 4, col: 6 },
          { row: 3, col: 6 },
          { row: 2, col: 6 },
          { row: 1, col: 6 },
          { row: 0, col: 6 }
        ]
      }
    ],
    crust: [
      { row: 2, col: 3, hp: 1 },
      { row: 2, col: 5, hp: 1 },
      { row: 6, col: 3, hp: 1 },
      { row: 6, col: 5, hp: 1 },
      { row: 4, col: 3, hp: 2 },
      { row: 4, col: 5, hp: 2 }
    ],
    crates: [ { row: 0, col: 1 }, { row: 0, col: 7 } ],
    briefing: 'The mountain drives all five streams uphill. Thaw the blocked streams, gather the keys and deliver both crates along the banks.',
    victoryTitle: 'Lava Rising',
    victoryMessage: 'The last seal breaks. Five streams climb together, lifting the counterweights for the ascent.',
    id: 'lavaRising',
    chapter: 'mountMoloch',
    destination: 'lavaRising',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  twinCrucibles: {
    title: 'TWIN CRUCIBLES',
    seed: 15558,
    moves: 32,
    goals: { water: 0, leaf: 0, key: 44, crust: 14, condensation: 12 },
    currents: [
      {
        id: 'westCrucible',
        closure: 'loop',
        cells: [
          { row: 1, col: 0 }, { row: 1, col: 1 },
          { row: 1, col: 2 }, { row: 1, col: 3 },
          { row: 2, col: 3 }, { row: 3, col: 3 },
          { row: 4, col: 3 }, { row: 5, col: 3 },
          { row: 6, col: 3 }, { row: 7, col: 3 },
          { row: 7, col: 2 }, { row: 7, col: 1 },
          { row: 7, col: 0 }, { row: 6, col: 0 },
          { row: 5, col: 0 }, { row: 4, col: 0 },
          { row: 3, col: 0 }, { row: 2, col: 0 }
        ]
      },
      {
        id: 'eastCrucible',
        closure: 'loop',
        cells: [
          { row: 1, col: 5 }, { row: 2, col: 5 },
          { row: 3, col: 5 }, { row: 4, col: 5 },
          { row: 5, col: 5 }, { row: 6, col: 5 },
          { row: 7, col: 5 }, { row: 7, col: 6 },
          { row: 7, col: 7 }, { row: 7, col: 8 },
          { row: 6, col: 8 }, { row: 5, col: 8 },
          { row: 4, col: 8 }, { row: 3, col: 8 },
          { row: 2, col: 8 }, { row: 1, col: 8 },
          { row: 1, col: 7 }, { row: 1, col: 6 }
        ]
      }
    ],
    crust: [
      { row: 3, col: 1, hp: 2 },
      { row: 3, col: 2, hp: 2 },
      { row: 4, col: 1, hp: 2 },
      { row: 4, col: 2, hp: 2 },
      { row: 5, col: 1, hp: 2 },
      { row: 5, col: 2, hp: 2 },
      { row: 3, col: 6, hp: 2 },
      { row: 3, col: 7, hp: 2 },
      { row: 4, col: 6, hp: 2 },
      { row: 4, col: 7, hp: 2 },
      { row: 5, col: 6, hp: 2 },
      { row: 5, col: 7, hp: 2 },
      { row: 1, col: 1, hp: 1 },
      { row: 7, col: 7, hp: 1 }
    ],
    condensation: {
      collectors: [
        { row: 3, col: 1 },
        { row: 3, col: 2 },
        { row: 4, col: 1 },
        { row: 4, col: 2 },
        { row: 5, col: 1 },
        { row: 5, col: 2 },
        { row: 3, col: 6 },
        { row: 3, col: 7 },
        { row: 4, col: 6 },
        { row: 4, col: 7 },
        { row: 5, col: 6 },
        { row: 5, col: 7 },
        { row: 2, col: 1 },
        { row: 6, col: 7 }
      ],
      wet: [ { row: 2, col: 1 }, { row: 6, col: 7 } ]
    },
    briefing: 'The rings turn in opposite directions. Build powers in the still center, then thaw both cores so the moisture can spread.',
    victoryTitle: 'Twin Crucibles',
    victoryMessage: 'The two rings find their old rhythm. Moisture spreads through both cores, and the passage above opens.',
    id: 'twinCrucibles',
    chapter: 'mountMoloch',
    destination: 'twinCrucibles',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  brokenStair: {
    title: 'THE BROKEN STAIR',
    seed: 15661,
    moves: 34,
    goals: { water: 0, leaf: 0, key: 46, crust: 18, crate: 3 },
    crates: [ { row: 0, col: 1 }, { row: 0, col: 4 }, { row: 0, col: 7 } ],
    crust: [
      { row: 2, col: 0, hp: 1 },
      { row: 2, col: 1, hp: 1 },
      { row: 2, col: 2, hp: 1 },
      { row: 2, col: 3, hp: 1 },
      { row: 2, col: 4, hp: 1 },
      { row: 2, col: 5, hp: 1 },
      { row: 2, col: 6, hp: 1 },
      { row: 2, col: 7, hp: 1 },
      { row: 2, col: 8, hp: 1 },
      { row: 5, col: 0, hp: 2 },
      { row: 5, col: 1, hp: 2 },
      { row: 5, col: 2, hp: 2 },
      { row: 5, col: 3, hp: 2 },
      { row: 5, col: 4, hp: 2 },
      { row: 5, col: 5, hp: 2 },
      { row: 5, col: 6, hp: 2 },
      { row: 5, col: 7, hp: 2 },
      { row: 5, col: 8, hp: 2 }
    ],
    briefing: 'Two shelves of ice divide the stair. Break both shelves and guide all three crates down the terraces.',
    victoryTitle: 'The stair is clear!',
    victoryMessage: 'All three crates reach the foot of the stair. The Warden carries the first supplies up the repaired road.',
    id: 'brokenStair',
    chapter: 'mountMoloch',
    destination: 'brokenStair',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  lastEmber: {
    title: 'LAST EMBER',
    seed: 15824,
    moves: 38,
    boardLayout: [
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    goals: { water: 0, leaf: 0, crust: 69, condensation: 17 },
    crust: [
      { row: 0, col: 0, hp: 1 }, { row: 0, col: 1, hp: 1 }, { row: 0, col: 2, hp: 1 },
      { row: 0, col: 3, hp: 1 }, { row: 0, col: 4, hp: 2 }, { row: 0, col: 5, hp: 2 },
      { row: 0, col: 6, hp: 2 }, { row: 0, col: 7, hp: 2 }, { row: 0, col: 8, hp: 2 },
      { row: 1, col: 0, hp: 1 }, { row: 1, col: 1, hp: 1 }, { row: 1, col: 2, hp: 1 },
      { row: 1, col: 3, hp: 1 }, { row: 1, col: 4, hp: 1 }, { row: 1, col: 5, hp: 1 },
      { row: 1, col: 6, hp: 1 }, { row: 1, col: 7, hp: 1 }, { row: 1, col: 8, hp: 2 },
      { row: 2, col: 0, hp: 1 }, { row: 2, col: 1, hp: 1 }, { row: 2, col: 2, hp: 1 },
      { row: 2, col: 3, hp: 1 }, { row: 2, col: 4, hp: 1 }, { row: 2, col: 5, hp: 1 },
      { row: 2, col: 6, hp: 1 }, { row: 2, col: 7, hp: 1 }, { row: 2, col: 8, hp: 2 },
      { row: 3, col: 0, hp: 1 }, { row: 3, col: 1, hp: 1 }, { row: 3, col: 2, hp: 1 },
      { row: 3, col: 3, hp: 1 }, { row: 3, col: 4, hp: 1 }, { row: 3, col: 5, hp: 1 },
      { row: 3, col: 6, hp: 1 }, { row: 3, col: 7, hp: 1 }, { row: 3, col: 8, hp: 2 },
      { row: 4, col: 0, hp: 1 }, { row: 4, col: 1, hp: 1 }, { row: 4, col: 2, hp: 1 },
      { row: 4, col: 3, hp: 1 }, { row: 4, col: 4, hp: 1 }, { row: 4, col: 5, hp: 1 },
      { row: 4, col: 6, hp: 1 }, { row: 4, col: 7, hp: 1 }, { row: 4, col: 8, hp: 2 },
      { row: 5, col: 0, hp: 1 }, { row: 5, col: 1, hp: 1 }, { row: 5, col: 2, hp: 1 },
      { row: 5, col: 3, hp: 1 }, { row: 5, col: 4, hp: 1 }, { row: 5, col: 5, hp: 1 },
      { row: 5, col: 6, hp: 1 }, { row: 5, col: 7, hp: 1 }, { row: 5, col: 8, hp: 1 },
      { row: 6, col: 4, hp: 1 }, { row: 6, col: 5, hp: 1 }, { row: 6, col: 6, hp: 1 },
      { row: 6, col: 7, hp: 1 }, { row: 6, col: 8, hp: 1 }, { row: 7, col: 4, hp: 1 },
      { row: 7, col: 5, hp: 1 }, { row: 7, col: 6, hp: 1 }, { row: 7, col: 7, hp: 1 },
      { row: 7, col: 8, hp: 1 }, { row: 8, col: 4, hp: 1 }, { row: 8, col: 5, hp: 1 },
      { row: 8, col: 6, hp: 1 }, { row: 8, col: 7, hp: 1 }, { row: 8, col: 8, hp: 1 }
    ],
    condensation: {
      collectors: [
        { row: 0, col: 1 }, { row: 0, col: 3 },
        { row: 1, col: 1 }, { row: 1, col: 3 },
        { row: 2, col: 1 }, { row: 2, col: 3 },
        { row: 3, col: 1 }, { row: 3, col: 3 },
        { row: 4, col: 1 }, { row: 4, col: 3 },
        { row: 5, col: 1 }, { row: 5, col: 3 },
        { row: 6, col: 1 }, { row: 6, col: 3 },
        { row: 0, col: 4 }, { row: 0, col: 5 },
        { row: 0, col: 6 }, { row: 0, col: 7 },
        { row: 0, col: 8 }
      ],
      wet: [ { row: 6, col: 1 }, { row: 6, col: 3 } ]
    },
    briefing: 'The last warm patch lies below the ice. Build a power in the clearing and work back toward the frozen collectors.',
    victoryTitle: 'Last Ember',
    victoryMessage: "Water reaches the upper rim. Beyond it, the mountain's old switchboard wakes.",
    id: 'lastEmber',
    chapter: 'mountMoloch',
    destination: 'lastEmber',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  greatSwitchboard: {
    title: 'THE GREAT SWITCHBOARD',
    seed: 15881,
    moves: 34,
    goals: { water: 40, leaf: 0, crate: 4 },
    crates: [ { row: 0, col: 1 }, { row: 0, col: 3 }, { row: 0, col: 5 }, { row: 0, col: 7 } ],
    relayGroups: [
      { mode: 'and', gate: { row: 6, col: 1 }, inputs: [ { row: 2, col: 0 }, { row: 4, col: 1 } ] },
      { mode: 'or', gate: { row: 6, col: 3 }, inputs: [ { row: 2, col: 2 }, { row: 4, col: 3 } ] },
      { mode: 'xor', gate: { row: 6, col: 5 }, inputs: [ { row: 2, col: 5 }, { row: 4, col: 4 } ] },
      {
        mode: 'or',
        gate: { row: 6, col: 7 },
        inputs: [ { row: 2, col: 8 }, { row: 4, col: 7 } ],
        reversible: true
      }
    ],
    briefing: 'Four crates, four circuits. Trace each shaft to its gate. Keep either switch lit on the spring-loaded right gate until its crate passes.',
    victoryTitle: 'All four shafts are clear!',
    victoryMessage: 'The great board answers in lights from left to right, and the last crate clears the lower watch.',
    id: 'greatSwitchboard',
    chapter: 'mountMoloch',
    destination: 'greatSwitchboard',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  lockdown: {
    title: 'LOCKDOWN',
    seed: 15991,
    moves: 36,
    goals: { water: 40, leaf: 0, crate: 3 },
    crates: [ { row: 1, col: 1 }, { row: 1, col: 4 }, { row: 1, col: 7 } ],
    relayGroups: [
      { mode: 'and', gate: { row: 6, col: 1 }, inputs: [ { row: 2, col: 0 }, { row: 4, col: 2 } ] },
      { mode: 'and', gate: { row: 6, col: 4 }, inputs: [ { row: 3, col: 3 }, { row: 3, col: 5 } ] },
      {
        mode: 'xor',
        gate: { row: 6, col: 7 },
        inputs: [ { row: 2, col: 6 }, { row: 4, col: 8 } ],
        reversible: true
      }
    ],
    stage: { kind: 'lockdown', bankOrder: [ 0, 1, 2 ] },
    briefing: 'Each gate brings the next bank of switches online. Keep exactly one light on the final gate to let the last crate pass.',
    victoryTitle: 'The lockdown is lifted!',
    victoryMessage: 'The convoy clears the last shutter. Beyond it, the Warden sees the first light of the Heart.',
    id: 'lockdown',
    chapter: 'mountMoloch',
    destination: 'lockdown',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  },
  molochsHeart: {
    title: "MOLOCH'S HEART",
    seed: 16001,
    moves: 42,
    boardLayout: [
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########', '#########',
      '#########'
    ],
    goals: { water: 0, leaf: 0, crust: 12, condensation: 13 },
    crust: [
      { row: 2, col: 2, hp: 3 },
      { row: 2, col: 3, hp: 2 },
      { row: 2, col: 5, hp: 2 },
      { row: 2, col: 6, hp: 3 },
      { row: 3, col: 2, hp: 2 },
      { row: 3, col: 6, hp: 2 },
      { row: 5, col: 2, hp: 2 },
      { row: 5, col: 6, hp: 2 },
      { row: 6, col: 2, hp: 3 },
      { row: 6, col: 3, hp: 2 },
      { row: 6, col: 5, hp: 2 },
      { row: 6, col: 6, hp: 3 }
    ],
    relayGroups: [
      { mode: 'and', inputs: [ { row: 1, col: 3 }, { row: 1, col: 5 } ], gate: { row: 2, col: 4 } },
      { mode: 'or', inputs: [ { row: 3, col: 1 }, { row: 5, col: 1 } ], gate: { row: 4, col: 2 } },
      { mode: 'xor', inputs: [ { row: 3, col: 7 }, { row: 5, col: 7 } ], gate: { row: 4, col: 6 } },
      { mode: 'and', inputs: [ { row: 7, col: 3 }, { row: 7, col: 5 } ], gate: { row: 6, col: 4 } }
    ],
    condensation: {
      collectors: [
        { row: 3, col: 3 }, { row: 3, col: 4 },
        { row: 3, col: 5 }, { row: 4, col: 3 },
        { row: 4, col: 4 }, { row: 4, col: 5 },
        { row: 5, col: 3 }, { row: 5, col: 4 },
        { row: 5, col: 5 }, { row: 2, col: 4 },
        { row: 4, col: 2 }, { row: 4, col: 6 },
        { row: 6, col: 4 }, { row: 1, col: 4 },
        { row: 4, col: 1 }, { row: 4, col: 7 },
        { row: 7, col: 4 }
      ],
      wet: [ { row: 1, col: 4 }, { row: 4, col: 1 }, { row: 4, col: 7 }, { row: 7, col: 4 } ]
    },
    stage: {
      kind: 'heart',
      chamber: [
        { row: 3, col: 3 },
        { row: 3, col: 4 },
        { row: 3, col: 5 },
        { row: 4, col: 3 },
        { row: 4, col: 4 },
        { row: 4, col: 5 },
        { row: 5, col: 3 },
        { row: 5, col: 4 },
        { row: 5, col: 5 }
      ],
      shell: [
        { row: 2, col: 2 },
        { row: 2, col: 3 },
        { row: 2, col: 5 },
        { row: 2, col: 6 },
        { row: 3, col: 2 },
        { row: 3, col: 6 },
        { row: 5, col: 2 },
        { row: 5, col: 6 },
        { row: 6, col: 2 },
        { row: 6, col: 3 },
        { row: 6, col: 5 },
        { row: 6, col: 6 }
      ],
      shutterIndexes: [ 0, 1, 2, 3 ]
    },
    briefing: 'Break the ice shell, then open all four shutters. Once the heart is exposed, carry water from the four inlets through the chamber.',
    victoryTitle: "Moloch's Heart",
    victoryMessage: "Water reaches the heart, and the mountain's pulse settles.",
    id: 'molochsHeart',
    chapter: 'mountMoloch',
    destination: 'molochsHeart',
    symbols: [ 'water', 'gear', 'leaf', 'pennant', 'key' ],
    squareMatches: true,
    lesson: 'practice',
    victoryEyebrow: 'MOUNT MOLOCH'
  }
} satisfies Record<"frozenDescent" | "eyeOfMountain" | "buriedGarden" | "lavaRising" | "twinCrucibles" | "brokenStair" | "lastEmber" | "greatSwitchboard" | "lockdown" | "molochsHeart", LevelDefinition>;
