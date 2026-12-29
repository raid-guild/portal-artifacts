import type { Cell, CurrentRoute, Goals } from "./core";
import type { LevelDefinition } from "./levels";

export const WATERFALL_LEVEL_ORDER = [
  "stillLip", "splitChute", "whiteCrust", "siltBaskets", "crossedSluices",
  "rainbowPool", "saltCurtain", "counterweightRun", "lowerRace", "restoreTheCascade",
] as const;

export type WaterfallLevelId = typeof WATERFALL_LEVEL_ORDER[number];

type WaterfallLevel<Id extends WaterfallLevelId> = Omit<LevelDefinition, "id" | "chapter" | "destination"> & {
  id: Id;
  chapter: "waterfall";
  destination: Id;
  relayGroups?: never;
};

type BoardDetails = {
  title: string;
  seed: number;
  moves: number;
  goals: Partial<Pick<Goals, "water" | "key" | "pennant">>;
  rows: string;
  flows: (number | string)[];
  crates: number[];
  relays: number[];
  salt?: number[];
  pods?: number[];
  thickSalt?: number[];
  briefing: string;
  victoryMessage: string;
};

// Authored coordinates use one-based row and column digits.
function cell(value: number): Cell {
  return { row: Math.floor(value / 10) - 1, col: value % 10 - 1 };
}

function downhill(flow: number | string, index: number): CurrentRoute {
  const waypoints = typeof flow === "number" ? [10 + flow, 90 + flow] : flow.split(" ").map(Number);
  const positions = [waypoints[0]];
  for (const end of waypoints.slice(1)) {
    let current = positions[positions.length - 1];
    const delta = end - current;
    const stride = Math.sign(delta) * (delta % 10 === 0 ? 10 : 1);
    while (current !== end) {
      current += stride;
      positions.push(current);
    }
  }
  return {
    id: "drop" + index,
    closure: "edgeWrap",
    entry: "top",
    exit: "bottom",
    cells: positions.map(cell),
  };
}

function board<Id extends WaterfallLevelId>(id: Id, details: BoardDetails): WaterfallLevel<Id> {
  const { title, seed, moves, goals, rows, flows, crates, relays, salt = [], pods = [], thickSalt = [], briefing, victoryMessage } = details;
  // Each row encodes the first and last playable column. Lower rows are full.
  const boardLayout = rows.split("-").map(range => {
    const [first, last] = Array.from(range, Number);
    return ".".repeat(first - 1) + "#".repeat(last - first + 1) + ".".repeat(9 - last);
  });
  while (boardLayout.length < 9) boardLayout.push("#########");

  return {
    id,
    destination: id,
    chapter: "waterfall",
    title: title.toUpperCase(),
    seed,
    moves,
    boardLayout,
    symbols: ["water", "gear", "leaf", "pennant", "key"],
    lesson: "practice",
    squareMatches: true,
    goals: {
      water: 0, leaf: 0, ...goals, crate: crates.length,
      ...(salt.length ? { crust: salt.length } : {}),
      ...(pods.length ? { seedpod: pods.length } : {}),
    },
    currents: flows.map(downhill),
    crates: crates.map(cell),
    relays: relays.map(pair => ({ switch: cell(Math.floor(pair / 100)), gate: cell(pair % 100) })),
    crust: salt.map(position => ({ ...cell(position), hp: thickSalt.includes(position) ? 2 : 1 })),
    seedpods: pods.map(position => ({ ...cell(position), hp: 2 })),
    briefing,
    victoryEyebrow: "WATERFALL",
    victoryTitle: title,
    victoryMessage,
  };
}

