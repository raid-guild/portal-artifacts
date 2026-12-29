import type { Cell, CurrentRoute } from "./core";
import type { LevelDefinition, RelayGroup, RelayMode } from "./levels";

export const GATES_OF_MOLOCH_LEVEL_ORDER = [
  "twinBolts", "basaltSteps", "eitherWatch", "splitGuard", "thirdBolt",
  "balanceLock", "doubleWatch", "watchCurrent", "oldOrders", "openTheLavaRoute",
] as const;

type GatesLevelId = typeof GATES_OF_MOLOCH_LEVEL_ORDER[number];

type GatesLevel<Id extends GatesLevelId> = Omit<LevelDefinition, "id" | "chapter" | "destination" | "relays" | "relayGroups"> & {
  id: Id;
  chapter: "gatesOfMoloch";
  destination: Id;
  relays?: never;
  relayGroups: RelayGroup[];
};

const ROWS = {
  F: "#########",
  A: ".#######.",
  B: "..#####..",
  D: "###...###",
  E: "####.####",
  T: ".###.###.",
  H: "...###...",
} as const;

type BoardDetails = {
  title: string;
  seed: number;
  moves: number;
  mask: string;
  groups: [RelayMode, number, ...number[]][];
  crates: number[];
  reversibleGate?: number;
  salt?: number[];
  water?: number;
  eastbound?: true;
  briefing: string;
  victoryMessage: string;
};

// Authored coordinates use one-based row and column digits.
function cell(value: number): Cell {
  return { row: Math.floor(value / 10) - 1, col: value % 10 - 1 };
}

function watchCurrent(): CurrentRoute {
  return {
    id: "eastbound",
    closure: "edgeWrap",
    entry: "left",
    exit: "right",
    cells: Array.from({ length: 9 }, (_, col) => ({ row: 1, col })),
  };
}

function board<Id extends GatesLevelId>(id: Id, details: BoardDetails): GatesLevel<Id> {
  const { title, seed, moves, mask, groups, crates, reversibleGate, salt = [], water = 0, eastbound, briefing, victoryMessage } = details;
  return {
    id,
    chapter: "gatesOfMoloch",
    destination: id,
    title: title.toUpperCase(),
    seed,
    moves,
    boardLayout: [...mask].map(key => ROWS[key as keyof typeof ROWS]),
    symbols: ["water", "gear", "leaf", "pennant", "key"],
    // The three logic tutorials attach to their campaign level IDs.
    lesson: "practice",
    squareMatches: true,
    goals: { water, leaf: 0, crate: crates.length, ...(salt.length ? { crust: salt.length } : {}) },
    relayGroups: groups.map(([mode, gate, ...inputs]) => ({ mode, gate: cell(gate), inputs: inputs.map(cell), ...(gate === reversibleGate ? { reversible: true } : {}) })),
    crates: crates.map(cell),
    ...(salt.length ? { crust: salt.map(position => ({ ...cell(position), hp: 1 })) } : {}),
    ...(eastbound ? { currents: [watchCurrent()] } : {}),
    briefing,
    victoryEyebrow: "GATES OF MOLOCH",
    victoryTitle: title,
    victoryMessage,
  };
}

