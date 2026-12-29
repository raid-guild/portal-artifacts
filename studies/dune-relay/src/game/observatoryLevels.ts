import type { Cell, CurrentRoute, RelayLink } from "./core";
import type { LevelDefinition } from "./levels";

export const OBSERVATORY_LEVEL_ORDER = [
  "silentHoist", "twinReceivers", "upperGantry", "saltWorks", "seedVault",
  "mirrorPool", "eastGallery", "meridian", "nightWatch", "openTheFallsRoute",
] as const;

export type ObservatoryLevelId = typeof OBSERVATORY_LEVEL_ORDER[number];

type ObservatoryLevel<Id extends ObservatoryLevelId> =
  Omit<LevelDefinition, "id" | "chapter" | "destination"> & {
    id: Id;
    chapter: "observatory";
    destination: Id;
  };

type BoardDetails = Omit<ObservatoryLevel<ObservatoryLevelId>,
  "id" | "chapter" | "destination" | "symbols" | "lesson" | "squareMatches" | "victoryEyebrow">;

function board<Id extends ObservatoryLevelId>(id: Id, details: BoardDetails): ObservatoryLevel<Id> {
  return {
    ...details,
    id,
    destination: id,
    chapter: "observatory",
    symbols: ["water", "gear", "leaf", "pennant", "key"],
    lesson: "practice",
    squareMatches: true,
    victoryEyebrow: "MOUNTAIN OBSERVATORY",
  };
}

// Authored coordinates use one-based row and column digits.
function cell(value: number): Cell {
  return { row: Math.floor(value / 10) - 1, col: value % 10 - 1 };
}

function links(pairs: [number, number][]): RelayLink[] {
  return pairs.map(([source, gate]) => ({ switch: cell(source), gate: cell(gate) }));
}

function salt(cells: number[]) {
  return cells.map(value => ({ ...cell(Math.abs(value)), hp: value < 0 ? 2 : 1 }));
}

function galleryCurrent(row: number, id: "east" | "west"): CurrentRoute {
  const eastward = id === "east";
  return {
    id,
    cells: Array.from({ length: 9 }, (_, col) => ({ row, col: eastward ? col : 8 - col })),
    closure: "edgeWrap",
    entry: eastward ? "left" : "right",
    exit: eastward ? "right" : "left",
  };
}

const full = "#########";
const wide = ".#######.";
const narrow = "..#####..";
const dome = "...###...";