export const WATERFALL_LEVELS = {
  stillLip: board("stillLip", {
    title: "The Still Lip", seed: 13012, moves: 22, goals: { water: 32 },
    rows: "35-27-18-19", flows: [5], crates: [33], relays: [4673],
    briefing: "The mountain sent the water down. Something here has stopped it. Let’s open the first spillway.",
    victoryMessage: "A thin stream trickles over the lip. The machinery still responds.",
  }),
  splitChute: board("splitChute", {
    title: "Split Chute", seed: 13025, moves: 23, goals: { water: 34 },
    rows: "37-27-18-19", flows: ["15 35 34 64 65 95"], crates: [32, 38], relays: [4372, 4778],
    briefing: "The upper channel divides around the rock. Both crews need their repair crates.",
    victoryMessage: "Both crews report pressure behind their gates.",
  }),
  whiteCrust: board("whiteCrust", {
    title: "White Crust", seed: 13042, moves: 21, goals: { key: 24 },
    rows: "26-17-18-19", flows: [3, 6], crates: [45], relays: [5475], salt: [43, 56, 72, 77],
    briefing: "The idle channels have filled with salt. Recover the maintenance keys and free the flow.",
    victoryMessage: "Two streams begin moving again. The old controls have survived.",
  }),
  siltBaskets: board("siltBaskets", {
    title: "Silt Baskets", seed: 13041, moves: 24, goals: { water: 30 },
    rows: "47-38-29-19", flows: ["16 36 37 67 66 96"], crates: [34], relays: [5574], pods: [45, 58, 73],
    briefing: "Debris has collected in the baskets beneath the sluice. Help me clear them before we release more water.",
    victoryMessage: "The baskets empty. A row of forgotten inspection marks appears beneath them.",
  }),
  crossedSluices: board("crossedSluices", {
    title: "Crossed Sluices", seed: 13057, moves: 22, goals: { water: 34 },
    rows: "28-28-18-19", flows: [4, 6], crates: [32, 38], relays: [4772, 5178], salt: [52, 58, 75],
    briefing: "Someone routed these switches across the opposite banks. Follow the cables and release both deliveries.",
    victoryMessage: "The controls work exactly as they were connected. The labels tell a different story.",
  }),
  rainbowPool: board("rainbowPool", {
    title: "Rainbow Pool", seed: 13061, moves: 20, goals: { water: 26, pennant: 18 },
    rows: "46-37-27-28-19", flows: ["15 35 36 56 54 74 75 95"], crates: [47], relays: [6577],
    briefing: "A little sunlight at last. Gather the crews’ pennants and send the next crate down.",
    victoryMessage: "The crews signal from both banks. For the first time, everyone can see the same instructions.",
  }),
  saltCurtain: board("saltCurtain", {
    title: "Salt Curtain", seed: 13073, moves: 23, goals: { water: 36 },
    rows: "27-18-19", flows: ["13 33 34 64 63 93", 7], crates: [32, 36], relays: [4272, 5676],
    salt: [33, 57, 62, 66, 85], thickSalt: [33, 57],
    briefing: "The lower channels have hardened almost shut. Break the thick deposits and open the two spillways.",
    victoryMessage: "The lower machinery shudders awake. Something farther down is still holding back the water.",
  }),
  counterweightRun: board("counterweightRun", {
    title: "Counterweight Run", seed: 13082, moves: 23, goals: { key: 26 },
    rows: "38-29-19", flows: [4, "17 47 48 68 67 97"], crates: [33, 36], relays: [4573, 5676],
    pods: [42, 55, 69, 82],
    briefing: "The counterweights are buried under old supplies. Recover their keys and clear the lifting gear.",
    victoryMessage: "The counterweights rise together. Behind them is a release order that was never carried out.",
  }),
  lowerRace: board("lowerRace", {
    title: "Lower Race", seed: 13093, moves: 24, goals: { water: 36 },
    rows: "17-18-19", flows: ["13 43 44 64 63 93", 7], crates: [32, 35, 38], relays: [4172, 5675, 4978],
    salt: [53, 37, 82, 85, 88], thickSalt: [85],
    briefing: "Three crews are waiting along the lower race. Deliver their equipment before we open the main cascade.",
    victoryMessage: "All three crews signal ready. The last controls are within reach.",
  }),
  restoreTheCascade: board("restoreTheCascade", {
    title: "Restore the Cascade", seed: 13103, moves: 24, goals: { water: 40 },
    rows: "28-28-29-19", flows: ["14 34 33 63 64 94", "16 36 37 67 66 96"], crates: [32, 35, 38],
    relays: [4272, 5575, 4878], salt: [43, 47, 62, 68, 85], thickSalt: [43, 47],
    briefing: "The water is ready. Free both channels, open the spillways and send the last repair crates down.",
    victoryMessage: "The waterfall roars back to life. Through the rising spray, a pair of enormous gates emerges from the rock.",
  }),
} satisfies { [Id in WaterfallLevelId]: WaterfallLevel<Id> };

export const WATERFALL_STORY = {
  host: "restorer",
  arrival: {
    scene: "The party follows the Observatory’s release downstream to the silent falls.",
    lines: [
      { speaker: "restorer", text: "There’s our water. The Observatory released it hours ago. Listen. You should be able to hear the falls from miles away." },
      { speaker: "party", text: "Then let’s find out what’s holding it here." },
    ],
  },
  closing: {
    scene: "The last spillway opens. Water rolls down both bending channels and drops into the gorge. Sunlight catches the mist. Downstream, two immense gates emerge from the rock.",
    lines: [
      { speaker: "restorer", text: "Every crew was waiting for another crew to give the order. Nobody could see the whole system." },
      { speaker: "party", text: "We can see where it leads now." },
      { speaker: "restorer", text: "The Gates of Moloch." },
    ],
  },
} as const;
