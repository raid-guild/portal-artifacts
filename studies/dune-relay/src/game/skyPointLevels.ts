import type { Cell, CurrentRoute, Goals, SymbolKind } from "./core";
import { SCARAB_BOARDS } from "./experiments/scarab";
import type { LevelDefinition } from "./levels";

export const SKY_POINT_LEVEL_IDS = [
  "wingedSignal", "twinDispatches", "brassArray", "freightTerrace", "twinBeacons",
  "sunCourt", "brassLocks", "prismGallery", "evidenceLift", "restoreTheRelay",
] as const;

export type SkyPointLevelId = (typeof SKY_POINT_LEVEL_IDS)[number];
export type SkyPointLevelDefinition<Id extends SkyPointLevelId = SkyPointLevelId> =
  Pick<LevelDefinition, "seed" | "moves" | "goals" | "symbols" | "opening" | "boardLayout" | "crust" | "seedpods" | "crates" | "currents" | "briefing" | "victoryEyebrow" | "victoryTitle" | "victoryMessage"> & {
    id: Id;
    destination: Id;
    chapter: "skyPoint";
    title: string;
    lesson: "practice";
    squareMatches: true;
  };

export type SkyPointLevels = { [Id in SkyPointLevelId]: SkyPointLevelDefinition<Id> };

type CurrentBuilders = {
  crossBoardCurrent(row: number, eastward: boolean, id: string): CurrentRoute;
  currentPerimeter(top: number, left: number, bottom: number, right: number, clockwise: boolean): Cell[];
};

const [wingedSignal, twinDispatches, brassArray] = SCARAB_BOARDS;

export const SKY_POINT_STORY = {
  wingedSignal: { briefing: wingedSignal.briefing, victory: wingedSignal.victory, hint: wingedSignal.hint },
  twinDispatches: { briefing: twinDispatches.briefing, victory: twinDispatches.victory, hint: twinDispatches.hint },
  brassArray: { briefing: brassArray.briefing, victory: brassArray.victory, hint: brassArray.hint },
  freightTerrace: {
    briefing: "The tower crews sent their repair records through the freight terrace. Bring all three down.",
    victory: "Every crew reported the same interruption, minutes apart.",
  },
  twinBeacons: {
    briefing: "The two beacons kept separate records. Open their sealed cases so I can compare them.",
    victory: "Both beacons received the warning. Neither received a reply.",
  },
  sunCourt: {
    briefing: "The signal flags are still flying above the court. Gather their markings while the crews regroup.",
    victory: "One pennant carries the mountain station’s mark.",
  },
  brassLocks: {
    briefing: "Salt has seized the brass locks. Free the channels and we can hear the older transmissions.",
    victory: "A maintenance call was buried beneath the repeated orders.",
  },
  prismGallery: {
    briefing: "The gallery holds fragments of that call. Recover the keys and open the remaining cases.",
    victory: "The message came from the Mountain Observatory. Its instruments had begun to disagree.",
  },
  evidenceLift: {
    briefing: "The original readings are on the lift. Bring them down intact so we can check the mountain report.",
    victory: "Raida lays the readings beside the dispatches. The Observatory sent its warning before the shortages began.",
  },
  restoreTheRelay: {
    briefing: "The evidence is here. Restore the sky relay and we can ask the Observatory what happened.",
    victory: "The relay answers. Beyond the clouds, a route appears across the mountain ridge.",
  },
} as const satisfies Record<SkyPointLevelId, { briefing: string; victory: string; hint?: string }>;

export const SKY_POINT_FINALE_STORY = {
  levelId: "restoreTheRelay",
  dialogue: [
    { speaker: "raida", text: "The Observatory sent a warning. The kingdom kept repeating its last instructions because the warning never reached us." },
    { speaker: "party", text: "Then we go to the source. Let’s take the readings back to the mountain." },
  ],
  stageDirection: "The restored relay illuminates the mountain route. The party boards for Mountain Observatory.",
} as const;

type BoardFields = Pick<SkyPointLevelDefinition, "seed" | "moves" | "goals" | "opening" | "boardLayout" | "currents" | "crates" | "crust" | "seedpods">;
type AuthoredBoard = {
  seed: number;
  moves: number;
  goals: Partial<Goals>;
  layout: string;
  currents: CurrentRoute[];
  crates?: number[];
  salt?: number[];
  pods?: number[];
  twoHitSalt?: number[];
  opening?: [number, number];
};

const symbols: SymbolKind[] = ["water", "gear", "leaf", "pennant", "key"];
const cell = (coordinate: number): Cell => ({ row: Math.floor(coordinate / 10), col: coordinate % 10 });

function campaignLevel<Id extends SkyPointLevelId>(id: Id, name: string, victoryTitle: string, board: BoardFields): SkyPointLevelDefinition<Id> {
  return {
    ...board,
    id,
    destination: id,
    chapter: "skyPoint",
    title: name.toUpperCase(),
    lesson: "practice",
    squareMatches: true,
    symbols: [...symbols],
    briefing: SKY_POINT_STORY[id].briefing,
    victoryEyebrow: "SKY POINT CASTLE",
    victoryTitle,
    victoryMessage: SKY_POINT_STORY[id].victory,
  };
}