export const GATES_OF_MOLOCH_LEVELS = {
  twinBolts: board("twinBolts", {
    title: "Twin Bolts", seed: 14113, moves: 12, mask: "BAFFFFFFF",
    groups: [["and", 65, 33, 37]], crates: [55],
    briefing: "Two stations were entrusted with this door. Both must answer.",
    victoryMessage: "The second bolt withdraws. The Warden lowers its hand and lets the first crate through.",
  }),
  basaltSteps: board("basaltSteps", {
    title: "Basalt Steps", seed: 14203, moves: 16, mask: "HBAFFFFFF",
    groups: [["and", 73, 24, 42]], crates: [53, 63], salt: [46, 75, 86],
    briefing: "Supplies have been piling up behind these steps since the gate was sealed. The Warden asks us to send them through.",
    victoryMessage: "The steps are clear, and both crates reach the lower terrace.",
  }),
  eitherWatch: board("eitherWatch", {
    title: "Either Watch", seed: 14473, moves: 14, mask: "TAFFFFFFF",
    groups: [["or", 66, 22, 38]], crates: [56], water: 12,
    briefing: "Either watch may admit a traveler. The old builders allowed for an empty post.",
    victoryMessage: "One watch answers. The shared latch lifts and fresh water reaches the lower watch.",
  }),
  splitGuard: board("splitGuard", {
    title: "Split Guard", seed: 14406, moves: 19, mask: "DEFFFFFFF",
    groups: [["and", 73, 32, 44], ["or", 67, 26, 38]], crates: [63, 57],
    briefing: "The neighboring shutters follow different orders. Trace the cables to see which stations each shutter needs.",
    victoryMessage: "Both shutters lift. The Warden sees how two different orders can serve the same passage.",
  }),
  thirdBolt: board("thirdBolt", {
    title: "The Third Bolt", seed: 14501, moves: 21, mask: "AAFFFFFAA",
    groups: [["and", 65, 23, 37, 42]], crates: [45, 55], salt: [52, 58, 74, 76],
    briefing: "Three stations must agree before this inspection chamber can release its freight.",
    victoryMessage: "The third bolt slides free. The last inspection chamber sends its freight down.",
  }),
  balanceLock: board("balanceLock", {
    title: "Balance Lock", seed: 14605, moves: 16, mask: "ABFFFFFFF",
    groups: [["xor", 65, 34, 36]], crates: [55],
    briefing: "Two orders hold the balance level. Leave only one engaged.",
    victoryMessage: "The balance tips on a single order, and the shutter lifts.",
  }),
  doubleWatch: board("doubleWatch", {
    title: "Double Watch", seed: 14706, moves: 21, mask: "BBAFFFFFF",
    groups: [["xor", 73, 32, 34], ["or", 77, 26, 48]], crates: [63, 27, 37], reversibleGate: 77,
    briefing: "The right gate is spring-loaded. Keep either switch lit while both crates descend.",
    victoryMessage: "The hoist lowers its load. For the first time, both watches see which orders held it up.",
  }),
  watchCurrent: board("watchCurrent", {
    title: "Watch Current", seed: 14802, moves: 22, mask: "DFFFFFFFA",
    groups: [["and", 63, 32, 44], ["or", 77, 36, 48]], crates: [53, 67], water: 17, eastbound: true,
    briefing: "Water from the falls is turning the old machinery. Follow the eastbound current as you free the two shutters.",
    victoryMessage: "The channel runs steadily again. The Warden hears the machinery carry water to the lower watch.",
  }),
  oldOrders: board("oldOrders", {
    title: "Old Orders", seed: 14908, moves: 24, mask: "FFFFFFFFF",
    groups: [["and", 72, 23, 41], ["xor", 76, 35, 37]], crates: [52, 62, 26], reversibleGate: 76, salt: [44, 48, 83, 85],
    briefing: "The right gate needs exactly one light. Keep it balanced until the crate passes.",
    victoryMessage: "The balance tips. The Warden can finally read the dates on the orders that held it.",
  }),
  openTheLavaRoute: board("openTheLavaRoute", {
    title: "Open the Lava Route", seed: 15048, moves: 27, mask: "EFFFFFFFA",
    groups: [["and", 72, 22, 43], ["xor", 75, 34, 36], ["or", 78, 27, 48]], crates: [62, 55, 65, 68],
    briefing: "Retract both bolts, tip the balance and lift the shared latch. The final convoy is ready.",
    victoryMessage: "The final convoy passes. The Warden puts its hand on the great wheel, and the gates rise on a distant red glow.",
  }),
} satisfies { [Id in GatesLevelId]: GatesLevel<Id> };

export const GATES_OF_MOLOCH_STORY = {
  host: "warden",
  arrival: {
    scene: "Water from the restored falls reaches the black stone gatehouse. Brass conduits tremble. The Warden rises from the basalt wall and lowers a massive hand across the passage.",
    lines: [
      { speaker: "warden", text: "I received every order. I have obeyed them all. Why, then, has no one passed?" },
    ],
  },
  closing: {
    scene: "Separate bolts withdraw, a shared latch lifts and the final balance tips. The Warden turns the great wheel. The gates rise to reveal a distant red glow, fractured stone bridges and the Lava Pool beyond.",
    lines: [
      { speaker: "warden", text: "You have shown me how the orders belong together. The road is yours again." },
    ],
  },
} as const;