export const OBSERVATORY_LEVELS = {
  silentHoist: board("silentHoist", {
    title: "SILENT HOIST", seed: 12127, moves: 10,
    boardLayout: [narrow, wide, full, full, full, full, full, full, full],
    opening: [cell(33), cell(43)],
    goals: { water: 0, leaf: 0, crate: 1 },
    relays: links([[33, 67]]), crates: [57].map(cell),
    briefing: "That hoist still has power. Match over the lamp to release it.",
    victoryTitle: "The hoist is awake",
    victoryMessage: "The food crate reached the observatory floor.",
  }),
  twinReceivers: board("twinReceivers", {
    title: "TWIN RECEIVERS", seed: 12204, moves: 14,
    boardLayout: [".###.###.", "####.####", full, full, full, full, full, full, full],
    goals: { water: 0, leaf: 0, crate: 2 },
    relays: links([[22, 76], [48, 63]]), crates: [66, 53].map(cell),
    briefing: "The east receiver runs the west hoist. Follow the cables.",
    victoryTitle: "Both receivers are online",
    victoryMessage: "Both hoists have delivered their cargo.",
  }),
  upperGantry: board("upperGantry", {
    title: "UPPER GANTRY", seed: 12312, moves: 18,
    boardLayout: [".#####...", wide, "########.", full, full, full, full, full, full],
    goals: { water: 0, leaf: 0, crate: 4 },
    relays: links([[22, 65], [37, 72], [43, 78]]), crates: [55, 62, 58, 68].map(cell),
    briefing: "Two loads are waiting on the upper gantry. Get those shutters moving.",
    victoryTitle: "A message from below",
    victoryMessage: "The receiver picks up a message from the Waterfall station. Its water still hasn’t arrived.",
  }),
  saltWorks: board("saltWorks", {
    title: "SALT WORKS", seed: 12403, moves: 20,
    boardLayout: [dome, narrow, wide, full, full, full, full, full, wide],
    goals: { water: 0, leaf: 0, crate: 3, crust: 4 },
    relays: links([[24, 62], [36, 77]]), crates: [52, 57, 67].map(cell), crust: salt([43, 46, 73, 86]),
    briefing: "The lower instruments are crusted shut. Clear the salt and bring down the supplies.",
    victoryTitle: "Pressure restored",
    victoryMessage: "A pressure gauge stirs for the first time in years.",
  }),
  seedVault: board("seedVault", {
    title: "SEED VAULT", seed: 12503, moves: 22,
    boardLayout: ["###...###", "####.####", full, full, full, full, full, full, full],
    goals: { water: 0, leaf: 0, crate: 3, seedpod: 2 },
    relays: links([[28, 64], [32, 77], [49, 72]]), crates: [54, 67, 62].map(cell),
    seedpods: [75, 83].map(value => ({ ...cell(value), hp: 2 })),
    briefing: "These seed cases were meant for the gardens below. The old lift still knows the route.",
    victoryTitle: "The shipment records",
    victoryMessage: "The recovered records show supplies backing up on the mountain.",
  }),
  mirrorPool: board("mirrorPool", {
    title: "MIRROR POOL", seed: 12603, moves: 17,
    boardLayout: [wide, wide, full, full, full, full, full, wide, narrow],
    goals: { water: 18, leaf: 0, crate: 2 },
    relays: links([[22, 64], [28, 76]]), crates: [54, 66].map(cell),
    briefing: "Look into the mirror pool. A little water will bring the old lens into focus.",
    victoryTitle: "A channel comes into focus",
    victoryMessage: "The lens reveals a dry channel leading toward the falls.",
  }),
  eastGallery: board("eastGallery", {
    title: "EAST GALLERY", seed: 12711, moves: 22,
    boardLayout: ["###...###", full, full, full, full, full, full, wide, wide],
    goals: { water: 0, leaf: 0, crate: 4, pennant: 16 },
    relays: links([[32, 66], [48, 73], [54, 78]]), crates: [56, 53, 63, 68].map(cell),
    currents: [galleryCurrent(1, "east")],
    briefing: "Those pennants carry the station’s orders. Bring the dispatches down while the gallery is moving.",
    victoryTitle: "Dispatches recovered",
    victoryMessage: "The lower station kept sending requests for help.",
  }),
  meridian: board("meridian", {
    title: "THE MERIDIAN", seed: 12806, moves: 25,
    boardLayout: [".###.###.", wide, full, full, full, full, full, full, full],
    goals: { water: 0, leaf: 0, crate: 5, crust: 4 },
    relays: links([[22, 64], [35, 72], [26, 78], [49, 66]]), crates: [54, 62, 58, 68, 56].map(cell),
    crust: salt([-44, 47, 73, -87]),
    briefing: "Both halves of the instrument have to wake together. Follow the cables to the shutters.",
    victoryTitle: "The meridian is aligned",
    victoryMessage: "The instrument confirms the deliveries stopped above the Waterfall.",
  }),
  nightWatch: board("nightWatch", {
    title: "NIGHT WATCH", seed: 12912, moves: 24,
    boardLayout: [narrow, narrow, wide, wide, full, full, full, full, full],
    goals: { water: 42, leaf: 0, crate: 5, crust: 3 },
    relays: links([[24, 67], [38, 75], [42, 73]]), crates: [57, 55, 65, 53, 63].map(cell),
    crust: salt([46, 62, 68]),
    symbolCycle: { source: "leaf", alternate: "water", period: 3 },
    briefing: "Watch the changing signal. When the water returns, we can test the channel.",
    victoryTitle: "Water at the upper outlet",
    victoryMessage: "Water reaches the upper outlet, but the lower station still reports a blockage.",
  }),
  openTheFallsRoute: board("openTheFallsRoute", {
    title: "OPEN THE FALLS ROUTE", seed: 13008, moves: 27,
    boardLayout: [full, full, full, full, full, full, full, full, wide],
    goals: { water: 0, leaf: 0, crate: 6 },
    relays: links([[21, 64], [35, 72], [27, 78], [49, 66], [53, 75]]),
    crates: [54, 62, 68, 56, 55, 65].map(cell),
    currents: [galleryCurrent(0, "west")],
    briefing: "Every hoist is ready. Send the last supplies down, and I’ll wake the mountain.",
    victoryTitle: "The Falls route is open",
    victoryMessage: "The observatory reopens its dispatch route and reveals the descent.",
  }),
} satisfies { [Id in ObservatoryLevelId]: ObservatoryLevel<Id> };

export const OBSERVATORY_STORY = {
  host: "restorer",
  arrival: {
    scene: "Queen Raida’s transmission resolves into the mountain observatory. A balloon descends through clouds toward copper domes. Inside, the Restorer holds a hand over a motionless instrument. Its needles stir beside a bank of dark lamps.",
    lines: [
      { speaker: "raida", text: "The castle sent every release order. The Waterfall station says nothing arrived. Someone up there may know why." },
      { speaker: "restorer", text: "I can wake these old machines. Getting them to speak to one another takes a little more work." },
    ],
  },
  closing: {
    scene: "The last crate drops. Observatory lamps light and the telescope rotates toward the valley. Water rushes down a channel through the rock, then pools behind the silent Waterfall machinery. A small response light appears below.",
    lines: [
      { speaker: "restorer", text: "There. The mountain remembers its work. But that water should be pouring over the edge by now." },
      { speaker: "party", text: "Then we’ll follow it down." },
    ],
  },
} as const;