function approvedBoard({ level }: typeof SCARAB_BOARDS[number]): BoardFields {
  const { seed, moves, goals, opening, boardLayout, currents, crates, crust, seedpods } = level;
  return { seed, moves, goals, opening, boardLayout, currents, crates, crust, seedpods };
}

function authoredBoard({ seed, moves, goals, layout, currents, crates = [], salt = [], pods = [], twoHitSalt = [], opening }: AuthoredBoard): BoardFields {
  return {
    seed,
    moves,
    goals: { water: 0, leaf: 0, ...goals },
    boardLayout: layout.split("/"),
    currents,
    crates: crates.map(cell),
    crust: salt.map(coordinate => ({ ...cell(coordinate), hp: twoHitSalt.includes(coordinate) ? 2 : 1 })),
    seedpods: pods.map(coordinate => ({ ...cell(coordinate), hp: 2 })),
    ...(opening ? { opening: [cell(opening[0]), cell(opening[1])] as [Cell, Cell] } : {}),
  };
}

// The catalog passes its existing route builders. This module does not import the runtime catalog.
export function createSkyPointLevels({ crossBoardCurrent, currentPerimeter }: CurrentBuilders): SkyPointLevels {
  const loop = (id: string, top: number, left: number, bottom: number, right: number, clockwise: boolean): CurrentRoute =>
    ({ id, closure: "loop", cells: currentPerimeter(top, left, bottom, right, clockwise) });

  return {
    wingedSignal: campaignLevel("wingedSignal", wingedSignal.name, wingedSignal.level.victoryTitle, approvedBoard(wingedSignal)),
    twinDispatches: campaignLevel("twinDispatches", twinDispatches.name, twinDispatches.level.victoryTitle, approvedBoard(twinDispatches)),
    brassArray: campaignLevel("brassArray", brassArray.name, brassArray.level.victoryTitle, approvedBoard(brassArray)),
    freightTerrace: campaignLevel("freightTerrace", "Freight Terrace", "Repair records delivered", authoredBoard({
      seed: 11408, moves: 24, goals: { water: 36, crate: 3 },
      layout: "...###.../..#####../.#######./#########/#########/#########/#########/#########/#########",
      currents: [crossBoardCurrent(3, true, "E3"), crossBoardCurrent(5, false, "W5")],
      crates: [13, 25, 41],
    })),
    twinBeacons: campaignLevel("twinBeacons", "Twin Beacons", "Beacon records recovered", authoredBoard({
      seed: 11577, moves: 23, goals: { water: 30, seedpod: 4 },
      layout: ".###.###./####.####/#########/#########/.#######./#########/#########/####.####/.###.###.",
      currents: [loop("L1133", 1, 1, 3, 3, true), loop("R1537", 1, 5, 3, 7, false)],
      pods: [21, 27, 62, 66],
    })),
    sunCourt: campaignLevel("sunCourt", "Sun Court", "The pennants are read", authoredBoard({
      seed: 11635, moves: 22, goals: { water: 26, pennant: 18 },
      layout: "...###.../..#####../.#######./#########/#########/#########/.#######./..#####../...###...",
      currents: [loop("R3355", 3, 3, 5, 5, false)],
    })),
    brassLocks: campaignLevel("brassLocks", "Brass Locks", "The channels are open", authoredBoard({
      seed: 11701, moves: 23, goals: { water: 34, crust: 6 },
      layout: "...###.../.#######./#########/#########/.#######./#########/#########/.#######./...###...",
      currents: [crossBoardCurrent(2, true, "E2"), crossBoardCurrent(3, false, "W3"), crossBoardCurrent(6, true, "E6")],
      salt: [22, 26, 42, 46, 63, 65], twoHitSalt: [22, 26, 42, 46],
    })),
    prismGallery: campaignLevel("prismGallery", "Prism Gallery", "The call comes into focus", authoredBoard({
      seed: 11848, moves: 24, goals: { water: 32, key: 22, seedpod: 3 },
      layout: "..#####../.#######./.#######./#########/###...###/#########/.#######./.#######./..#####..",
      currents: [loop("L1236", 1, 2, 3, 6, true), loop("R5276", 5, 2, 7, 6, false)],
      pods: [23, 25, 64],
    })),
    evidenceLift: campaignLevel("evidenceLift", "Evidence Lift", "Original readings delivered", authoredBoard({
      seed: 11935, moves: 24, goals: { key: 26, crate: 3, crust: 5 },
      layout: "###...###/####.####/#########/#########/#########/#########/#########/#########/#########",
      currents: [crossBoardCurrent(2, false, "W2"), crossBoardCurrent(4, true, "E4")],
      crates: [12, 16, 34], salt: [32, 36, 62, 64, 66], twoHitSalt: [62, 64, 66],
    })),
    restoreTheRelay: campaignLevel("restoreTheRelay", "Restore the Relay", "The sky relay answers", authoredBoard({
      seed: 111006, moves: 26, goals: { water: 40, crate: 4, crust: 6 },
      layout: ".#.###.#./#########/#########/#########/#########/#########/#########/#########/#########",
      currents: [loop("L2177", 2, 1, 7, 7, true), loop("R3355", 3, 3, 5, 5, false)],
      crates: [12, 14, 16, 44], salt: [31, 37, 42, 46, 72, 76], twoHitSalt: [31, 37, 72, 76],
      opening: [24, 25],
    })),
  };
}
