import type { MolochMarkProfile } from "./molochMark";
import type { RegionId } from "./chapters";
import type { Cell, CurrentRoute, Goals, RelayGroup, RelayLink, SymbolKind } from "./core";
import { GATES_OF_MOLOCH_LEVEL_ORDER, GATES_OF_MOLOCH_LEVELS } from "./gatesOfMolochLevels";
import { MOUNT_MOLOCH_LEVEL_ORDER, MOUNT_MOLOCH_LEVELS } from "./mountMolochLevels";
import { OBSERVATORY_LEVEL_ORDER, OBSERVATORY_LEVELS } from "./observatoryLevels";
import { createSkyPointLevels, SKY_POINT_LEVEL_IDS } from "./skyPointLevels";
import { WATERFALL_LEVEL_ORDER, WATERFALL_LEVELS } from "./waterfallLevels";

export { GATES_OF_MOLOCH_LEVEL_ORDER, MOUNT_MOLOCH_LEVEL_ORDER, OBSERVATORY_LEVEL_ORDER, SKY_POINT_LEVEL_IDS, WATERFALL_LEVEL_ORDER };

export const LEVEL_ORDER = ["pumpHouse", "primePump", "prismTower", "oasisRelay", "palmIntake", "irrigationChannels", "twinTanks", "pressureManifold", "aqueductRise", "openWaterway", "caravanPennants", "pennantLine", "walkersFoot", "caravanLaunch", "saltSealedIntake", "cisternFlush", "saltwindCrossing", "twinReservoirs", "beaconAscent", "lightTheRoute", "gatehouseApproach", "gatewrightWorkshop", "signalBalcony", "bridgeControls", "saltboundHinges", "riverSluice", "counterweightRoom", "pairedWinches", "gatehouseCrown", "openTheCrossing", "seedStore", "threshingYard", "irrigationBeds", "terraceChannels", "saltedFurrows", "pairedGranaries", "sluiceGarden", "harvestTerraces", "convoyStores", "openTheHarvestRoad", "marketArrival", "courierSteps", "terraceDeliveries", "splitMarket", "saltedStorefronts", "awningLanes", "seedExchange", "neighborhoodRounds", "townLedger", "openTheMarket", "castleReceivingDock", "provisionStores", "saltboundStorehouse", "castleSeedVault", "dividedCourtyard", "terraceDispatch", "contradictoryOrders", "reservoirLedger", "reservoirControls", "openTheUpstreamRoute", "riverBend", "reedwaterReach", "broadwaterTurn", "saltlockedEddy", "clearingTheBend", "driftingCargo", "reedbankDeliveries", "splitwaterCargo", "saltwindMooring", "openTheCollectionRoute", "firstDew", "meshWalk", "pairedCollectors", "reservoirGlass", "saltedFittings", "supplyGantry", "condensingBanks", "collectionTwinTanks", "recirculationDeck", "openTheSkyRoute", "signalDrift", "mooringLines", "towerSignals", "landingChecks", "crossedOrders", "saltedRelays", "pairedTowers", "signalGarden", "clearTheAir", "openTheCloudRoute", "sharedSignal", "cloudCourtyard", "echoGalleries", "signalWindows", "cloudDeliveries", "pairedInstructions", "highCourtyard", "sharedManifest", "resolveTheEcho", "openTheSkyway",
  ...SKY_POINT_LEVEL_IDS,
  ...OBSERVATORY_LEVEL_ORDER,
  ...WATERFALL_LEVEL_ORDER,
  ...GATES_OF_MOLOCH_LEVEL_ORDER,
  ...MOUNT_MOLOCH_LEVEL_ORDER,
] as const;
export type LevelId = (typeof LEVEL_ORDER)[number];
export type { RelayGroup, RelayMode } from "./core";

export type MountStageDefinition =
  | { kind: "lockdown"; bankOrder: number[] }
  | { kind: "heart"; chamber: Cell[]; shell: Cell[]; shutterIndexes: number[] };

export type LevelDefinition = {
  id: LevelId;
  title: string;
  seed: number;
  moves: number;
  goals: Goals;
  chapter?: RegionId;
  symbols?: SymbolKind[];
  chargeSymbol?: SymbolKind;
  grantedPower?: "jets" | "flywheels" | "prism";
  grantCount?: number;
  grantedJetDirection?: "row" | "column";
  lesson: "jet" | "flywheel" | "prism" | "combo" | "practice" | "pennant" | "key" | "crust" | "seedpod" | "crate" | "current" | "wrapCurrent" | "frozenCurrent" | "condensation";
  opening?: [Cell, Cell];
  squareMatches?: true;
  molochMark?: MolochMarkProfile;
  strictThaw?: true;
  legacyScarabPair?: true;
  relays?: RelayLink[];
  relayGroups?: RelayGroup[];
  stage?: MountStageDefinition;
  boardShape?: "clippedCorners" | "twinChambers" | "steppedBasin";
  boardLayout?: string[];
  keeperTarget?: number;
  destination: keyof typeof MAP_DESTINATIONS;
  crust?: { row: number; col: number; hp?: number }[];
  seedpods?: { row: number; col: number; hp?: number }[];
  crates?: Cell[];
  current?: Cell[];
  currents?: CurrentRoute[];
  condensation?: { collectors: Cell[]; wet: Cell[] };
  glitches?: Cell[];
  glitchCount?: number;
  symbolCycle?: { source: SymbolKind; alternate: SymbolKind; period: number };
  briefing: string;
  victoryEyebrow: string;
  victoryTitle: string;
  victoryMessage: string;
};

// A local, playable experiment may use the same board rules without becoming a
// campaign level (or acquiring a save ID and cloud entitlement).
export type PlayableLevelDefinition = Omit<LevelDefinition, "id" | "lesson" | "destination"> & {
  id: string;
  lesson: LevelDefinition["lesson"] | "current";
  destination?: LevelDefinition["destination"];
  current?: Cell[];
};

function currentPerimeter(top: number, left: number, bottom: number, right: number, clockwise = true): Cell[] {
  const cells: Cell[] = [];
  for (let col = left; col <= right; col++) cells.push({ row: top, col });
  for (let row = top + 1; row <= bottom; row++) cells.push({ row, col: right });
  for (let col = right - 1; col >= left; col--) cells.push({ row: bottom, col });
  for (let row = bottom - 1; row > top; row--) cells.push({ row, col: left });
  return clockwise ? cells : [cells[0], ...cells.slice(1).reverse()];
}

function crossBoardCurrent(row: number, eastward: boolean, id: string): CurrentRoute {
  return { id, cells: Array.from({ length: 9 }, (_, index) => ({ row, col: eastward ? index : 8 - index })), closure: "edgeWrap", entry: eastward ? "left" : "right", exit: eastward ? "right" : "left" };
}


function collectorRect(top: number, left: number, bottom: number, right: number): Cell[] {
  return Array.from({ length: bottom - top + 1 }, (_, index) =>
    Array.from({ length: right - left + 1 }, (_, offset) => ({ row: top + index, col: left + offset }))).flat();
}

function collectionLevel(id: LevelId, title: string, seed: number, moves: number, collectors: Cell[], wet: Cell[], briefing: string, options: {
  boardShape?: LevelDefinition["boardShape"]; boardLayout?: string[]; crust?: LevelDefinition["crust"]; crates?: Cell[]; currents?: CurrentRoute[]; opening?: [Cell, Cell];
} = {}): LevelDefinition {
  const isFinale = id === "openTheSkyRoute";
  return { id, title, seed, moves, chapter: "collection", lesson: "condensation", destination: id as keyof typeof MAP_DESTINATIONS,
    goals: { water: 0, leaf: 0, condensation: collectors.length - wet.length,
      ...(options.crust?.length ? { crust: options.crust.length } : {}), ...(options.crates?.length ? { crate: options.crates.length } : {}) },
    symbols: ["water", "gear", "leaf", "pennant", "key"], chargeSymbol: "gear", grantedPower: "flywheels", grantCount: 2, keeperTarget: 12,
    condensation: { collectors, wet }, ...options, briefing,
    victoryEyebrow: "WATER COLLECTION STATION", victoryTitle: isFinale ? "The sky route is open!" : "Another collector is filling!",
    victoryMessage: isFinale ? "The reservoirs are full. The Artificer can launch the water balloons toward the twin towers." : "Follow the wet collector path to bring the next reservoir online." };
}


function balloonLevel(id: LevelId, title: string, seed: number, moves: number, glitchCount: number, goals: Partial<Goals>, briefing: string, options: Pick<LevelDefinition, "boardShape" | "boardLayout" | "crust" | "glitches"> = {}): LevelDefinition {
  const finale = id === "openTheCloudRoute";
  return { id, title, seed, moves, goals: { ...goals, water: goals.water ?? 0, leaf: goals.leaf ?? 0, glitch: glitchCount }, chapter: "balloon", lesson: "practice", destination: id as keyof typeof MAP_DESTINATIONS,
    symbols: ["water", "gear", "leaf", "pennant", "key"], chargeSymbol: "key", grantedPower: "prism", grantCount: 1, keeperTarget: 11,
    glitchCount: options.glitches ? undefined : glitchCount, ...options, briefing,
    victoryEyebrow: "BALLOON LANDING ZONE", victoryTitle: finale ? "The cloud route is open!" : "Another signal holds!",
    victoryMessage: finale ? "The towers have a clear route into Raida's cloud domain." : "Follow the next signal across the landing zone." };
}
function raidaLevel(id: LevelId, title: string, seed: number, moves: number, goals: Goals, briefing: string, options: Pick<LevelDefinition, "boardShape" | "boardLayout" | "crates"> = {}): LevelDefinition {
  const finale = id === "openTheSkyway";
  return { id, title, seed, moves, goals, chapter: "raida", lesson: "practice", destination: id as keyof typeof MAP_DESTINATIONS,
    symbols: ["water", "gear", "leaf", "pennant", "key"], chargeSymbol: "key", grantedPower: "prism", grantCount: 1, keeperTarget: 11,
    symbolCycle: { source: "leaf", alternate: "water", period: 3 }, ...options, briefing,
    victoryEyebrow: "RAIDA'S CLOUD DOMAIN", victoryTitle: finale ? "The skyway is clear!" : "The signal is resolving!",
    victoryMessage: finale ? "Raida's shared signal is stable. The route toward the mountain observatory is open." : "Raida traces the next instruction through the cloud." };
}

