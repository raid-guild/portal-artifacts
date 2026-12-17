import { chapterFor, sites, wellIds, type WellId } from './chapter';
import type { FieldLog } from './discovery';

export const regrowthSeconds = 20 * 60;

export function harvestRemaining(log: FieldLog | undefined, id: WellId) {
  const last = log?.chapter?.harvests?.[id]?.at;
  return last === undefined ? 0 : Math.max(0, regrowthSeconds - ((log?.journeySeconds ?? 0) - last));
}

export function growth(log: FieldLog | undefined, id: WellId) {
  return Math.min(1, Math.max(0, 1 - harvestRemaining(log, id) / (regrowthSeconds * .3)));
}

export function ripe(log: FieldLog | undefined, id: WellId) {
  return harvestRemaining(log, id) === 0;
}

export function collectHarvest(log: FieldLog, id: WellId) {
  if (!log.chapter?.harvester || !ripe(log, id)) return false;
  const chapter = chapterFor(log);
  const history = chapter.harvests ??= {};
  history[id] = {
    at: log.journeySeconds ?? 0,
    count: Math.min(Number.MAX_SAFE_INTEGER, (history[id]?.count ?? 0) + 1),
  };
  return true;
}

export function vatTotals(log: FieldLog | undefined) {
  const totals = { flower: 0, worm: 0 };
  for (const id of wellIds) {
    const material = sites[id].kind!;
    totals[material] = Math.min(Number.MAX_SAFE_INTEGER, totals[material] + (log?.chapter?.harvests?.[id]?.count ?? 0));
  }
  return totals;
}
