import { assetUrl } from "./assetUrl";
import type { SymbolKind } from "./core";
import { GATES_OF_MOLOCH_LEVEL_ORDER } from "./gatesOfMolochLevels";
import { MOUNT_MOLOCH_LEVEL_ORDER } from "./mountMolochBoard";
import type { LevelId } from "./levels";
import { OBSERVATORY_LEVEL_ORDER } from "./observatoryLevels";
import type { CompanionId } from "./save";
import { SKY_POINT_LEVEL_IDS } from "./skyPointLevels";
import { WATERFALL_LEVEL_ORDER } from "./waterfallLevels";

export type RegionId = "oasis" | "caravan" | "gatehouse" | "farmland" | "town" | "castle" | "river" | "collection" | "balloon" | "raida" | "skyPoint" | "observatory" | "waterfall" | "gatesOfMoloch" | "mountMoloch";
export type ChapterId = RegionId;

type ChapterMetadata = {
  title: string;
  endpoint: LevelId;
  image: string;
  companion?: CompanionId;
  chargeSymbol?: SymbolKind;
  grant?: { kind: "jet" | "flywheel" | "prism"; count: number };
};
export const CHAPTERS = {
  oasis: { title: "The Oasis", endpoint: "openWaterway", image: assetUrl("/oasis.webp"), companion: "keeper", chargeSymbol: "leaf", grant: { kind: "jet", count: 2 } },
  caravan: { title: "The Open Desert", endpoint: "lightTheRoute", image: assetUrl("/caravan.webp"), companion: "wayfinder", chargeSymbol: "pennant", grant: { kind: "flywheel", count: 2 } },
  gatehouse: { title: "The River Gatehouse", endpoint: "openTheCrossing", image: assetUrl("/gatehouse.webp"), companion: "gatewright", chargeSymbol: "key", grant: { kind: "prism", count: 1 } },
  town: { title: "Town on the Hill", endpoint: "openTheMarket", image: assetUrl("/town.webp"), companion: "towncrier", chargeSymbol: "pennant", grant: { kind: "jet", count: 2 } },
  farmland: { title: "The Seed Ledger", endpoint: "openTheHarvestRoad", image: assetUrl("/farmland.webp"), companion: "fieldkeeper", chargeSymbol: "leaf", grant: { kind: "flywheel", count: 2 } },
  collection: { title: "Water Collection Station", endpoint: "openTheSkyRoute", image: assetUrl("/collection-station.webp"), companion: "artificer", chargeSymbol: "key", grant: { kind: "prism", count: 1 } },
  river: { title: "River Journey", endpoint: "openTheCollectionRoute", image: assetUrl("/river-boat.webp"), companion: "towncrier", chargeSymbol: "pennant", grant: { kind: "jet", count: 2 } },
  castle: { title: "Castle Island", endpoint: "openTheUpstreamRoute", image: assetUrl("/castle.webp"), companion: "towncrier", chargeSymbol: "pennant", grant: { kind: "jet", count: 2 } },
  balloon: { title: "Balloon Landing Zone", endpoint: "openTheCloudRoute", image: assetUrl("/balloon-landing-zone.webp"), companion: "artificer", chargeSymbol: "key", grant: { kind: "prism", count: 1 } },
  raida: { title: "Queen Raida's Domain", endpoint: "openTheSkyway", image: assetUrl("/raida-cloud-domain.webp"), companion: "artificer", chargeSymbol: "key", grant: { kind: "prism", count: 1 } },
  skyPoint: { title: "Sky Point Castle", endpoint: "restoreTheRelay", image: assetUrl("/sky-point-castle.webp") },
  observatory: { title: "Mountain Observatory", endpoint: "openTheFallsRoute", image: assetUrl("/mountain-observatory.webp") },
  waterfall: { title: "Waterfall", endpoint: "restoreTheCascade", image: assetUrl("/waterfall.webp") },
  gatesOfMoloch: { title: "Gates of Moloch", endpoint: "openTheLavaRoute", image: assetUrl("/gates-of-moloch.webp") },
  mountMoloch: { title: "Mount Moloch", endpoint: "molochsHeart", image: assetUrl("/mount-moloch.webp") },
} as const satisfies Record<RegionId, ChapterMetadata>;

type MapPoint = { x: number; y: number };

type CampaignMapScene = {
  chapterNumber: number;
  levelIds: readonly LevelId[];
  backdrop: string;
  guide: { id: "raida" | "restorer" | "warden"; name: string; position: MapPoint };
  spawn: MapPoint;
  walkBounds: { left: number; top: number; right: number; bottom: number };
};