export const LEVELS: Record<LevelId, LevelDefinition> = {
  pumpHouse: {
    id: "pumpHouse", title: "PUMP HOUSE", seed: 1337, moves: 24, lesson: "jet", destination: "pumpHouse",
    goals: { water: 36, leaf: 36 },
    briefing: "The intake is dry. Match the water canteens and reed seals to wake the pump. Line up four to make a Pressure Jet. Clear nine reeds and I'll send two more Jets into the board.",
    victoryEyebrow: "PUMP HOUSE RESTORED", victoryTitle: "Water for the oasis!",
    victoryMessage: "The intake is open. Follow the canal to the flywheel station.",
  },
  primePump: {
    id: "primePump", title: "FLYWHEEL STATION", seed: 2718, moves: 25, lesson: "flywheel", destination: "pumpHouse",
    goals: { water: 40, leaf: 40 },
    briefing: "The flywheel is jammed. Match an L or T to build a spinning gear. Fire it to clear a 3×3 patch. Pressure Jets still charge every nine reeds.",
    victoryEyebrow: "FLYWHEEL SPINNING", victoryTitle: "The pressure is rising!",
    victoryMessage: "The flywheel turns. A prism at the light tower can guide the water onward.",
  },
  prismTower: {
    id: "prismTower", title: "PRISM TOWER", seed: 5271, moves: 26, lesson: "prism", destination: "pumpHouse",
    goals: { water: 44, leaf: 44 },
    briefing: "The tower needs light. Line up five symbols to make a Prism. Swap it with a symbol to send rainbow beams to every matching tile. Double tap to choose the most common symbol.",
    victoryEyebrow: "PRISM LIT", victoryTitle: "Light across the oasis!",
    victoryMessage: "The beams reach the final relay. Bring the new powers together.",
  },
  oasisRelay: {
    id: "oasisRelay", title: "OASIS RELAY", seed: 8017, moves: 27, lesson: "combo", destination: "pumpHouse",
    goals: { water: 48, leaf: 48 },
    briefing: "The relay is ready. Combine Jets for a cross, or spin a Flywheel with a Jet for three rows and columns. Pair a Prism with a Jet or Flywheel to turn every tile of that power's original symbol into copies, then fire them all.",
    victoryEyebrow: "OASIS RELAY RESTORED", victoryTitle: "The oasis is alive!",
    victoryMessage: "The relay is running. Follow the water left toward the Palm Intake.",
  },
  palmIntake: {
    id: "palmIntake", title: "PALM INTAKE", seed: 4319, moves: 22, lesson: "practice", destination: "palmIntake", boardShape: "clippedCorners",
    goals: { water: 48, leaf: 48 },
    briefing: "The palms need a wider flow. This intake has clipped corners; use the powers you know to collect water and reeds across the new shape.",
    victoryEyebrow: "PALM INTAKE OPEN", victoryTitle: "Water reaches the palms!",
    victoryMessage: "The nearby irrigation channels still need pressure.",
  },
  irrigationChannels: {
    id: "irrigationChannels", title: "IRRIGATION CHANNELS", seed: 6127, moves: 23, lesson: "practice", destination: "irrigationChannels", boardShape: "clippedCorners",
    goals: { water: 56, leaf: 52 },
    briefing: "The channels stretch farther than the intake. Work the same shaped board, build your own powers, and send water and reeds toward the fields.",
    victoryEyebrow: "CHANNELS FLOWING", victoryTitle: "The fields can drink!",
    victoryMessage: "The tanks beyond the channels need a stronger flow.",
  },
  twinTanks: {
    id: "twinTanks", title: "TWIN TANKS", seed: 7431, moves: 25, lesson: "practice", destination: "twinTanks", boardShape: "twinChambers",
    goals: { water: 56, leaf: 52 },
    briefing: "Two tank chambers meet at a narrow bridge. Place your Jets, Flywheels, and Prisms where they can reach both sides.",
    victoryEyebrow: "TWIN TANKS FILLED", victoryTitle: "The tanks are filling!",
    victoryMessage: "The pressure manifold is ready for the next flow.",
  },
  pressureManifold: {
    id: "pressureManifold", title: "PRESSURE MANIFOLD", seed: 8819, moves: 27, lesson: "practice", destination: "pressureManifold", boardShape: "twinChambers", keeperTarget: 12,
    goals: { water: 56, leaf: 52 },
    briefing: "The larger network needs more pressure. Clear twelve reeds to call in two Jets. Use the same bridged chambers and build your own combinations.",
    victoryEyebrow: "MANIFOLD PRESSURIZED", victoryTitle: "The pipes are singing!",
    victoryMessage: "The aqueduct is ready to carry water uphill.",
  },
  aqueductRise: {
    id: "aqueductRise", title: "AQUEDUCT RISE", seed: 9157, moves: 27, lesson: "practice", destination: "aqueductRise", boardShape: "steppedBasin", keeperTarget: 12,
    goals: { water: 71, leaf: 67 },
    briefing: "The aqueduct rises in steps. Its narrow upper rows open into a broad basin below. Aim your powers where they can reach the most tiles.",
    victoryEyebrow: "AQUEDUCT RISING", victoryTitle: "Water climbs the arches!",
    victoryMessage: "One final outlet will open the waterway across the oasis.",
  },
  openWaterway: {
    id: "openWaterway", title: "OPEN THE WATERWAY", seed: 10429, moves: 27, lesson: "practice", destination: "openWaterway", boardShape: "steppedBasin", keeperTarget: 12,
    goals: { water: 98, leaf: 90 },
    briefing: "The last outlet needs a full surge. Use every power and combination you learned to open the waterway.",
    victoryEyebrow: "OASIS RESTORED", victoryTitle: "The waterway is open!",
    victoryMessage: "The Oasis chapter is complete. The road across the kingdom now awaits the raid party.",
  },
  caravanPennants: {
    id: "caravanPennants", title: "WINDWARD TRAIL", seed: 17761, moves: 28, lesson: "pennant", destination: "caravanPennants", chapter: "caravan",
    symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    goals: { water: 24, leaf: 0, pennant: 18 },
    briefing: "The route pennants have blown free. Match three coral pennants to mark the safe path. Every nine pennants gives the Wayfinder enough tailwind to send two Flywheels onto the board.",
    victoryEyebrow: "WINDWARD TRAIL MARKED", victoryTitle: "The caravan can move!",
    victoryMessage: "The route beacon waits beyond the next dune.",
  },
  pennantLine: { id: "pennantLine", title: "PENNANT LINE", seed: 18331, moves: 25, lesson: "practice", destination: "pennantLine", chapter: "caravan", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    goals: { water: 36, leaf: 0, pennant: 30 }, briefing: "The wind has scattered the markers. Gather water and pennants to carry the line across the dunes.", victoryEyebrow: "LINE SECURED", victoryTitle: "The pennants hold!", victoryMessage: "The walker can find firm footing ahead." },
  walkersFoot: { id: "walkersFoot", title: "WALKER'S FOOT", seed: 19441, moves: 26, lesson: "practice", destination: "walkersFoot", chapter: "caravan", boardShape: "clippedCorners", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    goals: { water: 42, leaf: 0, pennant: 33 }, briefing: "The walker's foot presses into uneven sand. Work around the clipped corners and keep the pennants flying.", victoryEyebrow: "FOOTING FOUND", victoryTitle: "The walker advances!", victoryMessage: "The launch trail rises beyond the ridge." },
  caravanLaunch: { id: "caravanLaunch", title: "CARAVAN LAUNCH", seed: 20719, moves: 25, lesson: "practice", destination: "caravanLaunch", chapter: "caravan", boardShape: "clippedCorners", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    goals: { water: 42, leaf: 0, pennant: 30 }, briefing: "The caravan is moving. Send water to its tanks and enough pennants to keep everyone on course.", victoryEyebrow: "CARAVAN LAUNCHED", victoryTitle: "Into the open desert!", victoryMessage: "A pale salt crust blocks the next intake." },
  saltSealedIntake: { id: "saltSealedIntake", title: "SALT-SEALED INTAKE", seed: 21841, moves: 28, lesson: "crust", destination: "saltSealedIntake", chapter: "caravan", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[1,[3,5]],[2,[2,6]],[3,[2,6]],[4,[2,6]],[5,[2,6]],[6,[3,5]]]), goals: { water: 0, leaf: 0, pennant: 18, crust: 12 }, briefing: "Salt has sealed the intake. Normal matches and Prism-cleared symbols crack nearby crust. Jets and Flywheels must hit it directly. Break every salt block and gather eighteen pennants.", victoryEyebrow: "INTAKE UNSEALED", victoryTitle: "The crust gives way!", victoryMessage: "The cistern can be flushed clean." },
  cisternFlush: { id: "cisternFlush", title: "CISTERN FLUSH", seed: 22903, moves: 25, lesson: "practice", destination: "cisternFlush", chapter: "caravan", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[1,[1,4,7]],[2,[2,5,8]],[3,[1,4,7]],[5,[1,4,7]],[6,[2,5,8]],[7,[1,4,7]]]), goals: { water: 30, leaf: 0, pennant: 0, crust: 18 }, briefing: "Clear the salt from the cistern and collect water for the long crossing.", victoryEyebrow: "CISTERN FLUSHED", victoryTitle: "Fresh water aboard!", victoryMessage: "A saltwind blows across the trail." },
  saltwindCrossing: { id: "saltwindCrossing", title: "SALTWIND CROSSING", seed: 23771, moves: 25, lesson: "practice", destination: "saltwindCrossing", chapter: "caravan", boardShape: "clippedCorners", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[1,[1,3,5,7]],[2,[2,6]],[3,[1,3,5,7]],[4,[2,6]],[5,[1,3,5,7]],[6,[2,6]],[7,[1,3,5,7]]]), goals: { water: 0, leaf: 0, pennant: 27, crust: 22 }, briefing: "The crossing narrows at its corners. Break salt along the trail and keep twenty-seven pennants visible through the wind.", victoryEyebrow: "CROSSING CLEARED", victoryTitle: "The caravan passes!", victoryMessage: "Two reservoirs lie ahead." },
  twinReservoirs: { id: "twinReservoirs", title: "TWIN RESERVOIRS", seed: 24889, moves: 29, lesson: "practice", destination: "twinReservoirs", chapter: "caravan", boardShape: "twinChambers", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[0,[1,7]],[1,[1,7]],[2,[1,7]],[3,[1,4,5,7]],[4,[1,4,5,7]],[5,[1,4,5,7]],[6,[1,7]],[7,[1,7]],[8,[1,7]]]), goals: { water: 36, leaf: 0, pennant: 0, crust: 24 }, briefing: "The paired reservoirs meet through a narrow bridge. Break the salt in both chambers and fill the water tanks.", victoryEyebrow: "RESERVOIRS OPEN", victoryTitle: "Both tanks are flowing!", victoryMessage: "The route beacon rises above the dunes." },
  beaconAscent: { id: "beaconAscent", title: "BEACON ASCENT", seed: 25991, moves: 29, lesson: "practice", destination: "beaconAscent", chapter: "caravan", boardShape: "steppedBasin", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[0,[3,5]],[1,[3,5]],[2,[2,4,6]],[3,[2,4,6]],[4,[1,3,5,7]],[5,[1,3,5,7]],[6,[1,3,5,7]],[7,[2,5,7]],[8,[2,5,7]]]), goals: { water: 0, leaf: 0, pennant: 30, crust: 28 }, briefing: "Follow the stepped ascent to the beacon. Break the salt and fly thirty route pennants along its height.", victoryEyebrow: "ASCENT OPEN", victoryTitle: "The beacon is in reach!", victoryMessage: "One last surge can light the route." },
  lightTheRoute: { id: "lightTheRoute", title: "LIGHT THE ROUTE", seed: 27109, moves: 30, lesson: "practice", destination: "lightTheRoute", chapter: "caravan", boardShape: "steppedBasin", symbols: ["water", "gear", "leaf", "pennant"], chargeSymbol: "pennant", grantedPower: "flywheels", keeperTarget: 9,
    crust: saltCells([[0,[3,5]],[1,[3,5]],[2,[2,4,6]],[3,[2,4,6]],[4,[1,3,5,7]],[5,[1,3,5,7]],[6,[1,3,5,7]],[7,[0,2,5,7,8]],[8,[0,2,5,7,8]]]), goals: { water: 42, leaf: 0, pennant: 0, crust: 32 }, briefing: "The route is nearly ours. Clear every salt block and bring forty-two water canteens to the beacon.", victoryEyebrow: "ROUTE BEACON LIT", victoryTitle: "The desert road shines!", victoryMessage: "The Open Desert chapter is complete. From here, the kingdom's next roads can be charted." },
  gatehouseApproach: gatehouseLevel("gatehouseApproach", "GATEHOUSE APPROACH", 30119, 22, { water: 24, leaf: 0, key: 18 }, "key", "gatehouseApproach", "The Gatewright's violet keys fit the old lock. Match three keys to wake the gate; every twelve keys lets me place one Prism on the board."),
  gatewrightWorkshop: gatehouseLevel("gatewrightWorkshop", "GATEWRIGHT'S WORKSHOP", 31213, 23, { water: 0, leaf: 0, key: 24, pennant: 24 }, "practice", "gatewrightWorkshop", "Collect keys to charge my Prism. It waits on the board until you swap or double-tap it."),
  signalBalcony: gatehouseLevel("signalBalcony", "SIGNAL BALCONY", 32303, 27, { water: 30, leaf: 0, key: 27 }, "practice", "signalBalcony", "Five symbols now cross the signal balcony. Swap a Prism with a symbol to clear that symbol across the board.", "clippedCorners"),
  bridgeControls: gatehouseLevel("bridgeControls", "BRIDGE CONTROLS", 33409, 30, { water: 36, leaf: 0, key: 30 }, "practice", "bridgeControls", "The controls spread across two corners. Build and combine the familiar powers to keep the bridge moving.", "clippedCorners"),
  saltboundHinges: gatehouseLevel("saltboundHinges", "SALTBOUND HINGES", 34511, 25, { water: 0, leaf: 0, key: 24, crust: 8 }, "crust", "saltboundHinges", "Thick salt takes two hits. Match beside it, clear a neighboring symbol with a Prism, or hit it directly with a Jet or Flywheel. A cracked block needs one more hit; the salt goal counts blocks broken.", undefined, layeredSalt([[1,[2,6]],[2,[2,6]],[6,[2,6]],[7,[2,6]]], [[1,6],[2,6],[6,2],[7,6]])),
  riverSluice: gatehouseLevel("riverSluice", "RIVER SLUICE", 35617, 26, { water: 36, leaf: 0, key: 0, crust: 12 }, "practice", "riverSluice", "Clear the sluice's layered salt and collect water for the gate's channels.", undefined, layeredSalt([[1,[1,4,7]],[2,[2,6]],[4,[1,7]],[6,[2,6]],[7,[1,4,7]]], [[1,1],[1,7],[2,6],[6,2],[7,1],[7,7]])),
  counterweightRoom: gatehouseLevel("counterweightRoom", "COUNTERWEIGHT ROOM", 36721, 32, { water: 0, leaf: 0, key: 30, crust: 14 }, "practice", "counterweightRoom", "Aim Jets through the salt to free the counterweights. A Prism can also crack salt beside the symbols it clears.", "clippedCorners", layeredSalt([[1,[1,3,5,7]],[2,[2,6]],[4,[1,7]],[6,[2,6]],[7,[1,3,5,7]]], [[1,1],[1,5],[2,6],[4,1],[4,7],[6,2],[7,3],[7,7]])),
  pairedWinches: gatehouseLevel("pairedWinches", "PAIRED WINCHES", 37831, 33, { water: 36, leaf: 0, key: 0, crust: 16 }, "practice", "pairedWinches", "Two winches share a narrow passage. Flywheel combinations can strike the salt across both chambers.", "twinChambers", layeredSalt([[0,[1,7]],[1,[1,7]],[2,[1,7]],[3,[1,7]],[4,[1,7]],[5,[1,7]],[6,[1,7]],[7,[1,7]]], [[0,1],[1,7],[2,1],[3,7],[4,1],[5,7],[6,1],[7,7]])),
  gatehouseCrown: gatehouseLevel("gatehouseCrown", "GATEHOUSE CROWN", 38933, 33, { water: 0, leaf: 0, key: 36, crust: 18 }, "practice", "gatehouseCrown", "Climb the stepped crown. Break the salt and gather the keys that lift the gate.", "steppedBasin", layeredSalt([[0,[3,5]],[1,[3,5]],[2,[2,6]],[3,[2,6]],[4,[1,7]],[5,[1,7]],[6,[1,7]],[7,[1,7]],[8,[2,6]]], [[0,3],[1,5],[2,2],[2,6],[3,2],[4,7],[5,1],[6,7],[7,1],[8,6]])),
  openTheCrossing: gatehouseLevel("openTheCrossing", "OPEN THE CROSSING", 40127, 34, { water: 48, leaf: 0, key: 0, crust: 20 }, "practice", "openTheCrossing", "The crossing is close. Clear every saltbound control and send water through the gatehouse to open the bridge.", "steppedBasin", layeredSalt([[0,[3,5]],[1,[3,5]],[2,[2,4,6]],[3,[2,4,6]],[4,[1,7]],[5,[1,7]],[6,[1,7]],[7,[1,7]],[8,[0,8]]], [[0,3],[1,5],[2,2],[2,6],[3,4],[3,6],[4,1],[5,7],[6,1],[7,7],[8,0],[8,8]])),
  seedStore: farmlandLevel("seedStore", "SEED STORE", 41131, 24, 4, 24, 0, "seedpod", "seedStore", "The sealed stores have waited through the drought. Match beside each bronze-bound pod twice to open it. Pods fall, but cannot be swapped."),
  threshingYard: farmlandLevel("threshingYard", "THRESHING YARD", 42221, 26, 6, 0, 24, "practice", "threshingYard", "The pods tumble with the harvest. Follow their fall, then match beside them again. Twelve reeds call two Flywheels from the Fieldkeeper."),
  irrigationBeds: farmlandLevel("irrigationBeds", "IRRIGATION BEDS", 43313, 29, 8, 30, 0, "practice", "irrigationBeds", "A Flywheel can strike pods directly. Its nine tiles count as one hit per pod, so look for a second opening.", "clippedCorners"),
  terraceChannels: farmlandLevel("terraceChannels", "TERRACE CHANNELS", 44417, 30, 8, 36, 0, "practice", "terraceChannels", "Send Jets across the channels. A beam cracks any pod it touches, wherever the pod has fallen.", "steppedBasin"),
  saltedFurrows: farmlandLevel("saltedFurrows", "SALTED FURROWS", 45521, 30, 8, 30, 0, "practice", "saltedFurrows", "Clear the old salt and open the seedpods together. Normal matches crack both nearby; Jets and Flywheels need direct hits.", undefined, [[1,[1,7]],[3,[1,7]]] ),
  pairedGranaries: farmlandLevel("pairedGranaries", "PAIRED GRANARIES", 46633, 33, 8, 24, 0, "practice", "pairedGranaries", "The granaries share a narrow passage. Keep matches available on both sides as the pods fall.", "twinChambers", [[1,[1,7]],[4,[1,7]]] ),
  sluiceGarden: farmlandLevel("sluiceGarden", "SLUICE GARDEN", 47731, 24, 10, 36, 0, "practice", "sluiceGarden", "The water gardens have layered salt around the pods. Direct your powers at the seals and nearby symbols.", "clippedCorners", [[1,[2,6]],[3,[2,6]],[5,[2,6]],[7,[2,6]]], [[1,2],[5,6]] ),
  harvestTerraces: farmlandLevel("harvestTerraces", "HARVEST TERRACES", 48859, 32, 12, 36, 0, "practice", "harvestTerraces", "The terraces grow wider toward the road. Let falling pods reach clear match lanes before striking.", "steppedBasin", [[2,[2,6]],[4,[1,7]],[6,[1,7]],[8,[1,7]]], [[2,2],[6,7]] ),
  convoyStores: farmlandLevel("convoyStores", "CONVOY STORES", 49937, 32, 12, 30, 0, "practice", "convoyStores", "The convoy waits for both stores. Combine powers to open the remaining pods and clear the salt.", "twinChambers", [[1,[1,7]],[3,[1,7]],[5,[1,7]],[7,[1,7]]], [[1,1],[3,7],[5,1],[7,7]] ),
  openTheHarvestRoad: farmlandLevel("openTheHarvestRoad", "OPEN THE HARVEST ROAD", 51047, 34, 12, 48, 0, "practice", "openTheHarvestRoad", "One last surge will open the seed stores and load the harvest convoy. The Fieldkeeper's ledger points beyond the fields.", "clippedCorners", [[0,[2,6]],[2,[1,7]],[4,[1,7]],[6,[1,7]],[8,[2,6]],[3,[3,5]]], [[0,2],[2,7],[4,1],[6,7],[8,6]] ),
  marketArrival: townLevel("marketArrival", "MARKET ARRIVAL", 52153, 22, 1, "crate", "marketArrival", "The first cargo box waits above the market. Clear tiles beneath it and let it fall off any bottom edge to deliver it."),
  courierSteps: townLevel("courierSteps", "COURIER STEPS", 53267, 24, 2, "practice", "courierSteps", "Two deliveries are waiting. Open a path below each crate; a power can clear tiles but cannot break the cargo."),
  terraceDeliveries: townLevel("terraceDeliveries", "TERRACE DELIVERIES", 54371, 25, 3, "practice", "terraceDeliveries", "The clipped terraces have several bottom edges. Deliver three crates from the upper market.", "clippedCorners"),
  splitMarket: townLevel("splitMarket", "SPLIT MARKET", 55489, 26, 4, "practice", "splitMarket", "Two stalls share a narrow crossing. Move cargo down either side to the open exits.", "twinChambers"),
  saltedStorefronts: townLevel("saltedStorefronts", "SALTED STOREFRONTS", 56591, 27, 4, "practice", "saltedStorefronts", "Salt slows the loading line. Break the crust to open a route for the crates.", undefined, 6),
  awningLanes: townLevel("awningLanes", "AWNING LANES", 57709, 28, 5, "practice", "awningLanes", "The market broadens below the awnings. Crates leave at each open lower edge; two salt blocks need two hits.", "steppedBasin", 8, 0, 2),
  seedExchange: townLevel("seedExchange", "SEED EXCHANGE", 58831, 28, 5, "practice", "seedExchange", "Open the seedpods while the cargo descends; pods and crates both fall but only crates leave at the market exit.", "clippedCorners", 0, 4),
  neighborhoodRounds: { ...townLevel("neighborhoodRounds", "NEIGHBORHOOD ROUNDS", 59921, 33, 6, "practice", "neighborhoodRounds", "Deliver six crates, open the seedpods, and clear the salt. Gather pennants to call the Crier's vertical Jets.", "twinChambers", 6, 4, 0, 24), symbols:["water","gear","leaf","pennant"] },
  townLedger: { ...townLevel("townLedger", "TOWN LEDGER", 61031, 33, 6, "practice", "townLedger", "The records disagree. Clear the layered salt, open the seedpods, and send the cargo to every available exit.", "steppedBasin", 8, 6, 2, 0, 30), symbols:["water","gear","leaf","pennant"] },
  openTheMarket: { ...townLevel("openTheMarket", "OPEN THE MARKET", 62143, 35, 7, "practice", "openTheMarket", "The market opens at sunset. Deliver seven crates and clear the last seals while the Crier checks the castle-bound ledger.", "clippedCorners", 10, 6, 4, 36), symbols:["water","gear","leaf","pennant"] },
  castleReceivingDock: castleLevel("castleReceivingDock", "RECEIVING DOCK", 63247, 24, 2, 0, 0, 0, 24, 0, "The quartermaster checks the incoming manifest. Deliver the first two crates and collect water for the castle cistern."),
  provisionStores: castleLevel("provisionStores", "PROVISION STORES", 64373, 25, 3, 0, 0, 0, 0, 24, "The castle's provision list does not agree with the town's. Move three crates through the storehouse.", "clippedCorners"),
  saltboundStorehouse: castleLevel("saltboundStorehouse", "SALTBOUND STOREHOUSE", 65479, 27, 3, 8, 0, 0, 0, 0, "Old salt seals the loading lanes. Clear it and get the cargo to the lower exits."),
  castleSeedVault: castleLevel("castleSeedVault", "SEED VAULT", 66587, 28, 4, 0, 6, 0, 24, 0, "Open the seed vault while the crates descend; the water ledger is still short.", "clippedCorners"),
  dividedCourtyard: castleLevel("dividedCourtyard", "DIVIDED COURTYARD", 67691, 29, 5, 8, 0, 0, 0, 0, "Two courtyard lanes lead to separate exits. Keep both sides moving.", "twinChambers"),
  terraceDispatch: castleLevel("terraceDispatch", "TERRACE DISPATCH", 68797, 29, 5, 0, 6, 0, 0, 0, "The terraces are ready for dispatch. Break the pods as you deliver the cargo.", "steppedBasin", 24),
  contradictoryOrders: castleLevel("contradictoryOrders", "CONTRADICTORY ORDERS", 69911, 30, 5, 6, 4, 2, 0, 0, "Two ledgers name different destinations. Open the seals and deliver the five crates.", "clippedCorners"),
  reservoirLedger: castleLevel("reservoirLedger", "RESERVOIR LEDGER", 71023, 30, 6, 0, 8, 0, 36, 0, "The reservoir account is short. Bring water while the last stores move out.", "clippedCorners"),
  reservoirControls: castleLevel("reservoirControls", "RESERVOIR CONTROLS", 72139, 31, 6, 12, 0, 6, 0, 0, "The old controls are layered with salt. Crack them open and find the upstream route.", "steppedBasin", 0, 36),
  openTheUpstreamRoute: castleLevel("openTheUpstreamRoute", "OPEN THE UPSTREAM ROUTE", 73243, 32, 7, 10, 8, 4, 36, 0, "The castle records point upstream. Deliver the final stores and open the boat route.", "clippedCorners"),
  riverBend: {"id":"riverBend","title":"RIVER BEND","chapter":"river","seed":72891,"moves":24,"current":[{"row":3,"col":3},{"row":3,"col":4},{"row":3,"col":5},{"row":4,"col":5},{"row":5,"col":5},{"row":5,"col":4},{"row":5,"col":3},{"row":4,"col":3}],"goals":{"water":30,"leaf":30},"symbols":["water","gear","leaf","pennant","key"],"lesson":"current","keeperTarget":9,"opening":[{"row":2,"col":4},{"row":2,"col":5}],"destination":"riverBend","briefing":"Swap and match tiles in the water normally. After your move settles, the marked current carries them one space along its arrows.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water."},
  reedwaterReach: {"id":"reedwaterReach","title":"REEDWATER REACH","chapter":"river","seed":74411,"moves":24,"goals":{"water":36,"leaf":30},"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"reedwaterReach","briefing":"This shoreline bends against the first current. Follow its arrows as it turns counterclockwise around the island.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":["#########","#########","#########","#########","####.####","#########","#########","#########","#########"],"currents":[{"id":"reed-bend","cells":[{"row":3,"col":2},{"row":3,"col":3},{"row":4,"col":3},{"row":5,"col":3},{"row":5,"col":4},{"row":5,"col":5},{"row":5,"col":6},{"row":4,"col":6},{"row":3,"col":6},{"row":3,"col":5},{"row":2,"col":5},{"row":2,"col":4},{"row":2,"col":3},{"row":2,"col":2}],"closure":"loop"}]},
  broadwaterTurn: {"id":"broadwaterTurn","title":"BROADWATER TURN","chapter":"river","seed":75521,"moves":25,"goals":{"water":42,"leaf":30},"symbols":["water","gear","leaf","pennant","key"],"lesson":"wrapCurrent","keeperTarget":9,"destination":"broadwaterTurn","briefing":"The stream crosses the whole board. A tile leaving the right bank returns at the paired left inlet.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":["..#####..",".#######.","#########","#########","#########","#########","#########",".#######.","..#####.."],"currents":[{"id":"crosswater","cells":[{"row":4,"col":0},{"row":4,"col":1},{"row":4,"col":2},{"row":4,"col":3},{"row":4,"col":4},{"row":4,"col":5},{"row":4,"col":6},{"row":4,"col":7},{"row":4,"col":8}],"closure":"edgeWrap","entry":"left","exit":"right"}]},
  saltlockedEddy: {"id":"saltlockedEddy","title":"TWIN EDDIES","chapter":"river","seed":76631,"moves":25,"goals":{"water":36,"leaf":24},"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"saltlockedEddy","briefing":"Two eddies run side by side above the lower bank. One turns clockwise, the other the opposite way.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":[".#######.","#########","####.####","####.####","####.####","####.####","#########","#########",".#######."],"currents":[{"id":"west-eddy","cells":[{"row":2,"col":0},{"row":2,"col":1},{"row":2,"col":2},{"row":2,"col":3},{"row":3,"col":3},{"row":4,"col":3},{"row":5,"col":3},{"row":5,"col":2},{"row":5,"col":1},{"row":5,"col":0},{"row":4,"col":0},{"row":3,"col":0}],"closure":"loop"},{"id":"east-eddy","cells":[{"row":3,"col":5},{"row":4,"col":5},{"row":5,"col":5},{"row":5,"col":6},{"row":5,"col":7},{"row":5,"col":8},{"row":4,"col":8},{"row":3,"col":8},{"row":2,"col":8},{"row":2,"col":7},{"row":2,"col":6},{"row":2,"col":5}],"closure":"loop"}]},
  clearingTheBend: {"id":"clearingTheBend","title":"CLEARING THE BEND","chapter":"river","seed":77743,"moves":26,"goals":{"water":36,"leaf":20,"crust":3},"crust":[{"row":2,"col":0,"hp":1},{"row":5,"col":3,"hp":1},{"row":6,"col":3,"hp":1}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"frozenCurrent","keeperTarget":9,"destination":"clearingTheBend","briefing":"Salt holds the west eddy while the east keeps moving. Break the west seals and the lower bank crust to clear the bend.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":[".#######.","#########","####.####","####.####","####.####","####.####","#########","#########",".#######."],"currents":[{"id":"west-eddy","cells":[{"row":2,"col":0},{"row":2,"col":1},{"row":2,"col":2},{"row":2,"col":3},{"row":3,"col":3},{"row":4,"col":3},{"row":5,"col":3},{"row":5,"col":2},{"row":5,"col":1},{"row":5,"col":0},{"row":4,"col":0},{"row":3,"col":0}],"closure":"loop"},{"id":"east-eddy","cells":[{"row":3,"col":5},{"row":4,"col":5},{"row":5,"col":5},{"row":5,"col":6},{"row":5,"col":7},{"row":5,"col":8},{"row":4,"col":8},{"row":3,"col":8},{"row":2,"col":8},{"row":2,"col":7},{"row":2,"col":6},{"row":2,"col":5}],"closure":"loop"}]},
  driftingCargo: {"id":"driftingCargo","title":"DRIFTING CARGO","chapter":"river","seed":78853,"moves":24,"goals":{"water":42,"leaf":0,"crate":2},"crates":[{"row":3,"col":2},{"row":1,"col":6}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"driftingCargo","briefing":"Two adjacent currents cross the deck in opposite directions. A crate can ride either stream; clear beneath it to reach the exits.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":[".#######.",".#######.","#########","#########","#########","#########","#########","#########","#########"],"currents":[crossBoardCurrent(3, true, "eastbound"), crossBoardCurrent(4, false, "westbound")]},
  reedbankDeliveries: {"id":"reedbankDeliveries","title":"REEDBANK DELIVERIES","chapter":"river","seed":79963,"moves":24,"goals":{"water":42,"leaf":24,"crate":3},"crates":[{"row":4,"col":2},{"row":1,"col":4},{"row":1,"col":6}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"reedbankDeliveries","briefing":"The winding upper stream carries cargo east while a lower current flows west. Open a drop lane when a crate reaches one.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":[".#######.",".#######.","#########","#########","#########","#########","#########","#########","#########"],"currents":[{"id":"meander","cells":[{"row":4,"col":0},{"row":4,"col":1},{"row":4,"col":2},{"row":4,"col":3},{"row":3,"col":3},{"row":2,"col":3},{"row":2,"col":4},{"row":2,"col":5},{"row":2,"col":6},{"row":2,"col":7},{"row":3,"col":7},{"row":4,"col":7},{"row":4,"col":8}],"closure":"edgeWrap","entry":"left","exit":"right"},crossBoardCurrent(6,false,"lower-westbound")]},
  splitwaterCargo: {"id":"splitwaterCargo","title":"SPLITWATER CARGO","chapter":"river","seed":81071,"moves":27,"goals":{"water":44,"leaf":0,"crust":4,"crate":4},"crates":[{"row":2,"col":1},{"row":3,"col":3},{"row":0,"col":3},{"row":0,"col":5}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"splitwaterCargo","briefing":"Two small whirlpools spin in opposite directions inside a larger ring. Salt seals the outer current while both inner rings keep moving.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":[".#######.","#########","#########","#########","#########","#########","#########","#########","#########"],"currents":[{id:"outer-whirlpool",cells:currentPerimeter(1,0,6,8),closure:"loop"},{id:"left-whirlpool",cells:currentPerimeter(3,1,5,3,false),closure:"loop"},{id:"right-whirlpool",cells:currentPerimeter(3,5,5,7),closure:"loop"}],"crust":[{"row":1,"col":1,"hp":1},{"row":7,"col":1,"hp":1},{"row":7,"col":4,"hp":1},{"row":7,"col":7,"hp":1}]},
  saltwindMooring: {"id":"saltwindMooring","title":"SALTWIND MOORING","chapter":"river","seed":82183,"moves":25,"goals":{"water":42,"leaf":18,"crust":5,"crate":4},"crust":[{"row":3,"col":5,"hp":1},{"row":6,"col":0,"hp":1},{"row":6,"col":3,"hp":1},{"row":6,"col":8,"hp":1},{"row":7,"col":6,"hp":1}],"crates":[{"row":3,"col":0},{"row":4,"col":8},{"row":1,"col":2},{"row":1,"col":6}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"saltwindMooring","briefing":"Two middle crosscurrents and two lower lanes run in opposite directions. Break the salt seals to send cargo toward the exits.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"Another bend behind us!","victoryMessage":"Skiff follows the current toward the missing water.","boardLayout":["..##.##..",".###.###.","#########","#########","#########","#########","#########","#########","#########"],"currents":[crossBoardCurrent(3, true, "eastbound"), crossBoardCurrent(4, false, "westbound"), crossBoardCurrent(6, true, "lower-eastbound"), crossBoardCurrent(7, false, "lower-westbound")]},
  openTheCollectionRoute: {"id":"openTheCollectionRoute","title":"OPEN THE COLLECTION ROUTE","chapter":"river","seed":83297,"moves":28,"goals":{"water":44,"leaf":18,"crust":6,"crate":5},"crust":[{"row":1,"col":4,"hp":1},{"row":2,"col":4,"hp":1},{"row":8,"col":1,"hp":1},{"row":8,"col":3,"hp":1},{"row":8,"col":5,"hp":1},{"row":8,"col":7,"hp":1}],"crates":[{"row":3,"col":0},{"row":3,"col":1},{"row":0,"col":3},{"row":0,"col":5},{"row":0,"col":7}],"symbols":["water","gear","leaf","pennant","key"],"lesson":"practice","keeperTarget":9,"destination":"openTheCollectionRoute","briefing":"Two nested whirlpools turn against one another. Break each salt seal and guide five crates through the shifting rings to the exits.","victoryEyebrow":"RIVER JOURNEY","victoryTitle":"The collection route is open!","victoryMessage":"The balloon station is in sight, but its water collectors have fallen silent.","boardLayout":[".#######.","#########","#########","#########","#########","#########","#########","#########","#########"],"currents":[{id:"outer-whirlpool",cells:currentPerimeter(1,0,7,8),closure:"loop"},{id:"inner-whirlpool",cells:currentPerimeter(2,1,6,7,false),closure:"loop"}]},
  firstDew: collectionLevel("firstDew", "FIRST DEW", 19027, 26, collectorRect(2,2,6,6), [{row:3,col:3},{row:4,col:4},{row:5,col:5}], "The Artificer's nets are dry. Match across a silver wet collector to coat the other collectors in that match. Fill every marked square to restart the water supply.", { opening:[{row:4,col:3},{row:4,col:4}] }),
  meshWalk: collectionLevel("meshWalk", "MESH WALK", 19047, 22, collectorRect(2,1,6,6), [{row:2,col:2},{row:3,col:4},{row:5,col:2},{row:6,col:5}], "Carry moisture across the broad mesh. Dry matches clear symbols, but only matches touching an already wet collector spread the film."),
  pairedCollectors: collectionLevel("pairedCollectors", "PAIRED COLLECTORS", 19067, 27, [...collectorRect(2,1,5,3),...collectorRect(2,5,5,7)], [{row:2,col:2},{row:4,col:2},{row:2,col:6},{row:4,col:6}], "Two collector banks need water. Wet matches on either bank can grow the film; aim for the dry gaps between them.", {boardShape:"clippedCorners"}),
  reservoirGlass: collectionLevel("reservoirGlass", "RESERVOIR GLASS", 19087, 24, collectorRect(1,2,6,7), [{row:2,col:3},{row:3,col:4},{row:4,col:5},{row:5,col:6}], "A power formed on a wet collector keeps that square wet. Fire a wet Jet or Flywheel to coat more marked glass in its path."),
  saltedFittings: collectionLevel("saltedFittings", "SALTED FITTINGS", 19107, 28, collectorRect(2,1,6,6), [{row:2,col:2},{row:3,col:4},{row:5,col:2},{row:6,col:5}], "Salt has seized four fittings outside the mesh. Crack those seals while spreading water through the collectors.", {boardShape:"clippedCorners",crust:[{row:1,col:2,hp:1},{row:1,col:6,hp:1},{row:7,col:2,hp:1},{row:7,col:6,hp:1}]}),
  supplyGantry: collectionLevel("supplyGantry", "SUPPLY GANTRY", 19127, 28, collectorRect(1,2,7,6), [{row:1,col:3},{row:2,col:5},{row:4,col:4},{row:6,col:3},{row:7,col:5}], "Three supply crates must reach the bottom exits. Keep the collector path wet as you open drop lanes below them.", {crates:[{row:0,col:2},{row:0,col:4},{row:0,col:6}]}),
  condensingBanks: collectionLevel("condensingBanks", "CONDENSING BANKS", 19147, 29, [...collectorRect(1,1,5,7),...collectorRect(6,2,6,6)], [{row:1,col:2},{row:2,col:5},{row:3,col:3},{row:4,col:6},{row:6,col:4}], "Salt crust blocks six dry nets. Break each seal, then carry water into the newly open squares.", {boardShape:"clippedCorners",crust:[{row:1,col:4,hp:1},{row:2,col:2,hp:1},{row:3,col:6,hp:1},{row:4,col:3,hp:1},{row:5,col:5,hp:1},{row:6,col:2,hp:1}]}),
  collectionTwinTanks: collectionLevel("collectionTwinTanks", "TWIN TANKS", 19167, 29, [...collectorRect(1,1,6,3),...collectorRect(1,5,6,7)], [{row:2,col:2},{row:5,col:2},{row:2,col:6},{row:5,col:6}], "Two salt-sealed nets divide the tank banks. Break them, wet both sides, and guide four crates to the exits.", {boardLayout:["#########","####.####","####.####","#########","#########","#########","####.####","####.####","#########"],crust:[{row:3,col:2,hp:1},{row:4,col:6,hp:1}],crates:[{row:1,col:1},{row:1,col:7},{row:2,col:3},{row:2,col:5}]}),
  recirculationDeck: collectionLevel("recirculationDeck", "RECIRCULATION DECK", 19187, 26, collectorRect(2,1,6,7), [{row:2,col:2},{row:3,col:5},{row:4,col:4},{row:5,col:2},{row:6,col:6}], "The recirculation ring shifts symbols while wet nets stay put. Break three salt-sealed nets to complete the circuit.", {crust:[{row:2,col:4,hp:1},{row:3,col:3,hp:1},{row:5,col:5,hp:1}],currents:[{id:"recirculation-ring",cells:currentPerimeter(2,1,6,7),closure:"loop"}]}),
  openTheSkyRoute: collectionLevel("openTheSkyRoute", "SKY ROUTE", 19207, 30, collectorRect(1,1,7,7), [{row:1,col:2},{row:2,col:5},{row:3,col:3},{row:4,col:6},{row:5,col:2},{row:6,col:5},{row:7,col:4}], "The last reservoir needs every net wet. Clear four salt seals and deliver four supply crates to open the sky route.", {crust:[{row:2,col:2,hp:1},{row:3,col:5,hp:1},{row:5,col:4,hp:1},{row:6,col:6,hp:1}],crates:[{row:0,col:1},{row:0,col:3},{row:0,col:5},{row:0,col:7}]}),
  signalDrift: balloonLevel("signalDrift", "SIGNAL DRIFT", 19377, 26, 8, {}, "Marked symbols switch between reeds and water every three moves. Clear all eight to steady the first landing signal.", { glitches: [{row:0,col:0},{row:0,col:4},{row:1,col:1},{row:2,col:1},{row:3,col:0},{row:4,col:7},{row:7,col:4},{row:8,col:3}] }),
  mooringLines: balloonLevel("mooringLines", "MOORING LINES", 19417, 26, 10, {water:28}, "The mooring lines need water. Clear ten shifting symbols and refill the canteens.", {boardShape:"clippedCorners"}),
  towerSignals: balloonLevel("towerSignals", "TOWER SIGNALS", 19457, 25, 12, {leaf:24,water:20}, "Two signal towers share a narrow bridge. Clear their shifting symbols to join the message.", {boardShape:"twinChambers"}),
  landingChecks: balloonLevel("landingChecks", "LANDING CHECKS", 19497, 26, 12, {leaf:30}, "The stepped landing deck needs reed seals as well as a clean signal.", {boardShape:"steppedBasin"}),
  crossedOrders: balloonLevel("crossedOrders", "CROSSED ORDERS", 19537, 27, 14, {water:48}, "Signals cross at the middle of the platform. Clear the marked symbols and gather water for the ascent.", {boardLayout:["..#####..",".#######.","#########","#########","#########","#########","#########",".#######.","..#####.."]}),
  saltedRelays: balloonLevel("saltedRelays", "SALTED RELAYS", 19577, 27, 14, {crust:2,water:48}, "Two salt seals interrupt the relays. Break them while clearing the shifting signals.", {boardLayout:[".########","#########","#########","#########","#########","#########","#########","#########","########."],crust:[{row:4,col:2,hp:1},{row:4,col:6,hp:1}]}),
  pairedTowers: balloonLevel("pairedTowers", "PAIRED TOWERS", 19617, 27, 16, {leaf:34}, "The twin towers disagree. Gather reeds and clear the marked symbols on both sides.", {boardLayout:["###...###","###...###","#########","#########","#########","#########","#########","###...###","###...###"]}),
  signalGarden: balloonLevel("signalGarden", "SIGNAL GARDEN", 19657, 26, 18, {water:38}, "Signals flicker across a diamond deck. Clear every marked symbol before the next airship arrives.", {boardLayout:["...###...","..#####..",".#######.","#########","#########","#########",".#######.","..#####..","...###..."]}),
  clearTheAir: balloonLevel("clearTheAir", "CLEAR THE AIR", 19697, 28, 18, {crust:4,water:40}, "Four saltbound fittings and eighteen shifting signals stand between the towers and open air.", {boardLayout:["..#####..",".#######.","#########","#########","####.####","#########","#########",".#######.","..#####.."],crust:[{row:2,col:1,hp:1},{row:2,col:7,hp:1},{row:6,col:1,hp:1},{row:6,col:7,hp:1}]}),
  openTheCloudRoute: balloonLevel("openTheCloudRoute", "CLOUD ROUTE", 19737, 28, 20, {water:34}, "Clear the last shifting signals and fill the water stores. Raida's cloud domain waits above.", {boardLayout:[".#######.","#########","#########","###...###","#########","###...###","#########","#########",".#######."]}),
  sharedSignal: raidaLevel("sharedSignal", "SHARED SIGNAL", 20117, 28, {water:48,leaf:24}, "Raida's signal changes every reed on the board to water after three moves, then back again. The new symbols match and count toward either goal.", {boardLayout:[".########","#########","#########","#########","#########","#########","#########","#########","#########"]}),
  cloudCourtyard: raidaLevel("cloudCourtyard", "CLOUD COURTYARD", 20157, 28, {water:60,leaf:30}, "The cloud courtyard keeps the signal cycling. Watch the reeds change as fresh symbols fall.", {boardLayout:["..#####..","#########","#########","#########","#########","#########","#########","#########","..#####.."]}),
  echoGalleries: raidaLevel("echoGalleries", "ECHO GALLERIES", 20197, 28, {water:44,leaf:22}, "Each gallery reflects the same shared signal. Clear water and reeds through both chambers.", {boardLayout:["##.....##","##.....##","#########","#########","#########","#########","#########","##.....##","##.....##"]}),
  signalWindows: raidaLevel("signalWindows", "SIGNAL WINDOWS", 20237, 29, {water:46,leaf:24}, "The stepped windows narrow the pattern. Time your matches as the symbols change together.", {boardLayout:["...###...","..#####..",".#######.",".#######.","#########","#########","#########","#########","#########"]}),
  cloudDeliveries: raidaLevel("cloudDeliveries", "CLOUD DELIVERIES", 20277, 28, {water:46,leaf:30,crate:3}, "Raida needs three crates at the exits. The shared signal can open water matches beneath them.", {boardLayout:["..#####..",".#######.","#########","#########","#########","#########","#########","#########","#########"],crates:[{row:0,col:3},{row:0,col:5},{row:1,col:7}]}),
  pairedInstructions: raidaLevel("pairedInstructions", "PAIRED INSTRUCTIONS", 20317, 29, {water:50,leaf:26}, "The paired courts carry one instruction. Use the changing reeds to join long chains.", {boardLayout:["###...###","###...###","#########","#########","#########","#########","#########","##.....##","##.....##"]}),
  highCourtyard: raidaLevel("highCourtyard", "HIGH COURTYARD", 20357, 29, {water:60,leaf:30}, "The high courtyard bends around open sky. Track the shared three-move rhythm.", {boardLayout:["..#####..",".#######.","#########","#########","#########","#########","#########","..#####..","...###..."]}),
  sharedManifest: raidaLevel("sharedManifest", "SHARED MANIFEST", 20397, 30, {water:50,leaf:28,crate:4}, "Four manifest crates need exits. A phase change can open lanes without costing another move.", {boardLayout:[".#######.","#########","#########","#########","#########","#########","#########","#########","..#####.."],crates:[{row:0,col:1},{row:0,col:3},{row:0,col:5},{row:0,col:7}]}),
  resolveTheEcho: raidaLevel("resolveTheEcho", "RESOLVE THE ECHO", 20437, 32, {water:62,leaf:24}, "Two cloud terraces echo the same command. Clear both colors through the changing pattern.", {boardLayout:["..#####..",".#######.","#########","#########","###...###","#########","#########",".#######.","..#####.."]}),
  openTheSkyway: raidaLevel("openTheSkyway", "OPEN THE SKYWAY", 20477, 30, {water:64,leaf:40}, "Follow the last shared instruction through the skyway. The mountain route appears beyond the clouds.", {boardLayout:[".#######.","#########","#########","#########","#########","#########","#########","..#####..","..#####.."]}),
  ...createSkyPointLevels({ crossBoardCurrent, currentPerimeter }),
  ...OBSERVATORY_LEVELS,
  ...WATERFALL_LEVELS,
  ...GATES_OF_MOLOCH_LEVELS,
  ...MOUNT_MOLOCH_LEVELS,
};


function castleLevel(id: LevelId, title: string, seed: number, moves: number, crates: number, salt: number, pods: number, thick: number, water: number, leaf: number, briefing: string, shape?: LevelDefinition["boardShape"], pennant = 0, key = 0): LevelDefinition {
  const base = townLevel(id, title, seed, moves, crates, "practice", id as keyof typeof MAP_DESTINATIONS, briefing, shape, salt, pods, thick, pennant, water);
  return { ...base, chapter: "castle", goals: { ...base.goals, leaf, key }, victoryEyebrow: "CASTLE ISLAND", victoryTitle: id === "openTheUpstreamRoute" ? "The upstream route is open!" : "The manifest is coming together!", victoryMessage: id === "openTheUpstreamRoute" ? "The quartermaster has found a water route beyond the castle. A boat waits at the dock." : "Another delivery is accounted for." };
}

function townLevel(id: LevelId, title: string, seed: number, moves: number, crateCount: number, lesson: LevelDefinition["lesson"], destination: keyof typeof MAP_DESTINATIONS, briefing: string, boardShape?: LevelDefinition["boardShape"], saltCount = 0, podCount = 0, thickCount = 0, pennant = 0, water = 0): LevelDefinition {
  const mask = (row:number,col:number) => boardShape === "twinChambers" ? col <= 2 || col >= 6 || row >= 3 && row <= 5 : boardShape === "steppedBasin" ? col >= (9-(row<2?5:row<4?7:9))/2 && col < (9+(row<2?5:row<4?7:9))/2 : boardShape === "clippedCorners" ? !(row===0||row===8) || !(col===0||col===8) : true;
  const candidates: [number,number][] = [[1,1],[1,7],[1,3],[1,5],[2,2],[2,6],[2,0],[2,8],[2,3],[2,5],[1,4],[2,4],[3,1],[3,7]];
  const crates = candidates.filter(([r,c]) => mask(r,c) && mask(r+1,c)).slice(0,crateCount).map(([row,col])=>({row,col}));
  if (crates.length!==crateCount) throw new Error(`Not enough crate cells for ${id}`);
  const occupied=new Set(crates.map(({row,col})=>`${row},${col}`));
  const saltCandidates: [number,number][] = [[4,1],[4,7],[5,2],[5,6],[6,1],[6,7],[7,2],[7,6],[3,2],[3,6],[5,3],[5,5]];
  const crust=saltCandidates.filter(([r,c])=>mask(r,c)&&!occupied.has(`${r},${c}`)).slice(0,saltCount).map(([row,col],i)=>({row,col,hp:i<thickCount?2:1}));
  if(crust.length!==saltCount) throw new Error(`Not enough salt cells for ${id}`);
  crust.forEach(({row,col})=>occupied.add(`${row},${col}`));
  const podCandidates: [number,number][] = [[3,3],[3,5],[4,2],[4,6],[5,1],[5,7],[6,3],[6,5],[4,4]];
  const seedpods=podCandidates.filter(([r,c])=>mask(r,c)&&!occupied.has(`${r},${c}`)).slice(0,podCount).map(([row,col])=>({row,col,hp:2}));
  if(seedpods.length!==podCount) throw new Error(`Not enough pod cells for ${id}`);
  return { id,title,seed,moves,goals:{water,leaf:0,pennant,crate:crateCount,crust:saltCount,seedpod:podCount},lesson,destination,briefing,boardShape,crust,seedpods,crates,chapter:"town",symbols:["water","gear","leaf","pennant","key"],chargeSymbol:"pennant",grantedPower:"jets",grantedJetDirection:"column",grantCount:2,keeperTarget:12,
    victoryEyebrow:"TOWN ON THE HILL",victoryTitle:id==="openTheMarket"?"The market is open!":"A delivery reaches the market!",victoryMessage:id==="openTheMarket"?"The cargo arrived, but the castle-bound records still disagree. The Crier will follow the trail to Castle Island.":"The next neighborhood still needs its delivery." };
}

function farmlandLevel(id: LevelId, title: string, seed: number, moves: number, podCount: number, water: number, leaf: number, lesson: LevelDefinition["lesson"], destination: keyof typeof MAP_DESTINATIONS, briefing: string, boardShape?: LevelDefinition["boardShape"], saltRows: [number,number[]][] = [], thick: [number,number][] = []): LevelDefinition {
  const candidatePods = [ [1,3],[1,5],[2,1],[2,7],[3,3],[3,5],[4,2],[4,6],[5,1],[5,7],[6,3],[6,5], ...Array.from({length:81},(_,i)=>[Math.floor(i/9),i%9]) ];
  const mask = (row:number,col:number) => boardShape === "twinChambers" ? col <= 2 || col >= 6 || row >= 3 && row <= 5 : boardShape === "steppedBasin" ? col >= (9-(row<2?5:row<4?7:9))/2 && col < (9+(row<2?5:row<4?7:9))/2 : boardShape === "clippedCorners" ? !(row===0||row===8) || !(col===0||col===8) : true;
  const salt = layeredSalt(saltRows, thick);
  const occupied = new Set(salt.map(cell=>`${cell.row},${cell.col}`));
  const used = new Set<string>();
  const seedpods = candidatePods.filter(([row,col])=>{ const cell=`${row},${col}`; if (!mask(row,col) || occupied.has(cell) || used.has(cell)) return false; used.add(cell); return true; }).slice(0,podCount).map(([row,col])=>({row,col,hp:2}));
  if (seedpods.length!==podCount) throw new Error(`Not enough seedpod cells for ${id}`);
  return { id, title, seed, moves, goals:{water,leaf,seedpod:podCount,crust:salt.length}, lesson, destination, briefing, boardShape, crust:salt, seedpods, chapter:"farmland", symbols:["water","gear","leaf","pennant","key"], chargeSymbol:"leaf", grantedPower:"flywheels", grantCount:2, keeperTarget:12,
    victoryEyebrow:"FARMLAND RECOVERS", victoryTitle:id==="openTheHarvestRoad"?"The harvest road is open!":"The fields are waking!", victoryMessage:id==="openTheHarvestRoad"?"The harvest convoy is ready. The ledger says missing deliveries began farther upstream, near the town on the hill.":"The next store needs a little more water and care." };
}

function layeredSalt(rows: [number, number[]][], thick: [number, number][]) {
  const strong = new Set(thick.map(([row, col]) => `${row},${col}`));
  return saltCells(rows).map(cell => ({ ...cell, hp: strong.has(`${cell.row},${cell.col}`) ? 2 : 1 }));
}
function gatehouseLevel(id: LevelId, title: string, seed: number, moves: number, goals: Goals, lesson: LevelDefinition["lesson"], destination: keyof typeof MAP_DESTINATIONS, briefing: string, boardShape?: LevelDefinition["boardShape"], crust?: LevelDefinition["crust"]): LevelDefinition {
  return { id, title, seed, moves, goals, lesson, destination, briefing, boardShape, crust, chapter: "gatehouse", symbols: ["water", "gear", "leaf", "pennant", "key"], chargeSymbol: "key", grantedPower: "prism", grantCount: 1, keeperTarget: 12,
    victoryEyebrow: "RIVER GATEHOUSE", victoryTitle: id === "openTheCrossing" ? "The crossing is open!" : "The gate is closer!", victoryMessage: id === "openTheCrossing" ? "The River Gatehouse chapter is complete. The road into farmland is clear." : "One more control brings the bridge closer to opening." };
}

function saltCells(rows: [number, number[]][]): { row: number; col: number }[] {
  return rows.flatMap(([row, cols]) => cols.map(col => ({ row, col })));
}

export function nextLevel(completed: readonly LevelId[]): LevelId | null {
  return LEVEL_ORDER.find(id => !completed.includes(id)) ?? null;
}

function terraceStop(x: number, y: number) {
  return {
    marker: { x, y },
    label: { x, y: y - 31 },
    walk: { x, y: y + 22 },
    hit: { x, y, width: 64, height: 60 },
  };
}

export const MAP_DESTINATIONS = {
  pumpHouse: { marker: { x: 756, y: 289 }, label: { x: 730, y: 310 }, walk: { x: 700, y: 403 }, hit: { x: 756, y: 356, width: 118, height: 85 } },
  palmIntake: { marker: { x: 225, y: 365 }, label: { x: 225, y: 326 }, walk: { x: 225, y: 418 }, hit: { x: 225, y: 370, width: 100, height: 90 } },
  irrigationChannels: { marker: { x: 345, y: 385 }, label: { x: 335, y: 342 }, walk: { x: 330, y: 418 }, hit: { x: 345, y: 385, width: 90, height: 86 } },
  twinTanks: { marker: { x: 600, y: 315 }, label: { x: 600, y: 278 }, walk: { x: 600, y: 410 }, hit: { x: 600, y: 335, width: 105, height: 100 } },
  pressureManifold: { marker: { x: 895, y: 345 }, label: { x: 840, y: 305 }, walk: { x: 840, y: 420 }, hit: { x: 895, y: 360, width: 90, height: 110 } },
  aqueductRise: { marker: { x: 520, y: 280 }, label: { x: 540, y: 245 }, walk: { x: 540, y: 400 }, hit: { x: 520, y: 300, width: 105, height: 105 } },
  caravanPennants: { marker: { x: 730, y: 300 }, label: { x: 705, y: 260 }, walk: { x: 700, y: 420 }, hit: { x: 735, y: 330, width: 125, height: 100 } },
  pennantLine: { marker: { x: 345, y: 335 }, label: { x: 345, y: 285 }, walk: { x: 350, y: 430 }, hit: { x: 345, y: 350, width: 100, height: 95 } },
  walkersFoot: { marker: { x: 475, y: 365 }, label: { x: 475, y: 320 }, walk: { x: 475, y: 442 }, hit: { x: 475, y: 375, width: 100, height: 92 } },
  caravanLaunch: { marker: { x: 640, y: 320 }, label: { x: 640, y: 270 }, walk: { x: 625, y: 426 }, hit: { x: 640, y: 342, width: 100, height: 100 } },
  saltSealedIntake: { marker: { x: 240, y: 390 }, label: { x: 240, y: 345 }, walk: { x: 240, y: 440 }, hit: { x: 240, y: 390, width: 100, height: 100 } },
  cisternFlush: { marker: { x: 567, y: 330 }, label: { x: 567, y: 282 }, walk: { x: 545, y: 425 }, hit: { x: 567, y: 350, width: 100, height: 105 } },
  saltwindCrossing: { marker: { x: 390, y: 400 }, label: { x: 390, y: 355 }, walk: { x: 390, y: 455 }, hit: { x: 390, y: 400, width: 100, height: 96 } },
  twinReservoirs: { marker: { x: 745, y: 345 }, label: { x: 745, y: 300 }, walk: { x: 730, y: 435 }, hit: { x: 745, y: 365, width: 105, height: 105 } },
  beaconAscent: { marker: { x: 810, y: 340 }, label: { x: 805, y: 285 }, walk: { x: 805, y: 440 }, hit: { x: 810, y: 350, width: 100, height: 112 } },
  lightTheRoute: { marker: { x: 865, y: 345 }, label: { x: 843, y: 275 }, walk: { x: 840, y: 440 }, hit: { x: 865, y: 350, width: 90, height: 110 } },
  openWaterway: { marker: { x: 485, y: 350 }, label: { x: 555, y: 340 }, walk: { x: 500, y: 418 }, hit: { x: 485, y: 370, width: 100, height: 100 } },
  gatehouseApproach: { marker: { x: 710, y: 312 }, label: { x: 690, y: 270 }, walk: { x: 689, y: 442 }, hit: { x: 710, y: 335, width: 105, height: 115 } },
  gatewrightWorkshop: { marker: { x: 820, y: 375 }, label: { x: 820, y: 328 }, walk: { x: 810, y: 455 }, hit: { x: 820, y: 390, width: 92, height: 100 } },
  signalBalcony: { marker: { x: 575, y: 294 }, label: { x: 575, y: 248 }, walk: { x: 575, y: 432 }, hit: { x: 575, y: 312, width: 95, height: 110 } },
  bridgeControls: { marker: { x: 642, y: 377 }, label: { x: 642, y: 332 }, walk: { x: 640, y: 445 }, hit: { x: 642, y: 388, width: 90, height: 100 } },
  saltboundHinges: { marker: { x: 468, y: 337 }, label: { x: 468, y: 291 }, walk: { x: 468, y: 431 }, hit: { x: 468, y: 349, width: 92, height: 94 } },
  riverSluice: { marker: { x: 318, y: 380 }, label: { x: 318, y: 333 }, walk: { x: 318, y: 444 }, hit: { x: 318, y: 393, width: 100, height: 95 } },
  counterweightRoom: { marker: { x: 860, y: 306 }, label: { x: 838, y: 259 }, walk: { x: 835, y: 431 }, hit: { x: 860, y: 332, width: 94, height: 112 } },
  pairedWinches: { marker: { x: 770, y: 377 }, label: { x: 770, y: 330 }, walk: { x: 760, y: 454 }, hit: { x: 770, y: 391, width: 100, height: 100 } },
  gatehouseCrown: { marker: { x: 700, y: 224 }, label: { x: 700, y: 182 }, walk: { x: 685, y: 430 }, hit: { x: 700, y: 253, width: 105, height: 115 } },
  openTheCrossing: { marker: { x: 705, y: 330 }, label: { x: 706, y: 283 }, walk: { x: 690, y: 445 }, hit: { x: 705, y: 354, width: 115, height: 116 } },
  seedStore: { marker:{x:755,y:300},label:{x:755,y:255},walk:{x:730,y:424},hit:{x:755,y:325,width:105,height:105} },
  threshingYard: { marker:{x:626,y:337},label:{x:626,y:292},walk:{x:626,y:430},hit:{x:626,y:350,width:100,height:100} },
  irrigationBeds: { marker:{x:240,y:323},label:{x:240,y:280},walk:{x:260,y:425},hit:{x:240,y:340,width:100,height:105} },
  terraceChannels: { marker:{x:460,y:300},label:{x:460,y:255},walk:{x:460,y:420},hit:{x:460,y:330,width:100,height:100} },
  saltedFurrows: { marker:{x:360,y:340},label:{x:360,y:295},walk:{x:360,y:435},hit:{x:360,y:355,width:100,height:105} },
  pairedGranaries: { marker:{x:820,y:330},label:{x:820,y:285},walk:{x:800,y:430},hit:{x:820,y:345,width:100,height:100} },
  sluiceGarden: { marker:{x:270,y:355},label:{x:270,y:310},walk:{x:270,y:440},hit:{x:270,y:365,width:100,height:100} },
  harvestTerraces: { marker:{x:540,y:280},label:{x:540,y:235},walk:{x:540,y:420},hit:{x:540,y:300,width:100,height:100} },
  convoyStores: { marker:{x:735,y:345},label:{x:735,y:300},walk:{x:735,y:435},hit:{x:735,y:365,width:105,height:100} },

  marketArrival: {marker:{x:300,y:303},label:{x:300,y:258},walk:{x:300,y:430},hit:{x:300,y:340,width:110,height:100}},
  courierSteps: {marker:{x:430,y:295},label:{x:430,y:250},walk:{x:430,y:430},hit:{x:430,y:335,width:105,height:100}},
  terraceDeliveries: {marker:{x:230,y:340},label:{x:230,y:295},walk:{x:230,y:440},hit:{x:230,y:365,width:105,height:100}},
  splitMarket: {marker:{x:670,y:325},label:{x:670,y:280},walk:{x:670,y:440},hit:{x:670,y:355,width:105,height:100}},
  saltedStorefronts: {marker:{x:770,y:340},label:{x:770,y:295},walk:{x:770,y:445},hit:{x:770,y:365,width:105,height:100}},
  awningLanes: {marker:{x:360,y:330},label:{x:360,y:285},walk:{x:360,y:440},hit:{x:360,y:355,width:105,height:100}},
  seedExchange: {marker:{x:550,y:305},label:{x:550,y:260},walk:{x:550,y:435},hit:{x:550,y:335,width:105,height:100}},
  neighborhoodRounds: {marker:{x:700,y:300},label:{x:700,y:255},walk:{x:700,y:435},hit:{x:700,y:335,width:105,height:100}},
  townLedger: {marker:{x:600,y:310},label:{x:600,y:265},walk:{x:600,y:435},hit:{x:600,y:340,width:105,height:100}},
  openTheMarket: {marker:{x:820,y:295},label:{x:820,y:250},walk:{x:820,y:435},hit:{x:820,y:335,width:105,height:100}},
  castleReceivingDock: {marker:{x:220,y:335},label:{x:220,y:290},walk:{x:220,y:435},hit:{x:220,y:360,width:110,height:100}},
  provisionStores: {marker:{x:355,y:310},label:{x:355,y:265},walk:{x:355,y:430},hit:{x:355,y:345,width:110,height:100}},
  saltboundStorehouse: {marker:{x:470,y:320},label:{x:470,y:275},walk:{x:470,y:430},hit:{x:470,y:350,width:110,height:100}},
  castleSeedVault: {marker:{x:610,y:275},label:{x:610,y:230},walk:{x:610,y:420},hit:{x:610,y:310,width:110,height:105}},
  dividedCourtyard: {marker:{x:740,y:320},label:{x:740,y:275},walk:{x:740,y:430},hit:{x:740,y:350,width:110,height:100}},
  terraceDispatch: {marker:{x:840,y:340},label:{x:840,y:295},walk:{x:840,y:440},hit:{x:840,y:370,width:110,height:100}},
  contradictoryOrders: {marker:{x:300,y:365},label:{x:300,y:320},walk:{x:300,y:450},hit:{x:300,y:390,width:110,height:100}},
  reservoirLedger: {marker:{x:500,y:345},label:{x:500,y:300},walk:{x:500,y:440},hit:{x:500,y:375,width:110,height:100}},
  reservoirControls: {marker:{x:690,y:350},label:{x:690,y:305},walk:{x:690,y:440},hit:{x:690,y:375,width:110,height:100}},
  openTheUpstreamRoute: {marker:{x:870,y:295},label:{x:870,y:250},walk:{x:850,y:435},hit:{x:870,y:330,width:110,height:100}},
  riverBend: { marker:{x:220,y:350},label:{x:220,y:315},walk:{x:220,y:380},hit:{x:220,y:350,width:64,height:64} },
  reedwaterReach: { marker:{x:340,y:335},label:{x:340,y:300},walk:{x:340,y:365},hit:{x:340,y:335,width:64,height:64} },
  broadwaterTurn: { marker:{x:460,y:323},label:{x:460,y:288},walk:{x:460,y:353},hit:{x:460,y:323,width:64,height:64} },
  saltlockedEddy: { marker:{x:650,y:300},label:{x:650,y:265},walk:{x:650,y:330},hit:{x:650,y:300,width:64,height:64} },
  clearingTheBend: { marker:{x:760,y:287},label:{x:760,y:252},walk:{x:760,y:317},hit:{x:760,y:287,width:64,height:64} },
  driftingCargo: { marker:{x:760,y:355},label:{x:760,y:320},walk:{x:760,y:385},hit:{x:760,y:355,width:64,height:64} },
  reedbankDeliveries: { marker:{x:650,y:375},label:{x:650,y:340},walk:{x:650,y:405},hit:{x:650,y:375,width:64,height:64} },
  splitwaterCargo: { marker:{x:460,y:415},label:{x:460,y:380},walk:{x:460,y:445},hit:{x:460,y:415,width:64,height:64} },
  saltwindMooring: { marker:{x:340,y:440},label:{x:340,y:405},walk:{x:340,y:470},hit:{x:340,y:440,width:64,height:64} },
  openTheCollectionRoute: { marker:{x:220,y:440},label:{x:220,y:405},walk:{x:220,y:470},hit:{x:220,y:440,width:64,height:64} },
  firstDew: {marker:{x:215,y:345},label:{x:215,y:300},walk:{x:215,y:430},hit:{x:215,y:350,width:66,height:66}},
  meshWalk: {marker:{x:340,y:330},label:{x:340,y:285},walk:{x:340,y:425},hit:{x:340,y:335,width:66,height:66}},
  pairedCollectors: {marker:{x:465,y:315},label:{x:465,y:270},walk:{x:465,y:425},hit:{x:465,y:320,width:66,height:66}},
  reservoirGlass: {marker:{x:700,y:355},label:{x:700,y:310},walk:{x:700,y:430},hit:{x:700,y:355,width:66,height:66}},
  saltedFittings: {marker:{x:720,y:290},label:{x:720,y:245},walk:{x:720,y:420},hit:{x:720,y:295,width:66,height:66}},
  supplyGantry: {marker:{x:845,y:325},label:{x:845,y:280},walk:{x:845,y:425},hit:{x:845,y:330,width:66,height:66}},
  condensingBanks: {marker:{x:795,y:390},label:{x:795,y:345},walk:{x:795,y:445},hit:{x:795,y:395,width:66,height:66}},
  collectionTwinTanks: {marker:{x:650,y:465},label:{x:650,y:420},walk:{x:650,y:475},hit:{x:650,y:465,width:66,height:66}},
  recirculationDeck: {marker:{x:455,y:425},label:{x:455,y:380},walk:{x:455,y:460},hit:{x:455,y:430,width:66,height:66}},
  openTheSkyRoute: {marker:{x:275,y:430},label:{x:275,y:385},walk:{x:275,y:465},hit:{x:275,y:435,width:66,height:66}},
  signalDrift: {marker:{x:175,y:335},label:{x:175,y:293},walk:{x:175,y:393},hit:{x:175,y:335,width:64,height:64}},
  mooringLines: {marker:{x:290,y:305},label:{x:290,y:263},walk:{x:290,y:363},hit:{x:290,y:305,width:64,height:64}},
  towerSignals: {marker:{x:405,y:275},label:{x:405,y:233},walk:{x:405,y:333},hit:{x:405,y:275,width:64,height:64}},
  landingChecks: {marker:{x:520,y:245},label:{x:520,y:203},walk:{x:520,y:303},hit:{x:520,y:245,width:64,height:64}},
  crossedOrders: {marker:{x:635,y:225},label:{x:635,y:183},walk:{x:635,y:283},hit:{x:635,y:225,width:64,height:64}},
  saltedRelays: {marker:{x:745,y:225},label:{x:745,y:183},walk:{x:745,y:283},hit:{x:745,y:225,width:64,height:64}},
  pairedTowers: {marker:{x:825,y:275},label:{x:825,y:233},walk:{x:825,y:333},hit:{x:825,y:275,width:64,height:64}},
  signalGarden: {marker:{x:740,y:345},label:{x:740,y:303},walk:{x:740,y:403},hit:{x:740,y:345,width:64,height:64}},
  clearTheAir: {marker:{x:580,y:385},label:{x:580,y:343},walk:{x:580,y:443},hit:{x:580,y:385,width:64,height:64}},
  openTheCloudRoute: {marker:{x:395,y:405},label:{x:395,y:363},walk:{x:395,y:463},hit:{x:395,y:405,width:64,height:64}},
  sharedSignal: {marker:{x:160,y:400},label:{x:160,y:358},walk:{x:160,y:458},hit:{x:160,y:400,width:64,height:64}},
  cloudCourtyard: {marker:{x:295,y:365},label:{x:295,y:323},walk:{x:295,y:423},hit:{x:295,y:365,width:64,height:64}},
  echoGalleries: {marker:{x:430,y:330},label:{x:430,y:288},walk:{x:430,y:388},hit:{x:430,y:330,width:64,height:64}},
  signalWindows: {marker:{x:570,y:295},label:{x:570,y:253},walk:{x:570,y:353},hit:{x:570,y:295,width:64,height:64}},
  cloudDeliveries: {marker:{x:710,y:270},label:{x:710,y:228},walk:{x:710,y:328},hit:{x:710,y:270,width:64,height:64}},
  pairedInstructions: {marker:{x:825,y:305},label:{x:825,y:263},walk:{x:825,y:363},hit:{x:825,y:305,width:64,height:64}},
  highCourtyard: {marker:{x:750,y:385},label:{x:750,y:343},walk:{x:750,y:443},hit:{x:750,y:385,width:64,height:64}},
  sharedManifest: {marker:{x:605,y:425},label:{x:605,y:383},walk:{x:605,y:480},hit:{x:605,y:425,width:64,height:64}},
  resolveTheEcho: {marker:{x:440,y:445},label:{x:440,y:403},walk:{x:440,y:480},hit:{x:440,y:445,width:64,height:64}},
  openTheSkyway: {marker:{x:265,y:450},label:{x:265,y:408},walk:{x:265,y:480},hit:{x:265,y:450,width:64,height:64}},
  openTheHarvestRoad: { marker:{x:875,y:360},label:{x:855,y:310},walk:{x:835,y:440},hit:{x:875,y:375,width:100,height:100} },
  wingedSignal: terraceStop(160, 398),
  twinDispatches: terraceStop(240, 468),
  brassArray: terraceStop(320, 398),
  freightTerrace: terraceStop(400, 468),
  twinBeacons: terraceStop(480, 398),
  sunCourt: terraceStop(560, 468),
  brassLocks: terraceStop(640, 398),
  prismGallery: terraceStop(720, 468),
  evidenceLift: terraceStop(800, 398),
  restoreTheRelay: terraceStop(880, 468),
  silentHoist: terraceStop(145, 464),
  twinReceivers: terraceStop(225, 394),
  upperGantry: terraceStop(305, 464),
  saltWorks: terraceStop(385, 394),
  seedVault: terraceStop(465, 464),
  mirrorPool: terraceStop(545, 394),
  eastGallery: terraceStop(625, 464),
  meridian: terraceStop(705, 394),
  nightWatch: terraceStop(785, 464),
  openTheFallsRoute: terraceStop(865, 394),
  stillLip: terraceStop(150, 418),
  splitChute: terraceStop(230, 474),
  whiteCrust: terraceStop(310, 418),
  siltBaskets: terraceStop(390, 474),
  crossedSluices: terraceStop(470, 418),
  rainbowPool: terraceStop(550, 474),
  saltCurtain: terraceStop(630, 418),
  counterweightRun: terraceStop(710, 474),
  lowerRace: terraceStop(790, 418),
  restoreTheCascade: terraceStop(870, 474),
  twinBolts: terraceStop(158, 414),
  basaltSteps: terraceStop(237, 470),
  eitherWatch: terraceStop(316, 414),
  splitGuard: terraceStop(395, 470),
  thirdBolt: terraceStop(474, 414),
  balanceLock: terraceStop(553, 470),
  doubleWatch: terraceStop(632, 414),
  watchCurrent: terraceStop(711, 470),
  oldOrders: terraceStop(790, 414),
  openTheLavaRoute: terraceStop(869, 470),
  frozenDescent: terraceStop(158, 414),
  eyeOfMountain: terraceStop(237, 470),
  buriedGarden: terraceStop(316, 414),
  lavaRising: terraceStop(395, 470),
  twinCrucibles: terraceStop(474, 414),
  brokenStair: terraceStop(553, 470),
  lastEmber: terraceStop(632, 414),
  greatSwitchboard: terraceStop(711, 470),
  lockdown: terraceStop(790, 414),
  molochsHeart: terraceStop(869, 470),
} as const;
