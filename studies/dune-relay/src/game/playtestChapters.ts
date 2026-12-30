import { CHAPTERS } from "./chapters";
import { LEVELS, LEVEL_ORDER, type LevelId } from "./levels";
import { CHAPTER_PLAYTEST_KEY, PLAYTEST_KEY } from "./playtest";
import { isPlaytestMode } from "./playtestMode";
import { EMPTY_SAVE, normalizeSave, setActiveCompanion, type CompanionId, type Region } from "./save";

export const PLAYTEST_CHAPTER_INTROS = {
  oasis: "start",
  caravan: "wayfinder",
  gatehouse: "gatewright",
  farmland: "fieldkeeper",
  town: "towncrier",
  castle: "quartermaster",
  river: "skiff",
  collection: "artificer",
  balloon: "balloonGuide",
  raida: "raidaGuide",
  skyPoint: "relayGuide",
  observatory: "relayGuide",
  waterfall: "relayGuide",
  gatesOfMoloch: "relayGuide",
  mountMoloch: "relayGuide",
} as const satisfies Record<Region, string>;

const levelsByChapter = new Map<Region, LevelId[]>();
for (const id of LEVEL_ORDER) {
  const region = LEVELS[id].chapter ?? "oasis";
  const levels = levelsByChapter.get(region) ?? [];
  levels.push(id);
  levelsByChapter.set(region, levels);
}

export const PLAYTEST_CHAPTERS = Array.from(levelsByChapter, ([region, levels], index) => ({
  region,
  number: index + 1,
  title: CHAPTERS[region].title,
  firstLevel: levels[0],
  levels,
}));

export function playtestLevelSave(id: LevelId, companion: string | null, coins = 0) {
  const region = LEVELS[id].chapter ?? "oasis";
  const number = PLAYTEST_CHAPTERS.findIndex(chapter => chapter.region === region) + 1;
  const save = normalizeSave({
    ...EMPTY_SAVE,
    region,
    completed: LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(id)),
    coins,
    activeCompanion: companion as CompanionId | null,
    oasisTransition: number >= 2 ? "ready" : "locked",
    gatehouseReady: number >= 3,
    farmlandReady: number >= 4,
    townReady: number >= 5,
    castleReady: number >= 6,
    riverReady: number >= 7,
    collectionReady: number >= 8,
    balloonReady: number >= 9,
    raidaReady: number >= 10,
    skyPointReady: number >= 11,
    observatoryReady: number >= 12,
    waterfallReady: number >= 13,
    gatesOfMolochReady: number >= 14,
    mountMolochReady: number >= 15,
    demoEnding: number >= 4 ? "done" : "locked",
    farmlandEnding: number >= 5 ? "done" : "locked",
    townEnding: number >= 6 ? "done" : "locked",
    castleEnding: number >= 7 ? "done" : "locked",
    riverEnding: number >= 8 ? "done" : "locked",
    collectionEnding: number >= 9 ? "done" : "locked",
    balloonEnding: number >= 10 ? "done" : "locked",
    raidaEnding: number >= 11 ? "done" : "locked",
    skyPointEnding: number >= 12 ? "done" : "locked",
    observatoryEnding: number >= 13 ? "done" : "locked",
    waterfallEnding: number >= 14 ? "done" : "locked",
    gatesOfMolochEnding: number >= 15 ? "done" : "locked",
  });
  return save.activeCompanion ? save : setActiveCompanion(save, "keeper");
}

export function readPlaytestLaunch(search: string) {
  if (!isPlaytestMode(search)) return null;

  const params = new URLSearchParams(search);
  const chapter = PLAYTEST_CHAPTERS.find(({ number }) => String(number) === params.get("chapter"));
  const chapterSave = chapter ? playtestLevelSave(chapter.firstLevel, params.get("companion")) : null;
  return { chapterSave, archiveKey: chapterSave ? CHAPTER_PLAYTEST_KEY : PLAYTEST_KEY };
}
