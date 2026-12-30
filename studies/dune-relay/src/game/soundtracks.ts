import type { Save } from "./save";
import { LEVEL_ORDER, LEVELS } from "./levels";
import { arrangements } from "./music";

export type SoundtrackId = "oasis" | "caravan" | "gatehouse" | "farmland" | "town" | "castle" | "river" | "collection"
  | "balloon" | "raida" | "skyPoint" | "observatory" | "waterfall" | "gatesOfMoloch" | "mountMoloch";
export type TrackPreference = "auto" | SoundtrackId;

export const SOUNDTRACKS: ReadonlyArray<{ id: SoundtrackId; title: string; chapter: string; bpm: number }> = [
  { id: "oasis", title: "Water Finds a Way", chapter: "Oasis", bpm: arrangements.oasis.bpm },
  { id: "caravan", title: "The Walker's Road", chapter: "Open Desert", bpm: arrangements.caravan.bpm },
  { id: "gatehouse", title: "River and Counterweight", chapter: "Bridge Gatehouse", bpm: arrangements.gatehouse.bpm },
  { id: "town", title: "Lanterns at the Market", chapter: "Town on the Hill", bpm: arrangements.town.bpm },
  { id: "castle", title: "The Ledger at Dusk", chapter: "Castle Island", bpm: arrangements.castle.bpm },
  { id: "collection", title: "Dew Above the Dunes", chapter: "Water Collection Station", bpm: arrangements.collection.bpm },
  { id: "river", title: "Morning on the Current", chapter: "River Journey", bpm: arrangements.river.bpm },
  { id: "farmland", title: "Seeds After Rain", chapter: "Farmland", bpm: arrangements.farmland.bpm },
  { id: "balloon", title: "Between Two Towers", chapter: "Balloon Landing Zone", bpm: arrangements.balloon.bpm },
  { id: "raida", title: "The Answer in the Cloud", chapter: "Queen Raida's Domain", bpm: arrangements.raida.bpm },
  { id: "skyPoint", title: "Signal on the Wing", chapter: "Sky Point Castle", bpm: arrangements.skyPoint.bpm },
  { id: "observatory", title: "The Star Escapement", chapter: "Mountain Observatory", bpm: arrangements.observatory.bpm },
  { id: "waterfall", title: "The Falls Carry Us", chapter: "Waterfall", bpm: arrangements.waterfall.bpm },
  { id: "gatesOfMoloch", title: "The Keeper’s Measure", chapter: "Gates of Moloch", bpm: arrangements.gatesOfMoloch.bpm },
  { id: "mountMoloch", title: "The Mountain Answers", chapter: "Mount Moloch", bpm: arrangements.mountMoloch.bpm },
];

const chapterReadyFlags = {
  balloon: "balloonReady",
  raida: "raidaReady",
  skyPoint: "skyPointReady",
  observatory: "observatoryReady",
  waterfall: "waterfallReady",
  gatesOfMoloch: "gatesOfMolochReady",
  mountMoloch: "mountMolochReady",
} as const;
const arrivalTracks = Object.keys(chapterReadyFlags) as Array<keyof typeof chapterReadyFlags>;

// Readiness is persisted when a player finishes the arrival sequence and can revisit.
type SoundtrackSave = Save & Partial<Record<(typeof chapterReadyFlags)[keyof typeof chapterReadyFlags], boolean>>;

export function getUnlockedSoundtracks(save: SoundtrackSave): SoundtrackId[] {
  const unlocked: SoundtrackId[] = ["oasis"];
  const reachedCaravan = save.oasisTransition === "arrival" || save.oasisTransition === "ready"
    || save.transition?.to === "caravan" && save.transition.stage === "arrival"
    || save.region === "caravan" || save.region === "gatehouse"
    || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 10);
  if (reachedCaravan) unlocked.push("caravan");
  const reachedGatehouse = save.transition?.to === "gatehouse" && save.transition.stage === "arrival"
    || save.gatehouseReady || save.region === "gatehouse"
    || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 20);
  if (reachedGatehouse) unlocked.push("gatehouse");
  if (save.farmlandReady || save.region === "farmland" || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 30)) unlocked.push("farmland");
  if (save.townReady || save.region === "town" || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 40)) unlocked.push("town");
  if (save.castleReady || save.region === "castle" || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 50)) unlocked.push("castle");
  if (save.riverReady || save.region === "river" || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 60)) unlocked.push("river");
  if (save.collectionReady || save.region === "collection" || save.completed.some(id => LEVEL_ORDER.indexOf(id) >= 70)) unlocked.push("collection");
  for (const id of arrivalTracks) {
    if (save.region === id || save.transition?.to === id && save.transition.stage === "arrival"
      || save[chapterReadyFlags[id]] === true || save.completed.some(level => LEVELS[level]?.chapter === id)) {
      unlocked.push(id);
    }
  }
  return unlocked;
}

export function normalizeAudioPreferences(value: unknown): { muted: boolean; sfx: number; ambience: number; music: number; track: TrackPreference } {
  const object = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const level = (name: string, fallback: number) => typeof object[name] === "number" && Number.isFinite(object[name])
    ? Math.max(0, Math.min(1, object[name])) : fallback;
  const track = SOUNDTRACKS.find(candidate => candidate.id === object.track)?.id ?? "auto";
  return {
    muted: typeof object.muted === "boolean" ? object.muted : false,
    sfx: level("sfx", 0.7),
    ambience: level("ambience", 0.22),
    music: level("music", 0.25),
    track,
  };
}