// Coordinates are in the campaign map's 960 × 540 scene space.
export const CAMPAIGN_MAP_SCENES = {
  skyPoint: {
    chapterNumber: 11,
    levelIds: SKY_POINT_LEVEL_IDS,
    backdrop: CHAPTERS.skyPoint.image,
    guide: { id: "raida", name: "Queen Raida", position: { x: 88, y: 401 } },
    spawn: { x: 62, y: 478 },
    walkBounds: { left: 48, top: 375, right: 916, bottom: 506 },
  },
  observatory: {
    chapterNumber: 12,
    levelIds: OBSERVATORY_LEVEL_ORDER,
    backdrop: CHAPTERS.observatory.image,
    guide: { id: "restorer", name: "The Restorer", position: { x: 95, y: 404 } },
    spawn: { x: 60, y: 476 },
    walkBounds: { left: 48, top: 375, right: 916, bottom: 506 },
  },
  waterfall: {
    chapterNumber: 13,
    levelIds: WATERFALL_LEVEL_ORDER,
    backdrop: CHAPTERS.waterfall.image,
    guide: { id: "restorer", name: "The Restorer", position: { x: 94, y: 416 } },
    spawn: { x: 60, y: 476 },
    walkBounds: { left: 48, top: 392, right: 916, bottom: 508 },
  },
  gatesOfMoloch: {
    chapterNumber: 14,
    levelIds: GATES_OF_MOLOCH_LEVEL_ORDER,
    backdrop: CHAPTERS.gatesOfMoloch.image,
    guide: { id: "warden", name: "The Warden", position: { x: 90, y: 418 } },
    spawn: { x: 60, y: 478 },
    walkBounds: { left: 48, top: 388, right: 916, bottom: 508 },
  },
  mountMoloch: {
    chapterNumber: 15,
    levelIds: MOUNT_MOLOCH_LEVEL_ORDER,
    backdrop: CHAPTERS.mountMoloch.image,
    guide: { id: "warden", name: "The Warden", position: { x: 90, y: 418 } },
    spawn: { x: 60, y: 478 },
    walkBounds: { left: 48, top: 388, right: 916, bottom: 508 },
  },
} as const satisfies Partial<Record<RegionId, CampaignMapScene>>;

export const COMPANIONS: Record<CompanionId, { name: string; portrait: string; biography: string; symbol: string; power: string; chapter: ChapterId }> = {
  keeper: { name: "The Keeper", portrait: assetUrl("/sprites/keeper-avatar.png"), biography: "The pump's engineer knows the old relay network. He joins the water caravan when the Oasis can tend its own machines.", symbol: "Reed seals", power: "Two Pressure Jets every nine reeds", chapter: "oasis" },
  wayfinder: { name: "The Wayfinder", portrait: assetUrl("/sprites/wayfinder-avatar.png"), biography: "Navigator of the walker caravan. She reads the wind pennants and guides travelers between buried beacons.", symbol: "Wind pennants", power: "Two Flywheels every nine pennants", chapter: "caravan" },
  gatewright: { name: "The Gatewright", portrait: assetUrl("/sprites/gatewright-avatar.png"), biography: "Engineer of the river crossing. She tends the counterweights and keeps the bridge open to the farmland.", symbol: "Violet keys", power: "One Prism every twelve keys", chapter: "gatehouse" },
  towncrier: { name: "The Town Crier", portrait: assetUrl("/sprites/towncrier-avatar.png"), biography: "A blue-feathered Bard courier who keeps the market routes and contradictory delivery ledgers. He joins the party to trace the missing castle shipments.", symbol: "Route pennants", power: "Rally Call: two vertical Jets every twelve pennants", chapter: "town" },
  artificer: { name: "The Artificer", portrait: assetUrl("/sprites/artificer-avatar.png"), biography: "A masked keeper of the second oasis collection station. Brass drones tend the dry mesh while the raid restores the balloon reservoirs.", symbol: "Keys", power: "One Prism every eleven keys", chapter: "collection" },
  fieldkeeper: { name: "The Fieldkeeper", portrait: assetUrl("/sprites/fieldkeeper-avatar.png"), biography: "A stocky leafy Druid farmer who reads harvest patterns, water levels, and missing deliveries. He joins the raid to find where the supply records diverged.", symbol: "Reed seals", power: "Harvest Rhythm: two Flywheels every twelve reeds", chapter: "farmland" },
};
